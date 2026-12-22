import type { PostRecord } from "../../src/posts/entities/post.entity";
import type { NewPostRecord, PostsRepository } from "../../src/posts/posts.repository";

export class InMemoryPostsRepository implements PostsRepository {
  private readonly posts: PostRecord[] = [];

  async findAll(projectId?: string, authorId?: string): Promise<PostRecord[]> {
    return this.posts.filter((post) => (!projectId || post.projectId === projectId) && (!authorId || post.authorId === authorId)).map((post) => structuredClone(post));
  }

  async findById(id: string): Promise<PostRecord | undefined> {
    const post = this.posts.find((candidate) => candidate.id === id);
    return post ? structuredClone(post) : undefined;
  }

  async create(post: NewPostRecord): Promise<PostRecord> {
    const created = { ...structuredClone(post), authorName: null, authorAvatarId: null };
    this.posts.unshift(created);
    return structuredClone(created);
  }

  async setVote(id: string, userId: string, value: -1 | 0 | 1): Promise<PostRecord> {
    const post = this.posts.find((candidate) => candidate.id === id)!;
    if (value === 0) delete post.votes[userId]; else post.votes[userId] = value;
    return structuredClone(post);
  }

  async setStatus(id: string, status: string | null): Promise<PostRecord> {
    const post = this.posts.find((candidate) => candidate.id === id)!;
    post.status = status;
    return structuredClone(post);
  }

  async setContent(id: string, title: string, description: string): Promise<PostRecord> {
    const post = this.posts.find((candidate) => candidate.id === id)!;
    post.title = title; post.description = description;
    return structuredClone(post);
  }

  async setClassification(id: string, type: string | null, tags: string[]): Promise<PostRecord> {
    const post = this.posts.find((candidate) => candidate.id === id)!;
    post.type = type; post.tags = [...tags];
    return structuredClone(post);
  }

  async delete(id: string): Promise<void> {
    const index = this.posts.findIndex((candidate) => candidate.id === id);
    if (index >= 0) this.posts.splice(index, 1);
  }
}
