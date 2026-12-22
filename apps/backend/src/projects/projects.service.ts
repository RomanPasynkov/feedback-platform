import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { DbQuery } from "../database/database.module";
import { ProjectDto } from "./dto/project.dto";
import { ProjectsRepository, type ProjectMember, type ProjectView } from "./projects.repository";
import { ProjectManagementService } from "./project-management.service";

@Injectable()
export class ProjectsService {
  constructor(private readonly repository: ProjectsRepository, private readonly management: ProjectManagementService) {}

  list(userId: string | null): Promise<ProjectView[]> {
    return this.repository.list(userId);
  }

  async get(id: string, userId: string | null): Promise<ProjectView> {
    const project = await this.repository.findById(id, userId);
    if (!project) throw new NotFoundException("Проект не найден");
    return project;
  }

  create(dto: ProjectDto, userId: string): Promise<ProjectView> {
    return this.repository.create(randomUUID(), dto.name.trim(), dto.description.trim(), userId);
  }

  async join(id: string, userId: string): Promise<ProjectView> {
    await this.get(id, userId);
    await this.repository.join(id, userId);
    return this.get(id, userId);
  }

  async ensureMember(id: string, userId: string, query: DbQuery): Promise<void> {
    await this.repository.join(id, userId, query);
  }

  async requireOwner(id: string, userId: string): Promise<void> {
    const project = await this.get(id, userId);
    if (!project.isOwner) throw new ForbiddenException("Управлять проектом может только владелец");
  }

  async update(id: string, dto: ProjectDto, userId: string): Promise<ProjectView> {
    await this.management.requirePermission(id, userId, "project.manage");
    await this.repository.update(id, dto.name.trim(), dto.description.trim());
    return this.get(id, userId);
  }

  async members(id: string): Promise<ProjectMember[]> {
    await this.get(id, null);
    return this.repository.members(id);
  }
}
