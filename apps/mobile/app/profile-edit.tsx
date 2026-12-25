import {
  MARRIAGE_TIMELINE_CODES,
  MARRIAGE_TIMELINE_LOOKUPS,
  PRAYER_LEVEL_CODES,
  PRAYER_LEVEL_LOOKUPS,
  PROFILE_LIMITS,
  SKIN_TONE_CODES,
  SKIN_TONE_LOOKUPS,
  findGovernorateByCityCode,
  type CityCode,
  type CountryCode,
  type GovernorateCode,
  type InterestCode,
  type MarriageTimelineCode,
  type PrayerLevelCode,
  type PromptTemplateCode,
  type SkinToneCode,
} from '@sola/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  MapPin,
  MoonStar,
  RefreshCw,
  Ruler,
  Sparkles,
} from 'lucide-react-native';
import React, { type ComponentRef, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { AppConfirmModal } from '@/components/AppConfirmModal';
import { AppText } from '@/components/AppText';
import { GradientButton } from '@/components/GradientButton';
import { KeyboardSafeScrollView } from '@/components/KeyboardSafeView';
import { LocationCascadePicker } from '@/components/LocationCascadePicker';
import { ProfileInterestsPromptsSection } from '@/components/profile-edit/ProfileInterestsPromptsSection';
import { ProfilePhotosManager } from '@/components/profile-edit/ProfilePhotosManager';
import { ScreenShell } from '@/components/ScreenShell';
import { VoiceBioCard } from '@/components/VoiceBioCard';
import { tText } from '@/constants/i18n';
import { Fonts, RADIUS } from '@/constants/theme';
import { useScreenProtection } from '@/hooks/useScreenProtection';
import { useAuth } from '@/providers/AuthProvider';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import { MediaApi, type UserPhotoItem } from '@/services/api/media.api';
import { ProfileApi, type ProfilePromptItem } from '@/services/api/profile.api';
import { translateApiError } from '@/services/api-client';
import { QueryKeys } from '@/services/query-keys';

export default function ProfileEditScreen() {
  useScreenProtection({ screenKey: 'sola_profile_edit_screen' });

  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();
  const { isAuthenticated } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);

  const meQuery = useQuery({
    queryKey: QueryKeys.me,
    queryFn: () => ProfileApi.getMe(),
    enabled: isAuthenticated,
  });

  const photosQuery = useQuery({
    queryKey: QueryKeys.myPhotos,
    queryFn: () => MediaApi.getMyPhotos(),
    enabled: isAuthenticated,
  });

  const myUserId = meQuery.data?.user.id;
  const resolvedMediaQuery = useQuery({
    queryKey: ['profiles', myUserId, 'photos'],
    queryFn: () => MediaApi.getProfilePhotos(myUserId!),
    enabled: Boolean(myUserId),
  });

  const [draft, setDraft] = useState<{
    firstName?: string;
    age?: string;
    heightCm?: string;
    weightKg?: string;
    skinTone?: SkinToneCode;
    governorateCode?: GovernorateCode | null;
    cityCode?: CityCode | null;
    neighborhood?: string;
    prayerLevel?: PrayerLevelCode;
    religiousPractice?: string;
    education?: string;
    occupation?: string;
    maritalStatus?: string;
    childrenStatus?: string;
    marriageTimeline?: MarriageTimelineCode;
    bio?: string;
    interests?: InterestCode[];
    prompts?: ProfilePromptItem[];
  }>({});

  const [fieldErrors, setFieldErrors] = useState<{
    firstName?: string;
    age?: string;
    governorate?: string;
    city?: string;
    heightCm?: string;
    weightKg?: string;
    prayerLevel?: string;
  }>({});

  const clearFieldError = (key: keyof typeof fieldErrors) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const p = meQuery.data?.profile;
  const profileCountry: CountryCode = meQuery.data?.user.countryCode ?? 'QA';
  const firstName = draft.firstName ?? (p?.firstName ?? '');
  const age = draft.age ?? (p?.age ? String(p.age) : '');
  const heightCm = draft.heightCm ?? (p?.heightCm ? String(p.heightCm) : '');
  const weightKg = draft.weightKg ?? (p?.weightKg ? String(p.weightKg) : '');
  const skinTone = draft.skinTone ?? (p?.skinTone ?? undefined);
  const governorateCode: GovernorateCode | null =
    draft.governorateCode !== undefined
      ? draft.governorateCode
      : p?.governorateCode ??
        (p?.cityCode ? findGovernorateByCityCode(p.cityCode)?.code ?? null : null);
  const cityCode: CityCode | null =
    draft.cityCode !== undefined ? draft.cityCode : (p?.cityCode ?? null);
  const neighborhood = draft.neighborhood ?? (p?.neighborhood ?? '');
  const prayerLevel = draft.prayerLevel ?? (p?.prayerLevel ?? undefined);
  const religiousPractice = draft.religiousPractice ?? (p?.religiousPractice ?? '');
  const education = draft.education ?? (p?.education ?? '');
  const occupation = draft.occupation ?? (p?.occupation ?? '');
  const maritalStatus = draft.maritalStatus ?? (p?.maritalStatus ?? '');
  const childrenStatus = draft.childrenStatus ?? (p?.childrenStatus ?? '');
  const marriageTimeline: MarriageTimelineCode =
    draft.marriageTimeline ?? (p?.marriageTimeline ?? 'six_to_twelve_months');
  const bio = draft.bio ?? (p?.bio ?? '');
  const interests: InterestCode[] = draft.interests ?? (p?.interests ?? []);
  const prompts: ProfilePromptItem[] = draft.prompts ?? (p?.prompts ?? []);

  const [promptPickerOpen, setPromptPickerOpen] = useState(false);
  const [photoToDeleteId, setPhotoToDeleteId] = useState<string | null>(null);
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const toggleInterest = (code: InterestCode) => {
    const exists = interests.includes(code);
    if (exists) {
      setDraft((prev) => ({ ...prev, interests: interests.filter((c) => c !== code) }));
      return;
    }
    if (interests.length >= PROFILE_LIMITS.MAX_INTERESTS) {
      toast.error(
        language === 'ar'
          ? `يمكنك اختيار حتى ${PROFILE_LIMITS.MAX_INTERESTS} اهتمامات فقط.`
          : `You can pick up to ${PROFILE_LIMITS.MAX_INTERESTS} interests.`
      );
      return;
    }
    setDraft((prev) => ({ ...prev, interests: [...interests, code] }));
  };

  const addPromptTemplate = (promptCode: PromptTemplateCode) => {
    if (prompts.length >= PROFILE_LIMITS.MAX_PROMPTS) return;
    if (prompts.some((item) => item.promptCode === promptCode)) return;
    setDraft((prev) => ({
      ...prev,
      prompts: [...prompts, { promptCode, answer: '' }],
    }));
    setPromptPickerOpen(false);
  };

  const updatePromptAnswer = (promptCode: PromptTemplateCode, answer: string) => {
    setDraft((prev) => ({
      ...prev,
      prompts: prompts.map((item) =>
        item.promptCode === promptCode
          ? { ...item, answer: answer.slice(0, PROFILE_LIMITS.MAX_PROMPT_ANSWER_LENGTH) }
          : item
      ),
    }));
  };

  const removePrompt = (promptCode: PromptTemplateCode) => {
    setDraft((prev) => ({
      ...prev,
      prompts: prompts.filter((item) => item.promptCode !== promptCode),
    }));
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const parsedAge = parseInt(age, 10);
      const parsedHeight = parseInt(heightCm, 10);
      const parsedWeight = parseInt(weightKg, 10);

      // Validate prompt lengths cleanly before sending
      const normalizedPrompts: ProfilePromptItem[] = [];
      for (const item of prompts) {
        const trimmed = item.answer.trim();
        if (!trimmed) continue;
        if (trimmed.length < PROFILE_LIMITS.MIN_PROMPT_ANSWER_LENGTH) {
          throw new Error(
            language === 'ar'
              ? `إجابة السؤال التعريفي يجب أن تكون ${PROFILE_LIMITS.MIN_PROMPT_ANSWER_LENGTH} أحرف على الأقل.`
              : `Each prompt answer must be at least ${PROFILE_LIMITS.MIN_PROMPT_ANSWER_LENGTH} characters.`
          );
        }
        normalizedPrompts.push({ promptCode: item.promptCode, answer: trimmed });
      }

      return ProfileApi.updateMyProfile({
        firstName: firstName.trim(),
        age: parsedAge,
        heightCm: parsedHeight,
        weightKg: parsedWeight,
        ...(skinTone ? { skinTone } : {}),
        ...(governorateCode ? { governorateCode } : {}),
        ...(cityCode ? { cityCode } : {}),
        ...(neighborhood.trim() ? { neighborhood: neighborhood.trim() } : {}),
        ...(prayerLevel ? { prayerLevel } : {}),
        ...(religiousPractice.trim() ? { religiousPractice: religiousPractice.trim() } : {}),
        ...(education.trim() ? { education: education.trim() } : {}),
        ...(occupation.trim() ? { occupation: occupation.trim() } : {}),
        ...(maritalStatus.trim() ? { maritalStatus: maritalStatus.trim() } : {}),
        ...(childrenStatus.trim() ? { childrenStatus: childrenStatus.trim() } : {}),
        marriageTimeline,
        ...(bio.trim() ? { bio: bio.trim() } : {}),
        interests,
        prompts: normalizedPrompts,
        language,
      });
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(QueryKeys.me, updated);
      setDraft({});
      setFieldErrors({});
      toast.success(
        language === 'ar'
          ? 'تم حفظ تحديثات ملفك الشخصي بنجاح'
          : 'Profile updates saved successfully'
      );
      router.back();
    },
    onError: (err) => {
      toast.error(translateApiError(err, language));
      scrollRef.current?.scrollTo({ y: 0, animated: true });
    },
  });

  const handleSavePress = () => {
    const trimmedName = firstName.trim();
    const parsedAge = parseInt(age, 10);
    const parsedHeight = parseInt(heightCm, 10);
    const parsedWeight = parseInt(weightKg, 10);

    const nextErrors: typeof fieldErrors = {};
    if (trimmedName.length < 2) {
      nextErrors.firstName =
        language === 'ar'
          ? 'يرجى إدخال الاسم الأول (حرفان على الأقل).'
          : 'First name must be at least 2 characters.';
    }
    if (!Number.isInteger(parsedAge) || parsedAge < 18 || parsedAge > 80) {
      nextErrors.age =
        language === 'ar' ? 'العمر بين 18 و 80 عاماً.' : 'Age must be 18–80.';
    }
    if (!governorateCode) {
      nextErrors.governorate =
        language === 'ar'
          ? 'يرجى اختيار المحافظة أو المنطقة.'
          : 'Please select a governorate or region.';
    }
    if (!cityCode) {
      nextErrors.city =
        language === 'ar' ? 'يرجى اختيار المدينة.' : 'Please select a city.';
    }
    if (!Number.isInteger(parsedHeight) || parsedHeight < 130 || parsedHeight > 230) {
      nextErrors.heightCm =
        language === 'ar'
          ? 'الطول مطلوب بين 130 و 230 سم.'
          : 'Required (130–230 cm).';
    }
    if (!Number.isInteger(parsedWeight) || parsedWeight < 35 || parsedWeight > 220) {
      nextErrors.weightKg =
        language === 'ar'
          ? 'الوزن مطلوب بين 35 و 220 كجم.'
          : 'Required (35–220 kg).';
    }
    if (!prayerLevel) {
      nextErrors.prayerLevel =
        language === 'ar'
          ? 'يرجى تحديد مستوى المحافظة على الصلاة.'
          : 'Please select your prayer level.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      toast.error(
        language === 'ar'
          ? 'يرجى استكمال الحقول الإلزامية المعلّمة بـ (*) بشكل صحيح قبل الحفظ.'
          : 'Please complete all required (*) fields with valid values before saving.'
      );
      scrollRef.current?.scrollTo({ y: 0, animated: true });
      return;
    }

    setFieldErrors({});
    saveMutation.mutate();
  };

  const handleUploadPhoto = async () => {
    try {
      if (Platform.OS !== 'web') {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          toast.error(
            language === 'ar'
              ? 'يرجى السماح بالوصول إلى الصور لرفع صورة شخصية.'
              : 'Please allow photo library access to upload a photo.'
          );
          return;
        }
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.85,
      });
      if (res.canceled || !res.assets?.[0]?.uri) return;

      setUploadingPhoto(true);
      await MediaApi.uploadMyPhoto(res.assets[0].uri, res.assets[0].mimeType ?? 'image/jpeg');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: QueryKeys.myPhotos }),
        queryClient.invalidateQueries({ queryKey: QueryKeys.me }),
      ]);
      toast.success(
        language === 'ar'
          ? 'تم رفع الصورة وإزالة GPS وإنشاء النسخة المموّهة سيرفرياً'
          : 'Photo uploaded, EXIF/GPS stripped & server-blurred'
      );
    } catch (err) {
      toast.error(translateApiError(err, language));
    } finally {
      setUploadingPhoto(false);
    }
  };

  const setPrimaryMutation = useMutation({
    mutationFn: (photoId: string) => MediaApi.setPrimaryPhoto(photoId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: QueryKeys.myPhotos });
      toast.success(
        language === 'ar' ? 'تم تعيين الصورة الرئيسية بنجاح' : 'Primary photo updated'
      );
    },
    onError: (err) => toast.error(translateApiError(err, language)),
  });

  const reorderPhotosMutation = useMutation({
    mutationFn: ({ photoIds }: { photoIds: string[]; nextPhotos: UserPhotoItem[] }) =>
      MediaApi.reorderPhotos(photoIds),
    onMutate: async ({ nextPhotos }) => {
      await queryClient.cancelQueries({ queryKey: QueryKeys.myPhotos });
      const prevData = queryClient.getQueryData<{ photos: UserPhotoItem[] }>(QueryKeys.myPhotos);
      queryClient.setQueryData<{ photos: UserPhotoItem[] }>(QueryKeys.myPhotos, {
        photos: nextPhotos,
      });
      return { prevData };
    },
    onSuccess: (res) => {
      queryClient.setQueryData<{ photos: UserPhotoItem[] }>(QueryKeys.myPhotos, res);
      if (myUserId) {
        void queryClient.invalidateQueries({ queryKey: ['profiles', myUserId, 'photos'] });
      }
      void queryClient.invalidateQueries({ queryKey: QueryKeys.me });
      toast.success(
        language === 'ar' ? 'تم تحديث ترتيب الصور بنجاح' : 'Photo order updated'
      );
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prevData) {
        queryClient.setQueryData(QueryKeys.myPhotos, ctx.prevData);
      }
      toast.error(translateApiError(err, language));
    },
  });

  const handleReorderPhoto = (photoId: string, direction: 'prev' | 'next') => {
    const currentPhotos = photosQuery.data?.photos ?? [];
    const idx = currentPhotos.findIndex((item) => item.id === photoId);
    if (idx < 0) return;
    const targetIdx = direction === 'prev' ? idx - 1 : idx + 1;
    if (targetIdx < 0 || targetIdx >= currentPhotos.length) return;

    const swapped = [...currentPhotos];
    const [moved] = swapped.splice(idx, 1);
    swapped.splice(targetIdx, 0, moved);

    const nextPhotos: UserPhotoItem[] = swapped.map((item, position) => ({
      ...item,
      sortOrder: position,
      isPrimary: position === 0,
    }));

    reorderPhotosMutation.mutate({
      photoIds: nextPhotos.map((item) => item.id),
      nextPhotos,
    });
  };

  const deletePhotoMutation = useMutation({
    mutationFn: (photoId: string) => MediaApi.deleteMyPhoto(photoId),
    onSuccess: () => {
      setPhotoToDeleteId(null);
      void queryClient.invalidateQueries({ queryKey: QueryKeys.myPhotos });
      void queryClient.invalidateQueries({ queryKey: QueryKeys.me });
      toast.success(language === 'ar' ? 'تم حذف الصورة بنجاح' : 'Photo deleted');
    },
    onError: (err) => {
      setPhotoToDeleteId(null);
      toast.error(translateApiError(err, language));
    },
  });

  const photos = photosQuery.data?.photos ?? [];
  const completionPct = meQuery.data?.profile?.completionPct ?? 0;

  return (
    <ScreenShell edges={['top', 'bottom']}>
      <View
        style={[
          styles.header,
          {
            borderBottomColor: colors.divider,
            flexDirection: isRTL ? 'row-reverse' : 'row',
          },
        ]}
      >
        <Pressable
          onPress={() => router.back()}
          style={[styles.iconBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          {isRTL ? (
            <ArrowRight size={19} color={colors.text} />
          ) : (
            <ArrowLeft size={19} color={colors.text} />
          )}
        </Pressable>
        <AppText weight="bold" size={17} color={colors.text}>
          {language === 'ar' ? 'تعديل الملف الشخصي' : 'Edit Profile'}
        </AppText>
        <View style={[styles.pctChip, { backgroundColor: colors.brandSoft }]}>
          <AppText latin weight="bold" size={12} color={colors.brand}>
            {completionPct}%
          </AppText>
        </View>
      </View>

      {meQuery.isLoading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.brand} />
        </View>
      ) : meQuery.isError ? (
        <View style={styles.centerBox}>
          <AlertCircle size={32} color={colors.danger} />
          <AppText size={14} color={colors.text} align="center">
            {translateApiError(meQuery.error, language)}
          </AppText>
          <GradientButton
            title={language === 'ar' ? 'إعادة المحاولة' : 'Retry'}
            variant="primary"
            size="md"
            icon={<RefreshCw size={16} color="#FFFFFF" />}
            onPress={() => void meQuery.refetch()}
          />
        </View>
      ) : (
        <KeyboardSafeScrollView
          ref={scrollRef}
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
          footer={
            <View
              style={[
                styles.footer,
                { backgroundColor: colors.bg, borderTopColor: colors.divider },
              ]}
            >
              <GradientButton
                title={
                  saveMutation.isPending
                    ? language === 'ar'
                      ? 'جاري الحفظ...'
                      : 'Saving...'
                    : language === 'ar'
                    ? 'حفظ جميع التحديثات'
                    : 'Save All Changes'
                }
                disabled={saveMutation.isPending || meQuery.isLoading}
                variant="primary"
                onPress={handleSavePress}
              />
            </View>
          }
        >
            {/* Tinder 3x2 Photo Grid */}
            <ProfilePhotosManager
              photos={photos}
              uploading={uploadingPhoto}
              reordering={reorderPhotosMutation.isPending}
              onUploadPress={() => void handleUploadPhoto()}
              onSetPrimary={(photoId) => setPrimaryMutation.mutate(photoId)}
              onRequestDelete={setPhotoToDeleteId}
              onReorder={handleReorderPhoto}
            />

            {/* Interests (Up to 8 of 24) & Profile Prompts (Up to 3 of 10) */}
            <ProfileInterestsPromptsSection
              interests={interests}
              prompts={prompts}
              promptPickerOpen={promptPickerOpen}
              onToggleInterest={toggleInterest}
              onOpenPromptPicker={() => setPromptPickerOpen(true)}
              onClosePromptPicker={() => setPromptPickerOpen(false)}
              onAddPrompt={addPromptTemplate}
              onUpdatePromptAnswer={updatePromptAnswer}
              onRemovePrompt={removePrompt}
            />

            {/* Voice Bio */}
            <VoiceBioCard
              hasVoiceBio={Boolean(meQuery.data?.profile?.hasVoiceBio)}
              voiceBioUrl={resolvedMediaQuery.data?.voiceBio?.url ?? null}
              voiceBioSeconds={meQuery.data?.profile?.voiceBioSeconds ?? null}
              onChanged={async () => {
                await Promise.all([
                  queryClient.invalidateQueries({ queryKey: QueryKeys.me }),
                  queryClient.invalidateQueries({ queryKey: ['profiles', myUserId, 'photos'] }),
                ]);
              }}
            />

            {/* Basics & Physical Attributes */}
            <View
              style={[
                styles.sectionCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View
                style={[
                  styles.sectionHead,
                  { borderBottomColor: colors.divider, flexDirection: isRTL ? 'row-reverse' : 'row' },
                ]}
              >
                <Ruler size={16} color={colors.brand} />
                <AppText weight="bold" size={15} color={colors.text}>
                  {language === 'ar' ? 'البيانات الأساسية والمواصفات' : 'Basics & Physical Details'}
                </AppText>
              </View>

              <View style={styles.fieldGroup}>
                <AppText size={12.5} weight="semibold" color={colors.textSecondary}>
                  {language === 'ar' ? 'الاسم الأول' : 'First Name'}{' '}
                  <AppText size={12.5} weight="bold" color={colors.danger}>
                    *
                  </AppText>
                </AppText>
                <TextInput
                  value={firstName}
                  onChangeText={(v) => {
                    setDraft((prev) => ({ ...prev, firstName: v }));
                    clearFieldError('firstName');
                  }}
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor: fieldErrors.firstName ? colors.danger : colors.borderStrong,
                      color: colors.text,
                      textAlign: isRTL ? 'right' : 'left',
                      fontFamily: language === 'ar' ? Fonts.ar.medium : Fonts.en.medium,
                    },
                  ]}
                />
                {fieldErrors.firstName ? (
                  <AppText size={11.5} weight="semibold" color={colors.danger}>
                    {fieldErrors.firstName}
                  </AppText>
                ) : null}
              </View>

              <View style={[styles.metricsRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                <View style={styles.metricCol}>
                  <AppText size={12} weight="semibold" color={colors.textSecondary}>
                    {language === 'ar' ? 'العمر' : 'Age'}{' '}
                    <AppText size={12} weight="bold" color={colors.danger}>
                      *
                    </AppText>
                  </AppText>
                  <TextInput
                    value={age}
                    onChangeText={(v) => {
                      setDraft((prev) => ({ ...prev, age: v.replace(/\D/g, '').slice(0, 2) }));
                      clearFieldError('age');
                    }}
                    keyboardType="number-pad"
                    placeholder="27"
                    placeholderTextColor={colors.textMuted}
                    style={[
                      styles.metricInput,
                      {
                        backgroundColor: colors.inputBg,
                        borderColor: fieldErrors.age ? colors.danger : colors.borderStrong,
                        color: colors.text,
                        fontFamily: Fonts.en.bold,
                      },
                    ]}
                  />
                  {fieldErrors.age ? (
                    <AppText size={11} weight="semibold" color={colors.danger}>
                      {fieldErrors.age}
                    </AppText>
                  ) : null}
                </View>

                <View style={styles.metricCol}>
                  <AppText size={12} weight="semibold" color={colors.textSecondary}>
                    {language === 'ar' ? 'الطول (سم)' : 'Height (cm)'}{' '}
                    <AppText size={12} weight="bold" color={colors.danger}>
                      *
                    </AppText>
                  </AppText>
                  <TextInput
                    value={heightCm}
                    onChangeText={(v) => {
                      setDraft((prev) => ({ ...prev, heightCm: v.replace(/\D/g, '').slice(0, 3) }));
                      clearFieldError('heightCm');
                    }}
                    keyboardType="number-pad"
                    placeholder="175"
                    placeholderTextColor={colors.textMuted}
                    style={[
                      styles.metricInput,
                      {
                        backgroundColor: colors.inputBg,
                        borderColor: fieldErrors.heightCm ? colors.danger : colors.borderStrong,
                        color: colors.text,
                        fontFamily: Fonts.en.bold,
                      },
                    ]}
                  />
                  {fieldErrors.heightCm ? (
                    <AppText size={11} weight="semibold" color={colors.danger}>
                      {fieldErrors.heightCm}
                    </AppText>
                  ) : null}
                </View>

                <View style={styles.metricCol}>
                  <AppText size={12} weight="semibold" color={colors.textSecondary}>
                    {language === 'ar' ? 'الوزن (كجم)' : 'Weight (kg)'}{' '}
                    <AppText size={12} weight="bold" color={colors.danger}>
                      *
                    </AppText>
                  </AppText>
                  <TextInput
                    value={weightKg}
                    onChangeText={(v) => {
                      setDraft((prev) => ({ ...prev, weightKg: v.replace(/\D/g, '').slice(0, 3) }));
                      clearFieldError('weightKg');
                    }}
                    keyboardType="number-pad"
                    placeholder="72"
                    placeholderTextColor={colors.textMuted}
                    style={[
                      styles.metricInput,
                      {
                        backgroundColor: colors.inputBg,
                        borderColor: fieldErrors.weightKg ? colors.danger : colors.borderStrong,
                        color: colors.text,
                        fontFamily: Fonts.en.bold,
                      },
                    ]}
                  />
                  {fieldErrors.weightKg ? (
                    <AppText size={11} weight="semibold" color={colors.danger}>
                      {fieldErrors.weightKg}
                    </AppText>
                  ) : null}
                </View>
              </View>

              <View style={styles.fieldGroup}>
                <AppText size={12.5} weight="semibold" color={colors.textSecondary}>
                  {language === 'ar' ? 'لون البشرة' : 'Skin Tone'}
                </AppText>
                <View style={[styles.chipsWrap, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  {SKIN_TONE_CODES.map((code) => {
                    const info = SKIN_TONE_LOOKUPS[code];
                    const active = skinTone === code;
                    return (
                      <Pressable
                        key={code}
                        onPress={() => setDraft((prev) => ({ ...prev, skinTone: code }))}
                        style={[
                          styles.toneChip,
                          {
                            backgroundColor: active ? colors.brandSoft : colors.surface,
                            borderColor: active ? colors.brand : colors.border,
                            flexDirection: isRTL ? 'row-reverse' : 'row',
                          },
                        ]}
                      >
                        <View style={[styles.swatchDot, { backgroundColor: info.hex }]} />
                        <AppText
                          size={12.5}
                          weight={active ? 'bold' : 'medium'}
                          color={active ? colors.brand : colors.textSecondary}
                        >
                          {tText(info.label, language)}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>

            {/* Governorate, City & Neighborhood */}
            <View
              style={[
                styles.sectionCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View
                style={[
                  styles.sectionHead,
                  { borderBottomColor: colors.divider, flexDirection: isRTL ? 'row-reverse' : 'row' },
                ]}
              >
                <MapPin size={16} color={colors.verified} />
                <AppText weight="bold" size={15} color={colors.text}>
                  {language === 'ar' ? 'المحافظة، المدينة والحي' : 'Governorate, City & Neighborhood'}
                </AppText>
              </View>

              <LocationCascadePicker
                countryCode={profileCountry}
                governorateCode={governorateCode}
                cityCode={cityCode}
                required
                errors={{
                  governorate: fieldErrors.governorate,
                  city: fieldErrors.city,
                }}
                onChange={({ governorateCode: nextGov, cityCode: nextCity }) => {
                  setDraft((prev) => ({
                    ...prev,
                    governorateCode: nextGov,
                    cityCode: nextCity,
                  }));
                  if (nextGov) clearFieldError('governorate');
                  if (nextCity) clearFieldError('city');
                }}
              />

              <View style={styles.fieldGroup}>
                <AppText size={12.5} weight="semibold" color={colors.textSecondary}>
                  {language === 'ar' ? 'الحي / المنطقة' : 'Neighborhood / District'}
                </AppText>
                <TextInput
                  value={neighborhood}
                  onChangeText={(v) => setDraft((prev) => ({ ...prev, neighborhood: v }))}
                  placeholder={language === 'ar' ? 'مثال: الخليج الغربي / لوسيل' : 'e.g. West Bay / Lusail'}
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.inputBg,
                      borderColor: colors.borderStrong,
                      color: colors.text,
                      textAlign: isRTL ? 'right' : 'left',
                      fontFamily: language === 'ar' ? Fonts.ar.medium : Fonts.en.medium,
                    },
                  ]}
                />
              </View>
            </View>

            {/* Prayer & Marriage Timeline */}
            <View
              style={[
                styles.sectionCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View
                style={[
                  styles.sectionHead,
                  { borderBottomColor: colors.divider, flexDirection: isRTL ? 'row-reverse' : 'row' },
                ]}
              >
                <MoonStar size={16} color={colors.like} />
                <AppText weight="bold" size={15} color={colors.text}>
                  {language === 'ar' ? 'الصلاة وموعد الزواج' : 'Prayer & Marriage Timeline'}{' '}
                  <AppText weight="bold" size={15} color={colors.danger}>
                    *
                  </AppText>
                </AppText>
              </View>

              <View style={{ gap: 8 }}>
                {PRAYER_LEVEL_CODES.map((code) => {
                  const active = prayerLevel === code;
                  return (
                    <Pressable
                      key={code}
                      onPress={() => {
                        setDraft((prev) => ({ ...prev, prayerLevel: code }));
                        clearFieldError('prayerLevel');
                      }}
                      style={[
                        styles.prayerOption,
                        {
                          backgroundColor: active ? colors.likeSoft : colors.surface,
                          borderColor: active
                            ? colors.like
                            : fieldErrors.prayerLevel
                            ? colors.danger
                            : colors.border,
                          flexDirection: isRTL ? 'row-reverse' : 'row',
                        },
                      ]}
                    >
                      <AppText
                        size={13.5}
                        weight={active ? 'bold' : 'medium'}
                        color={active ? colors.like : colors.textSecondary}
                        style={{ flex: 1 }}
                      >
                        {tText(PRAYER_LEVEL_LOOKUPS[code], language)}
                      </AppText>
                      {active && <Check size={16} color={colors.like} />}
                    </Pressable>
                  );
                })}
                {fieldErrors.prayerLevel ? (
                  <AppText size={11.5} weight="semibold" color={colors.danger}>
                    {fieldErrors.prayerLevel}
                  </AppText>
                ) : null}
              </View>

              <AppText size={12.5} weight="semibold" color={colors.textSecondary}>
                {language === 'ar' ? 'المدة المتوقعة للزواج' : 'Expected Marriage Timeline'}
              </AppText>
              <View style={[styles.chipsWrap, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                {MARRIAGE_TIMELINE_CODES.map((code) => {
                  const active = marriageTimeline === code;
                  return (
                    <Pressable
                      key={code}
                      onPress={() => setDraft((prev) => ({ ...prev, marriageTimeline: code }))}
                      style={[
                        styles.toneChip,
                        {
                          backgroundColor: active ? colors.brandSoft : colors.surface,
                          borderColor: active ? colors.brand : colors.border,
                        },
                      ]}
                    >
                      <AppText
                        size={12}
                        weight={active ? 'bold' : 'medium'}
                        color={active ? colors.brand : colors.textSecondary}
                      >
                        {tText(MARRIAGE_TIMELINE_LOOKUPS[code], language)}
                      </AppText>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* Additional Details & Bio */}
            <View
              style={[
                styles.sectionCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View
                style={[
                  styles.sectionHead,
                  { borderBottomColor: colors.divider, flexDirection: isRTL ? 'row-reverse' : 'row' },
                ]}
              >
                <Sparkles size={16} color={colors.goldDeep} />
                <AppText weight="bold" size={15} color={colors.text}>
                  {language === 'ar' ? 'التفاصيل والنبذة' : 'Additional Details & Bio'}
                </AppText>
              </View>

              {[
                {
                  key: 'religiousPractice',
                  label: language === 'ar' ? 'الالتزام الديني' : 'Religious Practice',
                  val: religiousPractice,
                  set: (v: string) => setDraft((prev) => ({ ...prev, religiousPractice: v })),
                },
                {
                  key: 'education',
                  label: language === 'ar' ? 'التعليم' : 'Education',
                  val: education,
                  set: (v: string) => setDraft((prev) => ({ ...prev, education: v })),
                },
                {
                  key: 'occupation',
                  label: language === 'ar' ? 'العمل' : 'Occupation',
                  val: occupation,
                  set: (v: string) => setDraft((prev) => ({ ...prev, occupation: v })),
                },
                {
                  key: 'maritalStatus',
                  label: language === 'ar' ? 'الحالة الاجتماعية' : 'Marital Status',
                  val: maritalStatus,
                  set: (v: string) => setDraft((prev) => ({ ...prev, maritalStatus: v })),
                },
                {
                  key: 'childrenStatus',
                  label: language === 'ar' ? 'الرغبة بالأطفال' : 'Children Preference',
                  val: childrenStatus,
                  set: (v: string) => setDraft((prev) => ({ ...prev, childrenStatus: v })),
                },
              ].map((f) => (
                <View key={f.key} style={styles.fieldGroup}>
                  <AppText size={12.5} weight="semibold" color={colors.textSecondary}>
                    {f.label}
                  </AppText>
                  <TextInput
                    value={f.val}
                    onChangeText={f.set}
                    placeholderTextColor={colors.textMuted}
                    style={[
                      styles.input,
                      {
                        backgroundColor: colors.inputBg,
                        borderColor: colors.borderStrong,
                        color: colors.text,
                        textAlign: isRTL ? 'right' : 'left',
                        fontFamily: language === 'ar' ? Fonts.ar.medium : Fonts.en.medium,
                      },
                    ]}
                  />
                </View>
              ))}

              <View style={styles.fieldGroup}>
                <AppText size={12.5} weight="semibold" color={colors.textSecondary}>
                  {language === 'ar'
                    ? 'نبذة محترمة عنك (مفلترة تلقائياً ضد أرقام التواصل)'
                    : 'Respectful Bio (filtered against contact numbers)'}
                </AppText>
                <TextInput
                  value={bio}
                  onChangeText={(v) => setDraft((prev) => ({ ...prev, bio: v }))}
                  multiline
                  placeholderTextColor={colors.textMuted}
                  style={[
                    styles.input,
                    styles.bioInput,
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
            </View>
          </KeyboardSafeScrollView>
        )}

      {/* Confirm Delete Photo Modal */}
      <AppConfirmModal
        visible={Boolean(photoToDeleteId)}
        tone="danger"
        title={language === 'ar' ? 'حذف الصورة الشخصية؟' : 'Delete Profile Photo?'}
        description={
          language === 'ar'
            ? 'سيتم حذف هذه الصورة ونسختها المموّهة نهائياً من حسابك.'
            : 'This photo and its blurred version will be permanently removed from your account.'
        }
        confirmLabel={language === 'ar' ? 'حذف الصورة' : 'Delete Photo'}
        loading={deletePhotoMutation.isPending}
        onCancel={() => setPhotoToDeleteId(null)}
        onConfirm={() => {
          if (photoToDeleteId) {
            deletePhotoMutation.mutate(photoToDeleteId);
          }
        }}
      />
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  centerBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 14,
  },
  header: {
    paddingTop: 12,
    paddingHorizontal: 16,
    paddingBottom: 10,
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pctChip: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  scroll: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 28,
    gap: 14,
  },
  sectionCard: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 15,
    gap: 12,
  },
  sectionHead: {
    alignItems: 'center',
    gap: 8,
    paddingBottom: 8,
    borderBottomWidth: 1,
  },
  chipsWrap: {
    flexWrap: 'wrap',
    gap: 8,
  },
  fieldGroup: {
    gap: 6,
  },
  input: {
    height: 46,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 13,
    fontSize: 14,
  },
  bioInput: {
    minHeight: 96,
    height: undefined,
    paddingVertical: 11,
    textAlignVertical: 'top',
  },
  metricsRow: {
    gap: 8,
  },
  metricCol: {
    flex: 1,
    gap: 5,
  },
  metricInput: {
    height: 46,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    textAlign: 'center',
    fontSize: 15,
  },
  toneChip: {
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    borderWidth: 1.2,
  },
  swatchDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: 'rgba(15, 23, 42, 0.14)',
  },
  prayerOption: {
    alignItems: 'center',
    gap: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1.2,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 16,
    borderTopWidth: 1,
  },
});
