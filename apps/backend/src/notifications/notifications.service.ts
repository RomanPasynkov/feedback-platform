import { Injectable, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { Database } from "../database/database.module";

export interface NotificationView {
  id: string;
  text: string;
  projectId: string | null;
  readAt: string | null;
  createdAt: string;
}

interface NotificationRow {
  id: string;
  text: string;
  project_id: string | null;
  read_at: Date | null;
  created_at: Date;
}

@Injectable()
export class NotificationsService {
  constructor(private readonly database: Database) {}

  async list(userId: string): Promise<NotificationView[]> {
    const result = await this.database.query<NotificationRow>(
      "SELECT id, text, project_id, read_at, created_at FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 100",
      [userId],
    );
    return result.rows.map(toView);
  }

  async markRead(id: string, userId: string): Promise<NotificationView> {
    const result = await this.database.query<NotificationRow>(
      "UPDATE notifications SET read_at = COALESCE(read_at, now()) WHERE id = $1 AND user_id = $2 RETURNING id, text, project_id, read_at, created_at",
      [id, userId],
    );
    if (!result.rows[0]) throw new NotFoundException("Уведомление не найдено");
    return toView(result.rows[0]);
  }

  async notifyStatus(authorId: string | null, actorId: string, projectId: string, title: string, statusLabel: string): Promise<void> {
    if (!authorId || authorId === actorId) return;
    await this.database.query(
      "INSERT INTO notifications(id, user_id, text, project_id) VALUES ($1, $2, $3, $4)",
      [randomUUID(), authorId, `Статус публикации «${title}» изменён: ${statusLabel}`, projectId],
    );
  }
}

function toView(row: NotificationRow): NotificationView {
  return {
    id: row.id,
    text: row.text,
    projectId: row.project_id,
    readAt: row.read_at?.toISOString() ?? null,
    createdAt: row.created_at.toISOString(),
  };
}
