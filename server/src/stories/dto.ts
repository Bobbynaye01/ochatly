import { StoryAudience } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class StoryMetaDto {
  @IsOptional() @IsNumber() @Min(0) @Max(1) x?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(1) y?: number;
  @IsOptional() @Matches(/^#[0-9a-fA-F]{6}$/) color?: string;
  @IsOptional() @IsBoolean() background?: boolean;
  @IsOptional() @IsString() @Length(1, 40) filter?: string;
}

export class NewStoryDto {
  @Matches(/^[a-f0-9]{32}\.[a-z0-9]{2,5}$/) mediaKey!: string;
  @IsOptional() @IsString() @Length(0, 200) caption?: string;
  @IsOptional() @IsString() @Length(0, 60) location?: string;
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => StoryMetaDto)
  meta?: StoryMetaDto;
  @IsOptional() @IsEnum(StoryAudience) audience?: StoryAudience;
}

export class StoryReactionDto {
  @IsString() @Length(1, 16) emoji!: string;
}

export class StoryReplyDto {
  @IsString() @Length(1, 1000) text!: string;
}
