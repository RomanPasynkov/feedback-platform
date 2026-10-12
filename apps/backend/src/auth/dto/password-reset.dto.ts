import { ApiProperty } from "@nestjs/swagger";
import { IsEmail, IsString, MaxLength, MinLength } from "class-validator";

export class RequestPasswordResetDto {
  @ApiProperty()
  @IsEmail() @MaxLength(254)
  email!: string;
}

export class ConfirmPasswordResetDto {
  @ApiProperty()
  @IsString() @MinLength(43) @MaxLength(43)
  token!: string;

  @ApiProperty({ minLength: 8, maxLength: 128 })
  @IsString() @MinLength(8) @MaxLength(128)
  password!: string;
}
