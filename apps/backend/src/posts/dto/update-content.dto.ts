import { ApiProperty } from "@nestjs/swagger";
import { IsString, MaxLength, MinLength } from "class-validator";

export class UpdateContentDto {
  @ApiProperty()
  @IsString() @MinLength(3) @MaxLength(120)
  title!: string;

  @ApiProperty()
  @IsString() @MinLength(10) @MaxLength(1000)
  description!: string;
}
