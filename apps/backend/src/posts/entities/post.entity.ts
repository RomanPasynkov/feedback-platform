import { ApiProperty } from "@nestjs/swagger";

export type VoteValue = -1 | 1;

export interface PostRecord {
  id: string;
  projectId: string;
  authorId: string | null;
  authorName: string | null;
  authorAvatarId: string | null;
  title: string;
  description: string;
  type: string | null;
  tags: string[];
  status: string | null;
  votes: Record<string, VoteValue>;
  createdAt: string;
}

export class PostView {
  @ApiProperty({ format: "uuid" })
  id!: string;

  @ApiProperty()
  projectId!: string;

  @ApiProperty({ nullable: true })
  authorId!: string | null;

  @ApiProperty({ nullable: true })
  authorName!: string | null;

  @ApiProperty({ format: "uuid", nullable: true })
  authorAvatarId!: string | null;

  @ApiProperty()
  title!: string;

  @ApiProperty()
  description!: string;

  @ApiProperty({ nullable: true })
  type!: string | null;

  @ApiProperty({ type: [String] })
  tags!: string[];

  @ApiProperty({ nullable: true })
  status!: string | null;

  @ApiProperty()
  score!: number;

  @ApiProperty({ enum: [-1, 0, 1] })
  currentUserVote!: VoteValue | 0;

  @ApiProperty({ format: "date-time" })
  createdAt!: string;
}
