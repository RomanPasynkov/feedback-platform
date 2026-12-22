import { createHash, randomBytes, randomUUID } from "node:crypto";
import { BadRequestException, ConflictException, HttpException, Injectable, Logger, ServiceUnavailableException, UnauthorizedException } from "@nestjs/common";
import * as argon2 from "argon2";
import nodemailer from "nodemailer";
import type { FastifyRequest } from "fastify";
import { AuthRepository, type UserRow } from "./auth.repository";
import { LoginDto } from "./dto/login.dto";
import { RegisterDto } from "./dto/register.dto";
import { UpdateProfileDto } from "./dto/update-profile.dto";
import { ChangePasswordDto } from "./dto/change-password.dto";

export const SESSION_COOKIE = "feedback_session";
export const SESSION_AGE_SECONDS = 7 * 24 * 60 * 60;

export interface PublicUser {
  id: string;
  email: string;
  displayName: string;
  avatarId: string | null;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly mailer = process.env.SMTP_HOST && process.env.SMTP_FROM
    ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: process.env.SMTP_SECURE === "1" || process.env.SMTP_PORT === "465",
      ...(process.env.SMTP_USER && process.env.SMTP_PASS
        ? { auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } } : {}),
    }) : null;

  constructor(private readonly repository: AuthRepository) {}

  async register(dto: RegisterDto, address = "local"): Promise<{ user: PublicUser; token: string }> {
    await this.consumeLimit(`register:${address}`, 6, 60);
    const email = dto.email.trim().toLowerCase();
    const passwordHash = await argon2.hash(dto.password, { type: argon2.argon2id });
    let row: UserRow;
    try {
      row = await this.repository.createUser(randomUUID(), email, dto.displayName.trim(), passwordHash);
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException("Этот email уже зарегистрирован");
      throw error;
    }
    return { user: toPublicUser(row), token: await this.issueSession(row.id) };
  }

  async login(dto: LoginDto, address = "local"): Promise<{ user: PublicUser; token: string }> {
    const email = dto.email.trim().toLowerCase();
    const key = rateKey(`login:${address}:${email}`);
    if (await this.repository.blockedUntil(key)) throw new HttpException("Слишком много попыток входа. Попробуйте позже", 429);
    const row = await this.repository.findUserByEmail(email);
    if (!row || !(await argon2.verify(row.password_hash, dto.password))) {
      const blocked = await this.repository.recordAttempt(key, 6, 15);
      if (blocked) throw new HttpException("Слишком много попыток входа. Попробуйте позже", 429);
      throw new UnauthorizedException("Неверный email или пароль");
    }
    await this.repository.clearRateLimit(key);
    return { user: toPublicUser(row), token: await this.issueSession(row.id) };
  }

  async requestPasswordReset(emailInput: string, address = "local"): Promise<{ message: string; resetUrl?: string }> {
    await this.consumeLimit(`reset:${address}`, 6, 60);
    if (process.env.NODE_ENV === "production" && !this.mailer) {
      throw new ServiceUnavailableException("Для восстановления пароля не настроена почта");
    }
    const row = await this.repository.findUserByEmail(emailInput.trim().toLowerCase());
    const message = "Если аккаунт существует, ссылка для восстановления подготовлена";
    if (!row) return { message };
    const token = randomBytes(32).toString("base64url");
    await this.repository.createPasswordReset(hashToken(token), row.id, new Date(Date.now() + 30 * 60_000));
    const origin = (process.env.PASSWORD_RESET_BASE_URL ?? "http://127.0.0.1:5173").trim();
    const url = new URL("/", origin);
    url.searchParams.set("reset", token);
    if (this.mailer) {
      try {
        await this.mailer.sendMail({
          from: process.env.SMTP_FROM, to: row.email, subject: "Восстановление пароля Feedback",
          text: `Для смены пароля откройте ссылку (действует 30 минут): ${url.toString()}`,
        });
      } catch {
        throw new ServiceUnavailableException("Не удалось отправить письмо. Попробуйте позже");
      }
      return { message };
    }
    if (process.env.ALLOW_INSECURE_DEV_RESET === "1") {
      return { message, resetUrl: url.toString() };
    }
    this.logger.warn(`Локальная ссылка восстановления для ${row.email}: ${url.toString()}`);
    return { message: `${message}. При локальном запуске она выведена в терминал backend` };
  }

  async confirmPasswordReset(token: string, password: string): Promise<void> {
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw new BadRequestException("Ссылка недействительна");
    const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
    if (!(await this.repository.consumePasswordReset(hashToken(token), passwordHash))) {
      throw new BadRequestException("Ссылка недействительна или устарела");
    }
  }

  async currentUser(request: FastifyRequest): Promise<PublicUser | null> {
    const token = request.cookies?.[SESSION_COOKIE];
    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
    const row = await this.repository.findUserBySession(hashToken(token));
    return row ? toPublicUser(row) : null;
  }

  async requireUser(request: FastifyRequest): Promise<PublicUser> {
    const user = await this.currentUser(request);
    if (!user) throw new UnauthorizedException("Войдите, чтобы выполнить действие");
    return user;
  }

  async updateProfile(request: FastifyRequest, dto: UpdateProfileDto): Promise<PublicUser> {
    const user = await this.requireUser(request);
    const row = await this.repository.findUserById(user.id);
    if (!row) throw new UnauthorizedException("Аккаунт не найден");
    const displayName = dto.displayName.trim();
    const email = dto.email.trim().toLowerCase();
    if (displayName.length < 2) throw new BadRequestException("Имя должно содержать хотя бы 2 символа");
    if (email !== row.email && (!dto.currentPassword || !(await argon2.verify(row.password_hash, dto.currentPassword)))) {
      throw new UnauthorizedException("Для смены email укажите текущий пароль");
    }
    try {
      return toPublicUser(await this.repository.updateProfile(row.id, displayName, email));
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException("Этот email уже зарегистрирован");
      throw error;
    }
  }

  async changePassword(request: FastifyRequest, dto: ChangePasswordDto): Promise<void> {
    const user = await this.requireUser(request);
    const row = await this.repository.findUserById(user.id);
    if (!row || !(await argon2.verify(row.password_hash, dto.currentPassword))) {
      throw new UnauthorizedException("Неверный текущий пароль");
    }
    if (await argon2.verify(row.password_hash, dto.newPassword)) {
      throw new BadRequestException("Новый пароль должен отличаться от текущего");
    }
    const token = request.cookies?.[SESSION_COOKIE];
    if (!token) throw new UnauthorizedException("Сессия не найдена");
    const hash = await argon2.hash(dto.newPassword, { type: argon2.argon2id });
    await this.repository.changePassword(row.id, hash, hashToken(token));
  }

  async logout(request: FastifyRequest): Promise<void> {
    const token = request.cookies?.[SESSION_COOKIE];
    if (token && /^[A-Za-z0-9_-]{43}$/.test(token)) {
      await this.repository.deleteSession(hashToken(token));
    }
  }

  private async issueSession(userId: string): Promise<string> {
    const token = randomBytes(32).toString("base64url");
    await this.repository.createSession(hashToken(token), userId, new Date(Date.now() + SESSION_AGE_SECONDS * 1000));
    return token;
  }

  private async consumeLimit(key: string, maxAttempts: number, windowMinutes: number): Promise<void> {
    if (await this.repository.recordAttempt(rateKey(key), maxAttempts, windowMinutes)) {
      throw new HttpException("Слишком много запросов. Попробуйте позже", 429);
    }
  }
}

function rateKey(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function hashToken(token: string): Buffer {
  return createHash("sha256").update(token).digest();
}

function toPublicUser(row: UserRow): PublicUser {
  return { id: row.id, email: row.email, displayName: row.display_name, avatarId: row.avatar_id };
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "23505";
}
