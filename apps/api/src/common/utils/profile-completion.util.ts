import { Profile, User } from '@prisma/client';
import type { ProfileStrengthMissingStep, ProfileStrengthSummary } from '@sola/shared';

/**
 * Progressive 19-field completion formula matching Sola profile attributes
 * (including governorate, city, height, weight, and prayer level).
 */
export function calculateProfileCompletionPct(
  user: Pick<User, 'selfieVerified' | 'idVerified'>,
  profile: Partial<Profile> | null | undefined
): number {
  if (!profile) return 0;

  const checks: boolean[] = [
    Boolean(profile.firstName && profile.firstName.trim().length > 0),
    Boolean(profile.age),
    Boolean(profile.governorateCode),
    Boolean(profile.cityCode),
    Boolean(profile.neighborhood && profile.neighborhood.trim().length > 0),
    Boolean(profile.heightCm),
    Boolean(profile.weightKg),
    Boolean(profile.skinTone),
    Boolean(profile.prayerLevel),
    Boolean(profile.religiousPractice && profile.religiousPractice.trim().length > 0),
    Boolean(profile.education && profile.education.trim().length > 0),
    Boolean(profile.occupation && profile.occupation.trim().length > 0),
    Boolean(profile.maritalStatus && profile.maritalStatus.trim().length > 0),
    Boolean(profile.childrenStatus && profile.childrenStatus.trim().length > 0),
    Boolean(profile.marriageTimeline),
    Boolean(profile.bio && profile.bio.trim().length > 15),
    Boolean(user.selfieVerified),
    Boolean(user.idVerified),
    Boolean(profile.voiceBioKey),
  ];

  const completed = checks.filter(Boolean).length;
  return Math.round((completed / checks.length) * 100);
}

/**
 * Actionable 10-step Profile Strength guide returned in GET /api/v1/me
 * to drive profile quality, verification, and match conversion.
 */
export function computeProfileStrength(
  user: Pick<User, 'selfieVerified' | 'idVerified'>,
  profile: Partial<Profile> | null | undefined,
  photosCount: number
): ProfileStrengthSummary {
  const promptCount = Array.isArray(profile?.promptsJson) ? profile.promptsJson.length : 0;
  const interestCount = Array.isArray(profile?.interests) ? profile.interests.length : 0;

  const steps: Array<{
    key: string;
    labelAr: string;
    labelEn: string;
    route: string;
    done: boolean;
  }> = [
    {
      key: 'basics',
      labelAr: 'إكمال الاسم والعمر والموقع',
      labelEn: 'Complete name, age & location',
      route: '/profile-edit',
      done: Boolean(
        profile?.firstName?.trim() &&
          profile?.age &&
          profile?.governorateCode &&
          profile?.cityCode
      ),
    },
    {
      key: 'attributes',
      labelAr: 'تحديد الطول والوزن ومستوى الصلاة',
      labelEn: 'Add height, weight & prayer level',
      route: '/profile-edit',
      done: Boolean(profile?.heightCm && profile?.weightKg && profile?.prayerLevel),
    },
    {
      key: 'photos',
      labelAr: 'إضافة صورة شخصية واحدة على الأقل',
      labelEn: 'Upload at least 1 profile photo',
      route: '/profile-edit',
      done: photosCount >= 1,
    },
    {
      key: 'bio',
      labelAr: 'كتابة نبذة تعريفية واضحة (20 حرفاً فأكثر)',
      labelEn: 'Write a respectful bio (20+ chars)',
      route: '/profile-edit',
      done: Boolean(profile?.bio && profile.bio.trim().length >= 20),
    },
    {
      key: 'interests',
      labelAr: 'اختيار 3 اهتمامات على الأقل',
      labelEn: 'Pick at least 3 interests',
      route: '/profile-edit',
      done: interestCount >= 3,
    },
    {
      key: 'prompts',
      labelAr: 'الإجابة على سؤال تعريفي واحد على الأقل',
      labelEn: 'Answer at least 1 profile prompt',
      route: '/profile-edit',
      done: promptCount >= 1,
    },
    {
      key: 'selfie_verified',
      labelAr: 'إتمام التوثيق بالسيلفي الحي',
      labelEn: 'Complete live selfie verification',
      route: '/verify',
      done: Boolean(user.selfieVerified),
    },
    {
      key: 'id_verified',
      labelAr: 'توثيق الهوية الرسمية لشارة الثقة',
      labelEn: 'Verify government ID for trust badge',
      route: '/verify',
      done: Boolean(user.idVerified),
    },
    {
      key: 'voice_bio',
      labelAr: 'تسجيل نبذة صوتية قصيرة',
      labelEn: 'Record a short voice bio',
      route: '/profile-edit',
      done: Boolean(profile?.voiceBioKey),
    },
    {
      key: 'compatibility_quiz',
      labelAr: 'إكمال اختبار التوافق السريع (30 ثانية)',
      labelEn: 'Complete the 30-second compatibility quiz',
      route: '/quiz',
      done: Boolean(profile?.quizCompleted),
    },
  ];

  const completedCount = steps.filter((s) => s.done).length;
  const totalCount = steps.length;
  const missingSteps: ProfileStrengthMissingStep[] = steps
    .filter((s) => !s.done)
    .map(({ key, labelAr, labelEn, route }) => ({ key, labelAr, labelEn, route }));

  return {
    score: Math.round((completedCount / totalCount) * 100),
    completedCount,
    totalCount,
    missingSteps,
  };
}
