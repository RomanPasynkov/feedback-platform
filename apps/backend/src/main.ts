import "reflect-metadata";

import { ValidationPipe } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from "@nestjs/platform-fastify";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import fastifyCookie from "@fastify/cookie";

import { AppModule } from "./app.module";
import { registerAvatarUploadParser } from "./avatars/avatar-image";
import { Database } from "./database/database.module";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter({ logger: true }),
  );

  await app.register(fastifyCookie);
  registerAvatarUploadParser(app.getHttpAdapter().getInstance());
  const allowedOrigins = (process.env.FRONTEND_ORIGIN ?? "http://localhost:5173,http://127.0.0.1:5173")
    .split(",").map((origin) => origin.trim());
  app.getHttpAdapter().getInstance().addHook("onRequest", (request, reply, done) => {
    const ownOrigin = `${request.protocol}://${request.headers.host}`;
    if (["POST", "PUT", "PATCH", "DELETE"].includes(request.method) &&
        request.headers.origin &&
        request.headers.origin !== ownOrigin &&
        !allowedOrigins.includes(request.headers.origin)) {
      reply.code(403).send({ statusCode: 403, message: "Недопустимый Origin" });
      return;
    }
    done();
  });
  app.setGlobalPrefix("api");
  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
    methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle("Feedback Platform API")
    .setDescription("Учебное API платформы пользовательского фидбека")
    .setVersion("0.1.0")
    .build();
  SwaggerModule.setup("docs", app, () =>
    SwaggerModule.createDocument(app, swaggerConfig),
  );

  await app.get(Database).query("SELECT 1");
  await app.listen(Number(process.env.PORT ?? 3000), process.env.HOST ?? "127.0.0.1");
}

void bootstrap();
