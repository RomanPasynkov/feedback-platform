import { BadRequestException, PayloadTooLargeException } from "@nestjs/common";
import type { FastifyInstance } from "fastify";
import sharp from "sharp";

const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
const MAX_INPUT_PIXELS = 20_000_000;
const AVATAR_SIDE = 256;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function registerAvatarUploadParser(server: FastifyInstance): void {
  server.addContentTypeParser("application/octet-stream", { parseAs: "buffer", bodyLimit: MAX_UPLOAD_BYTES },
    (_request, body, done) => done(null, body));
}

export async function normalizeAvatar(body: unknown): Promise<Buffer> {
  if (!Buffer.isBuffer(body) || body.length === 0) throw new BadRequestException("Выберите изображение");
  if (body.length > MAX_UPLOAD_BYTES) throw new PayloadTooLargeException("Изображение должно быть не больше 2 МБ");
  if (!hasImageSignature(body)) throw new BadRequestException("Поддерживаются изображения JPEG, PNG и WebP");

  try {
    return await sharp(body, { limitInputPixels: MAX_INPUT_PIXELS })
      .autoOrient()
      .resize(AVATAR_SIDE, AVATAR_SIDE, { fit: "cover", position: "centre" })
      .webp({ quality: 82 })
      .toBuffer();
  } catch {
    throw new BadRequestException("Не удалось открыть изображение. Выберите исправный файл размером до 20 мегапикселей.");
  }
}

function hasImageSignature(body: Buffer): boolean {
  return body.subarray(0, 8).equals(PNG_SIGNATURE)
    || (body[0] === 0xff && body[1] === 0xd8 && body[2] === 0xff)
    || (body.toString("ascii", 0, 4) === "RIFF" && body.toString("ascii", 8, 12) === "WEBP");
}
