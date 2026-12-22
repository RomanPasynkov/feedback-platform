import { describe, expect, it } from "vitest";
import { ForbiddenException } from "@nestjs/common";

import { CreatePostDto } from "./dto/create-post.dto";
import { InMemoryPostsRepository } from "../../test/fixtures/in-memory-posts.repository";
import { PostsService } from "./posts.service";
import { ProjectsService } from "../projects/projects.service";
import { ProjectManagementService } from "../projects/project-management.service";
import { NotificationsService } from "../notifications/notifications.service";
import type { PostModerationService } from "../post-moderation/post-moderation.service";
import { PERMISSION_KEYS, type PermissionKey } from "../projects/dto/management.dto";

function createService(initialStatus: string | null = "new", granted: readonly PermissionKey[] = PERMISSION_KEYS): PostsService {
  return new PostsService(
    new InMemoryPostsRepository(),
    { ensureMember: async () => {}, requireOwner: async () => {} } as unknown as ProjectsService,
    { notifyStatus: async () => {} } as unknown as NotificationsService,
    {
      validatePostClassification: async () => initialStatus,
      requirePermission: async (_projectId: string, _userId: string, permission: PermissionKey) => {
        if (!granted.includes(permission)) throw new ForbiddenException("Недостаточно прав в проекте");
      },
      validateStatus: async (_projectId: string, status: string) => ({ name: status }),
      validateTypeAndTags: async () => {},
    } as unknown as ProjectManagementService,
    { check: async () => {} } as unknown as PostModerationService,
  );
}

describe("PostsService", () => {
  it("создаёт публикацию с начальным статусом new", async () => {
    const service = createService();
    const dto: CreatePostDto = {
      projectId: "00000000-0000-4000-8000-000000000001",
      title: "Новая идея",
      description: "Достаточно подробное описание новой идеи.",
      type: "idea",
      tags: ["ui", "ui"],
    };

    const post = await service.create(dto, "student");

    expect(post.status).toBe("new");
    expect(post.tags).toEqual(["ui"]);
    expect(post.score).toBe(0);
  });

  it("создаёт публикацию без типа и статуса, когда справочники пусты", async () => {
    const service = createService(null);
    const post = await service.create({
      projectId: "00000000-0000-4000-8000-000000000001",
      title: "Новая идея",
      description: "Достаточно подробное описание новой идеи.",
      type: null,
      tags: [],
    }, "student");

    expect(post.type).toBeNull();
    expect(post.status).toBeNull();
  });

  it("позволяет убрать назначенный статус", async () => {
    const service = createService();
    const post = await service.create({
      projectId: "00000000-0000-4000-8000-000000000001",
      title: "Новая идея",
      description: "Достаточно подробное описание новой идеи.",
      type: "idea",
      tags: [],
    }, "student");

    const updated = await service.updateStatus(post.id, null, "moderator");

    expect(updated.status).toBeNull();
  });

  it("позволяет поставить и отменить голос", async () => {
    const service = createService();
    const post = await service.create({
      projectId: "00000000-0000-4000-8000-000000000001",
      title: "Новая идея", description: "Достаточно подробное описание новой идеи.",
      type: "idea", tags: [],
    }, "student");

    const voted = await service.vote(post.id, "student", 1);
    const cancelled = await service.vote(post.id, "student", 0);

    expect(voted.currentUserVote).toBe(1);
    expect(cancelled.currentUserVote).toBe(0);
    expect(cancelled.score).toBe(post.score);
  });

  it("разделяет изменение статуса, классификацию и удаление чужого поста", async () => {
    const service = createService(null, ["project.posts.status.manage"]);
    const post = await service.create({
      projectId: "00000000-0000-4000-8000-000000000001",
      title: "Новая идея", description: "Достаточно подробное описание новой идеи.", type: null, tags: [],
    }, "author");

    expect((await service.updateStatus(post.id, "in_progress", "moderator")).status).toBe("in_progress");
    await expect(service.updateClassification(post.id, { type: null, tags: [] }, "moderator"))
      .rejects.toThrow("Недостаточно прав");
    await expect(service.delete(post.id, "moderator")).rejects.toThrow("Недостаточно прав");
    await service.delete(post.id, "author");
  });

  it("разрешает классификацию и удаление только по соответствующим правам", async () => {
    const input = {
      projectId: "00000000-0000-4000-8000-000000000001",
      title: "Новая идея", description: "Достаточно подробное описание новой идеи.", type: null, tags: [],
    };
    const classifier = createService(null, ["project.posts.classification.manage"]);
    const classifiedPost = await classifier.create(input, "author");
    expect((await classifier.updateClassification(classifiedPost.id, { type: "idea", tags: ["ui"] }, "moderator")).tags).toEqual(["ui"]);
    await expect(classifier.updateStatus(classifiedPost.id, null, "moderator")).rejects.toThrow("Недостаточно прав");
    await expect(classifier.delete(classifiedPost.id, "moderator")).rejects.toThrow("Недостаточно прав");

    const deleter = createService(null, ["project.posts.delete"]);
    const deletablePost = await deleter.create(input, "author");
    await expect(deleter.delete(deletablePost.id, "moderator")).resolves.toBeUndefined();
  });
});
