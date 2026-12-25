import {
  Body,
  Controller,
  Delete,
  Get,
  Ip,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { MEDIA_CONSTRAINTS } from '@sola/shared';
import { memoryStorage } from 'multer';
import { AdminPermissions, CurrentAdmin } from '../admin-auth/decorators/admin-auth.decorators';
import { AdminJwtGuard, AuthenticatedAdmin } from '../admin-auth/guards/admin-jwt.guard';
import { AdminRolesGuard } from '../admin-auth/guards/admin-roles.guard';
import { CampaignsService } from './campaigns.service';
import {
  AdminCampaignsQueryDto,
  AdminCreateCampaignDto,
  AdminUpdateCampaignDto,
} from './dto/campaigns.dto';

@ApiTags('Admin — In-App Campaigns, Occasions & Offers')
@ApiBearerAuth()
@UseGuards(AdminJwtGuard, AdminRolesGuard)
@AdminPermissions('campaigns.manage')
@Controller('admin/campaigns')
export class AdminCampaignsController {
  constructor(private readonly campaignsService: CampaignsService) {}

  @Get()
  @ApiOperation({
    summary: 'List all in-app campaigns with live interaction stats (views, clicks, dismissals, CTR)',
  })
  listCampaigns(@Query() query: AdminCampaignsQueryDto) {
    return this.campaignsService.listAdminCampaigns(query);
  }

  @Post()
  @ApiConsumes('multipart/form-data', 'application/json')
  @UseInterceptors(
    FileInterceptor('image', {
      storage: memoryStorage(),
      limits: { fileSize: MEDIA_CONSTRAINTS.MAX_PROFILE_PHOTO_BYTES },
    })
  )
  @ApiOperation({
    summary: 'Create a new in-app campaign (supports optional banner image via multipart/form-data)',
  })
  createCampaign(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body() dto: AdminCreateCampaignDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Ip() ip: string
  ) {
    return this.campaignsService.createCampaign(admin, dto, file, ip);
  }

  @Patch(':id')
  @ApiConsumes('multipart/form-data', 'application/json')
  @UseInterceptors(
    FileInterceptor('image', {
      storage: memoryStorage(),
      limits: { fileSize: MEDIA_CONSTRAINTS.MAX_PROFILE_PHOTO_BYTES },
    })
  )
  @ApiOperation({
    summary: 'Update campaign fields, status, targeting, schedule, or banner image',
  })
  updateCampaign(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id', ParseUUIDPipe) campaignId: string,
    @Body() dto: AdminUpdateCampaignDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Ip() ip: string
  ) {
    return this.campaignsService.updateCampaign(admin, campaignId, dto, file, ip);
  }

  @Delete(':id')
  @ApiOperation({
    summary: 'Delete an in-app campaign and clean up its public banner object (best-effort)',
  })
  deleteCampaign(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id', ParseUUIDPipe) campaignId: string,
    @Ip() ip: string
  ) {
    return this.campaignsService.deleteCampaign(admin, campaignId, ip);
  }
}
