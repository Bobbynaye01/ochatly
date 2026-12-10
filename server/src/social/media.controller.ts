import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ConfigService } from '@nestjs/config';
import { Throttle } from '@nestjs/throttler';
import { generateClientTokenFromReadWriteToken } from '@vercel/blob/client';
import { IsIn, IsInt, IsString, Matches, Max, Min } from 'class-validator';
import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import type { Response } from 'express';
import { join } from 'path';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthUser } from '../common/current-user.decorator';
import { CurrentUser } from '../common/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { mediaUrl } from './common';
import {
  blobInfo,
  blobUrl,
  prepareStorage,
  removeFiles,
  saveFile,
  uploadDir,
  usesBlob,
} from './storage';

// Types acceptés et extension enregistrée. Pas de SVG (peut contenir du script).
const TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
  'video/quicktime': 'mov',
  // Messages vocaux (MediaRecorder : webm/opus sur Chrome et Android, mp4 sur Safari).
  'audio/webm': 'weba',
  'audio/mp4': 'm4a',
  'audio/ogg': 'ogg',
  'audio/mpeg': 'mp3',
};
const MAX_IMAGE = 8 * 1024 * 1024;
const MAX_VIDEO = 40 * 1024 * 1024;
/**
 * Envoi direct vers Vercel Blob (le navigateur envoie le fichier lui-même) : les fonctions
 * Vercel refusent les requêtes de plus de 4,5 Mo, une vidéo d'une minute passe par là.
 */
const MAX_DIRECT_VIDEO = 150 * 1024 * 1024;
const maxFor = (mime: string) =>
  mime.startsWith('image/')
    ? MAX_IMAGE
    : mime.startsWith('video/')
      ? MAX_DIRECT_VIDEO
      : MAX_VIDEO;

class DirectStartDto {
  @IsIn(Object.keys(TYPES)) mime!: string;
  @IsInt() @Min(1) @Max(MAX_DIRECT_VIDEO) size!: number;
}

class DirectCompleteDto {
  @Matches(/^[a-f0-9]{32}\.[a-z0-9]{2,5}$/) key!: string;
  @IsIn(Object.keys(TYPES)) mime!: string;
  @IsString() ticket!: string;
}

/** Vérifie la signature du fichier : le type annoncé par le navigateur ne suffit pas. */
function sniff(buf: Buffer, mime: string): boolean {
  const hex = buf.subarray(0, 12).toString('hex');
  switch (mime) {
    case 'image/jpeg':
      return hex.startsWith('ffd8ff');
    case 'image/png':
      return hex.startsWith('89504e47');
    case 'image/gif':
      return hex.startsWith('47494638');
    case 'image/webp':
      return (
        hex.startsWith('52494646') && buf.subarray(8, 12).toString() === 'WEBP'
      );
    case 'video/webm':
    case 'audio/webm':
      return hex.startsWith('1a45dfa3');
    case 'video/mp4':
    case 'video/quicktime':
    case 'audio/mp4':
      return buf.subarray(4, 8).toString() === 'ftyp';
    case 'audio/ogg':
      return hex.startsWith('4f676753');
    case 'audio/mpeg':
      return (
        hex.startsWith('494433') ||
        (buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0)
      );
    default:
      return false;
  }
}

interface UploadedBlob {
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export { uploadDir };

@Controller('media')
export class MediaController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {
    prepareStorage();
  }

  /** Ticket signé : seul celui qui a demandé l'envoi peut l'enregistrer ensuite. */
  private ticket(userId: string, key: string, mime: string) {
    return createHmac(
      'sha256',
      this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
    )
      .update(`media-direct:${userId}:${key}:${mime}`)
      .digest('base64url');
  }

  /**
   * Étape 1 de l'envoi direct : jeton Vercel Blob limité à UN fichier (chemin, type, taille, 15 min).
   * Sans Vercel Blob (serveur classique) : { direct: false }, l'app utilise POST /media.
   */
  @Post('direct')
  @UseGuards(AuthGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async directStart(@CurrentUser() me: AuthUser, @Body() dto: DirectStartDto) {
    if (!usesBlob()) return { direct: false };
    if (dto.size > maxFor(dto.mime))
      throw new BadRequestException('FILE_TOO_LARGE');
    const key = `${randomBytes(16).toString('hex')}.${TYPES[dto.mime]}`;
    const pathname = `media/${key}`;
    const token = await generateClientTokenFromReadWriteToken({
      pathname,
      allowedContentTypes: [dto.mime],
      maximumSizeInBytes: maxFor(dto.mime),
      validUntil: Date.now() + 15 * 60_000,
      addRandomSuffix: false,
      allowOverwrite: false,
      cacheControlMaxAge: 31_536_000,
    });
    return {
      direct: true,
      key,
      pathname,
      token,
      ticket: this.ticket(me.id, key, dto.mime),
    };
  }

  /** Étape 2 : le fichier est sur Blob ; on vérifie taille et signature avant de l'accepter. */
  @Post('direct/complete')
  @UseGuards(AuthGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async directComplete(
    @CurrentUser() me: AuthUser,
    @Body() dto: DirectCompleteDto,
  ) {
    const expected = Buffer.from(this.ticket(me.id, dto.key, dto.mime));
    const given = Buffer.from(dto.ticket);
    if (
      !usesBlob() ||
      TYPES[dto.mime] !== dto.key.split('.')[1] ||
      expected.length !== given.length ||
      !timingSafeEqual(expected, given)
    ) {
      throw new BadRequestException('INVALID_UPLOAD');
    }
    if (await this.prisma.media.findUnique({ where: { key: dto.key } }))
      throw new ConflictException('ALREADY_REGISTERED');
    const info = await blobInfo(dto.key);
    if (!info) throw new BadRequestException('UPLOAD_NOT_FOUND');
    const head = await fetch(info.url, { headers: { Range: 'bytes=0-15' } })
      .then((r) => r.arrayBuffer())
      .then((b) => Buffer.from(b))
      .catch(() => Buffer.alloc(0));
    if (info.size > maxFor(dto.mime) || !sniff(head, dto.mime)) {
      await removeFiles([dto.key]);
      throw new BadRequestException(
        info.size > maxFor(dto.mime) ? 'FILE_TOO_LARGE' : 'UNSUPPORTED_MEDIA',
      );
    }
    await this.prisma.media.create({
      data: { key: dto.key, ownerId: me.id, mime: dto.mime, size: info.size },
    });
    const type = dto.mime.startsWith('image/')
      ? 'image'
      : dto.mime.startsWith('audio/')
        ? 'audio'
        : 'video';
    return { key: dto.key, type, url: mediaUrl(dto.key) };
  }

  @Post()
  @UseGuards(AuthGuard)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_VIDEO } }))
  async upload(
    @CurrentUser() me: AuthUser,
    @UploadedFile() file?: UploadedBlob,
  ) {
    if (!file) throw new BadRequestException('FILE_REQUIRED');
    // « audio/webm;codecs=opus » → « audio/webm ».
    file.mimetype = file.mimetype.split(';')[0].trim().toLowerCase();
    const ext = TYPES[file.mimetype];
    if (!ext || !sniff(file.buffer, file.mimetype)) {
      throw new BadRequestException('UNSUPPORTED_MEDIA');
    }
    const isImage = file.mimetype.startsWith('image/');
    if (isImage && file.size > MAX_IMAGE)
      throw new BadRequestException('FILE_TOO_LARGE');
    const key = `${randomBytes(16).toString('hex')}.${ext}`;
    await saveFile(key, file.buffer, file.mimetype);
    await this.prisma.media.create({
      data: { key, ownerId: me.id, mime: file.mimetype, size: file.size },
    });
    const type = isImage
      ? 'image'
      : file.mimetype.startsWith('audio/')
        ? 'audio'
        : 'video';
    return { key, type, url: mediaUrl(key) };
  }

  /** Lecture publique (les clés sont aléatoires) : les balises <img> n'envoient pas de jeton. */
  @Get(':key')
  async serve(@Param('key') key: string, @Res() res: Response) {
    if (!/^[a-f0-9]{32}\.[a-z0-9]{2,5}$/.test(key))
      throw new NotFoundException();
    const m = await this.prisma.media.findUnique({ where: { key } });
    if (!m) throw new NotFoundException();
    const remote = await blobUrl(key);
    if (remote) {
      // Vercel Blob : le fichier est servi par le CDN de Vercel.
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      return res.redirect(308, remote);
    }
    res.setHeader('Content-Type', m.mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.sendFile(join(uploadDir(), key));
  }
}
