import { ForbiddenException, Injectable } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ModerationService {
  constructor(private readonly prisma: PrismaService) {}

  async isAdmin(userId: string): Promise<boolean> {
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });
    return u?.role === UserRole.ADMIN;
  }

  async assertAdmin(userId: string) {
    if (!(await this.isAdmin(userId)))
      throw new ForbiddenException('ADMIN_ONLY');
  }
}
