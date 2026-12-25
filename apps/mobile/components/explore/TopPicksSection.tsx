import { CITY_LOOKUPS } from '@sola/shared';
import {
  AlertCircle,
  BadgeCheck,
  Clock,
  RefreshCw,
  Sparkles,
} from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { BlurredPortrait } from '@/components/BlurredPortrait';
import { SkeletonBox } from '@/components/Skeleton';
import { tText } from '@/constants/i18n';
import { RADIUS, Shadows } from '@/constants/theme';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';
import type { ProposalItem } from '@/services/api/discovery.api';

function formatCountdownHms(targetIso: string | null, nowMs: number): string {
  if (!targetIso) return '00:00:00';
  const targetMs = new Date(targetIso).getTime();
  if (Number.isNaN(targetMs)) return '00:00:00';
  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const hrs = Math.floor(diffSec / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export interface TopPicksSectionProps {
  picks: ProposalItem[];
  resetsAt: string | null;
  isLoading: boolean;
  isError?: boolean;
  errorText?: string | null;
  onRetry?: () => void;
  onSelectPick: (pick: ProposalItem) => void;
}

export const TopPicksSection = React.memo(function TopPicksSection({
  picks,
  resetsAt,
  isLoading,
  isError = false,
  errorText = null,
  onRetry,
  onSelectPick,
}: TopPicksSectionProps) {
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!resetsAt) return;
    const id = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(id);
  }, [resetsAt]);

  const countdown = formatCountdownHms(resetsAt, nowMs);
  const displayedPicks = picks.slice(0, 6);

  return (
    <View style={styles.sectionWrap}>
      {/* Header Row with Title & Live HH:MM:SS Countdown */}
      <View style={[styles.headerRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <View style={[styles.titleGroup, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <View style={[styles.iconBadge, { backgroundColor: colors.brandSoft }]}>
            <Sparkles size={16} color={colors.brand} />
          </View>
          <View>
            <AppText weight="bold" size={17} color={colors.text}>
              {language === 'ar' ? 'اختيارات اليوم' : 'Top Picks'}
            </AppText>
            <AppText size={11.5} color={colors.textMuted}>
              {language === 'ar'
                ? 'أعلى 6 ملفات توافقاً وجدية اليوم'
                : 'Your top 6 curated high-compatibility picks'}
            </AppText>
          </View>
        </View>

        {resetsAt ? (
          <View
            style={[
              styles.timerPill,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
                flexDirection: isRTL ? 'row-reverse' : 'row',
              },
            ]}
          >
            <Clock size={12} color={colors.brand} />
            <AppText latin size={11.5} weight="bold" color={colors.text}>
              {countdown}
            </AppText>
          </View>
        ) : null}
      </View>

      {/* Body: Skeleton | Error | Empty | Horizontal 6-Card Strip */}
      {isLoading ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollRow,
            { flexDirection: isRTL ? 'row-reverse' : 'row' },
          ]}
        >
          {[0, 1, 2].map((idx) => (
            <View
              key={idx}
              style={[
                styles.pickCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <SkeletonBox width="100%" height={168} borderRadius={0} />
              <View style={styles.cardBody}>
                <SkeletonBox width="72%" height={14} borderRadius={RADIUS.xs} />
                <SkeletonBox width="52%" height={11} borderRadius={RADIUS.xs} />
              </View>
            </View>
          ))}
        </ScrollView>
      ) : isError ? (
        <View
          style={[
            styles.stateCard,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
              flexDirection: isRTL ? 'row-reverse' : 'row',
            },
          ]}
        >
          <AlertCircle size={18} color={colors.danger} />
          <AppText size={12.5} color={colors.textSecondary} style={{ flex: 1 }}>
            {errorText ??
              (language === 'ar'
                ? 'تعذّر تحميل اختيارات اليوم حالياً.'
                : 'Unable to load Top Picks right now.')}
          </AppText>
          {onRetry ? (
            <Pressable
              onPress={onRetry}
              style={[styles.retryPill, { backgroundColor: colors.brandSoft }]}
            >
              <RefreshCw size={13} color={colors.brand} />
              <AppText size={11.5} weight="bold" color={colors.brand}>
                {language === 'ar' ? 'إعادة' : 'Retry'}
              </AppText>
            </Pressable>
          ) : null}
        </View>
      ) : displayedPicks.length === 0 ? (
        <View
          style={[
            styles.emptyCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <AppText size={12.5} color={colors.textSecondary} align="center">
            {language === 'ar'
              ? 'لا توجد اختيارات إضافية حالياً — تتجدد قائمة اختيارات اليوم عند انتهاء العدّاد.'
              : 'No additional picks right now — fresh daily picks unlock when the timer resets.'}
          </AppText>
        </View>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={[
            styles.scrollRow,
            { flexDirection: isRTL ? 'row-reverse' : 'row' },
          ]}
        >
          {displayedPicks.map((pick) => {
            const photo = pick.photos.find((ph) => ph.isPrimary) ?? pick.photos[0] ?? null;
            const cityCode = pick.effectiveCityCode ?? pick.cityCode;
            const cityLabel = cityCode
              ? tText(CITY_LOOKUPS[cityCode].label, language)
              : null;
            const score = pick.compatibility?.score ?? pick.compatibilityScore;
            const highMatch = score >= 75;

            return (
              <Pressable
                key={pick.userId}
                onPress={() => onSelectPick(pick)}
                style={[
                  styles.pickCard,
                  Shadows.soft,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <View style={styles.photoWrap}>
                  <BlurredPortrait
                    blurredUrl={photo?.blurredUrl ?? null}
                    originalUrl={photo?.originalUrl ?? null}
                    isBlurred={pick.isBlurred}
                    isOnlineNow={pick.isOnlineNow}
                    compact
                    showPrivacyBadge={false}
                    borderRadius={0}
                    style={styles.pickPhoto}
                  />

                  <View
                    style={[
                      styles.scoreBadge,
                      {
                        backgroundColor: highMatch ? colors.like : colors.brand,
                      },
                    ]}
                  >
                    <AppText latin size={10.5} weight="bold" color="#FFFFFF">
                      {score}%
                    </AppText>
                  </View>
                </View>

                <View style={styles.cardBody}>
                  <View
                    style={[
                      styles.nameRow,
                      { flexDirection: isRTL ? 'row-reverse' : 'row' },
                    ]}
                  >
                    <AppText
                      weight="bold"
                      size={14}
                      color={colors.text}
                      numberOfLines={1}
                      style={{ flexShrink: 1 }}
                    >
                      {pick.firstName ?? (language === 'ar' ? 'عضو' : 'Member')}
                      {pick.age ? `، ${pick.age}` : ''}
                    </AppText>
                    {pick.idVerified ? (
                      <BadgeCheck size={14} color={colors.verified} />
                    ) : null}
                  </View>

                  <AppText size={11.5} color={colors.textSecondary} numberOfLines={1}>
                    {cityLabel ?? (language === 'ar' ? 'عضو سولا' : 'Sola Member')}
                  </AppText>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  sectionWrap: {
    gap: 11,
  },
  headerRow: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  titleGroup: {
    alignItems: 'center',
    gap: 9,
    flex: 1,
  },
  iconBadge: {
    width: 34,
    height: 34,
    borderRadius: 11,
    justifyContent: 'center',
    alignItems: 'center',
  },
  timerPill: {
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  scrollRow: {
    gap: 11,
    paddingVertical: 2,
  },
  pickCard: {
    width: 148,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    overflow: 'hidden',
  },
  photoWrap: {
    width: '100%',
    height: 168,
    position: 'relative',
  },
  pickPhoto: {
    width: '100%',
    height: 168,
  },
  scoreBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  cardBody: {
    padding: 10,
    gap: 3,
  },
  nameRow: {
    alignItems: 'center',
    gap: 5,
  },
  stateCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 13,
    alignItems: 'center',
    gap: 10,
  },
  retryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
  },
  emptyCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 14,
  },
});
