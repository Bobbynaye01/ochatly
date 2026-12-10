import { Lang } from '@prisma/client';
import {
  IsEmail,
  IsEnum,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RegisterDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  @IsString()
  @Length(2, 60)
  displayName!: string;

  @IsOptional()
  @Matches(/^[a-z0-9._]{3,20}$/)
  username?: string;

  @IsOptional()
  @IsEnum(Lang)
  lang?: Lang;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  deviceName?: string;
}

export class VerifyEmailDto {
  /** E-mail ou nom d'utilisateur (avec ou sans @), comme pour la connexion. */
  @IsOptional()
  @IsString()
  @MaxLength(254)
  identifier?: string;

  /** Champ envoyé par l'app aujourd'hui. */
  @IsOptional()
  @IsEmail()
  email?: string;

  @Matches(/^\d{6}$/)
  code!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  deviceName?: string;
}

export class ResendCodeDto {
  @IsEmail()
  email!: string;
}

export class LoginDto {
  /** E-mail ou nom d'utilisateur (avec ou sans @). */
  @IsOptional()
  @IsString()
  @MaxLength(254)
  identifier?: string;

  /** Ancien champ, gardé pour les clients déjà installés. */
  @IsOptional()
  @IsString()
  @MaxLength(254)
  email?: string;

  @IsString()
  @MaxLength(128)
  password!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  deviceName?: string;
}

export class RefreshDto {
  @IsString()
  @Length(20, 200)
  refreshToken!: string;
}

export class PushTokenDto {
  @IsString()
  @MaxLength(4096)
  pushToken!: string;
}
