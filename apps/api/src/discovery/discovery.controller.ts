import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthenticatedUser, UserJwtGuard } from '../auth/guards/user-jwt.guard';
import { DiscoveryService } from './discovery.service';
import {
  AdmirersQueryDto,
  LikeProfileDto,
  PassProfileDto,
  ProposalsQueryDto,
  SubmitQuizDto,
} from './dto/discovery.dto';

@ApiTags('Discovery, Compatibility & Quiz')
@ApiBearerAuth()
@UseGuards(UserJwtGuard)
@Controller()
export class DiscoveryController {
  constructor(private readonly discoveryService: DiscoveryService) {}

  @Get('compatibility-quiz')
  @ApiOperation({ summary: 'Get active 30-second compatibility quiz questions and user answers' })
  getQuiz(@CurrentUser() user: AuthenticatedUser) {
    return this.discoveryService.getCompatibilityQuiz(user.userId);
  }

  @Post('compatibility-quiz')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Submit compatibility quiz answers and mark profile.quizCompleted=true' })
  submitQuiz(@CurrentUser() user: AuthenticatedUser, @Body() dto: SubmitQuizDto) {
    return this.discoveryService.submitCompatibilityQuiz(user.userId, dto);
  }

  @Get('discovery/proposals')
  @ApiOperation({
    summary:
      'Get curated daily marriage proposals (supports exploreCategory, boost priority, hard privacy constraints & photo blur)',
  })
  getProposals(@CurrentUser() user: AuthenticatedUser, @Query() query: ProposalsQueryDto) {
    return this.discoveryService.getProposals(user.userId, query);
  }

  @Get('discovery/top-picks')
  @ApiOperation({
    summary:
      'Get up to 6 daily Top Picks ranked by compatibility, verification, and activity with resetsAt & compatibility breakdown',
  })
  getTopPicks(@CurrentUser() user: AuthenticatedUser) {
    return this.discoveryService.getTopPicks(user.userId);
  }

  @Get('discovery/explore-categories')
  @ApiOperation({
    summary: 'Get 6 bilingual Explore categories with live eligible candidate counts for current user',
  })
  getExploreCategories(@CurrentUser() user: AuthenticatedUser) {
    return this.discoveryService.getExploreCategories(user.userId);
  }

  @Get('discovery/boost/status')
  @ApiOperation({
    summary: 'Get 30-minute Profile Boost active status and monthly tier quota',
  })
  getBoostStatus(@CurrentUser() user: AuthenticatedUser) {
    return this.discoveryService.getBoostStatus(user.userId);
  }

  @Post('discovery/boost/activate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Activate 30-minute Profile Boost (Gold: 1/mo, Diamond & verified women: 3/mo)',
  })
  activateBoost(@CurrentUser() user: AuthenticatedUser) {
    return this.discoveryService.activateBoost(user.userId);
  }

  @Get('discovery/shortlist')
  @ApiOperation({
    summary: 'Get Weekly Curated Shortlist of 3 matches (Diamond tier / Verified women free)',
  })
  getShortlist(@CurrentUser() user: AuthenticatedUser) {
    return this.discoveryService.getWeeklyShortlist(user.userId);
  }

  @Get('discovery/admirers')
  @ApiOperation({
    summary:
      'See who sent pending interest (masked/blurred for Free; unlocked & filterable for Gold+/verified women)',
  })
  getAdmirers(@CurrentUser() user: AuthenticatedUser, @Query() query: AdmirersQueryDto) {
    return this.discoveryService.getAdmirers(user.userId, query.filter ?? 'all');
  }

  @Get('profiles/:userId/compatibility')
  @ApiOperation({
    summary: 'Get detailed 3-axis compatibility breakdown (Gold+/verified women only)',
  })
  getCompatibility(
    @CurrentUser() user: AuthenticatedUser,
    @Param('userId', ParseUUIDPipe) targetUserId: string
  ) {
    return this.discoveryService.getCompatibilityReport(user.userId, targetUserId);
  }

  @Post('discovery/like')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({
    summary: 'Send respectful intro request (filtered, atomic quota & receiver daily cap enforced)',
  })
  likeProfile(@CurrentUser() user: AuthenticatedUser, @Body() dto: LikeProfileDto) {
    return this.discoveryService.likeProfile(user.userId, dto);
  }

  @Post('discovery/pass')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Pass on a proposal (stored in Redis 24h for Gold+ undo)' })
  passProfile(@CurrentUser() user: AuthenticatedUser, @Body() dto: PassProfileDto) {
    return this.discoveryService.passProfile(user.userId, dto);
  }

  @Post('discovery/undo')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Undo last passed proposal within 24h (Gold+/verified women only)' })
  undoLastPass(@CurrentUser() user: AuthenticatedUser) {
    return this.discoveryService.undoLastPass(user.userId);
  }
}
