import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { ProjectsModule } from "../projects/projects.module";
import { AvatarsController } from "./avatars.controller";
import { AvatarsRepository } from "./avatars.repository";

@Module({
  imports: [AuthModule, ProjectsModule],
  controllers: [AvatarsController],
  providers: [AvatarsRepository],
})
export class AvatarsModule {}
