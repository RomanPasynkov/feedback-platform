import { Body, Controller, Get, Param, ParseUUIDPipe, Put, Req } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { FastifyRequest } from "fastify";
import { AuthService } from "../auth/auth.service";
import { ProjectManagementService } from "../projects/project-management.service";
import { PostModerationDto } from "./post-moderation.dto";
import { PostModerationService } from "./post-moderation.service";

@ApiTags("post moderation")
@Controller("projects/:id/moderation")
export class PostModerationController {
  constructor(
    private readonly auth: AuthService,
    private readonly management: ProjectManagementService,
    private readonly moderation: PostModerationService,
  ) {}

  @Get()
  @ApiOperation({ summary: "Получить правила модерации публикаций проекта" })
  async get(@Param("id", ParseUUIDPipe) id: string, @Req() request: FastifyRequest): Promise<PostModerationDto> {
    await this.requireManagement(id, request);
    return this.moderation.get(id);
  }

  @Put()
  @ApiOperation({ summary: "Сохранить правила модерации публикаций проекта" })
  async save(@Param("id", ParseUUIDPipe) id: string, @Req() request: FastifyRequest,
    @Body() dto: PostModerationDto): Promise<PostModerationDto> {
    await this.requireManagement(id, request);
    return this.moderation.save(id, dto);
  }

  private async requireManagement(projectId: string, request: FastifyRequest): Promise<void> {
    const user = await this.auth.requireUser(request);
    await this.management.requirePermission(projectId, user.id, "project.manage");
  }
}
