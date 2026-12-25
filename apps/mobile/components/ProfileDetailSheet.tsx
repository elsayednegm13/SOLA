import {
  CITY_LOOKUPS,
  INTEREST_LOOKUPS,
  MARRIAGE_TIMELINE_LOOKUPS,
  PRAYER_LEVEL_LOOKUPS,
  PROMPT_TEMPLATE_LOOKUPS,
  SKIN_TONE_LOOKUPS,
} from '@sola/shared';
import { useQuery } from '@tanstack/react-query';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import {
  BadgeCheck,
  Briefcase,
  CalendarClock,
  Crown,
  Eye,
  GraduationCap,
  Heart,
  Lock,
  MapPin,
  MessageSquareQuote,
  MoonStar,
  Pause,
  Play,
  Ruler,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Volume2,
  X,
  Zap,
} from 'lucide-react-native';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { AppText } from '@/components/AppText';
import { BlurredPortrait } from '@/components/BlurredPortrait';
import { CompatibilityBreakdownCard } from '@/components/CompatibilityBreakdownCard';
import { GradientButton } from '@/components/GradientButton';
import { KeyboardSafeModal } from '@/components/KeyboardSafeView';
import { tText } from '@/constants/i18n';
import { Fonts, RADIUS, Shadows } from '@/constants/theme';
import { INTRO_TEMPLATES } from '@/constants/ui-presets';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { DiscoveryApi, type ProposalItem } from '@/services/api/discovery.api';

function DetailVoicePlayer({
  url,
  durationSeconds,
}: {
  url: string;
  durationSeconds: number | null;
}) {
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();
  const player = useAudioPlayer({ uri: url });
  const status = useAudioPlayerStatus(player);

  const isPlaying = status.playing;
  const totalSec = durationSeconds ?? (status.duration ? Math.round(status.duration) : 0);
  const progressRatio =
    status.duration && status.duration > 0
      ? Math.min(1, status.currentTime / status.duration)
      : 0;

  const togglePlay = () => {
    if (isPlaying) {
      player.pause();
    } else {
      if (status.didJustFinish) {
        void player.seekTo(0);
      }
      player.play();
    }
  };

  return (
    <Pressable
      onPress={togglePlay}
      style={[
        styles.voiceCard,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          flexDirection: isRTL ? 'row-reverse' : 'row',
        },
      ]}
    >
      <View
        style={[
          styles.voicePlayCircle,
          { backgroundColor: isPlaying ? colors.brand : colors.like },
        ]}
      >
        {isPlaying ? (
          <Pause size={16} color="#FFFFFF" />
        ) : (
          <Play size={16} color="#FFFFFF" />
        )}
      </View>

      <View style={{ flex: 1, gap: 5 }}>
        <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Volume2 size={13} color={isPlaying ? colors.brand : colors.textSecondary} />
          <AppText size={13} weight="bold" color={colors.text}>
            {language === 'ar' ? 'النبذة الصوتية المحترمة' : 'Respectful Voice Bio'}
          </AppText>
        </View>
        <View style={styles.waveRow}>
          {[8, 15, 11, 19, 10, 17, 13, 9, 16, 12, 18, 10, 14, 8].map((h, i, arr) => {
            const lit = isPlaying && i <= Math.round(progressRatio * arr.length);
            return (
              <View
                key={i}
                style={[
                  styles.waveBar,
                  {
                    height: h,
                    backgroundColor: lit ? colors.brand : colors.borderStrong,
                  },
                ]}
              />
            );
          })}
        </View>
      </View>

      <AppText latin size={12} weight="bold" color={colors.textSecondary}>
        0:{String(totalSec).padStart(2, '0')}
      </AppText>
    </Pressable>
  );
}

interface ProfileDetailSheetProps {
  profile: ProposalItem | null;
  visible: boolean;
  canUsePremium: boolean;
  submittingAction?: boolean;
  requestingReveal?: boolean;
  onClose: () => void;
  onPass: (profile: ProposalItem) => void;
  onSuperLike: (profile: ProposalItem, introSentence?: string) => void;
  onLike: (profile: ProposalItem, introSentence?: string) => void;
  onRequestReveal: (profile: ProposalItem) => void;
  onUpgradePress: () => void;
}

export function ProfileDetailSheet({
  profile,
  visible,
  canUsePremium,
  submittingAction = false,
  requestingReveal = false,
  onClose,
  onPass,
  onSuperLike,
  onLike,
  onRequestReveal,
  onUpgradePress,
}: ProfileDetailSheetProps) {
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [showIntroBox, setShowIntroBox] = useState(false);
  const [introText, setIntroText] = useState('');

  const compatQuery = useQuery({
    queryKey: ['profiles', profile?.userId, 'compatibility'],
    queryFn: () => DiscoveryApi.getCompatibilityReport(profile!.userId),
    enabled: visible && Boolean(profile?.userId) && canUsePremium,
    staleTime: 60_000,
  });

  if (!profile) return null;

  const photos = profile.photos ?? [];
  const safePhotoIdx = Math.min(activePhotoIdx, Math.max(0, photos.length - 1));
  const currentPhoto = photos[safePhotoIdx] ?? null;

  const cityLabel = profile.effectiveCityCode
    ? tText(CITY_LOOKUPS[profile.effectiveCityCode].label, language)
    : profile.cityCode
    ? tText(CITY_LOOKUPS[profile.cityCode].label, language)
    : null;

  const timelineLabel = profile.marriageTimeline
    ? tText(MARRIAGE_TIMELINE_LOOKUPS[profile.marriageTimeline], language)
    : null;

  const prayerLabel = profile.prayerLevel
    ? tText(PRAYER_LEVEL_LOOKUPS[profile.prayerLevel], language)
    : null;

  const skinLabel = profile.skinTone
    ? tText(SKIN_TONE_LOOKUPS[profile.skinTone].label, language)
    : null;

  const name = profile.firstName ?? (language === 'ar' ? 'عضو سولا' : 'Sola Member');

  const trimmedIntro = introText.trim().length >= 10 ? introText.trim() : undefined;
  const effectiveBreakdown = profile.compatibility ?? compatQuery.data?.breakdown ?? null;

  const handleClose = () => {
    setActivePhotoIdx(0);
    setShowIntroBox(false);
    setIntroText('');
    onClose();
  };

  return (
    <KeyboardSafeModal
      visible={visible}
      onClose={handleClose}
      variant="sheet"
      maxHeight="92%"
      contentStyle={styles.sheetOuter}
    >
      <View
        style={[
          styles.sheet,
          { backgroundColor: colors.bg },
        ]}
      >
          {/* Sheet handle + header */}
          <View style={styles.handleWrap}>
            <View style={[styles.handle, { backgroundColor: colors.borderStrong }]} />
          </View>

          <View
            style={[
              styles.sheetHeader,
              { borderBottomColor: colors.divider, flexDirection: isRTL ? 'row-reverse' : 'row' },
            ]}
          >
            <View style={[styles.inline, { flex: 1, flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <AppText weight="bold" size={19} color={colors.text} numberOfLines={1}>
                {name}
                {profile.age ? `، ${profile.age}` : ''}
              </AppText>
              {profile.idVerified ? <BadgeCheck size={18} color={colors.verified} /> : null}
              {profile.isOnlineNow ? (
                <View style={[styles.onlineBadge, { backgroundColor: colors.likeSoft }]}>
                  <View style={[styles.onlineDot, { backgroundColor: colors.like }]} />
                  <AppText size={11} weight="bold" color={colors.like}>
                    {language === 'ar' ? 'نشط الآن' : 'Active'}
                  </AppText>
                </View>
              ) : null}
            </View>

            <Pressable
              onPress={handleClose}
              style={[
                styles.closeBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
              accessibilityLabel="Close details"
            >
              <X size={19} color={colors.text} />
            </Pressable>
          </View>

          <ScrollView
            contentContainerStyle={styles.scroll}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {/* Full Photo Gallery with Story Bars */}
            <View style={styles.galleryWrap}>
              <BlurredPortrait
                blurredUrl={currentPhoto?.blurredUrl ?? null}
                originalUrl={currentPhoto?.originalUrl ?? null}
                isBlurred={profile.isBlurred}
                isVerified={profile.idVerified}
                isOnlineNow={profile.isOnlineNow}
                isBoosted={profile.isBoosted}
                borderRadius={RADIUS.xl}
                style={styles.heroPhoto}
                onRequestReveal={
                  profile.isBlurred && profile.revealStatus !== 'requested'
                    ? () => onRequestReveal(profile)
                    : undefined
                }
                revealRequestLabel={
                  requestingReveal
                    ? language === 'ar'
                      ? 'جاري إرسال الطلب...'
                      : 'Requesting...'
                    : undefined
                }
              />

              {photos.length > 1 && (
                <View style={styles.photoDots}>
                  {photos.map((ph, idx) => (
                    <Pressable
                      key={ph.id}
                      onPress={() => setActivePhotoIdx(idx)}
                      style={[
                        styles.photoDot,
                        {
                          backgroundColor:
                            idx === safePhotoIdx ? '#FFFFFF' : 'rgba(255,255,255,0.42)',
                        },
                      ]}
                    />
                  ))}
                </View>
              )}

              {profile.isBlurred && profile.revealStatus !== 'approved' && (
                <Pressable
                  disabled={requestingReveal || profile.revealStatus === 'requested'}
                  onPress={() => onRequestReveal(profile)}
                  style={[
                    styles.revealStrip,
                    {
                      backgroundColor:
                        profile.revealStatus === 'requested'
                          ? colors.surface
                          : colors.brandSoft,
                      borderColor:
                        profile.revealStatus === 'requested'
                          ? colors.border
                          : colors.brandBorder,
                      flexDirection: isRTL ? 'row-reverse' : 'row',
                    },
                  ]}
                >
                  {profile.revealStatus === 'requested' ? (
                    <Lock size={15} color={colors.textSecondary} />
                  ) : (
                    <Eye size={15} color={colors.brand} />
                  )}
                  <AppText
                    size={12.5}
                    weight="bold"
                    color={
                      profile.revealStatus === 'requested' ? colors.textSecondary : colors.brand
                    }
                  >
                    {profile.revealStatus === 'requested'
                      ? language === 'ar'
                        ? 'تم إرسال طلب إظهار الصورة — بانتظار موافقة صاحبها'
                        : 'Photo reveal requested — awaiting owner approval'
                      : language === 'ar'
                      ? 'طلب إظهار الصورة الواضحة'
                      : 'Request Clear Photo Reveal'}
                  </AppText>
                </Pressable>
              )}
            </View>

            {/* Quick Headline Badges */}
            <View style={[styles.chipsRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <View
                style={[
                  styles.metaPill,
                  { backgroundColor: colors.brandSoft, borderColor: colors.brandBorder },
                ]}
              >
                <Sparkles size={13} color={colors.brand} />
                <AppText latin size={12} weight="bold" color={colors.brand}>
                  {profile.compatibilityScore}% {language === 'ar' ? 'توافق' : 'Match'}
                </AppText>
              </View>

              <View
                style={[
                  styles.metaPill,
                  { backgroundColor: colors.likeSoft, borderColor: colors.likeBorder },
                ]}
              >
                <ShieldCheck size={13} color={colors.like} />
                <AppText size={12} weight="bold" color={colors.like}>
                  {language === 'ar'
                    ? `جدية ${profile.seriousnessScore}%`
                    : `${profile.seriousnessScore}% Serious`}
                </AppText>
              </View>

              {profile.isBoosted ? (
                <View
                  style={[
                    styles.metaPill,
                    { backgroundColor: colors.boostSoft, borderColor: colors.boostBorder },
                  ]}
                >
                  <Zap size={13} color={colors.boost} fill={colors.boost} />
                  <AppText size={12} weight="bold" color={colors.boost}>
                    {language === 'ar' ? 'ظهور مميز' : 'Boosted'}
                  </AppText>
                </View>
              ) : null}

              {cityLabel ? (
                <View
                  style={[
                    styles.metaPill,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <MapPin size={13} color={colors.textSecondary} />
                  <AppText size={12} weight="semibold" color={colors.text}>
                    {cityLabel}
                    {profile.neighborhood ? ` • ${profile.neighborhood}` : ''}
                  </AppText>
                </View>
              ) : null}
            </View>

            {/* Real Voice Bio (expo-audio) */}
            {profile.voiceBio?.url ? (
              <DetailVoicePlayer
                url={profile.voiceBio.url}
                durationSeconds={profile.voiceBio.durationSeconds}
              />
            ) : null}

            {/* Bio */}
            {profile.bio ? (
              <View
                style={[
                  styles.sectionCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <AppText weight="bold" size={14} color={colors.textMuted}>
                  {language === 'ar' ? 'نبذة شخصية' : 'About'}
                </AppText>
                <AppText size={14.5} color={colors.text} lineHeight={23}>
                  {profile.bio}
                </AppText>
              </View>
            ) : null}

            {/* Editorial Profile Prompts (Phase 9A) */}
            {profile.prompts && profile.prompts.length > 0 ? (
              <View style={{ gap: 10 }}>
                {profile.prompts.map((item) => {
                  const tpl = PROMPT_TEMPLATE_LOOKUPS[item.promptCode];
                  if (!tpl) return null;
                  return (
                    <View
                      key={item.promptCode}
                      style={[
                        styles.promptCard,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}
                    >
                      <View
                        style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
                      >
                        <MessageSquareQuote size={14} color={colors.brand} />
                        <AppText size={12.5} weight="bold" color={colors.textSecondary} style={{ flex: 1 }}>
                          {tText(tpl.prompt, language)}
                        </AppText>
                      </View>
                      <AppText size={15} weight="semibold" color={colors.text} lineHeight={24}>
                        “{item.answer}”
                      </AppText>
                    </View>
                  );
                })}
              </View>
            ) : null}

            {/* Interests Chips (Phase 9A) */}
            {profile.interests && profile.interests.length > 0 ? (
              <View
                style={[
                  styles.sectionCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <AppText weight="bold" size={14} color={colors.textMuted}>
                  {language === 'ar' ? 'الاهتمامات' : 'Interests'}
                </AppText>
                <View style={[styles.chipsRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  {profile.interests.map((code) => {
                    const lookup = INTEREST_LOOKUPS[code];
                    if (!lookup) return null;
                    return (
                      <View
                        key={code}
                        style={[
                          styles.interestPill,
                          { backgroundColor: colors.surface, borderColor: colors.border },
                        ]}
                      >
                        <AppText size={12.5} weight="semibold" color={colors.text}>
                          {tText(lookup.label, language)}
                        </AppText>
                      </View>
                    );
                  })}
                </View>
              </View>
            ) : null}

            {/* Specs & Marriage Details */}
            <View
              style={[
                styles.sectionCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <AppText weight="bold" size={14} color={colors.textMuted}>
                {language === 'ar' ? 'المواصفات والجدية للزواج' : 'Basics & Marriage Intent'}
              </AppText>
              <View style={{ gap: 9 }}>
                {timelineLabel ? (
                  <View style={[styles.specRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                    <CalendarClock size={16} color={colors.brand} />
                    <AppText size={13.5} color={colors.text} style={{ flex: 1 }}>
                      {timelineLabel}
                    </AppText>
                  </View>
                ) : null}
                {prayerLabel ? (
                  <View style={[styles.specRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                    <MoonStar size={16} color={colors.like} />
                    <AppText size={13.5} color={colors.text} style={{ flex: 1 }}>
                      {prayerLabel}
                      {profile.religiousPractice ? ` • ${profile.religiousPractice}` : ''}
                    </AppText>
                  </View>
                ) : null}
                {profile.occupation ? (
                  <View style={[styles.specRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                    <Briefcase size={16} color={colors.textSecondary} />
                    <AppText size={13.5} color={colors.text} style={{ flex: 1 }}>
                      {profile.occupation}
                    </AppText>
                  </View>
                ) : null}
                {profile.education ? (
                  <View style={[styles.specRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                    <GraduationCap size={16} color={colors.textSecondary} />
                    <AppText size={13.5} color={colors.text} style={{ flex: 1 }}>
                      {profile.education}
                    </AppText>
                  </View>
                ) : null}
                {(profile.heightCm || profile.weightKg || skinLabel) ? (
                  <View style={[styles.specRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                    <Ruler size={16} color={colors.textSecondary} />
                    <AppText size={13.5} color={colors.text} style={{ flex: 1 }}>
                      {[
                        profile.heightCm
                          ? `${profile.heightCm} ${language === 'ar' ? 'سم' : 'cm'}`
                          : null,
                        profile.weightKg
                          ? `${profile.weightKg} ${language === 'ar' ? 'كجم' : 'kg'}`
                          : null,
                        skinLabel,
                      ]
                        .filter(Boolean)
                        .join(' • ')}
                    </AppText>
                  </View>
                ) : null}
                {profile.maritalStatus || profile.childrenStatus ? (
                  <View style={[styles.specRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                    <Heart size={16} color={colors.textSecondary} />
                    <AppText size={13.5} color={colors.text} style={{ flex: 1 }}>
                      {[profile.maritalStatus, profile.childrenStatus].filter(Boolean).join(' • ')}
                    </AppText>
                  </View>
                ) : null}
              </View>
            </View>

            {/* Detailed Compatibility Factors Card (Phase 13) */}
            {effectiveBreakdown ? (
              <CompatibilityBreakdownCard breakdown={effectiveBreakdown} />
            ) : null}

            {/* 3-Axis Compatibility Breakdown */}
            <View
              style={[
                styles.sectionCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <AppText weight="bold" size={14} color={colors.text}>
                  {language === 'ar' ? 'تقرير التوافق المفصّل (3 محاور)' : '3-Axis Compatibility'}
                </AppText>
                <AppText latin weight="bold" size={14} color={colors.brand}>
                  {compatQuery.data?.overallScore ?? profile.compatibilityScore}%
                </AppText>
              </View>

              {!canUsePremium ? (
                <Pressable
                  onPress={() => {
                    handleClose();
                    onUpgradePress();
                  }}
                  style={[
                    styles.upgradeGateRow,
                    {
                      backgroundColor: colors.goldSoft,
                      borderColor: colors.goldBorder,
                      flexDirection: isRTL ? 'row-reverse' : 'row',
                    },
                  ]}
                >
                  <Crown size={18} color={colors.goldDeep} />
                  <AppText size={12.5} weight="bold" color={colors.goldDeep} style={{ flex: 1 }}>
                    {language === 'ar'
                      ? 'افتح تقرير التوافق الكامل بالباقة الذهبية (ومجاناً للفتيات الموثّقات)'
                      : 'Unlock full 3-axis compatibility with Sola Gold (free for verified women)'}
                  </AppText>
                </Pressable>
              ) : compatQuery.isLoading ? (
                <ActivityIndicator color={colors.brand} />
              ) : compatQuery.data ? (
                <View style={{ gap: 10 }}>
                  {compatQuery.data.details.map((axis) => (
                    <View key={axis.key} style={{ gap: 5 }}>
                      <View
                        style={[
                          styles.rowBetween,
                          { flexDirection: isRTL ? 'row-reverse' : 'row' },
                        ]}
                      >
                        <AppText size={12.5} weight="semibold" color={colors.textSecondary}>
                          {tText(axis.label, language)}
                        </AppText>
                        <AppText latin size={12.5} weight="bold" color={colors.text}>
                          {axis.score}%
                        </AppText>
                      </View>
                      <View style={[styles.axisTrack, { backgroundColor: colors.surface }]}>
                        <View
                          style={[
                            styles.axisFill,
                            {
                              width: `${Math.min(100, Math.max(0, axis.score))}%`,
                              backgroundColor:
                                axis.score >= 75 ? colors.like : colors.brand,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  ))}
                </View>
              ) : null}
            </View>

            {/* Optional Respectful Intro Sentence Composer */}
            <View
              style={[
                styles.sectionCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Pressable
                onPress={() => setShowIntroBox((v) => !v)}
                style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
              >
                <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <Send size={15} color={colors.brand} />
                  <AppText weight="bold" size={13.5} color={colors.text}>
                    {language === 'ar'
                      ? 'إضافة جملة تعارف محترمة مع الإعجاب (اختياري)'
                      : 'Attach a respectful intro note (optional)'}
                  </AppText>
                </View>
              </Pressable>

              {showIntroBox && (
                <View style={{ gap: 9 }}>
                  <View style={[styles.chipsRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                    {INTRO_TEMPLATES.map((tpl, idx) => (
                      <Pressable
                        key={idx}
                        onPress={() => setIntroText(tText(tpl, language))}
                        style={[
                          styles.tplChip,
                          { backgroundColor: colors.surface, borderColor: colors.border },
                        ]}
                      >
                        <AppText size={11.5} color={colors.textSecondary} numberOfLines={2}>
                          {tText(tpl, language)}
                        </AppText>
                      </Pressable>
                    ))}
                  </View>
                  <TextInput
                    value={introText}
                    onChangeText={(t) => setIntroText(t.slice(0, 180))}
                    multiline
                    maxLength={180}
                    placeholder={
                      language === 'ar'
                        ? 'اكتب تحية محترمة (10–180 حرفاً، بدون أرقام تواصل)...'
                        : 'Write a respectful intro (10–180 chars, no phone numbers)...'
                    }
                    placeholderTextColor={colors.textMuted}
                    style={[
                      styles.introInput,
                      {
                        backgroundColor: colors.inputBg,
                        borderColor: colors.borderStrong,
                        color: colors.text,
                        textAlign: isRTL ? 'right' : 'left',
                        fontFamily: language === 'ar' ? Fonts.ar.regular : Fonts.en.regular,
                      },
                    ]}
                  />
                </View>
              )}
            </View>
          </ScrollView>

          {/* Bottom 3-Button Action Bar (Nope / Super Like / Like) */}
          <View
            style={[
              styles.bottomActions,
              { backgroundColor: colors.bg, borderTopColor: colors.divider },
            ]}
          >
            <Pressable
              disabled={submittingAction}
              onPress={() => {
                handleClose();
                onPass(profile);
              }}
              style={[
                styles.circleActionLg,
                Shadows.card,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
              accessibilityLabel="Pass"
            >
              <X size={26} color={colors.nope} strokeWidth={2.8} />
            </Pressable>

            <Pressable
              disabled={submittingAction}
              onPress={() => {
                const note = trimmedIntro;
                handleClose();
                onSuperLike(profile, note);
              }}
              style={[
                styles.circleActionMd,
                Shadows.card,
                { backgroundColor: colors.card, borderColor: colors.verifiedBorder },
              ]}
              accessibilityLabel="Super Like"
            >
              <Star size={22} color={colors.superLike} fill={colors.superLike} />
            </Pressable>

            <Pressable
              disabled={submittingAction}
              onPress={() => {
                const note = trimmedIntro;
                handleClose();
                onLike(profile, note);
              }}
              style={[
                styles.circleActionLg,
                Shadows.card,
                { backgroundColor: colors.card, borderColor: colors.likeBorder },
              ]}
              accessibilityLabel="Like"
            >
              <Heart size={26} color={colors.like} fill={colors.like} />
            </Pressable>

            {trimmedIntro ? (
              <View style={{ flex: 1 }}>
                <GradientButton
                  title={language === 'ar' ? 'إرسال مع الجملة' : 'Send with Note'}
                  variant="primary"
                  size="md"
                  loading={submittingAction}
                  onPress={() => {
                    const note = trimmedIntro;
                    handleClose();
                    onLike(profile, note);
                  }}
                />
              </View>
            ) : null}
          </View>
        </View>
    </KeyboardSafeModal>
  );
}

const styles = StyleSheet.create({
  sheetOuter: {
    height: '90%',
  },
  sheet: {
    flex: 1,
    overflow: 'hidden',
  },
  handleWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 4,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
  },
  sheetHeader: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scroll: {
    padding: 16,
    paddingBottom: 28,
    gap: 14,
  },
  galleryWrap: {
    gap: 8,
  },
  heroPhoto: {
    width: '100%',
    height: 360,
  },
  photoDots: {
    position: 'absolute',
    top: 12,
    left: 16,
    right: 16,
    flexDirection: 'row',
    gap: 5,
  },
  photoDot: {
    flex: 1,
    height: 3.5,
    borderRadius: 2,
  },
  revealStrip: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  inline: {
    alignItems: 'center',
    gap: 6,
  },
  rowBetween: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  onlineBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: RADIUS.pill,
  },
  onlineDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  chipsRow: {
    flexWrap: 'wrap',
    gap: 8,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  voiceCard: {
    alignItems: 'center',
    gap: 12,
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 12,
  },
  voicePlayCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  waveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 20,
  },
  waveBar: {
    width: 3,
    borderRadius: 2,
  },
  sectionCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 15,
    gap: 10,
  },
  promptCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 15,
    gap: 8,
  },
  interestPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  specRow: {
    alignItems: 'center',
    gap: 9,
  },
  upgradeGateRow: {
    alignItems: 'center',
    gap: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 12,
  },
  axisTrack: {
    height: 7,
    borderRadius: 4,
    overflow: 'hidden',
  },
  axisFill: {
    height: '100%',
    borderRadius: 4,
  },
  tplChip: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  introInput: {
    minHeight: 74,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5,
    textAlignVertical: 'top',
  },
  bottomActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopWidth: 1,
  },
  circleActionLg: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 1.2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  circleActionMd: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1.2,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
