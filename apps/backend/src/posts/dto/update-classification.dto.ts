import { ApiProperty } from "@nestjs/swagger";
import { ArrayMaxSize, IsArray, IsString, MaxLength, ValidateIf } from "class-validator";

export class UpdateClassificationDto {
  @ApiProperty({ nullable: true })
  @ValidateIf((_, value) => value !== null)
  @IsString() @MaxLength(64)
  type!: string | null;

  @ApiProperty({ type: [String] })
  @IsArray() @ArrayMaxSize(5) @IsString({ each: true }) @MaxLength(64, { each: true })
  tags!: string[];
}
