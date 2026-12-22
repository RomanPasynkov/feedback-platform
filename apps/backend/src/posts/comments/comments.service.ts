import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { ProjectManagementService } from "../../projects/project-management.service";
import { CommentsRepository, type CommentView } from "./comments.repository";

@Injectable()
export class CommentsService {
  constructor(private readonly repository: CommentsRepository, private readonly management: ProjectManagementService) {}

  async list(postId: string, userId: string | null, limit?: number): Promise<CommentView[]> {
    if (!(await this.repository.postExists(postId))) throw new NotFoundException("Публикация не найдена");
    return this.repository.list(postId, userId, limit);
  }

  async create(postId: string, userId: string, body: string): Promise<CommentView> {
    const comment = await this.repository.create(postId, randomUUID(), userId, body);
    if (!comment) throw new NotFoundException("Публикация не найдена");
    return comment;
  }

  async update(postId: string, id: string, userId: string, body: string): Promise<CommentView> {
    const target = await this.getTarget(postId, id);
    if (target.author_id !== userId) throw new ForbiddenException("Комментарий может редактировать только автор");
    return this.requireComment(await this.repository.update(postId, id, userId, body));
  }

  async vote(postId: string, id: string, userId: string, value: -1 | 0 | 1): Promise<CommentView> {
    return this.requireComment(await this.repository.vote(postId, id, userId, value));
  }

  async delete(postId: string, id: string, userId: string): Promise<void> {
    const target = await this.getTarget(postId, id);
    if (target.author_id !== userId) {
      await this.management.requirePermission(target.project_id, userId, "project.comments.delete");
    }
    if (!(await this.repository.delete(postId, id))) throw new NotFoundException("Комментарий не найден");
  }

  private async getTarget(postId: string, id: string) {
    const target = await this.repository.findTarget(postId, id);
    if (!target) throw new NotFoundException("Комментарий не найден");
    return target;
  }

  private requireComment(comment: CommentView | undefined): CommentView {
    if (!comment) throw new NotFoundException("Комментарий не найден");
    return comment;
  }
}
