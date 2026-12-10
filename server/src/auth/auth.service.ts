import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { createHash, randomBytes, randomInt, timingSafeEqual } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto, RegisterDto, VerifyEmailDto } from './dto';
import { MailService } from './mail.service';

const CODE_TTL_MS = 15 * 60 * 1000;
const CODE_MAX_ATTEMPTS = 5;
const REFRESH_TTL_MS = 60 * 24 * 60 * 60 * 1000; // 60 jours
export const ACCESS_TTL_SECONDS = 15 * 60;

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface AccessPayload {
  sub: string;
  sid: string;
}

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

@Injectable()
export class AuthService {
  private readonly allowedDomains: string[];
  // EMAIL_VERIFICATION=off : compte utilisable dès l'inscription (aucun fournisseur d'e-mail branché).
  private readonly verifyEmails: boolean;
  private readonly demoEmail: string | null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly mail: MailService,
    config: ConfigService,
  ) {
    this.allowedDomains = config
      .get<string>('ALLOWED_EMAIL_DOMAINS', 'supnum.mr')
      .split(',')
      .map((d) => d.trim().toLowerCase())
      .filter(Boolean);
    this.verifyEmails =
      config.get<string>('EMAIL_VERIFICATION', 'required') !== 'off';
    this.demoEmail = config.get<string>('DEMO_ACCOUNT_EMAIL') || null;
  }

  /** Nom d'utilisateur libre, dérivé du nom affiché si besoin (« Aïcha Ba » → « aicha.ba »). */
  async uniqueUsername(wanted: string): Promise<string> {
    const base =
      wanted
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9._]+/g, '.')
        .replace(/^\.+|\.+$/g, '')
        .slice(0, 16) || 'membre';
    const padded =
      base.length < 3 ? `${base}${'0'.repeat(3 - base.length)}` : base;
    for (let i = 0; i < 50; i++) {
      const candidate = i === 0 ? padded : `${padded}${randomInt(10, 9999)}`;
      const taken = await this.prisma.user.count({
        where: { username: candidate },
      });
      if (!taken) return candidate;
    }
    return `${padded.slice(0, 10)}${randomBytes(4).toString('hex')}`;
  }

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  async register(
    dto: RegisterDto,
  ): Promise<
    { email: string; verificationRequired: boolean } & Partial<TokenPair>
  > {
    const email = this.normalizeEmail(dto.email);
    const domain = email.split('@')[1];
    if (
      !this.allowedDomains.includes('*') &&
      !this.allowedDomains.includes(domain)
    ) {
      throw new BadRequestException('EMAIL_DOMAIN_NOT_ALLOWED');
    }
    const passwordHash = await argon2.hash(dto.password);
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing?.emailVerifiedAt) {
      throw new ConflictException('EMAIL_ALREADY_REGISTERED');
    }
    if (dto.username) {
      const taken = await this.prisma.user.count({
        where: { username: dto.username, id: { not: existing?.id } },
      });
      if (taken) throw new ConflictException('USERNAME_TAKEN');
    }
    const username =
      dto.username ??
      existing?.username ??
      (await this.uniqueUsername(dto.displayName));
    const verifiedAt = this.verifyEmails ? null : new Date();
    // Compte non vérifié : on accepte une nouvelle inscription (mot de passe oublié avant vérification).
    const user = existing
      ? await this.prisma.user.update({
          where: { id: existing.id },
          data: {
            passwordHash,
            displayName: dto.displayName,
            lang: dto.lang,
            username,
            emailVerifiedAt: verifiedAt,
          },
        })
      : await this.prisma.user.create({
          data: {
            email,
            passwordHash,
            displayName: dto.displayName,
            lang: dto.lang,
            username,
            emailVerifiedAt: verifiedAt,
          },
        });
    if (!this.verifyEmails) {
      return {
        email,
        verificationRequired: false,
        ...(await this.createSession(user.id, dto.deviceName)),
      };
    }
    await this.issueCode(user.id, email);
    return { email, verificationRequired: true };
  }

  /** Compte de démonstration (DEMO_ACCOUNT_EMAIL) : connexion en un clic pour le jury. */
  async demoLogin(deviceName?: string): Promise<TokenPair> {
    if (!this.demoEmail) throw new NotFoundException('DEMO_DISABLED');
    const user = await this.prisma.user.findUnique({
      where: { email: this.demoEmail },
      select: { id: true, isDemo: true },
    });
    if (!user?.isDemo) throw new NotFoundException('DEMO_DISABLED');
    return this.createSession(user.id, deviceName ?? 'Démo');
  }

  async resendCode(rawEmail: string): Promise<void> {
    const email = this.normalizeEmail(rawEmail);
    const user = await this.prisma.user.findUnique({ where: { email } });
    // Réponse identique que le compte existe ou non, pour ne pas révéler les inscrits.
    if (!user || user.emailVerifiedAt) return;
    await this.issueCode(user.id, email);
  }

  private async issueCode(userId: string, email: string) {
    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    await this.prisma.$transaction([
      this.prisma.emailVerification.updateMany({
        where: { userId, usedAt: null },
        data: { usedAt: new Date() },
      }),
      this.prisma.emailVerification.create({
        data: {
          userId,
          codeHash: sha256(`${userId}:${code}`),
          expiresAt: new Date(Date.now() + CODE_TTL_MS),
        },
      }),
    ]);
    await this.mail.sendVerificationCode(email, code);
  }

  async verifyEmail(dto: VerifyEmailDto): Promise<TokenPair> {
    const raw = (dto.identifier ?? dto.email ?? '').trim();
    if (!raw) throw new UnauthorizedException('INVALID_CREDENTIALS');
    const user =
      raw.includes('@') && !raw.startsWith('@')
        ? await this.prisma.user.findUnique({
            where: { email: this.normalizeEmail(raw) },
          })
        : await this.prisma.user.findUnique({
            where: { username: raw.replace(/^@/, '').toLowerCase() },
          });
    if (!user) throw new BadRequestException('INVALID_CODE');
    if (user.emailVerifiedAt) throw new ConflictException('ALREADY_VERIFIED');
    const v = await this.prisma.emailVerification.findFirst({
      where: { userId: user.id, usedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
    });
    if (!v || v.attempts >= CODE_MAX_ATTEMPTS) {
      throw new BadRequestException('CODE_EXPIRED');
    }
    const given = Buffer.from(sha256(`${user.id}:${dto.code}`));
    if (!timingSafeEqual(given, Buffer.from(v.codeHash))) {
      await this.prisma.emailVerification.update({
        where: { id: v.id },
        data: { attempts: { increment: 1 } },
      });
      throw new BadRequestException('INVALID_CODE');
    }
    await this.prisma.$transaction([
      this.prisma.emailVerification.update({
        where: { id: v.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.user.update({
        where: { id: user.id },
        data: { emailVerifiedAt: new Date() },
      }),
    ]);
    return this.createSession(user.id, dto.deviceName);
  }

  async login(dto: LoginDto): Promise<TokenPair> {
    const raw = (dto.identifier ?? dto.email ?? '').trim();
    if (!raw) throw new UnauthorizedException('INVALID_CREDENTIALS');
    const user =
      raw.includes('@') && !raw.startsWith('@')
        ? await this.prisma.user.findUnique({
            where: { email: this.normalizeEmail(raw) },
          })
        : await this.prisma.user.findUnique({
            where: { username: raw.replace(/^@/, '').toLowerCase() },
          });
    const ok = user && (await argon2.verify(user.passwordHash, dto.password));
    if (!user || !ok) throw new UnauthorizedException('INVALID_CREDENTIALS');
    if (!user.emailVerifiedAt) {
      throw new ForbiddenException('EMAIL_NOT_VERIFIED');
    }
    return this.createSession(user.id, dto.deviceName);
  }

  async refresh(refreshToken: string): Promise<TokenPair> {
    const session = await this.prisma.session.findUnique({
      where: { refreshTokenHash: sha256(refreshToken) },
    });
    if (!session || session.revokedAt || session.expiresAt < new Date()) {
      throw new UnauthorizedException('INVALID_REFRESH_TOKEN');
    }
    // Rotation : l'ancien jeton de renouvellement ne fonctionne plus.
    const newRefresh = randomBytes(32).toString('base64url');
    await this.prisma.session.update({
      where: { id: session.id },
      data: {
        refreshTokenHash: sha256(newRefresh),
        lastUsedAt: new Date(),
        expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      },
    });
    return {
      accessToken: await this.signAccess(session.userId, session.id),
      refreshToken: newRefresh,
      expiresIn: ACCESS_TTL_SECONDS,
    };
  }

  private async createSession(
    userId: string,
    deviceName?: string,
  ): Promise<TokenPair> {
    const refreshToken = randomBytes(32).toString('base64url');
    const session = await this.prisma.session.create({
      data: {
        userId,
        deviceName,
        refreshTokenHash: sha256(refreshToken),
        expiresAt: new Date(Date.now() + REFRESH_TTL_MS),
      },
    });
    return {
      accessToken: await this.signAccess(userId, session.id),
      refreshToken,
      expiresIn: ACCESS_TTL_SECONDS,
    };
  }

  private signAccess(userId: string, sessionId: string): Promise<string> {
    const payload: AccessPayload = { sub: userId, sid: sessionId };
    return this.jwt.signAsync(payload, { expiresIn: ACCESS_TTL_SECONDS });
  }

  /** Vérifie un jeton d'accès et que la session n'a pas été révoquée. */
  async authenticate(
    token: string,
  ): Promise<{ id: string; sessionId: string }> {
    let payload: AccessPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessPayload>(token);
    } catch {
      throw new UnauthorizedException('INVALID_ACCESS_TOKEN');
    }
    const session = await this.prisma.session.findUnique({
      where: { id: payload.sid },
      select: { userId: true, revokedAt: true },
    });
    if (!session || session.revokedAt || session.userId !== payload.sub) {
      throw new UnauthorizedException('SESSION_REVOKED');
    }
    return { id: payload.sub, sessionId: payload.sid };
  }

  listSessions(userId: string) {
    return this.prisma.session.findMany({
      where: { userId, revokedAt: null },
      select: { id: true, deviceName: true, lastUsedAt: true, createdAt: true },
      orderBy: { lastUsedAt: 'desc' },
    });
  }

  async revokeSession(userId: string, sessionId: string): Promise<void> {
    const res = await this.prisma.session.updateMany({
      where: { id: sessionId, userId, revokedAt: null },
      data: { revokedAt: new Date(), pushToken: null },
    });
    if (res.count === 0) throw new NotFoundException('SESSION_NOT_FOUND');
  }

  async setPushToken(sessionId: string, pushToken: string): Promise<void> {
    await this.prisma.session.update({
      where: { id: sessionId },
      data: { pushToken },
    });
  }
}
