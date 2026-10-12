import { Module } from "@nestjs/common";

import { AuthModule } from "./auth/auth.module";
import { DatabaseModule } from "./database/database.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { PostsModule } from "./posts/posts.module";
import { ProjectsModule } from "./projects/projects.module";

@Module({
  imports: [DatabaseModule, AuthModule, ProjectsModule, NotificationsModule, PostsModule],
})
export class AppModule {}
