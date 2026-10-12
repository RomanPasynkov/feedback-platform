import { Controller, Get, Param, ParseUUIDPipe, Patch, Req } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import type { FastifyRequest } from "fastify";
import { AuthService } from "../auth/auth.service";
import { NotificationsService, type NotificationView } from "./notifications.service";

@ApiTags("notifications")
@Controller("notifications")
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService, private readonly auth: AuthService) {}

  @Get()
  async list(@Req() request: FastifyRequest): Promise<NotificationView[]> {
    const user = await this.auth.requireUser(request);
    return this.notifications.list(user.id);
  }

  @Patch(":id/read")
  async markRead(@Param("id", ParseUUIDPipe) id: string, @Req() request: FastifyRequest): Promise<NotificationView> {
    const user = await this.auth.requireUser(request);
    return this.notifications.markRead(id, user.id);
  }
}
