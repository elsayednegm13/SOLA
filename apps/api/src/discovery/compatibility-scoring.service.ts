import { Injectable } from '@nestjs/common';
import {
  CityCode,
  CountryCode,
  MarriageTimelineCode,
  PrayerLevelCode,
} from '@prisma/client';
import {
  findGovernorateByCityCode,
  type CompatibilityBreakdown,
  type CompatibilityBreakdownFactor,
  type LocalizedText,
} from '@sola/shared';

export interface ScoringQuizAnswer {
  questionId: string;
  questionCode: string;
  selectedOptionKey: string;
  weight: number;
}

export interface ScoringUserSnapshot {
  id: string;
  countryCode: CountryCode;
  selfieVerified?: boolean;
  idVerified?: boolean;
  seriousnessScore?: number;
  profile: {
    age: number | null;
    governorateCode?: string | null;
    cityCode: CityCode | null;
    prayerLevel: PrayerLevelCode | null;
    marriageTimeline: MarriageTimelineCode | null;
    values: unknown;
    interests?: string[];
    quizCompleted: boolean;
  } | null;
  privacySettings: {
    travelCityCode: CityCode | null;
  } | null;
  quizAnswers: ScoringQuizAnswer[];
}

export interface CompatibilityAxisDetail {
  key: 'faith_and_values' | 'marriage_timeline' | 'lifestyle_and_family';
  label: LocalizedText;
  score: number;
}

export interface CompatibilityResult {
  overallScore: number;
  details: CompatibilityAxisDetail[];
}

const PRAYER_RANK: Record<PrayerLevelCode, number> = {
  five_daily: 3,
  most_prayers: 2,
  striving: 1,
  occasionally: 0,
};

const TIMELINE_RANK: Record<MarriageTimelineCode, number> = {
  within_6_months: 0,
  six_to_twelve_months: 1,
  within_2_years: 2,
  when_right_match: 1.5,
};

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function extractValues(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .map((v) => v.trim().toLowerCase());
}

@Injectable()
export class CompatibilityScoringService {
  calculateCompatibility(
    viewer: ScoringUserSnapshot,
    candidate: ScoringUserSnapshot
  ): CompatibilityResult {
    const viewerAnswersByCode = new Map(
      viewer.quizAnswers.map((a) => [a.questionCode, a])
    );
    const candidateAnswersByCode = new Map(
      candidate.quizAnswers.map((a) => [a.questionCode, a])
    );

    const bothCompletedQuiz = Boolean(
      viewer.profile?.quizCompleted && candidate.profile?.quizCompleted
    );

    // 1. Faith & Values axis
    let prayerScore = 76;
    if (viewer.profile?.prayerLevel && candidate.profile?.prayerLevel) {
      const diff = Math.abs(
        PRAYER_RANK[viewer.profile.prayerLevel] - PRAYER_RANK[candidate.profile.prayerLevel]
      );
      prayerScore = diff === 0 ? 96 : diff === 1 ? 82 : diff === 2 ? 60 : 38;
    }

    const vValues = extractValues(viewer.profile?.values);
    const cValues = extractValues(candidate.profile?.values);
    let valuesBonus = 0;
    if (vValues.length > 0 && cValues.length > 0) {
      const overlap = vValues.filter((val) => cValues.includes(val)).length;
      const maxOverlap = Math.min(vValues.length, cValues.length);
      valuesBonus = Math.round((overlap / maxOverlap) * 12) - 4; // -4..+8
    }

    let faithScore = prayerScore + valuesBonus;

    // Incorporate values/communication quiz alignment (quiz_conflict_style)
    const vConflict = viewerAnswersByCode.get('quiz_conflict_style');
    const cConflict = candidateAnswersByCode.get('quiz_conflict_style');
    if (vConflict && cConflict) {
      const quizConflictScore =
        vConflict.selectedOptionKey === cConflict.selectedOptionKey ? 98 : 66;
      const quizBlend = bothCompletedQuiz ? Math.min(0.35, vConflict.weight * 0.08) : 0.2;
      faithScore = faithScore * (1 - quizBlend) + quizConflictScore * quizBlend;
    }

    // 2. Marriage Timeline & Age Harmony axis
    let timelineBase = 78;
    if (viewer.profile?.marriageTimeline && candidate.profile?.marriageTimeline) {
      const diff = Math.abs(
        TIMELINE_RANK[viewer.profile.marriageTimeline] -
          TIMELINE_RANK[candidate.profile.marriageTimeline]
      );
      timelineBase = diff === 0 ? 96 : diff <= 0.5 ? 90 : diff <= 1 ? 82 : diff <= 1.5 ? 72 : 58;
    }

    let ageScore = 82;
    if (viewer.profile?.age && candidate.profile?.age) {
      const ageGap = Math.abs(viewer.profile.age - candidate.profile.age);
      ageScore = ageGap <= 4 ? 95 : ageGap <= 7 ? 88 : ageGap <= 10 ? 76 : ageGap <= 15 ? 62 : 45;
    }

    const timelineScore = timelineBase * 0.65 + ageScore * 0.35;

    // 3. Lifestyle & Family axis
    const viewerCity = viewer.privacySettings?.travelCityCode ?? viewer.profile?.cityCode ?? null;
    const candidateCity =
      candidate.privacySettings?.travelCityCode ?? candidate.profile?.cityCode ?? null;

    let locationScore = 72;
    if (viewerCity && candidateCity && viewerCity === candidateCity) {
      locationScore = 94;
    } else if (viewer.countryCode === candidate.countryCode) {
      locationScore = 84;
    } else {
      locationScore = 70;
    }

    let lifestyleScore = locationScore;

    // Incorporate family & living quiz answers weighted by question weight
    const familyCodes = ['quiz_living_setup', 'quiz_family_involvement'];
    let weightedSum = 0;
    let totalWeight = 0;
    for (const code of familyCodes) {
      const va = viewerAnswersByCode.get(code);
      const ca = candidateAnswersByCode.get(code);
      if (va && ca) {
        const w = Math.max(1, va.weight);
        weightedSum += (va.selectedOptionKey === ca.selectedOptionKey ? 98 : 62) * w;
        totalWeight += w;
      }
    }

    if (totalWeight > 0) {
      const quizFamilyAvg = weightedSum / totalWeight;
      const quizBlend = bothCompletedQuiz ? 0.5 : 0.35;
      lifestyleScore = lifestyleScore * (1 - quizBlend) + quizFamilyAvg * quizBlend;
    }

    const faithFinal = clampScore(faithScore);
    const timelineFinal = clampScore(timelineScore);
    const lifestyleFinal = clampScore(lifestyleScore);

    const overallScore = clampScore(
      faithFinal * 0.4 + timelineFinal * 0.3 + lifestyleFinal * 0.3
    );

    return {
      overallScore,
      details: [
        {
          key: 'faith_and_values',
          label: { ar: 'الالتزام والقيم الدينية', en: 'Faith & values' },
          score: faithFinal,
        },
        {
          key: 'marriage_timeline',
          label: { ar: 'المدة المتوقعة للزواج', en: 'Marriage timeline' },
          score: timelineFinal,
        },
        {
          key: 'lifestyle_and_family',
          label: { ar: 'أسلوب الحياة والأسرة', en: 'Lifestyle & family' },
          score: lifestyleFinal,
        },
      ],
    };
  }

  computeCompatibilityBreakdown(
    viewer: ScoringUserSnapshot,
    candidate: ScoringUserSnapshot
  ): CompatibilityBreakdown {
    const result = this.calculateCompatibility(viewer, candidate);

    const prayerMatched = Boolean(
      viewer.profile?.prayerLevel &&
        candidate.profile?.prayerLevel &&
        Math.abs(
          PRAYER_RANK[viewer.profile.prayerLevel] - PRAYER_RANK[candidate.profile.prayerLevel]
        ) <= 1
    );

    const timelineMatched = Boolean(
      viewer.profile?.marriageTimeline &&
        candidate.profile?.marriageTimeline &&
        Math.abs(
          TIMELINE_RANK[viewer.profile.marriageTimeline] -
            TIMELINE_RANK[candidate.profile.marriageTimeline]
        ) <= 1
    );

    const viewerCity = viewer.privacySettings?.travelCityCode ?? viewer.profile?.cityCode ?? null;
    const candidateCity =
      candidate.privacySettings?.travelCityCode ?? candidate.profile?.cityCode ?? null;
    const viewerGov =
      viewer.profile?.governorateCode ??
      (viewerCity ? (findGovernorateByCityCode(viewerCity)?.code ?? null) : null);
    const candidateGov =
      candidate.profile?.governorateCode ??
      (candidateCity ? (findGovernorateByCityCode(candidateCity)?.code ?? null) : null);

    const locationMatched = Boolean(
      (viewerCity && candidateCity && viewerCity === candidateCity) ||
        (viewerGov && candidateGov && viewerGov === candidateGov) ||
        viewer.countryCode === candidate.countryCode
    );

    const ageMatched = Boolean(
      viewer.profile?.age &&
        candidate.profile?.age &&
        Math.abs(viewer.profile.age - candidate.profile.age) <= 7
    );

    const vInterests = new Set(viewer.profile?.interests ?? []);
    const cInterests = candidate.profile?.interests ?? [];
    const sharedInterest = cInterests.some((i) => vInterests.has(i));
    const vValues = new Set(extractValues(viewer.profile?.values));
    const sharedValue = extractValues(candidate.profile?.values).some((v) => vValues.has(v));
    const interestsMatched = sharedInterest || sharedValue;

    const verifiedMatched = Boolean(
      candidate.idVerified ||
        (candidate.selfieVerified && (candidate.seriousnessScore ?? 50) >= 60)
    );

    const factors: CompatibilityBreakdownFactor[] = [
      {
        key: 'prayer',
        labelAr: 'توافق الالتزام بالصلاة',
        labelEn: 'Prayer alignment',
        matched: prayerMatched,
      },
      {
        key: 'timeline',
        labelAr: 'توافق موعد الزواج',
        labelEn: 'Marriage timeline',
        matched: timelineMatched,
      },
      {
        key: 'location',
        labelAr: 'القرب الجغرافي والمدينة',
        labelEn: 'Location & city',
        matched: locationMatched,
      },
      {
        key: 'age_harmony',
        labelAr: 'تقارب الفئة العمرية',
        labelEn: 'Age harmony',
        matched: ageMatched,
      },
      {
        key: 'interests',
        labelAr: 'اهتمامات وقيم مشتركة',
        labelEn: 'Shared interests & values',
        matched: interestsMatched,
      },
      {
        key: 'verified',
        labelAr: 'توثيق وجدية عالية',
        labelEn: 'Verified & serious',
        matched: verifiedMatched,
      },
    ];

    return {
      score: result.overallScore,
      factors,
    };
  }
}
