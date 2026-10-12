import { ApiProperty } from "@nestjs/swagger";
import { IsIn } from "class-validator";

export class VotePostDto {
  @ApiProperty({ enum: [-1, 0, 1] })
  @IsIn([-1, 0, 1])
  value!: -1 | 0 | 1;
}
