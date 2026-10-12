import { Module } from "@nestjs/common";

import { AuthModule } from "../auth/auth.module";
import { NotificationsModule } from "../notifications/notifications.module";
import { ProjectsModule } from "../projects/projects.module";
import { PostsController } from "./posts.controller";
import {
  PostgresPostsRepository,
  POSTS_REPOSITORY,
} from "./posts.repository";
import { PostsService } from "./posts.service";

@Module({
  imports: [AuthModule, ProjectsModule, NotificationsModule],
  controllers: [PostsController],
  providers: [
    PostsService,
    {
      provide: POSTS_REPOSITORY,
      useClass: PostgresPostsRepository,
    },
  ],
})
export class PostsModule {}
