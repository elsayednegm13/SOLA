import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';

interface AdminBrandingConfigValue {
  faviconObjectKey?: string | null;
  consoleTitle?: string | null;
}

@ApiTags('Public Configuration')
@Controller('public')
export class PublicBrandingController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService
  ) {}

  @Get('admin-branding')
  @ApiOperation({ summary: 'Public admin dashboard branding (favicon URL & optional console title)' })
  @ApiOkResponse({ description: 'Dashboard branding metadata' })
  async getAdminBranding() {
    const row = await this.prisma.appRemoteConfig.findUnique({
      where: { key: 'admin_branding' },
    });

    const val =
      row?.valueJson && typeof row.valueJson === 'object' && !Array.isArray(row.valueJson)
        ? (row.valueJson as AdminBrandingConfigValue)
        : {};

    const faviconObjectKey =
      typeof val.faviconObjectKey === 'string' && val.faviconObjectKey.trim().length > 0
        ? val.faviconObjectKey.trim()
        : null;

    return {
      faviconUrl: faviconObjectKey
        ? this.storage.getPublicBlurredUrl(faviconObjectKey)
        : null,
      consoleTitle:
        typeof val.consoleTitle === 'string' && val.consoleTitle.trim().length > 0
          ? val.consoleTitle.trim()
          : null,
      updatedAt: row?.updatedAt ? row.updatedAt.toISOString() : null,
    };
  }
}
