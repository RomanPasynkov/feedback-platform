import { ApiProperty } from "@nestjs/swagger";
import { IsString, MaxLength, ValidateIf } from "class-validator";

export class UpdateStatusDto {
  @ApiProperty({ nullable: true })
  @ValidateIf((_, value) => value !== null)
  @IsString() @MaxLength(64)
  status!: string | null;
}
