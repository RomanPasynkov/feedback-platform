import { ApiProperty } from "@nestjs/swagger";
import { IsBoolean } from "class-validator";

export class PostRequirementsDto {
  @ApiProperty()
  @IsBoolean()
  requirePostType!: boolean;

  @ApiProperty()
  @IsBoolean()
  requirePostTag!: boolean;
}
