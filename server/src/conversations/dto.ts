import { Type } from 'class-transformer';
import { MessageType } from '@prisma/client';
import {
  ArrayMaxSize,
  IsEnum,
  IsNumber,
  IsObject,
  ValidateNested,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';

export class DirectDto {
  @IsUUID() userId!: string;
}

export class GroupDto {
  @IsString() @Length(1, 80) title!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(255)
  @IsUUID('all', { each: true })
  memberIds!: string[];
}

export class MessageMetaDto {
  @IsOptional() @IsInt() @Min(1) @Max(20_000) width?: number;
  @IsOptional() @IsInt() @Min(1) @Max(20_000) height?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(3600) durationSec?: number;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(64)
  @IsNumber({}, { each: true })
  waveform?: number[];
}

export class SendMessageDto {
  // Créé par le téléphone avant l'envoi (UUID ou équivalent).
  @Matches(/^[A-Za-z0-9_-]{8,64}$/)
  clientId!: string;

  @IsOptional() @IsEnum(MessageType) type?: MessageType;

  // Texte, ou légende d'une photo/vidéo.
  @IsOptional() @IsString() @Length(0, 4000) body?: string;

  // Clé renvoyée par POST /media (photo, vidéo ou vocal).
  @IsOptional()
  @IsString()
  @Matches(/^[a-f0-9]{32}\.[a-z0-9]{2,5}$/)
  mediaKey?: string;

  // { width, height } ou { durationSec, waveform } : petite taille, vérifiée ci-dessous.
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => MessageMetaDto)
  meta?: MessageMetaDto;

  // Éphémère : effacé après ce délai (10 s à 7 jours).
  @IsOptional() @IsInt() @Min(10) @Max(604_800) ephemeralSec?: number;

  @IsOptional() @IsUUID() replyToId?: string;
}

export class ReactDto {
  // Un emoji (quelques caractères), ou null pour retirer sa réaction.
  @IsOptional() @IsString() @Length(1, 16) emoji?: string | null;
}

export class ListMessagesQuery {
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) afterSeq?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) beforeSeq?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(200) limit?: number;
}

export class CursorDto {
  @Type(() => Number) @IsInt() @Min(0) seq!: number;
}
