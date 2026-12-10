import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { AuthUser } from '../common/current-user.decorator';
import { CurrentUser } from '../common/current-user.decorator';
import { AuthGuard } from './auth.guard';
import { AuthService } from './auth.service';
import {
  LoginDto,
  PushTokenDto,
  RefreshDto,
  RegisterDto,
  ResendCodeDto,
  VerifyEmailDto,
} from './dto';

// Limites strictes sur les routes visées par les robots (inscription, connexion).
const STRICT = { default: { limit: 10, ttl: 60_000 } };

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  @Throttle(STRICT)
  register(@Body() dto: RegisterDto) {
    return this.auth.register(dto);
  }

  @Post('demo')
  @HttpCode(200)
  @Throttle(STRICT)
  demo() {
    return this.auth.demoLogin();
  }

  @Post('resend-code')
  @HttpCode(204)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  async resend(@Body() dto: ResendCodeDto) {
    await this.auth.resendCode(dto.email);
  }

  @Post('verify-email')
  @Throttle(STRICT)
  verify(@Body() dto: VerifyEmailDto) {
    return this.auth.verifyEmail(dto);
  }

  @Post('login')
  @HttpCode(200)
  @Throttle(STRICT)
  login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
  }

  @Post('refresh')
  @HttpCode(200)
  refresh(@Body() dto: RefreshDto) {
    return this.auth.refresh(dto.refreshToken);
  }

  @Post('logout')
  @HttpCode(204)
  @UseGuards(AuthGuard)
  async logout(@CurrentUser() user: AuthUser) {
    await this.auth.revokeSession(user.id, user.sessionId);
  }

  @Get('sessions')
  @UseGuards(AuthGuard)
  sessions(@CurrentUser() user: AuthUser) {
    return this.auth.listSessions(user.id);
  }

  @Delete('sessions/:id')
  @HttpCode(204)
  @UseGuards(AuthGuard)
  async revoke(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.auth.revokeSession(user.id, id);
  }

  @Put('push-token')
  @HttpCode(204)
  @UseGuards(AuthGuard)
  async pushToken(@CurrentUser() user: AuthUser, @Body() dto: PushTokenDto) {
    await this.auth.setPushToken(user.sessionId, dto.pushToken);
  }
}
