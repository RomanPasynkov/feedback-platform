import { ConflictException, HttpException, Injectable, UnprocessableEntityException } from "@nestjs/common";
import { Database, type DbQuery } from "../database/database.module";
import type { PostModerationDto, WordRuleDto } from "./post-moderation.dto";
import { duplicateTextKey, normalizeWordRules, wordViolation } from "./word-rules";

interface SettingsRow {
  words_enabled: boolean;
  word_rules: WordRuleDto[];
  rate_enabled: boolean;
  rate_max_posts: number;
  rate_window_minutes: number;
  duplicates_enabled: boolean;
  duplicate_window_hours: number;
}

interface PendingPost {
  projectId: string;
  authorId: string;
  title: string;
  description: string;
  editedPostId?: string;
}

const DEFAULT_SETTINGS: PostModerationDto = {
  words: { enabled: false, rules: [] },
  rate: { enabled: false, maxPosts: 3, windowMinutes: 10 },
  duplicates: { enabled: false, windowHours: 24 },
};

const MINUTE = 60_000;

@Injectable()
export class PostModerationService {
  constructor(private readonly database: Database) {}

  async get(projectId: string, query: DbQuery = this.database.query.bind(this.database)): Promise<PostModerationDto> {
    const { rows } = await query<SettingsRow>(`
      SELECT words_enabled, word_rules, rate_enabled, rate_max_posts, rate_window_minutes,
        duplicates_enabled, duplicate_window_hours
      FROM project_post_moderation_settings WHERE project_id = $1`, [projectId]);
    return rows[0] ? toSettings(rows[0]) : structuredClone(DEFAULT_SETTINGS);
  }

  async save(projectId: string, settings: PostModerationDto): Promise<PostModerationDto> {
    const rules = normalizeWordRules(settings.words.rules);
    const { words, rate, duplicates } = settings;
    const { rows } = await this.database.query<SettingsRow>(`
      INSERT INTO project_post_moderation_settings (project_id, words_enabled, word_rules, rate_enabled,
        rate_max_posts, rate_window_minutes, duplicates_enabled, duplicate_window_hours)
      VALUES ($1, $2, $3::jsonb, $4, $5, $6, $7, $8)
      ON CONFLICT (project_id) DO UPDATE SET
        words_enabled = EXCLUDED.words_enabled, word_rules = EXCLUDED.word_rules,
        rate_enabled = EXCLUDED.rate_enabled, rate_max_posts = EXCLUDED.rate_max_posts,
        rate_window_minutes = EXCLUDED.rate_window_minutes, duplicates_enabled = EXCLUDED.duplicates_enabled,
        duplicate_window_hours = EXCLUDED.duplicate_window_hours
      RETURNING *`, [projectId, words.enabled, JSON.stringify(rules), rate.enabled, rate.maxPosts, rate.windowMinutes,
      duplicates.enabled, duplicates.windowHours]);
    return toSettings(rows[0]);
  }

  async check(query: DbQuery, post: PendingPost): Promise<void> {
    // Keep the history check and the write in the same transaction, including across backend processes.
    await query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))",
      [`feedback:posts:${post.projectId}:${post.authorId}`]);
    const settings = await this.get(post.projectId, query);
    const message = wordViolation(settings.words, post);
    if (message) throw new UnprocessableEntityException({ code: "POST_WORD_RULE", message });

    const now = Date.now();
    if (!post.editedPostId && settings.rate.enabled) {
      await this.checkRate(query, post, settings.rate, now);
    }
    if (settings.duplicates.enabled) await this.checkDuplicate(query, post, settings.duplicates.windowHours, now);
  }

  private async checkRate(query: DbQuery, post: PendingPost, rate: PostModerationDto["rate"], now: number): Promise<void> {
    const windowMs = rate.windowMinutes * MINUTE;
    const { rows } = await query<{ created_at: Date }>(`
      SELECT created_at FROM posts
      WHERE project_id = $1 AND author_id = $2 AND created_at > $3
      ORDER BY created_at DESC OFFSET $4 LIMIT 1`,
      [post.projectId, post.authorId, new Date(now - windowMs).toISOString(), rate.maxPosts - 1]);
    if (!rows[0]) return;

    const remaining = rows[0].created_at.getTime() + windowMs - now;
    const retryAfterSeconds = Math.max(1, Math.ceil(remaining / 1000));
    throw new HttpException({
      code: "POST_RATE_LIMIT",
      message: `Достигнут лимит публикаций в этом проекте. Попробуйте через ${Math.ceil(retryAfterSeconds / 60)} мин.`,
      retryAfterSeconds,
    }, 429);
  }

  private async checkDuplicate(query: DbQuery, post: PendingPost, hours: number, now: number): Promise<void> {
    const { rows } = await query<{ title: string; description: string }>(`
      SELECT title, description FROM posts
      WHERE project_id = $1 AND author_id = $2 AND created_at > $3
        AND ($4::uuid IS NULL OR id <> $4)`,
      [post.projectId, post.authorId, new Date(now - hours * 60 * MINUTE).toISOString(), post.editedPostId ?? null]);
    const title = duplicateTextKey(post.title);
    const description = duplicateTextKey(post.description);
    if (rows.some((row) => duplicateTextKey(row.title) === title && duplicateTextKey(row.description) === description)) {
      throw new ConflictException({
        code: "POST_DUPLICATE",
        message: "Вы уже отправляли такой пост в этот проект. Измените текст или продолжите обсуждение в первом посте.",
      });
    }
  }
}

function toSettings(row: SettingsRow): PostModerationDto {
  return {
    words: { enabled: row.words_enabled, rules: row.word_rules },
    rate: { enabled: row.rate_enabled, maxPosts: row.rate_max_posts, windowMinutes: row.rate_window_minutes },
    duplicates: { enabled: row.duplicates_enabled, windowHours: row.duplicate_window_hours },
  };
}
