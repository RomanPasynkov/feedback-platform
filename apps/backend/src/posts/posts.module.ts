import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/auth.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { PostModerationModule } from "../post-moderation/post-moderation.module";
import { ProjectsModule } from "../projects/projects.module";
import { PostsController } from "./posts.controller";
import {
  PostgresPostsRepository,
  POSTS_REPOSITORY,
} from "./posts.repository";
import { PostsService } from "./posts.service";
import { CommentsController } from "./comments/comments.controller";
import { CommentsRepository } from "./comments/comments.repository";
import { CommentsService } from "./comments/comments.service";

@Module({
  imports: [AuthModule, ProjectsModule, NotificationsModule, PostModerationModule],
  controllers: [PostsController, CommentsController],
  providers: [
    PostsService,
    CommentsRepository,
    CommentsService,
    {
      provide: POSTS_REPOSITORY,
      useClass: PostgresPostsRepository,
    },
  ],
})
export class PostsModule {}
