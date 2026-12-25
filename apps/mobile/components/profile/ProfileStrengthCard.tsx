import type { ProfileStrengthMissingStep, ProfileStrengthSummary } from '@sola/shared';
import { router } from 'expo-router';
import {
  BadgeCheck,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Mic,
  Pencil,
  ShieldCheck,
  Sparkles,
} from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { RADIUS, Shadows } from '@/constants/theme';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';

export interface ProfileStrengthCardProps {
  strength: ProfileStrengthSummary;
}

function navigateToStep(step: ProfileStrengthMissingStep) {
  if (step.route === '/verify') {
    router.push('/verify');
    return;
  }
  if (step.route === '/quiz' || step.key === 'compatibility_quiz') {
    router.push({ pathname: '/(tabs)/explore', params: { openQuiz: '1' } });
    return;
  }
  router.push('/profile-edit');
}

export const ProfileStrengthCard = React.memo(function ProfileStrengthCard({
  strength,
}: ProfileStrengthCardProps) {
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();
  const Chevron = isRTL ? ChevronLeft : ChevronRight;

  const score = Math.min(100, Math.max(0, Math.round(strength.score)));
  const isComplete = score >= 100 || strength.missingSteps.length === 0;

  if (isComplete) {
    return (
      <View
        style={[
          styles.completeBadge,
          {
            backgroundColor: colors.likeSoft,
            borderColor: colors.likeBorder,
            flexDirection: isRTL ? 'row-reverse' : 'row',
          },
        ]}
      >
        <CheckCircle2 size={18} color={colors.like} />
        <View style={{ flex: 1 }}>
          <AppText weight="bold" size={13.5} color={colors.like}>
            {language === 'ar'
              ? 'قوة ملفك مكتملة 100% — ظهورك في أفضل مستوى'
              : 'Profile Strength 100% — Maximum Match Quality'}
          </AppText>
        </View>
        <View style={[styles.completeCountPill, { backgroundColor: colors.card }]}>
          <AppText latin size={11} weight="bold" color={colors.like}>
            {strength.completedCount}/{strength.totalCount}
          </AppText>
        </View>
      </View>
    );
  }

  const nextSteps = strength.missingSteps.slice(0, 3);
  const barColor = score >= 80 ? colors.like : colors.brand;

  const renderStepIcon = (step: ProfileStrengthMissingStep) => {
    if (step.route === '/verify') {
      return <BadgeCheck size={14} color={colors.verified} />;
    }
    if (step.route === '/quiz' || step.key === 'compatibility_quiz') {
      return <Sparkles size={14} color={colors.goldDeep} />;
    }
    if (step.key === 'photos') {
      return <Camera size={14} color={colors.brand} />;
    }
    if (step.key === 'voice_bio') {
      return <Mic size={14} color={colors.like} />;
    }
    return <Pencil size={14} color={colors.brand} />;
  };

  return (
    <View
      style={[
        styles.card,
        Shadows.soft,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      {/* Top Row */}
      <View style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <View style={[styles.iconWrap, { backgroundColor: colors.brandSoft }]}>
            <ShieldCheck size={16} color={colors.brand} />
          </View>
          <View>
            <AppText weight="bold" size={14.5} color={colors.text}>
              {language === 'ar' ? 'قوة الملف الشخصي' : 'Profile Strength'}
            </AppText>
            <AppText size={11.5} color={colors.textMuted}>
              {language === 'ar'
                ? `مكتمل ${strength.completedCount} من ${strength.totalCount} خطوات`
                : `${strength.completedCount} of ${strength.totalCount} steps complete`}
            </AppText>
          </View>
        </View>

        <View
          style={[
            styles.scorePill,
            {
              backgroundColor: score >= 80 ? colors.likeSoft : colors.brandSoft,
              borderColor: score >= 80 ? colors.likeBorder : colors.brandBorder,
            },
          ]}
        >
          <AppText latin size={13} weight="bold" color={barColor}>
            {score}%
          </AppText>
        </View>
      </View>

      {/* Progress Track */}
      <View style={[styles.track, { backgroundColor: colors.surface }]}>
        <View
          style={[
            styles.fill,
            {
              width: `${score}%`,
              backgroundColor: barColor,
            },
          ]}
        />
      </View>

      {/* Up to 3 Actionable Next-Step Chips */}
      <View style={styles.stepsList}>
        {nextSteps.map((step) => (
          <Pressable
            key={step.key}
            onPress={() => navigateToStep(step)}
            style={[
              styles.stepChip,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                flexDirection: isRTL ? 'row-reverse' : 'row',
              },
            ]}
          >
            <View style={[styles.stepIconBox, { backgroundColor: colors.card }]}>
              {renderStepIcon(step)}
            </View>
            <AppText
              size={12.5}
              weight="semibold"
              color={colors.text}
              numberOfLines={1}
              style={{ flex: 1 }}
            >
              {language === 'ar' ? step.labelAr : step.labelEn}
            </AppText>
            <Chevron size={15} color={colors.textMuted} />
          </Pressable>
        ))}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  completeBadge: {
    alignItems: 'center',
    gap: 10,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  completeCountPill: {
    borderRadius: RADIUS.pill,
    paddingHorizontal: 9,
    paddingVertical: 3,
  },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 15,
    gap: 11,
  },
  rowBetween: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  inline: {
    alignItems: 'center',
    gap: 9,
    flex: 1,
  },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scorePill: {
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 4,
  },
  track: {
    height: 7,
    borderRadius: 4,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 4,
  },
  stepsList: {
    gap: 7,
  },
  stepChip: {
    alignItems: 'center',
    gap: 9,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  stepIconBox: {
    width: 26,
    height: 26,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
