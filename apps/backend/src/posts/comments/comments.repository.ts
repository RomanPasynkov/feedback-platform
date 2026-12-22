import { Injectable } from "@nestjs/common";
import { Database, type DbQuery } from "../../database/database.module";

export interface CommentView {
  id: string;
  postId: string;
  authorId: string | null;
  authorName: string | null;
  authorAvatarId: string | null;
  body: string;
  createdAt: string;
  editedAt: string | null;
  score: number;
  currentUserVote: -1 | 0 | 1;
}

interface CommentRow {
  id: string;
  post_id: string;
  author_id: string | null;
  author_name: string | null;
  author_avatar_id: string | null;
  body: string;
  created_at: Date;
  edited_at: Date | null;
  score: number;
  current_user_vote: -1 | 0 | 1;
}

const selectComments = `
  SELECT c.*, u.display_name AS author_name, a.id AS author_avatar_id, votes.score, votes.current_user_vote
  FROM comments c
  LEFT JOIN users u ON u.id = c.author_id
  LEFT JOIN user_avatars a ON a.user_id = u.id
  CROSS JOIN LATERAL (
    SELECT COALESCE(sum(value), 0)::int AS score,
           COALESCE(max(value) FILTER (WHERE user_id = $2::uuid), 0)::int AS current_user_vote
    FROM comment_votes WHERE comment_id = c.id
  ) votes
  WHERE c.post_id = $1`;

function toView(row: CommentRow): CommentView {
  return {
    id: row.id, postId: row.post_id, authorId: row.author_id, authorName: row.author_name, authorAvatarId: row.author_avatar_id,
    body: row.body, createdAt: row.created_at.toISOString(), editedAt: row.edited_at?.toISOString() ?? null,
    score: row.score, currentUserVote: row.current_user_vote,
  };
}

@Injectable()
export class CommentsRepository {
  constructor(private readonly database: Database) {}

  async postExists(postId: string): Promise<boolean> {
    return (await this.database.query("SELECT 1 FROM posts WHERE id = $1", [postId])).rows.length > 0;
  }

  async list(postId: string, userId: string | null, limit?: number): Promise<CommentView[]> {
    const result = await this.database.query<CommentRow>(
      `${selectComments} ORDER BY c.created_at, c.id LIMIT $3::int`, [postId, userId, limit ?? null],
    );
    return result.rows.map(toView);
  }

  async findTarget(postId: string, id: string): Promise<{ project_id: string; author_id: string | null } | undefined> {
    const result = await this.database.query<{ project_id: string; author_id: string | null }>(
      "SELECT p.project_id, c.author_id FROM comments c JOIN posts p ON p.id=c.post_id WHERE c.post_id=$1 AND c.id=$2",
      [postId, id],
    );
    return result.rows[0];
  }

  async create(postId: string, id: string, authorId: string, body: string): Promise<CommentView | undefined> {
    return this.database.transaction(async (query) => {
      if (!(await query("SELECT id FROM posts WHERE id=$1 FOR KEY SHARE", [postId])).rows.length) return;
      await query("INSERT INTO comments(id, post_id, author_id, body) VALUES($1,$2,$3,$4)", [id, postId, authorId, body]);
      return this.findOne(query, postId, id, authorId);
    });
  }

  async update(postId: string, id: string, authorId: string, body: string): Promise<CommentView | undefined> {
    return this.database.transaction(async (query) => {
      const updated = await query(
        "UPDATE comments SET body=$4, edited_at=now() WHERE post_id=$1 AND id=$2 AND author_id=$3",
        [postId, id, authorId, body],
      );
      if (updated.rowCount) return this.findOne(query, postId, id, authorId);
    });
  }

  async vote(postId: string, id: string, userId: string, value: -1 | 0 | 1): Promise<CommentView | undefined> {
    return this.database.transaction(async (query) => {
      if (!(await query("SELECT id FROM comments WHERE post_id=$1 AND id=$2 FOR KEY SHARE", [postId, id])).rows.length) return;
      if (value === 0) {
        await query("DELETE FROM comment_votes WHERE comment_id=$1 AND user_id=$2", [id, userId]);
      } else {
        await query(`
          INSERT INTO comment_votes(comment_id, user_id, value) VALUES($1,$2,$3)
          ON CONFLICT (comment_id,user_id) DO UPDATE SET value=EXCLUDED.value`, [id, userId, value]);
      }
      return this.findOne(query, postId, id, userId);
    });
  }

  async delete(postId: string, id: string): Promise<boolean> {
    return (await this.database.query("DELETE FROM comments WHERE post_id=$1 AND id=$2", [postId, id])).rowCount > 0;
  }

  private async findOne(query: DbQuery, postId: string, id: string, userId: string): Promise<CommentView | undefined> {
    const result = await query<CommentRow>(`${selectComments} AND c.id = $3`, [postId, userId, id]);
    return result.rows[0] ? toView(result.rows[0]) : undefined;
  }
}
