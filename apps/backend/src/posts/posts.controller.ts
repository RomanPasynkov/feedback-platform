import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
} from "@nestjs/common";
import type { FastifyRequest } from "fastify";
import {
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from "@nestjs/swagger";

import { CreatePostDto } from "./dto/create-post.dto";
import { AuthService } from "../auth/auth.service";
import { FindPostsQueryDto } from "./dto/find-posts-query.dto";
import { UpdateStatusDto } from "./dto/update-status.dto";
import { UpdateContentDto } from "./dto/update-content.dto";
import { UpdateClassificationDto } from "./dto/update-classification.dto";
import { VotePostDto } from "./dto/vote-post.dto";
import { PostView } from "./entities/post.entity";
import { PostsService } from "./posts.service";

@ApiTags("posts")
@Controller("posts")
export class PostsController {
  constructor(private readonly postsService: PostsService, private readonly auth: AuthService) {}

  @Get()
  @ApiOperation({ summary: "Получить ленту публикаций" })
  @ApiOkResponse({ type: PostView, isArray: true })
  async findAll(@Req() request: FastifyRequest, @Query() query: FindPostsQueryDto): Promise<PostView[]> {
    const user = await this.auth.currentUser(request);
    return this.postsService.findAll(user?.id ?? null, query.projectId, query.mine === "true");
  }

  @Get(":id")
  @ApiOperation({ summary: "Получить отдельную публикацию" })
  @ApiOkResponse({ type: PostView })
  async findOne(@Param("id", ParseUUIDPipe) id: string, @Req() request: FastifyRequest): Promise<PostView> {
    const user = await this.auth.currentUser(request);
    return this.postsService.findOne(id, user?.id ?? null);
  }

  @Post()
  @ApiOperation({ summary: "Создать публикацию" })
  @ApiCreatedResponse({ type: PostView })
  async create(
    @Body() dto: CreatePostDto,
    @Req() request: FastifyRequest,
  ): Promise<PostView> {
    const user = await this.auth.requireUser(request);
    return this.postsService.create(dto, user.id);
  }

  @Post(":id/vote")
  @HttpCode(200)
  @ApiOperation({ summary: "Поставить, изменить или отменить голос" })
  @ApiOkResponse({ type: PostView })
  async vote(@Param("id", ParseUUIDPipe) id: string, @Body() dto: VotePostDto, @Req() request: FastifyRequest): Promise<PostView> {
    const user = await this.auth.requireUser(request);
    return this.postsService.vote(id, user.id, dto.value);
  }

  @Patch(":id/status")
  @ApiOperation({ summary: "Изменить статус публикации" })
  @ApiOkResponse({ type: PostView })
  async updateStatus(
    @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: UpdateStatusDto,
    @Req() request: FastifyRequest,
  ): Promise<PostView> {
    const user = await this.auth.requireUser(request);
    return this.postsService.updateStatus(id, dto.status, user.id);
  }

  @Patch(":id/content")
  @ApiOperation({ summary: "Автор меняет текст своей публикации" })
  async updateContent(@Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateContentDto,
    @Req() request: FastifyRequest): Promise<PostView> {
    const user = await this.auth.requireUser(request);
    return this.postsService.updateContent(id, dto, user.id);
  }

  @Patch(":id/classification")
  @ApiOperation({ summary: "Модератор меняет тип и теги, не затрагивая текст автора" })
  async updateClassification(@Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateClassificationDto,
    @Req() request: FastifyRequest): Promise<PostView> {
    const user = await this.auth.requireUser(request);
    return this.postsService.updateClassification(id, dto, user.id);
  }

  @Delete(":id")
  @HttpCode(204)
  @ApiOperation({ summary: "Автор или модератор удаляет публикацию" })
  async delete(@Param("id", ParseUUIDPipe) id: string, @Req() request: FastifyRequest): Promise<void> {
    const user = await this.auth.requireUser(request);
    await this.postsService.delete(id, user.id);
  }
}
