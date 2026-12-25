import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser, UserJwtGuard } from '../auth/guards/user-jwt.guard';
import { BlockUserDto, UpdatePrivacyDto } from './dto/privacy.dto';
import { PrivacyService } from './privacy.service';

@ApiTags('Privacy, Wali & Safety')
@ApiBearerAuth()
@UseGuards(UserJwtGuard)
@Controller()
export class PrivacyController {
  constructor(private readonly privacyService: PrivacyService) {}

  @Get('me/privacy')
  @ApiOperation({ summary: 'Get authenticated user privacy settings, blocked cities, and decrypted Wali details' })
  getMyPrivacy(@CurrentUser() user: AuthenticatedUser) {
    return this.privacyService.getMyPrivacy(user.userId);
  }

  @Patch('me/privacy')
  @ApiOperation({ summary: 'Update privacy controls, Wali details (encrypted), blocked cities, and premium toggles' })
  updateMyPrivacy(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdatePrivacyDto) {
    return this.privacyService.updateMyPrivacy(user.userId, dto);
  }

  @Get('safety/blocked-users')
  @ApiOperation({ summary: 'List blocked user accounts' })
  listBlockedUsers(@CurrentUser() user: AuthenticatedUser) {
    return this.privacyService.listBlockedUsers(user.userId);
  }

  @Post('safety/block')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Block a user, immediately revoke bidirectional photo permissions, and optionally file a report' })
  blockUser(@CurrentUser() user: AuthenticatedUser, @Body() dto: BlockUserDto) {
    return this.privacyService.blockUser(user.userId, dto);
  }

  @Delete('safety/blocked-users/:targetUserId')
  @ApiOperation({ summary: 'Unblock a user (previously revoked photo permissions remain revoked)' })
  unblockUser(
    @CurrentUser() user: AuthenticatedUser,
    @Param('targetUserId', ParseUUIDPipe) targetUserId: string
  ) {
    return this.privacyService.unblockUser(user.userId, targetUserId);
  }
}
