import { Injectable, NotFoundException } from "@nestjs/common";
import { Database, type DbQuery } from "../database/database.module";
import { type PostRecord } from "./entities/post.entity";

export const POSTS_REPOSITORY = Symbol("POSTS_REPOSITORY");
export type NewPostRecord = Omit<PostRecord, "authorName" | "authorAvatarId">;
type BeforePostWrite = (query: DbQuery) => Promise<void>;

export interface PostsRepository {
  findAll(projectId?: string, authorId?: string): Promise<PostRecord[]>;
  findById(id: string): Promise<PostRecord | undefined>;
  create(post: NewPostRecord, beforeWrite?: BeforePostWrite): Promise<PostRecord>;
  setVote(id: string, userId: string, value: -1 | 0 | 1): Promise<PostRecord>;
  setStatus(id: string, status: string | null): Promise<PostRecord>;
  setContent(id: string, title: string, description: string, beforeWrite?: BeforePostWrite): Promise<PostRecord>;
  setClassification(id: string, type: string | null, tags: string[]): Promise<PostRecord>;
  delete(id: string): Promise<void>;
}

interface PostRow {
  id: string;
  project_id: string;
  author_id: string | null;
  author_name: string | null;
  author_avatar_id: string | null;
  title: string;
  description: string;
  type: string | null;
  tags: string[];
  status: string | null;
  created_at: Date;
  vote_user_id: string | null;
  vote_value: -1 | 1 | null;
}

@Injectable()
export class PostgresPostsRepository implements PostsRepository {
  constructor(private readonly database: Database) {}

  async findAll(projectId?: string, authorId?: string): Promise<PostRecord[]> {
    const result = await this.database.query<PostRow>(`
      SELECT p.*, u.display_name AS author_name, a.id AS author_avatar_id, COALESCE((SELECT array_agg(pt.tag_key ORDER BY pt.tag_key)
        FROM post_tags pt WHERE pt.post_id = p.id), '{}') AS tags,
        v.user_id AS vote_user_id, v.value AS vote_value
      FROM posts p LEFT JOIN users u ON u.id = p.author_id
        LEFT JOIN user_avatars a ON a.user_id = u.id
        LEFT JOIN post_votes v ON v.post_id = p.id
      WHERE ($1::uuid IS NULL OR p.project_id = $1) AND ($2::uuid IS NULL OR p.author_id = $2)
      ORDER BY p.created_at DESC`, [projectId ?? null, authorId ?? null]);
    return collectPosts(result.rows);
  }

  async findById(id: string, query: DbQuery = this.database.query.bind(this.database)): Promise<PostRecord | undefined> {
    const result = await query<PostRow>(`
      SELECT p.*, u.display_name AS author_name, a.id AS author_avatar_id, COALESCE((SELECT array_agg(pt.tag_key ORDER BY pt.tag_key)
        FROM post_tags pt WHERE pt.post_id = p.id), '{}') AS tags,
        v.user_id AS vote_user_id, v.value AS vote_value
      FROM posts p LEFT JOIN users u ON u.id = p.author_id
        LEFT JOIN user_avatars a ON a.user_id = u.id
        LEFT JOIN post_votes v ON v.post_id = p.id WHERE p.id = $1`, [id]);
    return collectPosts(result.rows)[0];
  }

  async create(post: NewPostRecord, beforeWrite?: BeforePostWrite): Promise<PostRecord> {
    return this.database.transaction(async (query) => {
      await beforeWrite?.(query);
      await query(
        "INSERT INTO posts(id, project_id, author_id, title, description, type, status, created_at) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)",
        [post.id, post.projectId, post.authorId, post.title, post.description, post.type, post.status, post.createdAt],
      );
      for (const tag of post.tags) {
        await query("INSERT INTO post_tags(post_id, project_id, tag_key) VALUES ($1,$2,$3)", [post.id, post.projectId, tag]);
      }
      return (await this.findById(post.id, query))!;
    });
  }

  async setVote(id: string, userId: string, value: -1 | 0 | 1): Promise<PostRecord> {
    if (value === 0) {
      await this.database.query("DELETE FROM post_votes WHERE post_id = $1 AND user_id = $2", [id, userId]);
    } else {
      await this.database.query(
        "INSERT INTO post_votes(post_id, user_id, value) VALUES ($1,$2,$3) ON CONFLICT (post_id,user_id) DO UPDATE SET value = EXCLUDED.value",
        [id, userId, value],
      );
    }
    return (await this.findById(id))!;
  }

  async setStatus(id: string, status: string | null): Promise<PostRecord> {
    await this.database.query("UPDATE posts SET status = $2 WHERE id = $1", [id, status]);
    return (await this.findById(id))!;
  }

  async setContent(id: string, title: string, description: string, beforeWrite?: BeforePostWrite): Promise<PostRecord> {
    return this.database.transaction(async (query) => {
      await beforeWrite?.(query);
      const { rowCount } = await query("UPDATE posts SET title=$2, description=$3 WHERE id=$1", [id, title, description]);
      if (!rowCount) throw new NotFoundException("Публикация не найдена");
      return (await this.findById(id, query))!;
    });
  }

  async setClassification(id: string, type: string | null, tags: string[]): Promise<PostRecord> {
    const post = (await this.findById(id))!;
    await this.database.transaction(async (query) => {
      await query("UPDATE posts SET type=$2 WHERE id=$1", [id, type]);
      await query("DELETE FROM post_tags WHERE post_id=$1", [id]);
      for (const tag of tags) {
        await query("INSERT INTO post_tags(post_id, project_id, tag_key) VALUES ($1,$2,$3)", [id, post.projectId, tag]);
      }
    });
    return (await this.findById(id))!;
  }

  async delete(id: string): Promise<void> {
    await this.database.query("DELETE FROM posts WHERE id=$1", [id]);
  }
}

function collectPosts(rows: PostRow[]): PostRecord[] {
  const posts = new Map<string, PostRecord>();
  for (const row of rows) {
    let post = posts.get(row.id);
    if (!post) {
      post = {
        id: row.id, projectId: row.project_id, authorId: row.author_id, authorName: row.author_name, authorAvatarId: row.author_avatar_id,
        title: row.title, description: row.description, type: row.type,
        tags: row.tags, status: row.status, votes: {}, createdAt: row.created_at.toISOString(),
      };
      posts.set(row.id, post);
    }
    if (row.vote_user_id && row.vote_value) post.votes[row.vote_user_id] = row.vote_value;
  }
  return [...posts.values()];
}
