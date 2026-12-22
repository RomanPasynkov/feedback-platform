import { Body, Controller, Delete, Get, HttpCode, NotFoundException, Param, ParseEnumPipe, ParseUUIDPipe, Put, Req, Res } from "@nestjs/common";
import { ApiBody, ApiConsumes, ApiTags } from "@nestjs/swagger";
import type { FastifyReply, FastifyRequest } from "fastify";
import { AuthService } from "../auth/auth.service";
import { ProjectManagementService } from "../projects/project-management.service";
import { normalizeAvatar } from "./avatar-image";
import { AvatarKind, AvatarsRepository } from "./avatars.repository";

@ApiTags("avatars")
@Controller("avatars")
export class AvatarsController {
  constructor(
    private readonly avatars: AvatarsRepository,
    private readonly auth: AuthService,
    private readonly management: ProjectManagementService,
  ) {}

  @Get(":kind/:id")
  async get(
    @Param("kind", new ParseEnumPipe(AvatarKind)) kind: AvatarKind,
    @Param("id", ParseUUIDPipe) id: string,
    @Res() reply: FastifyReply,
  ): Promise<void> {
    const image = await this.avatars.find(kind, id);
    if (!image) throw new NotFoundException("Аватар не найден");
    reply.type("image/webp").header("Cache-Control", "public, max-age=300")
      .header("X-Content-Type-Options", "nosniff").send(image);
  }

  @Put("me")
  @ApiConsumes("application/octet-stream")
  @ApiBody({ schema: { type: "string", format: "binary" } })
  async saveUser(@Req() request: FastifyRequest, @Body() body: unknown): Promise<{ avatarId: string }> {
    const user = await this.auth.requireUser(request);
    return { avatarId: await this.avatars.save(AvatarKind.User, user.id, await normalizeAvatar(body)) };
  }

  @Delete("me")
  @HttpCode(204)
  async deleteUser(@Req() request: FastifyRequest): Promise<void> {
    const user = await this.auth.requireUser(request);
    await this.avatars.delete(AvatarKind.User, user.id);
  }

  @Put("projects/:projectId")
  @ApiConsumes("application/octet-stream")
  @ApiBody({ schema: { type: "string", format: "binary" } })
  async saveProject(
    @Param("projectId", ParseUUIDPipe) id: string,
    @Req() request: FastifyRequest,
    @Body() body: unknown,
  ): Promise<{ avatarId: string }> {
    const user = await this.auth.requireUser(request);
    await this.management.requirePermission(id, user.id, "project.manage");
    return { avatarId: await this.avatars.save(AvatarKind.Project, id, await normalizeAvatar(body)) };
  }

  @Delete("projects/:projectId")
  @HttpCode(204)
  async deleteProject(@Param("projectId", ParseUUIDPipe) id: string, @Req() request: FastifyRequest): Promise<void> {
    const user = await this.auth.requireUser(request);
    await this.management.requirePermission(id, user.id, "project.manage");
    await this.avatars.delete(AvatarKind.Project, id);
  }
}
