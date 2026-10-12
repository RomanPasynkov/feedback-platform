import { Body, Controller, Get, HttpCode, Patch, Post, Req, Res } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { FastifyReply, FastifyRequest } from "fastify";
import { AuthService, SESSION_AGE_SECONDS, SESSION_COOKIE, type PublicUser } from "./auth.service";
import { LoginDto } from "./dto/login.dto";
import { RegisterDto } from "./dto/register.dto";
import { ConfirmPasswordResetDto, RequestPasswordResetDto } from "./dto/password-reset.dto";
import { UpdateProfileDto } from "./dto/update-profile.dto";
import { ChangePasswordDto } from "./dto/change-password.dto";

@ApiTags("auth")
@Controller("auth")
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post("register")
  @ApiOperation({ summary: "Зарегистрироваться и открыть сессию" })
  async register(@Body() dto: RegisterDto, @Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply): Promise<PublicUser> {
    const { user, token } = await this.auth.register(dto, request.ip);
    setSessionCookie(reply, token);
    return user;
  }

  @Post("login")
  @HttpCode(200)
  @ApiOperation({ summary: "Войти по email и паролю" })
  async login(@Body() dto: LoginDto, @Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply): Promise<PublicUser> {
    const { user, token } = await this.auth.login(dto, request.ip);
    setSessionCookie(reply, token);
    return user;
  }

  @Post("password-reset/request")
  @HttpCode(200)
  @ApiOperation({ summary: "Запросить ссылку восстановления пароля" })
  requestPasswordReset(@Body() dto: RequestPasswordResetDto, @Req() request: FastifyRequest): Promise<{ message: string; resetUrl?: string }> {
    return this.auth.requestPasswordReset(dto.email, request.ip);
  }

  @Post("password-reset/confirm")
  @HttpCode(204)
  @ApiOperation({ summary: "Задать новый пароль по одноразовой ссылке" })
  async confirmPasswordReset(@Body() dto: ConfirmPasswordResetDto): Promise<void> {
    await this.auth.confirmPasswordReset(dto.token, dto.password);
  }

  @Get("me")
  @ApiOperation({ summary: "Получить пользователя текущей сессии" })
  async me(@Req() request: FastifyRequest): Promise<PublicUser | null> {
    return this.auth.currentUser(request);
  }

  @Patch("profile")
  @ApiOperation({ summary: "Изменить имя и email своего аккаунта" })
  updateProfile(@Body() dto: UpdateProfileDto, @Req() request: FastifyRequest): Promise<PublicUser> {
    return this.auth.updateProfile(request, dto);
  }

  @Patch("password")
  @HttpCode(204)
  @ApiOperation({ summary: "Изменить пароль своего аккаунта" })
  changePassword(@Body() dto: ChangePasswordDto, @Req() request: FastifyRequest): Promise<void> {
    return this.auth.changePassword(request, dto);
  }

  @Post("logout")
  @HttpCode(204)
  @ApiOperation({ summary: "Завершить текущую сессию" })
  async logout(@Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply): Promise<void> {
    await this.auth.logout(request);
    reply.clearCookie(SESSION_COOKIE, { path: "/" });
  }
}

function setSessionCookie(reply: FastifyReply, token: string): void {
  reply.setCookie(SESSION_COOKIE, token, {
    path: "/",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: SESSION_AGE_SECONDS,
  });
}
