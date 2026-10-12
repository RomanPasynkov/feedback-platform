import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { ProjectsController } from "./projects.controller";
import { ProjectsRepository } from "./projects.repository";
import { ProjectsService } from "./projects.service";
import { ProjectManagementController } from "./project-management.controller";
import { ProjectManagementRepository } from "./project-management.repository";
import { ProjectManagementService } from "./project-management.service";

@Module({
  imports: [AuthModule],
  controllers: [ProjectsController, ProjectManagementController],
  providers: [ProjectsRepository, ProjectsService, ProjectManagementRepository, ProjectManagementService],
  exports: [ProjectsService, ProjectManagementService],
})
export class ProjectsModule {}
