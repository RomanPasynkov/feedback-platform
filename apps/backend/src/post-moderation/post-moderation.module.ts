import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { ProjectsModule } from "../projects/projects.module";
import { PostModerationController } from "./post-moderation.controller";
import { PostModerationService } from "./post-moderation.service";

@Module({
  imports: [AuthModule, ProjectsModule],
  controllers: [PostModerationController],
  providers: [PostModerationService],
  exports: [PostModerationService],
})
export class PostModerationModule {}
