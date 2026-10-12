import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Req } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { FastifyRequest } from "fastify";
import { AuthService } from "../auth/auth.service";
import { CatalogItemDto, MemberRolesDto, RoleDto, RoleOrderDto, type PermissionKey } from "./dto/management.dto";
import { PostRequirementsDto } from "./dto/post-requirements.dto";
import { ProjectManagementService } from "./project-management.service";
import type { CatalogItem, ProjectCatalog, ProjectRole } from "./project-management.repository";

@ApiTags("project management")
@Controller("projects")
export class ProjectManagementController {
  constructor(private readonly management: ProjectManagementService, private readonly auth: AuthService) {}

  @Get(":id/permissions")
  @ApiOperation({ summary: "Права текущего пользователя в проекте" })
  async permissions(@Param("id", ParseUUIDPipe) id: string, @Req() request: FastifyRequest): Promise<PermissionKey[]> {
    const user = await this.auth.currentUser(request);
    return this.management.permissions(id, user?.id ?? null);
  }

  @Get(":id/roles")
  @ApiOperation({ summary: "Роли проекта" })
  roles(@Param("id", ParseUUIDPipe) id: string): Promise<ProjectRole[]> { return this.management.roles(id); }

  @Post(":id/roles")
  async createRole(@Param("id", ParseUUIDPipe) id: string, @Body() dto: RoleDto, @Req() request: FastifyRequest): Promise<ProjectRole> {
    const user = await this.auth.requireUser(request);
    return this.management.createRole(id, dto, user.id);
  }

  @Put(":id/roles/order")
  @ApiOperation({ summary: "Изменить порядок ролей сверху вниз" })
  async reorderRoles(@Param("id", ParseUUIDPipe) id: string, @Body() dto: RoleOrderDto,
    @Req() request: FastifyRequest): Promise<ProjectRole[]> {
    const user = await this.auth.requireUser(request);
    return this.management.reorderRoles(id, dto.roleIds, user.id);
  }

  @Put(":id/roles/:roleId")
  async updateRole(@Param("id", ParseUUIDPipe) id: string, @Param("roleId", ParseUUIDPipe) roleId: string,
    @Body() dto: RoleDto, @Req() request: FastifyRequest): Promise<ProjectRole> {
    const user = await this.auth.requireUser(request);
    return this.management.updateRole(id, roleId, dto, user.id);
  }

  @Delete(":id/roles/:roleId")
  @HttpCode(204)
  async deleteRole(@Param("id", ParseUUIDPipe) id: string, @Param("roleId", ParseUUIDPipe) roleId: string,
    @Req() request: FastifyRequest): Promise<void> {
    const user = await this.auth.requireUser(request);
    await this.management.deleteRole(id, roleId, user.id);
  }

  @Put(":id/members/:memberId/roles")
  async assignRoles(@Param("id", ParseUUIDPipe) id: string, @Param("memberId", ParseUUIDPipe) memberId: string,
    @Body() dto: MemberRolesDto, @Req() request: FastifyRequest): Promise<string[]> {
    const user = await this.auth.requireUser(request);
    return this.management.setMemberRoles(id, memberId, dto.roleIds, user.id);
  }

  @Get(":id/catalog")
  @ApiOperation({ summary: "Типы, статусы и теги проекта" })
  catalog(@Param("id", ParseUUIDPipe) id: string): Promise<ProjectCatalog> { return this.management.catalog(id); }

  @Patch(":id/post-requirements")
  @ApiOperation({ summary: "Настроить обязательность типа и тегов для публикаций" })
  async updatePostRequirements(@Param("id", ParseUUIDPipe) id: string, @Body() dto: PostRequirementsDto,
    @Req() request: FastifyRequest): Promise<PostRequirementsDto> {
    const user = await this.auth.requireUser(request);
    return this.management.updatePostRequirements(id, dto, user.id);
  }

  @Post(":id/catalog/:kind")
  async createCatalogItem(@Param("id", ParseUUIDPipe) id: string, @Param("kind") kind: string,
    @Body() dto: CatalogItemDto, @Req() request: FastifyRequest): Promise<CatalogItem> {
    const user = await this.auth.requireUser(request);
    return this.management.createCatalogItem(id, kind, dto, user.id);
  }

  @Patch(":id/catalog/:kind/:key")
  async updateCatalogItem(@Param("id", ParseUUIDPipe) id: string, @Param("kind") kind: string, @Param("key") key: string,
    @Body() dto: CatalogItemDto, @Req() request: FastifyRequest): Promise<CatalogItem> {
    const user = await this.auth.requireUser(request);
    return this.management.updateCatalogItem(id, kind, key, dto, user.id);
  }

  @Delete(":id/catalog/:kind/:key")
  @HttpCode(204)
  async deleteCatalogItem(@Param("id", ParseUUIDPipe) id: string, @Param("kind") kind: string, @Param("key") key: string,
    @Req() request: FastifyRequest): Promise<void> {
    const user = await this.auth.requireUser(request);
    await this.management.deleteCatalogItem(id, kind, key, user.id);
  }
}
