import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  BILLING_CYCLE_LOOKUPS,
  BUSINESS_RULES,
  CITY_LOOKUPS,
  COUNTRY_LOOKUPS,
  EXPLORE_CATEGORY_LOOKUPS,
  GENDER_LOOKUPS,
  ID_DOC_TYPE_LOOKUPS,
  INTEREST_LOOKUPS,
  MARRIAGE_TIMELINE_LOOKUPS,
  PLAN_TIER_LOOKUPS,
  PRAYER_LEVEL_LOOKUPS,
  PROFILE_LIMITS,
  PROMPT_TEMPLATE_LOOKUPS,
  REPORT_REASON_LOOKUPS,
  SKIN_TONE_LOOKUPS,
} from '@sola/shared';
import { PrismaService } from '../prisma/prisma.service';

@ApiTags('Public Configuration')
@Controller('config')
export class BootstrapConfigController {
  constructor(private readonly prisma: PrismaService) {}

  @Get('bootstrap')
  @ApiOperation({ summary: 'Public bootstrap config: active countries, pricing, lookups, and remote config' })
  @ApiOkResponse({ description: 'Client bootstrap configuration payload' })
  async getBootstrapConfig() {
    const [countryPricing, remoteConfigRows] = await Promise.all([
      this.prisma.countryPricing.findMany({
        where: { isActive: true },
        orderBy: { countryCode: 'asc' },
      }),
      this.prisma.appRemoteConfig.findMany(),
    ]);

    const remoteConfig: Record<string, unknown> = {
      require_icebreaker_before_chat: true,
    };
    for (const row of remoteConfigRows) {
      remoteConfig[row.key] = row.valueJson;
    }

    const countries = countryPricing.map((cp) => {
      const meta = COUNTRY_LOOKUPS[cp.countryCode];
      return {
        countryCode: cp.countryCode,
        dialCode: meta.dialCode,
        flag: meta.flag,
        name: meta.name,
        defaultCity: meta.defaultCity,
        currencyCode: cp.currencyCode,
        currencySymbol: { ar: cp.currencySymbolAr, en: cp.currencySymbolEn },
        pricing: {
          goldMonthly: Number(cp.goldMonthlyPrice),
          goldSixMonths: Number(cp.goldSixMonthsPrice),
          diamondMonthly: Number(cp.diamondMonthlyPrice),
        },
        storeProducts: {
          apple: {
            goldMonthly: cp.appleGoldMonthlyProductId,
            goldSixMonths: cp.appleGoldSixMonthsProductId,
            diamondMonthly: cp.appleDiamondMonthlyProductId,
          },
          google: {
            goldMonthly: cp.googleGoldMonthlyProductId,
            goldSixMonths: cp.googleGoldSixMonthsProductId,
            diamondMonthly: cp.googleDiamondMonthlyProductId,
          },
        },
        enabledWebGateways: cp.enabledWebGateways,
      };
    });

    return {
      countries,
      lookups: {
        cities: Object.values(CITY_LOOKUPS),
        skinTones: Object.values(SKIN_TONE_LOOKUPS),
        prayerLevels: PRAYER_LEVEL_LOOKUPS,
        marriageTimelines: MARRIAGE_TIMELINE_LOOKUPS,
        genders: GENDER_LOOKUPS,
        planTiers: PLAN_TIER_LOOKUPS,
        billingCycles: BILLING_CYCLE_LOOKUPS,
        idDocTypes: ID_DOC_TYPE_LOOKUPS,
        reportReasons: REPORT_REASON_LOOKUPS,
        exploreCategories: Object.values(EXPLORE_CATEGORY_LOOKUPS),
        interests: Object.values(INTEREST_LOOKUPS),
        promptTemplates: Object.values(PROMPT_TEMPLATE_LOOKUPS),
      },
      limits: {
        profile: PROFILE_LIMITS,
        businessRules: {
          freeDailyProposalsLimit: BUSINESS_RULES.FREE_DAILY_PROPOSALS_LIMIT,
          allowedDailyRequestCaps: BUSINESS_RULES.ALLOWED_DAILY_REQUEST_CAPS,
          defaultDailyRequestCap: BUSINESS_RULES.DEFAULT_DAILY_REQUEST_CAP,
        },
      },
      remoteConfig,
    };
  }
}
