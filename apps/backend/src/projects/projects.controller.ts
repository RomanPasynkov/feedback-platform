import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Req } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { FastifyRequest } from "fastify";
import { AuthService } from "../auth/auth.service";
import { ProjectDto } from "./dto/project.dto";
import { ProjectsService } from "./projects.service";
import type { ProjectMember, ProjectView } from "./projects.repository";

@ApiTags("projects")
@Controller("projects")
export class ProjectsController {
  constructor(private readonly projects: ProjectsService, private readonly auth: AuthService) {}

  @Get()
  @ApiOperation({ summary: "Каталог проектов" })
  async list(@Req() request: FastifyRequest): Promise<ProjectView[]> {
    const user = await this.auth.currentUser(request);
    return this.projects.list(user?.id ?? null);
  }

  @Post()
  @ApiOperation({ summary: "Создать проект" })
  async create(@Body() dto: ProjectDto, @Req() request: FastifyRequest): Promise<ProjectView> {
    const user = await this.auth.requireUser(request);
    return this.projects.create(dto, user.id);
  }

  @Get(":id")
  async get(@Param("id", ParseUUIDPipe) id: string, @Req() request: FastifyRequest): Promise<ProjectView> {
    const user = await this.auth.currentUser(request);
    return this.projects.get(id, user?.id ?? null);
  }

  @Get(":id/members")
  members(@Param("id", ParseUUIDPipe) id: string): Promise<ProjectMember[]> {
    return this.projects.members(id);
  }

  @Post(":id/join")
  async join(@Param("id", ParseUUIDPipe) id: string, @Req() request: FastifyRequest): Promise<ProjectView> {
    const user = await this.auth.requireUser(request);
    return this.projects.join(id, user.id);
  }

  @Patch(":id")
  async update(@Param("id", ParseUUIDPipe) id: string, @Body() dto: ProjectDto, @Req() request: FastifyRequest): Promise<ProjectView> {
    const user = await this.auth.requireUser(request);
    return this.projects.update(id, dto, user.id);
  }
}
