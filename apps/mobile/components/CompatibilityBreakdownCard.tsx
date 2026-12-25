import type { CompatibilityBreakdown } from '@sola/shared';
import { CheckCircle2, MinusCircle, Sparkles } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { AppText } from '@/components/AppText';
import { RADIUS } from '@/constants/theme';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';

export interface CompatibilityBreakdownCardProps {
  breakdown: CompatibilityBreakdown;
}

export const CompatibilityBreakdownCard = React.memo(function CompatibilityBreakdownCard({
  breakdown,
}: CompatibilityBreakdownCardProps) {
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();

  const score = Math.min(100, Math.max(0, Math.round(breakdown.score)));
  const factors = breakdown.factors ?? [];
  const matchedCount = factors.filter((f) => f.matched).length;

  const ringSize = 58;
  const strokeWidth = 5;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (circumference * score) / 100;
  const ringColor = score >= 75 ? colors.like : colors.brand;

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.card, borderColor: colors.border },
      ]}
    >
      {/* Header: Ring + Summary */}
      <View
        style={[
          styles.topRow,
          { flexDirection: isRTL ? 'row-reverse' : 'row' },
        ]}
      >
        <View style={styles.ringWrap}>
          <Svg width={ringSize} height={ringSize}>
            <Circle
              cx={ringSize / 2}
              cy={ringSize / 2}
              r={radius}
              stroke={colors.surface}
              strokeWidth={strokeWidth}
              fill="none"
            />
            <Circle
              cx={ringSize / 2}
              cy={ringSize / 2}
              r={radius}
              stroke={ringColor}
              strokeWidth={strokeWidth}
              strokeDasharray={`${circumference} ${circumference}`}
              strokeDashoffset={dashOffset}
              strokeLinecap="round"
              fill="none"
              rotation="-90"
              origin={`${ringSize / 2}, ${ringSize / 2}`}
            />
          </Svg>
          <View style={styles.ringLabel}>
            <AppText latin size={13} weight="bold" color={colors.text}>
              {score}%
            </AppText>
          </View>
        </View>

        <View style={{ flex: 1, gap: 5 }}>
          <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <Sparkles size={14} color={ringColor} />
            <AppText weight="bold" size={14.5} color={colors.text}>
              {language === 'ar' ? 'تفاصيل التوافق بينكما' : 'Compatibility Breakdown'}
            </AppText>
          </View>

          <AppText size={12} color={colors.textSecondary}>
            {language === 'ar'
              ? `تتطابقان في ${matchedCount} من أصل ${factors.length} عوامل أساسية`
              : `Aligned on ${matchedCount} of ${factors.length} key marriage factors`}
          </AppText>

          <View style={[styles.barTrack, { backgroundColor: colors.surface }]}>
            <View
              style={[
                styles.barFill,
                { width: `${score}%`, backgroundColor: ringColor },
              ]}
            />
          </View>
        </View>
      </View>

      {/* Factors List */}
      {factors.length > 0 ? (
        <View style={[styles.factorsList, { borderTopColor: colors.divider }]}>
          {factors.map((factor) => (
            <View
              key={factor.key}
              style={[
                styles.factorRow,
                {
                  backgroundColor: factor.matched ? colors.likeSoft : colors.surface,
                  borderColor: factor.matched ? colors.likeBorder : colors.border,
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                },
              ]}
            >
              {factor.matched ? (
                <CheckCircle2 size={15} color={colors.like} />
              ) : (
                <MinusCircle size={15} color={colors.textMuted} />
              )}
              <AppText
                size={12.5}
                weight={factor.matched ? 'semibold' : 'regular'}
                color={factor.matched ? colors.text : colors.textSecondary}
                style={{ flex: 1 }}
              >
                {language === 'ar' ? factor.labelAr : factor.labelEn}
              </AppText>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 15,
    gap: 13,
  },
  topRow: {
    alignItems: 'center',
    gap: 13,
  },
  ringWrap: {
    width: 58,
    height: 58,
    justifyContent: 'center',
    alignItems: 'center',
  },
  ringLabel: {
    position: 'absolute',
    justifyContent: 'center',
    alignItems: 'center',
  },
  inline: {
    alignItems: 'center',
    gap: 6,
  },
  barTrack: {
    height: 6,
    borderRadius: 3,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 3,
  },
  factorsList: {
    borderTopWidth: 1,
    paddingTop: 11,
    gap: 7,
  },
  factorRow: {
    alignItems: 'center',
    gap: 9,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 11,
    paddingVertical: 8,
  },
});
