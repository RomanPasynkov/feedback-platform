import { Injectable } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { Database } from "../database/database.module";

export enum AvatarKind {
  User = "users",
  Project = "projects",
}

const owners = {
  [AvatarKind.User]: { table: "user_avatars", column: "user_id" },
  [AvatarKind.Project]: { table: "project_avatars", column: "project_id" },
};

@Injectable()
export class AvatarsRepository {
  constructor(private readonly database: Database) {}

  async find(kind: AvatarKind, id: string): Promise<Buffer | undefined> {
    const { table } = owners[kind];
    const result = await this.database.query<{ image: Uint8Array }>(`SELECT image FROM ${table} WHERE id = $1`, [id]);
    const image = result.rows[0]?.image;
    return image && Buffer.from(image);
  }

  async save(kind: AvatarKind, ownerId: string, image: Buffer): Promise<string> {
    const { table, column } = owners[kind];
    const id = randomUUID();
    await this.database.query(`
      INSERT INTO ${table} (${column}, id, image) VALUES ($1, $2, $3)
      ON CONFLICT (${column}) DO UPDATE SET id = EXCLUDED.id, image = EXCLUDED.image`,
      [ownerId, id, image]);
    return id;
  }

  async delete(kind: AvatarKind, ownerId: string): Promise<void> {
    const { table, column } = owners[kind];
    await this.database.query(`DELETE FROM ${table} WHERE ${column} = $1`, [ownerId]);
  }
}
