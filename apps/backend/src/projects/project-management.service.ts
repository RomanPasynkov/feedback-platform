import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { CatalogItemDto, PERMISSION_KEYS, RoleDto, type PermissionKey } from "./dto/management.dto";
import { PostRequirementsDto } from "./dto/post-requirements.dto";
import { ProjectManagementRepository, type CatalogItem, type CatalogKind, type NewProjectRole, type PostRequirements, type ProjectCatalog, type ProjectRole } from "./project-management.repository";

@Injectable()
export class ProjectManagementService {
  constructor(private readonly repository: ProjectManagementRepository) {}

  async permissions(projectId: string, userId: string | null): Promise<PermissionKey[]> {
    const ownerId = await this.repository.ownerId(projectId);
    if (ownerId === undefined) throw new NotFoundException("Проект не найден");
    if (!userId) return [];
    if (ownerId === userId) return [...PERMISSION_KEYS];
    return this.repository.permissions(projectId, userId);
  }

  async requirePermission(projectId: string, userId: string, permission: PermissionKey): Promise<void> {
    if (!(await this.permissions(projectId, userId)).includes(permission)) {
      throw new ForbiddenException("Недостаточно прав в проекте");
    }
  }

  async roles(projectId: string): Promise<ProjectRole[]> {
    await this.ensureProject(projectId);
    return this.repository.roles(projectId);
  }

  async createRole(projectId: string, dto: RoleDto, actorId: string): Promise<ProjectRole> {
    await this.requireRoleChange(projectId, actorId, dto.permissions);
    if (!dto.name.trim()) throw new BadRequestException("Название роли не может быть пустым");
    const role: NewProjectRole = {
      id: randomUUID(), projectId, name: dto.name.trim(), color: dto.color.toUpperCase(),
      permissions: [...new Set(dto.permissions)],
    };
    try { await this.repository.createRole(role); }
    catch (error) { throwCatalogConflict(error, "Роль с таким названием уже существует"); }
    return (await this.repository.role(projectId, role.id))!;
  }

  async updateRole(projectId: string, roleId: string, dto: RoleDto, actorId: string): Promise<ProjectRole> {
    const existing = await this.requireRole(projectId, roleId);
    await this.requireRoleChange(projectId, actorId, dto.permissions, existing);
    if (!dto.name.trim()) throw new BadRequestException("Название роли не может быть пустым");
    const updated = { ...existing, name: dto.name.trim(), color: dto.color.toUpperCase(),
      permissions: [...new Set(dto.permissions)] };
    try { await this.repository.updateRole(updated); }
    catch (error) { throwCatalogConflict(error, "Роль с таким названием уже существует"); }
    return (await this.repository.role(projectId, roleId))!;
  }

  async deleteRole(projectId: string, roleId: string, actorId: string): Promise<void> {
    const role = await this.requireRole(projectId, roleId);
    await this.requireRoleChange(projectId, actorId, role.permissions, role);
    await this.repository.deleteRole(projectId, roleId);
  }

  async reorderRoles(projectId: string, roleIds: string[], actorId: string): Promise<ProjectRole[]> {
    const rank = await this.roleManagingRank(projectId, actorId, "project.roles.manage");
    const current = await this.repository.roles(projectId);
    const existingIds = current.map((role) => role.id);
    if (roleIds.length !== existingIds.length || new Set(roleIds).size !== existingIds.length ||
        roleIds.some((id) => !existingIds.includes(id))) {
      throw new BadRequestException("Передайте все роли проекта по одному разу");
    }
    const ownIds = rank === Infinity ? [] : await this.repository.memberRoleIds(projectId, actorId);
    const ownPermissions = rank === Infinity ? PERMISSION_KEYS : await this.repository.permissions(projectId, actorId);
    if (current.some((role, index) => (role.position >= rank || ownIds.includes(role.id) ||
      role.permissions.some((permission) => !ownPermissions.includes(permission))) && roleIds[index] !== role.id)) {
      throw new ForbiddenException("Нельзя перемещать свои роли, роли с недоступными правами и роли своего уровня или выше");
    }
    await this.repository.reorderRoles(projectId, existingIds, roleIds);
    return this.repository.roles(projectId);
  }

  async setMemberRoles(projectId: string, memberId: string, roleIds: string[], actorId: string): Promise<string[]> {
    const ownerId = await this.repository.ownerId(projectId);
    if (ownerId === undefined) throw new NotFoundException("Проект не найден");
    if (memberId === ownerId) throw new BadRequestException("Владелец имеет все права без ролей");
    if (!(await this.repository.memberExists(projectId, memberId))) throw new NotFoundException("Участник не найден");
    await this.requirePermission(projectId, actorId, "project.roles.assign");
    const roles = await this.repository.roles(projectId);
    const byId = new Map(roles.map((role) => [role.id, role]));
    const requested = [...new Set(roleIds)];
    if (requested.some((id) => !byId.has(id))) throw new BadRequestException("Роль не принадлежит этому проекту");
    const current = await this.repository.memberRoleIds(projectId, memberId);
    const ownRoleIds = ownerId === actorId ? [] : await this.repository.memberRoleIds(projectId, actorId);
    const rank = ownerId === actorId ? Infinity : Math.max(-1, ...ownRoleIds.map((id) => byId.get(id)?.position ?? -1));
    const currentSet = new Set(current);
    const requestedSet = new Set(requested);
    const changed = [...current.filter((id) => !requestedSet.has(id)), ...requested.filter((id) => !currentSet.has(id))];
    if (changed.some((id) => (byId.get(id)?.position ?? Infinity) >= rank)) {
      throw new ForbiddenException("Нельзя изменять роли своего уровня или выше");
    }
    await this.repository.setMemberRoles(projectId, memberId, requested);
    return requested;
  }

  async catalog(projectId: string): Promise<ProjectCatalog> {
    await this.ensureProject(projectId);
    return this.repository.catalog(projectId);
  }

  async updatePostRequirements(projectId: string, dto: PostRequirementsDto, actorId: string): Promise<PostRequirements> {
    await this.requirePermission(projectId, actorId, "project.catalog.manage");
    return this.repository.updatePostRequirements(projectId, dto);
  }

  async createCatalogItem(projectId: string, rawKind: string, dto: CatalogItemDto, actorId: string): Promise<CatalogItem> {
    const kind = parseKind(rawKind);
    await this.requirePermission(projectId, actorId, "project.catalog.manage");
    if (!dto.name.trim()) throw new BadRequestException("Название не может быть пустым");
    const key = randomUUID();
    try { await this.repository.createCatalogItem(projectId, kind, key, dto.name.trim(), dto.color.toUpperCase(), dto.isInitial === true); }
    catch (error) { throwCatalogConflict(error, "Такое название уже есть в проекте"); }
    return (await this.repository.catalogItem(projectId, kind, key))!;
  }

  async updateCatalogItem(projectId: string, rawKind: string, key: string, dto: CatalogItemDto, actorId: string): Promise<CatalogItem> {
    const kind = parseKind(rawKind);
    await this.requirePermission(projectId, actorId, "project.catalog.manage");
    await this.requireCatalogItem(projectId, kind, key);
    if (!dto.name.trim()) throw new BadRequestException("Название не может быть пустым");
    try { await this.repository.updateCatalogItem(projectId, kind, key, dto.name.trim(), dto.color.toUpperCase(), dto.isInitial === true); }
    catch (error) { throwCatalogConflict(error, "Такое название уже есть в проекте"); }
    return (await this.repository.catalogItem(projectId, kind, key))!;
  }

  async deleteCatalogItem(projectId: string, rawKind: string, key: string, actorId: string): Promise<void> {
    const kind = parseKind(rawKind);
    await this.requirePermission(projectId, actorId, "project.catalog.manage");
    await this.requireCatalogItem(projectId, kind, key);
    try { await this.repository.deleteCatalogItem(projectId, kind, key); }
    catch (error) { throwCatalogConflict(error, "Этот элемент используется публикациями и не может быть удалён"); }
  }

  async validatePostClassification(projectId: string, type: string | null, tags: string[]): Promise<string | null> {
    const catalog = await this.validatedClassificationCatalog(projectId, type, tags);
    return catalog.statuses.find((item) => item.isInitial)?.key ?? null;
  }

  async validateStatus(projectId: string, status: string): Promise<CatalogItem> {
    return this.requireCatalogItem(projectId, "statuses", status);
  }

  async validateTypeAndTags(projectId: string, type: string | null, tags: string[]): Promise<void> {
    await this.validatedClassificationCatalog(projectId, type, tags);
  }

  private async validatedClassificationCatalog(projectId: string, type: string | null, tags: string[]): Promise<ProjectCatalog> {
    const catalog = await this.catalog(projectId);
    const requirements = await this.repository.postRequirements(projectId);
    if (requirements.requirePostType && !type) throw new BadRequestException("Выберите тип обращения");
    if (requirements.requirePostTag && tags.length === 0) throw new BadRequestException("Выберите хотя бы один тег");
    if ((type !== null && !catalog.types.some((item) => item.key === type)) ||
      tags.some((tag) => !catalog.tags.some((item) => item.key === tag))) {
      throw new BadRequestException("Тип или тег не принадлежит проекту");
    }
    return catalog;
  }

  private async ensureProject(projectId: string): Promise<void> {
    if ((await this.repository.ownerId(projectId)) === undefined) throw new NotFoundException("Проект не найден");
  }

  private async requireRole(projectId: string, roleId: string): Promise<ProjectRole> {
    const role = await this.repository.role(projectId, roleId);
    if (!role) throw new NotFoundException("Роль не найдена");
    return role;
  }

  private async requireCatalogItem(projectId: string, kind: CatalogKind, key: string): Promise<CatalogItem> {
    const item = await this.repository.catalogItem(projectId, kind, key);
    if (!item) throw new NotFoundException("Элемент справочника не найден");
    return item;
  }

  private async roleManagingRank(projectId: string, actorId: string,
    permission: "project.roles.manage" | "project.roles.assign"): Promise<number> {
    await this.requirePermission(projectId, actorId, permission);
    if ((await this.repository.ownerId(projectId)) === actorId) return Infinity;
    return this.repository.managingRank(projectId, actorId, permission);
  }

  private async requireRoleChange(projectId: string, actorId: string,
    permissions: PermissionKey[], existing?: ProjectRole): Promise<void> {
    const rank = await this.roleManagingRank(projectId, actorId, "project.roles.manage");
    if (rank === Infinity) return;
    if (existing && existing.position >= rank) {
      throw new ForbiddenException("Нельзя управлять ролью своего уровня или выше");
    }
    if (existing && await this.repository.roleAssignedTo(projectId, existing.id, actorId)) {
      throw new ForbiddenException("Нельзя изменять собственную роль");
    }
    const ownPermissions = await this.repository.permissions(projectId, actorId);
    if (existing?.permissions.some((permission) => !ownPermissions.includes(permission))) {
      throw new ForbiddenException("Нельзя изменять роль с правами, которых у вас нет");
    }
    if (permissions.some((permission) => !ownPermissions.includes(permission))) {
      throw new ForbiddenException("Нельзя выдавать права, которых у вас нет");
    }
  }
}

function parseKind(kind: string): CatalogKind {
  if (kind === "types" || kind === "statuses" || kind === "tags") return kind;
  throw new BadRequestException("Неизвестный справочник");
}

function throwCatalogConflict(error: unknown, message: string): never {
  const code = typeof error === "object" && error !== null && "code" in error ? error.code : undefined;
  if (code === "23505" || code === "23503" || code === "23001") throw new ConflictException(message);
  throw error;
}
