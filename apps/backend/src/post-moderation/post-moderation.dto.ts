import { Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsBoolean, IsDefined, IsIn, IsInt, IsObject, IsString, Length, Max, Min, ValidateNested } from "class-validator";

export const WORD_MATCH_MODES = ["whole", "prefix", "suffix", "contains"] as const;

export class WordRuleDto {
  @IsString()
  @Length(1, 64)
  text!: string;

  @IsIn(WORD_MATCH_MODES)
  match!: (typeof WORD_MATCH_MODES)[number];

  @IsBoolean()
  caseSensitive!: boolean;
}

class WordFilterDto {
  @IsBoolean()
  enabled!: boolean;

  @IsArray()
  @ArrayMaxSize(50)
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => WordRuleDto)
  rules!: WordRuleDto[];
}

class RateFilterDto {
  @IsBoolean()
  enabled!: boolean;

  @IsInt()
  @Min(1)
  @Max(100)
  maxPosts!: number;

  @IsInt()
  @Min(1)
  @Max(1440)
  windowMinutes!: number;
}

class DuplicateFilterDto {
  @IsBoolean()
  enabled!: boolean;

  @IsInt()
  @Min(1)
  @Max(720)
  windowHours!: number;
}

export class PostModerationDto {
  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => WordFilterDto)
  words!: WordFilterDto;

  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => RateFilterDto)
  rate!: RateFilterDto;

  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(() => DuplicateFilterDto)
  duplicates!: DuplicateFilterDto;
}
