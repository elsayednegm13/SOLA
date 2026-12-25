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
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AdminRole } from '@prisma/client';
import {
  AdminPermissions,
  CurrentAdmin,
  RequireAdminRoles,
} from '../admin-auth/decorators/admin-auth.decorators';
import { AdminJwtGuard, AuthenticatedAdmin } from '../admin-auth/guards/admin-jwt.guard';
import { AdminRolesGuard } from '../admin-auth/guards/admin-roles.guard';
import { AdminContentService } from './admin-content.service';
import {
  AdminFlaggedLogsQueryDto,
  AdminQuestionsQueryDto,
  CreateContentFilterRuleDto,
  CreateQuestionDto,
  CreateQuizQuestionDto,
  UpdateContentFilterRuleDto,
  UpdateQuestionDto,
  UpdateQuizQuestionDto,
} from './dto/admin-operations.dto';

@ApiTags('Admin — Questions, Compatibility Quiz & Content Filter')
@ApiBearerAuth()
@UseGuards(AdminJwtGuard, AdminRolesGuard)
@RequireAdminRoles(AdminRole.super_admin, AdminRole.female_moderator, AdminRole.male_moderator)
@AdminPermissions('content.manage')
@Controller('admin')
export class AdminContentController {
  constructor(private readonly contentService: AdminContentService) {}

  @Get('questions')
  @ApiOperation({ summary: 'List icebreaker & daily questions from QuestionBank' })
  listQuestions(@Query() query: AdminQuestionsQueryDto) {
    return this.contentService.listQuestions(query);
  }

  @Post('questions')
  @ApiOperation({ summary: 'Create a new icebreaker or daily question (live immediately)' })
  createQuestion(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body() dto: CreateQuestionDto,
    @Ip() ip: string
  ) {
    return this.contentService.createQuestion(admin, dto, ip);
  }

  @Patch('questions/:id')
  @ApiOperation({ summary: 'Update a QuestionBank entry' })
  updateQuestion(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateQuestionDto,
    @Ip() ip: string
  ) {
    return this.contentService.updateQuestion(admin, id, dto, ip);
  }

  @Delete('questions/:id')
  @ApiOperation({
    summary: 'Delete unused question or soft-disable if referenced by existing conversations/requests',
  })
  deleteQuestion(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Ip() ip: string
  ) {
    return this.contentService.deleteQuestion(admin, id, ip);
  }

  @Get('compatibility-quiz')
  @ApiOperation({ summary: 'List all compatibility quiz questions' })
  listQuizQuestions() {
    return this.contentService.listQuizQuestions();
  }

  @Post('compatibility-quiz')
  @ApiOperation({ summary: 'Create a new compatibility quiz question' })
  createQuizQuestion(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body() dto: CreateQuizQuestionDto,
    @Ip() ip: string
  ) {
    return this.contentService.createQuizQuestion(admin, dto, ip);
  }

  @Patch('compatibility-quiz/:id')
  @ApiOperation({ summary: 'Update a compatibility quiz question' })
  updateQuizQuestion(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateQuizQuestionDto,
    @Ip() ip: string
  ) {
    return this.contentService.updateQuizQuestion(admin, id, dto, ip);
  }

  @Get('content-filter/rules')
  @ApiOperation({ summary: 'List Arabic/Latin content filter rules' })
  listFilterRules() {
    return this.contentService.listFilterRules();
  }

  @Post('content-filter/rules')
  @ApiOperation({
    summary: 'Add content filter rule and invalidate live filter cache immediately',
  })
  createFilterRule(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body() dto: CreateContentFilterRuleDto,
    @Ip() ip: string
  ) {
    return this.contentService.createFilterRule(admin, dto, ip);
  }

  @Patch('content-filter/rules/:id')
  @ApiOperation({ summary: 'Update content filter rule and invalidate cache immediately' })
  updateFilterRule(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateContentFilterRuleDto,
    @Ip() ip: string
  ) {
    return this.contentService.updateFilterRule(admin, id, dto, ip);
  }

  @Delete('content-filter/rules/:id')
  @ApiOperation({ summary: 'Delete content filter rule and invalidate cache immediately' })
  deleteFilterRule(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id', ParseUUIDPipe) id: string,
    @Ip() ip: string
  ) {
    return this.contentService.deleteFilterRule(admin, id, ip);
  }

  @Get('content-filter/flagged')
  @ApiOperation({
    summary: 'List flagged content & screenshot violation logs (paginated, filterable by source)',
  })
  listFlaggedLogs(@Query() query: AdminFlaggedLogsQueryDto) {
    return this.contentService.listFlaggedLogs(query);
  }
}
