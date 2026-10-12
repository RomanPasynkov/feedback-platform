import { ForbiddenException, Inject, Injectable, NotFoundException, UnauthorizedException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { NotificationsService } from "../notifications/notifications.service";
import { ProjectsService } from "../projects/projects.service";
import { ProjectManagementService } from "../projects/project-management.service";
import { CreatePostDto } from "./dto/create-post.dto";
import { UpdateContentDto } from "./dto/update-content.dto";
import { UpdateClassificationDto } from "./dto/update-classification.dto";
import { type PostRecord, type PostView, type VoteValue } from "./entities/post.entity";
import { POSTS_REPOSITORY, type NewPostRecord, type PostsRepository } from "./posts.repository";

@Injectable()
export class PostsService {
  constructor(
    @Inject(POSTS_REPOSITORY) private readonly repository: PostsRepository,
    private readonly projects: ProjectsService,
    private readonly notifications: NotificationsService,
    private readonly management: ProjectManagementService,
  ) {}

  async findAll(userId: string | null, projectId?: string, mine = false): Promise<PostView[]> {
    if (mine && !userId) throw new UnauthorizedException("Войдите, чтобы посмотреть свои публикации");
    const posts = await this.repository.findAll(mine ? undefined : projectId, mine ? userId! : undefined);
    return posts.map((post) => this.toView(post, userId));
  }

  async create(dto: CreatePostDto, userId: string): Promise<PostView> {
    const tags = [...new Set(dto.tags.map((tag) => tag.trim()).filter(Boolean))];
    const initialStatus = await this.management.validatePostClassification(dto.projectId, dto.type, tags);
    await this.projects.ensureMember(dto.projectId, userId);
    const post: NewPostRecord = {
      id: randomUUID(), projectId: dto.projectId, authorId: userId,
      title: dto.title.trim(), description: dto.description.trim(), type: dto.type,
      tags, status: initialStatus, votes: {}, createdAt: new Date().toISOString(),
    };
    return this.toView(await this.repository.create(post), userId);
  }

  async vote(id: string, userId: string, value: -1 | 0 | 1): Promise<PostView> {
    await this.getPost(id);
    return this.toView(await this.repository.setVote(id, userId, value), userId);
  }

  async updateStatus(id: string, status: string | null, userId: string): Promise<PostView> {
    const post = await this.getPost(id);
    await this.management.requirePermission(post.projectId, userId, "project.posts.status.manage");
    const statusItem = status === null ? null : await this.management.validateStatus(post.projectId, status);
    const updated = await this.repository.setStatus(id, status);
    if (post.status !== status) {
      await this.notifications.notifyStatus(post.authorId, userId, post.projectId, post.title, statusItem?.name ?? "Без статуса");
    }
    return this.toView(updated, userId);
  }

  async updateContent(id: string, dto: UpdateContentDto, userId: string): Promise<PostView> {
    const post = await this.getPost(id);
    if (post.authorId !== userId) throw new ForbiddenException("Текст публикации может менять только автор");
    return this.toView(await this.repository.setContent(id, dto.title.trim(), dto.description.trim()), userId);
  }

  async updateClassification(id: string, dto: UpdateClassificationDto, userId: string): Promise<PostView> {
    const post = await this.getPost(id);
    await this.management.requirePermission(post.projectId, userId, "project.posts.classification.manage");
    const tags = [...new Set(dto.tags)];
    await this.management.validateTypeAndTags(post.projectId, dto.type, tags);
    return this.toView(await this.repository.setClassification(id, dto.type, tags), userId);
  }

  async delete(id: string, userId: string): Promise<void> {
    const post = await this.getPost(id);
    if (post.authorId !== userId) {
      await this.management.requirePermission(post.projectId, userId, "project.posts.delete");
    }
    await this.repository.delete(id);
  }

  private async getPost(id: string): Promise<PostRecord> {
    const post = await this.repository.findById(id);
    if (!post) throw new NotFoundException("Публикация не найдена");
    return post;
  }

  private toView(post: PostRecord, userId: string | null): PostView {
    return {
      id: post.id, projectId: post.projectId, authorId: post.authorId, authorName: post.authorName,
      title: post.title, description: post.description, type: post.type, tags: post.tags,
      status: post.status,
      score: Object.values(post.votes).reduce<number>((sum, vote) => sum + vote, 0),
      currentUserVote: userId ? ((post.votes[userId] as VoteValue | undefined) ?? 0) : 0,
      createdAt: post.createdAt,
    };
  }
}
