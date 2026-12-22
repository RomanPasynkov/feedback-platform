import { ApiProperty } from "@nestjs/swagger";
import { ArrayMaxSize, IsArray, IsBoolean, IsHexColor, IsIn, IsOptional, IsString, IsUUID, MaxLength, MinLength } from "class-validator";

export const PERMISSION_KEYS = [
  "project.manage",
  "project.roles.manage",
  "project.roles.assign",
  "project.catalog.manage",
  "project.posts.status.manage",
  "project.posts.classification.manage",
  "project.posts.delete",
  "project.comments.delete",
] as const;
export type PermissionKey = typeof PERMISSION_KEYS[number];

export class RoleDto {
  @ApiProperty()
  @IsString() @MinLength(2) @MaxLength(60)
  name!: string;

  @ApiProperty()
  @IsHexColor()
  color!: string;

  @ApiProperty({ enum: PERMISSION_KEYS, isArray: true })
  @IsArray() @ArrayMaxSize(PERMISSION_KEYS.length) @IsIn(PERMISSION_KEYS, { each: true })
  permissions!: PermissionKey[];
}

export class RoleOrderDto {
  @ApiProperty({ type: [String], description: "ID всех ролей от верхней к нижней" })
  @IsArray() @ArrayMaxSize(1000) @IsUUID(undefined, { each: true })
  roleIds!: string[];
}

export class MemberRolesDto {
  @ApiProperty({ type: [String] })
  @IsArray() @ArrayMaxSize(20) @IsUUID(undefined, { each: true })
  roleIds!: string[];
}

export class CatalogItemDto {
  @ApiProperty()
  @IsString() @MinLength(1) @MaxLength(60)
  name!: string;

  @ApiProperty()
  @IsHexColor()
  color!: string;

  @ApiProperty({ required: false, description: "Только для статусов" })
  @IsOptional() @IsBoolean()
  isInitial?: boolean;
}
