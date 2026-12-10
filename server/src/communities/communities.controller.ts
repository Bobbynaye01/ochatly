import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { MemberRole } from '@prisma/client';
import { IsEnum, IsUUID } from 'class-validator';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthUser } from '../common/current-user.decorator';
import { CurrentUser } from '../common/current-user.decorator';
import { CommunitiesService } from './communities.service';

class JoinDto {
  @IsUUID() unitId!: string;
}

class SetRoleDto {
  @IsEnum(MemberRole) role!: MemberRole;
}

@Controller('communities')
@UseGuards(AuthGuard)
export class CommunitiesController {
  constructor(private readonly communities: CommunitiesService) {}

  @Get()
  tree() {
    return this.communities.tree();
  }

  @Get('mine')
  mine(@CurrentUser() me: AuthUser) {
    return this.communities.mine(me.id);
  }

  @Get('alias/:alias')
  alias(@Param('alias') alias: string) {
    return this.communities.resolveAlias(alias);
  }

  @Post('join')
  join(@CurrentUser() me: AuthUser, @Body() dto: JoinDto) {
    return this.communities.joinPromotion(me.id, dto.unitId);
  }

  @Put(':unitId/members/:userId/role')
  setRole(
    @CurrentUser() me: AuthUser,
    @Param('unitId', ParseUUIDPipe) unitId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: SetRoleDto,
  ) {
    return this.communities.setRole(me.id, unitId, userId, dto.role);
  }
}
