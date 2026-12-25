import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ContentFilterMatchType, ContentFilterSeverity, Prisma } from '@prisma/client';
import * as crypto from 'node:crypto';
import { AdminAuditService } from '../admin-auth/admin-audit.service';
import { AuthenticatedAdmin } from '../admin-auth/guards/admin-jwt.guard';
import { ArabicContentFilterService } from '../common/content-filter/arabic-content-filter.service';
import { PrismaService } from '../prisma/prisma.service';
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

@Injectable()
export class AdminContentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly contentFilter: ArabicContentFilterService,
    private readonly adminAudit: AdminAuditService
  ) {}

  // ===========================================================================
  // QUESTION BANK (ICEBREAKER & DAILY)
  // ===========================================================================

  async listQuestions(query: AdminQuestionsQueryDto) {
    const rows = await this.prisma.questionBank.findMany({
      where: {
        ...(query.kind ? { kind: query.kind } : {}),
        ...(query.includeInactive ? {} : { isActive: true }),
      },
      orderBy: [{ kind: 'asc' }, { sortOrder: 'asc' }],
    });
    return { questions: rows };
  }

  async createQuestion(admin: AuthenticatedAdmin, dto: CreateQuestionDto, ipAddress?: string) {
    const code =
      dto.code?.trim() || `${dto.kind}_${crypto.randomBytes(4).toString('hex')}`;

    try {
      const created = await this.prisma.questionBank.create({
        data: {
          code,
          kind: dto.kind,
          categoryAr: dto.categoryAr.trim(),
          categoryEn: dto.categoryEn.trim(),
          textAr: dto.textAr.trim(),
          textEn: dto.textEn.trim(),
          sortOrder: dto.sortOrder ?? 100,
          isActive: dto.isActive ?? true,
        },
      });

      await this.adminAudit.log({
        adminUserId: admin.adminId,
        action: 'QUESTION_CREATED',
        targetType: 'question_bank',
        targetId: created.id,
        metadata: { code: created.code, kind: created.kind },
        ipAddress: ipAddress ?? null,
      });

      return created;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(`Question with code "${code}" already exists.`);
      }
      throw error;
    }
  }

  async updateQuestion(
    admin: AuthenticatedAdmin,
    id: string,
    dto: UpdateQuestionDto,
    ipAddress?: string
  ) {
    const existing = await this.prisma.questionBank.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Question not found.');

    const updated = await this.prisma.questionBank.update({
      where: { id },
      data: {
        ...(dto.categoryAr !== undefined ? { categoryAr: dto.categoryAr.trim() } : {}),
        ...(dto.categoryEn !== undefined ? { categoryEn: dto.categoryEn.trim() } : {}),
        ...(dto.textAr !== undefined ? { textAr: dto.textAr.trim() } : {}),
        ...(dto.textEn !== undefined ? { textEn: dto.textEn.trim() } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    await this.adminAudit.log({
      adminUserId: admin.adminId,
      action: 'QUESTION_UPDATED',
      targetType: 'question_bank',
      targetId: updated.id,
      metadata: { isActive: updated.isActive, sortOrder: updated.sortOrder },
      ipAddress: ipAddress ?? null,
    });

    return updated;
  }

  async deleteQuestion(admin: AuthenticatedAdmin, id: string, ipAddress?: string) {
    const existing = await this.prisma.questionBank.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Question not found.');

    const [convCount, reqCount] = await Promise.all([
      this.prisma.conversation.count({ where: { icebreakerQuestionId: id } }),
      this.prisma.matchRequest.count({ where: { selectedQuestionId: id } }),
    ]);

    if (convCount > 0 || reqCount > 0) {
      await this.prisma.questionBank.update({
        where: { id },
        data: { isActive: false },
      });

      await this.adminAudit.log({
        adminUserId: admin.adminId,
        action: 'QUESTION_SOFT_DISABLED',
        targetType: 'question_bank',
        targetId: id,
        metadata: { referencedByConversations: convCount, referencedByRequests: reqCount },
        ipAddress: ipAddress ?? null,
      });

      return { id, deleted: false, softDisabled: true };
    }

    await this.prisma.questionBank.delete({ where: { id } });

    await this.adminAudit.log({
      adminUserId: admin.adminId,
      action: 'QUESTION_DELETED',
      targetType: 'question_bank',
      targetId: id,
      metadata: { code: existing.code },
      ipAddress: ipAddress ?? null,
    });

    return { id, deleted: true, softDisabled: false };
  }

  // ===========================================================================
  // COMPATIBILITY QUIZ QUESTIONS
  // ===========================================================================

  async listQuizQuestions() {
    const questions = await this.prisma.compatibilityQuizQuestion.findMany({
      orderBy: { sortOrder: 'asc' },
    });
    return { questions };
  }

  async createQuizQuestion(
    admin: AuthenticatedAdmin,
    dto: CreateQuizQuestionDto,
    ipAddress?: string
  ) {
    const code = dto.code?.trim() || `quiz_${crypto.randomBytes(4).toString('hex')}`;

    try {
      const created = await this.prisma.compatibilityQuizQuestion.create({
        data: {
          code,
          questionAr: dto.questionAr.trim(),
          questionEn: dto.questionEn.trim(),
          optionsJson: dto.optionsJson as unknown as Prisma.InputJsonValue,
          weight: dto.weight ?? 3,
          sortOrder: dto.sortOrder ?? 10,
          isActive: dto.isActive ?? true,
        },
      });

      await this.adminAudit.log({
        adminUserId: admin.adminId,
        action: 'QUIZ_QUESTION_CREATED',
        targetType: 'compatibility_quiz_question',
        targetId: created.id,
        metadata: { code: created.code, weight: created.weight },
        ipAddress: ipAddress ?? null,
      });

      return created;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(`Quiz question with code "${code}" already exists.`);
      }
      throw error;
    }
  }

  async updateQuizQuestion(
    admin: AuthenticatedAdmin,
    id: string,
    dto: UpdateQuizQuestionDto,
    ipAddress?: string
  ) {
    const existing = await this.prisma.compatibilityQuizQuestion.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Quiz question not found.');

    const updated = await this.prisma.compatibilityQuizQuestion.update({
      where: { id },
      data: {
        ...(dto.questionAr !== undefined ? { questionAr: dto.questionAr.trim() } : {}),
        ...(dto.questionEn !== undefined ? { questionEn: dto.questionEn.trim() } : {}),
        ...(dto.optionsJson !== undefined
          ? { optionsJson: dto.optionsJson as unknown as Prisma.InputJsonValue }
          : {}),
        ...(dto.weight !== undefined ? { weight: dto.weight } : {}),
        ...(dto.sortOrder !== undefined ? { sortOrder: dto.sortOrder } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    await this.adminAudit.log({
      adminUserId: admin.adminId,
      action: 'QUIZ_QUESTION_UPDATED',
      targetType: 'compatibility_quiz_question',
      targetId: updated.id,
      metadata: { isActive: updated.isActive, weight: updated.weight },
      ipAddress: ipAddress ?? null,
    });

    return updated;
  }

  // ===========================================================================
  // CONTENT FILTER RULES (INSTANT CACHE INVALIDATION) & FLAGGED LOGS
  // ===========================================================================

  async listFilterRules() {
    const rules = await this.prisma.contentFilterRule.findMany({
      orderBy: [{ isActive: 'desc' }, { category: 'asc' }, { pattern: 'asc' }],
    });
    return { rules };
  }

  async createFilterRule(
    admin: AuthenticatedAdmin,
    dto: CreateContentFilterRuleDto,
    ipAddress?: string
  ) {
    if (dto.matchType === ContentFilterMatchType.regex) {
      try {
        new RegExp(dto.pattern, 'i');
      } catch {
        throw new BadRequestException('Invalid regular expression pattern.');
      }
    }

    try {
      const created = await this.prisma.contentFilterRule.create({
        data: {
          pattern: dto.pattern,
          matchType: dto.matchType,
          category: dto.category,
          severity: dto.severity ?? ContentFilterSeverity.block,
          isActive: dto.isActive ?? true,
        },
      });

      // Immediately propagate new rule to live ArabicContentFilterService
      this.contentFilter.invalidateCache();

      await this.adminAudit.log({
        adminUserId: admin.adminId,
        action: 'CONTENT_FILTER_RULE_CREATED',
        targetType: 'content_filter_rule',
        targetId: created.id,
        metadata: {
          pattern: created.pattern,
          matchType: created.matchType,
          category: created.category,
        },
        ipAddress: ipAddress ?? null,
      });

      return created;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException(`Content filter rule "${dto.pattern}" already exists.`);
      }
      throw error;
    }
  }

  async updateFilterRule(
    admin: AuthenticatedAdmin,
    id: string,
    dto: UpdateContentFilterRuleDto,
    ipAddress?: string
  ) {
    const existing = await this.prisma.contentFilterRule.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Content filter rule not found.');

    const nextMatchType = dto.matchType ?? existing.matchType;
    const nextPattern = dto.pattern ?? existing.pattern;
    if (nextMatchType === ContentFilterMatchType.regex) {
      try {
        new RegExp(nextPattern, 'i');
      } catch {
        throw new BadRequestException('Invalid regular expression pattern.');
      }
    }

    const updated = await this.prisma.contentFilterRule.update({
      where: { id },
      data: {
        ...(dto.pattern !== undefined ? { pattern: dto.pattern } : {}),
        ...(dto.matchType !== undefined ? { matchType: dto.matchType } : {}),
        ...(dto.category !== undefined ? { category: dto.category } : {}),
        ...(dto.severity !== undefined ? { severity: dto.severity } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    this.contentFilter.invalidateCache();

    await this.adminAudit.log({
      adminUserId: admin.adminId,
      action: 'CONTENT_FILTER_RULE_UPDATED',
      targetType: 'content_filter_rule',
      targetId: updated.id,
      metadata: { pattern: updated.pattern, isActive: updated.isActive },
      ipAddress: ipAddress ?? null,
    });

    return updated;
  }

  async deleteFilterRule(admin: AuthenticatedAdmin, id: string, ipAddress?: string) {
    const existing = await this.prisma.contentFilterRule.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Content filter rule not found.');

    await this.prisma.contentFilterRule.delete({ where: { id } });
    this.contentFilter.invalidateCache();

    await this.adminAudit.log({
      adminUserId: admin.adminId,
      action: 'CONTENT_FILTER_RULE_DELETED',
      targetType: 'content_filter_rule',
      targetId: id,
      metadata: { pattern: existing.pattern },
      ipAddress: ipAddress ?? null,
    });

    return { deleted: true, id };
  }

  async listFlaggedLogs(query: AdminFlaggedLogsQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const where = query.source ? { source: query.source } : {};

    const [total, rows] = await Promise.all([
      this.prisma.flaggedContentLog.count({ where }),
      this.prisma.flaggedContentLog.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        include: {
          user: {
            select: {
              id: true,
              gender: true,
              countryCode: true,
              status: true,
              profile: { select: { firstName: true } },
            },
          },
        },
      }),
    ]);

    return {
      page,
      limit,
      total,
      items: rows.map((row) => ({
        id: row.id,
        userId: row.userId,
        source: row.source,
        originalText: row.originalText,
        matchedRule: row.matchedRule,
        createdAt: row.createdAt,
        user: {
          id: row.user.id,
          gender: row.user.gender,
          countryCode: row.user.countryCode,
          status: row.user.status,
          firstName: row.user.profile?.firstName ?? null,
        },
      })),
    };
  }
}
