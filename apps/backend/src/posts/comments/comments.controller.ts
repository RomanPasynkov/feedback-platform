import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Req } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import type { FastifyRequest } from "fastify";
import { AuthService } from "../../auth/auth.service";
import { VotePostDto } from "../dto/vote-post.dto";
import { CommentBodyDto } from "./comment-body.dto";
import { CommentsService } from "./comments.service";
import { ListCommentsQueryDto } from "./list-comments-query.dto";

@ApiTags("comments")
@Controller("posts/:postId/comments")
export class CommentsController {
  constructor(private readonly comments: CommentsService, private readonly auth: AuthService) {}

  @Get()
  @ApiOperation({ summary: "Получить комментарии к публикации" })
  async list(@Param("postId", ParseUUIDPipe) postId: string, @Query() query: ListCommentsQueryDto, @Req() request: FastifyRequest) {
    const user = await this.auth.currentUser(request);
    return this.comments.list(postId, user?.id ?? null, query.limit);
  }

  @Post()
  @ApiOperation({ summary: "Добавить комментарий" })
  async create(@Param("postId", ParseUUIDPipe) postId: string, @Body() dto: CommentBodyDto, @Req() request: FastifyRequest) {
    const user = await this.auth.requireUser(request);
    return this.comments.create(postId, user.id, dto.body);
  }

  @Patch(":id")
  @ApiOperation({ summary: "Автор меняет текст комментария" })
  async update(@Param("postId", ParseUUIDPipe) postId: string, @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: CommentBodyDto, @Req() request: FastifyRequest) {
    const user = await this.auth.requireUser(request);
    return this.comments.update(postId, id, user.id, dto.body);
  }

  @Post(":id/vote")
  @HttpCode(200)
  @ApiOperation({ summary: "Поставить, изменить или отменить голос за комментарий" })
  async vote(@Param("postId", ParseUUIDPipe) postId: string, @Param("id", ParseUUIDPipe) id: string,
    @Body() dto: VotePostDto, @Req() request: FastifyRequest) {
    const user = await this.auth.requireUser(request);
    return this.comments.vote(postId, id, user.id, dto.value);
  }

  @Delete(":id")
  @HttpCode(204)
  @ApiOperation({ summary: "Удалить комментарий" })
  async delete(@Param("postId", ParseUUIDPipe) postId: string, @Param("id", ParseUUIDPipe) id: string, @Req() request: FastifyRequest) {
    const user = await this.auth.requireUser(request);
    await this.comments.delete(postId, id, user.id);
  }
}
