import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CampaignInteractionAction } from '@prisma/client';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser, UserJwtGuard } from '../auth/guards/user-jwt.guard';
import { CampaignsService } from './campaigns.service';
import { CampaignInteractDto } from './dto/campaigns.dto';

@ApiTags('In-App Campaigns & Occasions')
@ApiBearerAuth()
@UseGuards(UserJwtGuard)
@Controller('campaigns')
export class CampaignsController {
  constructor(private readonly campaignsService: CampaignsService) {}

  @Get('active')
  @ApiOperation({
    summary:
      'Get up to 3 eligible active in-app campaigns (announcements, occasions, offers) matching user targeting & frequency',
  })
  getActiveCampaigns(@CurrentUser() user: AuthenticatedUser) {
    return this.campaignsService.getActiveForUser(user.userId);
  }

  @Post(':id/interact')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Record user interaction (viewed, clicked, dismissed) with an in-app campaign',
  })
  recordInteraction(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) campaignId: string,
    @Body() dto: CampaignInteractDto
  ) {
    return this.campaignsService.recordInteraction(
      user.userId,
      campaignId,
      dto.action as CampaignInteractionAction
    );
  }
}
