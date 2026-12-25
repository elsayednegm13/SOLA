import {
  ID_DOC_TYPES,
  ID_DOC_TYPE_LOOKUPS,
  type IdDocType,
} from '@sola/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import {
  AlertCircle,
  BadgeCheck,
  Camera,
  CheckCircle2,
  Clock,
  Crown,
  IdCard,
  ImagePlus,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react-native';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { AppText } from '@/components/AppText';
import { CameraCaptureModal, CaptureMode } from '@/components/CameraCaptureModal';
import { GradientButton } from '@/components/GradientButton';
import { KeyboardSafeScrollView } from '@/components/KeyboardSafeView';
import { ScreenShell } from '@/components/ScreenShell';
import { tText } from '@/constants/i18n';
import { Fonts, RADIUS, Shadows } from '@/constants/theme';
import { useScreenProtection } from '@/hooks/useScreenProtection';
import { useAuth } from '@/providers/AuthProvider';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import {
  VerificationApi,
  type SelfieChallenge,
} from '@/services/api/verification.api';
import { translateApiError } from '@/services/api-client';
import { QueryKeys } from '@/services/query-keys';

export default function VerifyScreen() {
  useScreenProtection({ screenKey: 'sola_verify_screen' });

  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();
  const { me, isAuthenticated } = useAuth();
  const toast = useToast();
  const queryClient = useQueryClient();

  const statusQuery = useQuery({
    queryKey: QueryKeys.verificationStatus,
    queryFn: () => VerificationApi.getStatus(),
    enabled: isAuthenticated,
  });

  const [cameraMode, setCameraMode] = useState<CaptureMode | null>(null);
  const [selfieSession, setSelfieSession] = useState<{
    sessionToken: string;
    challenge: SelfieChallenge;
  } | null>(null);
  const [startingSelfie, setStartingSelfie] = useState(false);
  const [submittingSelfie, setSubmittingSelfie] = useState(false);
  const [submittingId, setSubmittingId] = useState(false);

  const [docType, setDocType] = useState<IdDocType>('national_id');
  const [fullName, setFullName] = useState('');
  const [last4, setLast4] = useState('');
  const [frontUri, setFrontUri] = useState<string | null>(null);
  const [backUri, setBackUri] = useState<string | null>(null);

  const needsBackSide = docType !== 'passport';
  const verif = statusQuery.data;
  const selfieVerified = verif?.selfieVerified ?? me?.verification.selfieVerified ?? false;
  const idStatus = verif?.idStatus ?? me?.verification.idStatus ?? 'none';
  const latestId = verif?.latestIdRequest ?? null;

  const startLiveSelfieFlow = async () => {
    setStartingSelfie(true);
    try {
      const session = await VerificationApi.createSelfieSession();
      setSelfieSession({
        sessionToken: session.sessionToken,
        challenge: session.challenge,
      });
      setCameraMode('selfie');
    } catch (err) {
      toast.error(translateApiError(err, language));
    } finally {
      setStartingSelfie(false);
    }
  };

  const handleCaptured = async (uri: string) => {
    if (cameraMode === 'selfie') {
      if (!selfieSession) {
        toast.error(
          language === 'ar'
            ? 'انتهت جلسة التصوير. يرجى المحاولة مجدداً.'
            : 'Selfie session expired. Please try again.'
        );
        return;
      }

      setSubmittingSelfie(true);
      try {
        const result = await VerificationApi.submitSelfie(selfieSession.sessionToken, uri);
        setSelfieSession(null);
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: QueryKeys.me }),
          queryClient.invalidateQueries({ queryKey: QueryKeys.verificationStatus }),
        ]);
        toast.success(
          result.isFreeFemalePrivilege
            ? language === 'ar'
              ? 'تم التحقق من السيلفي الحي بنجاح وفُتحت لكِ الباقة الماسية مجاناً مدى الحياة!'
              : 'Live selfie verified and Diamond tier is now unlocked free forever!'
            : language === 'ar'
            ? 'تم التحقق من صورتك الحيّة بنجاح — يمكنك الآن بدء المحادثات بأمان.'
            : 'Live selfie verified securely — messaging is now unlocked!'
        );
      } catch (err) {
        setSelfieSession(null);
        toast.error(translateApiError(err, language));
      } finally {
        setSubmittingSelfie(false);
      }
    } else if (cameraMode === 'id_front') {
      setFrontUri(uri);
      toast.success(
        language === 'ar'
          ? 'تم إرفاق الوجه الأمامي للوثيقة.'
          : 'Front ID image attached.'
      );
    } else if (cameraMode === 'id_back') {
      setBackUri(uri);
      toast.success(
        language === 'ar'
          ? 'تم إرفاق الوجه الخلفي للوثيقة.'
          : 'Back ID image attached.'
      );
    }
  };

  const pickGalleryPhoto = async (target: 'front' | 'back') => {
    try {
      if (Platform.OS !== 'web') {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          toast.error(
            language === 'ar'
              ? 'يرجى السماح بالوصول إلى الصور لاختيار مستند الهوية.'
              : 'Please allow photo library permission.'
          );
          return;
        }
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.82,
      });
      if (!res.canceled && res.assets?.[0]?.uri) {
        if (target === 'front') {
          setFrontUri(res.assets[0].uri);
          toast.success(
            language === 'ar'
              ? 'تم إرفاق الوجه الأمامي للوثيقة.'
              : 'Front ID image attached.'
          );
        } else {
          setBackUri(res.assets[0].uri);
          toast.success(
            language === 'ar'
              ? 'تم إرفاق الوجه الخلفي للوثيقة.'
              : 'Back ID image attached.'
          );
        }
      }
    } catch {
      toast.error(
        language === 'ar' ? 'تعذّر فتح معرض الصور.' : 'Could not open gallery.'
      );
    }
  };

  const handleSubmitId = async () => {
    if (!frontUri) {
      toast.error(
        language === 'ar'
          ? 'يرجى تصوير أو رفع الوجه الأمامي للوثيقة أولاً.'
          : 'Please capture or upload the front side of your document first.'
      );
      return;
    }
    if (needsBackSide && !backUri) {
      toast.error(
        language === 'ar'
          ? 'يرجى تصوير أو رفع الوجه الخلفي للبطاقة أيضاً.'
          : 'Please capture or upload the back side of your ID card.'
      );
      return;
    }
    if (fullName.trim().length < 3) {
      toast.error(
        language === 'ar'
          ? 'أدخل الاسم الكامل المطابق للوثيقة (3 أحرف على الأقل).'
          : 'Enter your full name as printed on the document.'
      );
      return;
    }

    setSubmittingId(true);
    try {
      await VerificationApi.submitGovernmentId({
        docType,
        fullName: fullName.trim(),
        last4: last4.replace(/\D/g, '').slice(0, 4) || undefined,
        frontUri,
        backUri: needsBackSide ? backUri : null,
      });

      setFrontUri(null);
      setBackUri(null);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: QueryKeys.me }),
        queryClient.invalidateQueries({ queryKey: QueryKeys.verificationStatus }),
      ]);
      toast.success(
        language === 'ar'
          ? 'تم تشفير ورفع وثيقتك بنجاح وهي الآن قيد المراجعة الآمنة (تُحذف تلقائياً بعد 72 ساعة من القرار).'
          : 'Document encrypted & submitted for secure review (auto-purged 72h after decision).'
      );
    } catch (err) {
      toast.error(translateApiError(err, language));
    } finally {
      setSubmittingId(false);
    }
  };

  const idBadgeText =
    idStatus === 'verified'
      ? language === 'ar'
        ? 'شارة التوثيق مفعّلة ✓'
        : 'Verified Badge Active'
      : idStatus === 'pending'
      ? language === 'ar'
        ? 'قيد المراجعة'
        : 'Pending Review'
      : idStatus === 'rejected'
      ? language === 'ar'
        ? 'مطلوب إعادة التصوير'
        : 'Retake Required'
      : language === 'ar'
      ? 'اختياري • يرفع الأولوية'
      : 'Optional • Higher Rank';

  return (
    <ScreenShell edges={['top', 'bottom']}>
      <View
        style={[
          styles.header,
          { borderBottomColor: colors.divider, flexDirection: isRTL ? 'row-reverse' : 'row' },
        ]}
      >
        <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <BadgeCheck size={22} color={colors.verified} />
          <AppText weight="bold" size={19} color={colors.text}>
            {language === 'ar' ? 'مركز التوثيق الآمن' : 'Verification Center'}
          </AppText>
        </View>
        <Pressable
          onPress={() => router.back()}
          style={[styles.closeBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
        >
          <X size={19} color={colors.text} />
        </Pressable>
      </View>

      {statusQuery.isLoading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.brand} />
        </View>
      ) : statusQuery.isError ? (
        <View style={styles.centerBox}>
          <AlertCircle size={32} color={colors.danger} />
          <AppText size={14} color={colors.text} align="center">
            {translateApiError(statusQuery.error, language)}
          </AppText>
          <GradientButton
            title={language === 'ar' ? 'إعادة المحاولة' : 'Retry'}
            variant="primary"
            size="md"
            icon={<RefreshCw size={16} color="#FFFFFF" />}
            onPress={() => void statusQuery.refetch()}
          />
        </View>
      ) : (
        <KeyboardSafeScrollView
          contentContainerStyle={styles.scroll}
          showsVerticalScrollIndicator={false}
        >
          <View
            style={[
              styles.heroBanner,
              { backgroundColor: colors.verifiedSoft, borderColor: colors.verifiedBorder },
            ]}
          >
            <View style={[styles.heroIconWrap, { backgroundColor: colors.card }]}>
              <BadgeCheck size={30} color={colors.verified} />
            </View>
            <AppText weight="bold" size={18} align="center" color={colors.text}>
              {language === 'ar' ? 'الجميع في سولا أشخاص حقيقيون' : 'Everyone on Sola is Real'}
            </AppText>
            <AppText size={13} color={colors.textSecondary} align="center">
              {language === 'ar'
                ? 'التوثيق بالكاميرا محمي بمنع لقطات الشاشة، وتُحذف وثائق الهوية تلقائياً بعد 72 ساعة من المراجعة.'
                : 'Protected by screenshot blocking; ID documents are auto-purged 72 hours after review.'}
            </AppText>
          </View>

          {me?.user.gender === 'female' && (
            <View
              style={[
                styles.perkNote,
                {
                  backgroundColor: colors.goldSoft,
                  borderColor: colors.goldBorder,
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                },
              ]}
            >
              <Crown size={18} color={colors.goldDeep} />
              <AppText size={12.5} color={colors.goldDeep} weight="semibold" style={{ flex: 1 }}>
                {language === 'ar'
                  ? 'إتمام توثيق السيلفي يفتح لكِ الباقة الماسية مجاناً مدى الحياة، وتراجع وثائق الفتيات مشرفات نسائيات حصراً.'
                  : 'Live selfie verification unlocks Diamond free forever; female KYC is reviewed exclusively by female officers.'}
              </AppText>
            </View>
          )}

          {idStatus === 'rejected' && latestId?.rejectReason && (
            <View
              style={[
                styles.noticeCard,
                {
                  backgroundColor: colors.dangerSoft,
                  borderColor: colors.dangerBorder,
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                },
              ]}
            >
              <AlertCircle size={18} color={colors.danger} />
              <AppText size={12.5} color={colors.danger} style={{ flex: 1 }}>
                {language === 'ar'
                  ? `سبب الرفض من فريق التوثيق: ${latestId.rejectReason}`
                  : `Reviewer rejection reason: ${latestId.rejectReason}`}
              </AppText>
            </View>
          )}

          {/* STEP 1: Live Selfie */}
          <View
            style={[
              styles.card,
              Shadows.soft,
              {
                backgroundColor: colors.card,
                borderColor: selfieVerified ? colors.likeBorder : colors.border,
              },
            ]}
          >
            <View style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <View style={[styles.iconBox, { backgroundColor: colors.brandSoft }]}>
                <Camera size={21} color={colors.brand} />
              </View>
              <View
                style={[
                  styles.statusTag,
                  { backgroundColor: selfieVerified ? colors.likeSoft : colors.brandSoft },
                ]}
              >
                <AppText
                  size={11}
                  weight="bold"
                  color={selfieVerified ? colors.like : colors.brand}
                >
                  {selfieVerified
                    ? language === 'ar'
                      ? 'موثّق بالسيلفي الحي ✓'
                      : 'Live Selfie Verified ✓'
                    : language === 'ar'
                    ? 'مطلوب قبل الرسائل'
                    : 'Required before chat'}
                </AppText>
              </View>
            </View>

            <AppText weight="bold" size={16.5} color={colors.text}>
              {language === 'ar' ? '1. صورة حيّة مباشرة بالكاميرا' : '1. Live Selfie Check'}
            </AppText>
            <AppText size={13} color={colors.textSecondary}>
              {language === 'ar'
                ? 'ينشئ الخادم جلسة تحدي حيوية لمرة واحدة بالكاميرا الأمامية المباشرة (يُمنع رفع صور محفوظة).'
                : 'Starts a single-use server liveness challenge via front camera only (gallery upload disabled).'}
            </AppText>

            <GradientButton
              title={
                startingSelfie || submittingSelfie
                  ? language === 'ar'
                    ? 'جاري التحقق الآمن...'
                    : 'Verifying securely...'
                  : selfieVerified
                  ? language === 'ar'
                    ? 'إعادة توثيق السيلفي الحي'
                    : 'Retake Live Selfie'
                  : language === 'ar'
                  ? 'بدء جلسة السيلفي الحي بالكاميرا'
                  : 'Start Live Selfie Camera Check'
              }
              disabled={startingSelfie || submittingSelfie}
              variant={selfieVerified ? 'secondary' : 'primary'}
              icon={
                startingSelfie || submittingSelfie ? (
                  <ActivityIndicator size="small" color={selfieVerified ? colors.text : '#FFFFFF'} />
                ) : (
                  <Camera size={17} color={selfieVerified ? colors.text : '#FFFFFF'} />
                )
              }
              onPress={() => void startLiveSelfieFlow()}
            />
          </View>

          {/* STEP 2: Official Government ID */}
          <View
            style={[
              styles.card,
              Shadows.soft,
              {
                backgroundColor: colors.card,
                borderColor: idStatus === 'verified' ? colors.verifiedBorder : colors.border,
              },
            ]}
          >
            <View style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <View style={[styles.iconBox, { backgroundColor: colors.verifiedSoft }]}>
                <IdCard size={21} color={colors.verified} />
              </View>
              <View
                style={[
                  styles.statusTag,
                  {
                    backgroundColor:
                      idStatus === 'verified'
                        ? colors.verifiedSoft
                        : idStatus === 'pending'
                        ? colors.goldSoft
                        : idStatus === 'rejected'
                        ? colors.dangerSoft
                        : colors.surface,
                  },
                ]}
              >
                <AppText
                  size={11}
                  weight="bold"
                  color={
                    idStatus === 'verified'
                      ? colors.verified
                      : idStatus === 'pending'
                      ? colors.goldDeep
                      : idStatus === 'rejected'
                      ? colors.danger
                      : colors.textSecondary
                  }
                >
                  {idBadgeText}
                </AppText>
              </View>
            </View>

            <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <AppText weight="bold" size={16.5} color={colors.text}>
                {language === 'ar' ? '2. توثيق الهوية الرسمية' : '2. Official ID Verification'}
              </AppText>
              <BadgeCheck size={17} color={colors.verified} />
            </View>
            <AppText size={13} color={colors.textSecondary}>
              {language === 'ar'
                ? 'صوّر وثيقتك للحصول على الشارة الزرقاء الموثّقة وأولوية أعلى في صندوق الطلبات. يُحدّث التطبيق تلقائياً فور اعتمادها.'
                : 'Submit your ID to earn the blue Verified badge and higher inbox priority. Updates live upon review.'}
            </AppText>

            {idStatus === 'pending' ? (
              <View
                style={[
                  styles.pendingBox,
                  { backgroundColor: colors.goldSoft, borderColor: colors.goldBorder },
                ]}
              >
                <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  <Clock size={18} color={colors.goldDeep} />
                  <AppText weight="bold" size={14} color={colors.goldDeep}>
                    {language === 'ar'
                      ? 'طلبك قيد المراجعة الآمنة لدى فريق التوثيق'
                      : 'Your ID request is under secure officer review'}
                  </AppText>
                </View>
                <AppText size={12.5} color={colors.textSecondary}>
                  {language === 'ar'
                    ? 'ستصلك النتيجة لحظياً عبر التطبيق فور مراجعة الوثيقة، وتُحذف الصور آلياً بعد 72 ساعة.'
                    : 'Your status updates automatically via real-time notification once reviewed, and files purge after 72h.'}
                </AppText>
              </View>
            ) : idStatus === 'verified' ? (
              <View
                style={[
                  styles.verifiedBox,
                  {
                    backgroundColor: colors.verifiedSoft,
                    borderColor: colors.verifiedBorder,
                    flexDirection: isRTL ? 'row-reverse' : 'row',
                  },
                ]}
              >
                <ShieldCheck size={20} color={colors.verified} />
                <AppText size={13} weight="bold" color={colors.verified} style={{ flex: 1 }}>
                  {language === 'ar'
                    ? 'هويتك الرسمية موثّقة ومعتمدة بنجاح ✓'
                    : 'Your government ID is verified and active ✓'}
                </AppText>
              </View>
            ) : (
              <>
                <View style={[styles.docTypeRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                  {ID_DOC_TYPES.map((typeKey) => {
                    const active = docType === typeKey;
                    return (
                      <Pressable
                        key={typeKey}
                        onPress={() => setDocType(typeKey)}
                        style={[
                          styles.docChip,
                          {
                            backgroundColor: active ? colors.verifiedSoft : colors.surface,
                            borderColor: active ? colors.verified : colors.border,
                          },
                        ]}
                      >
                        <AppText
                          size={11.5}
                          weight={active ? 'bold' : 'medium'}
                          color={active ? colors.verified : colors.textSecondary}
                          align="center"
                        >
                          {tText(ID_DOC_TYPE_LOOKUPS[typeKey], language)}
                        </AppText>
                      </Pressable>
                    );
                  })}
                </View>

                <View style={styles.idFieldsStack}>
                  <View style={styles.fieldGroup}>
                    <AppText size={12} weight="semibold" color={colors.textSecondary}>
                      {language === 'ar' ? 'الاسم الكامل كما في الهوية' : 'Full name on ID'}
                    </AppText>
                    <TextInput
                      value={fullName}
                      onChangeText={setFullName}
                      placeholder={language === 'ar' ? 'الاسم الكامل بالهوية' : 'Full name on ID'}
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
                  <View style={styles.fieldGroup}>
                    <AppText size={12} weight="semibold" color={colors.textSecondary}>
                      {language === 'ar'
                        ? 'آخر 4 أرقام من الوثيقة (اختياري)'
                        : 'Last 4 digits (optional)'}
                    </AppText>
                    <TextInput
                      value={last4}
                      onChangeText={(v) => setLast4(v.replace(/\D/g, '').slice(0, 4))}
                      keyboardType="number-pad"
                      placeholder="• • • •"
                      placeholderTextColor={colors.textMuted}
                      style={[
                        styles.input,
                        {
                          backgroundColor: colors.inputBg,
                          borderColor: colors.borderStrong,
                          color: colors.text,
                          textAlign: isRTL ? 'right' : 'left',
                          fontFamily: Fonts.en.semibold,
                          letterSpacing: 3,
                        },
                      ]}
                    />
                  </View>
                </View>

                {/* Front Side */}
                <View
                  style={[
                    styles.docSlot,
                    { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                >
                  <View style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                    <AppText size={12.5} weight="bold" color={colors.text}>
                      {docType === 'passport'
                        ? language === 'ar'
                          ? 'صفحة بيانات جواز السفر'
                          : 'Passport Bio Page'
                        : language === 'ar'
                        ? 'الوجه الأمامي للبطاقة'
                        : 'Front Side of ID'}
                    </AppText>
                    {frontUri && <CheckCircle2 size={15} color={colors.like} />}
                  </View>

                  {frontUri ? (
                    <Image source={{ uri: frontUri }} style={styles.idPreviewLarge} contentFit="cover" />
                  ) : null}

                  <View style={[styles.slotActions, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                    <Pressable
                      onPress={() => setCameraMode('id_front')}
                      style={[styles.slotBtnPrimary, { backgroundColor: colors.verified }]}
                    >
                      <Camera size={15} color="#FFFFFF" />
                      <AppText size={12} weight="bold" color="#FFFFFF">
                        {language === 'ar' ? 'تصوير بالكاميرا' : 'Capture'}
                      </AppText>
                    </Pressable>
                    <Pressable
                      onPress={() => void pickGalleryPhoto('front')}
                      style={[
                        styles.slotBtnSecondary,
                        { backgroundColor: colors.card, borderColor: colors.borderStrong },
                      ]}
                    >
                      <ImagePlus size={15} color={colors.text} />
                      <AppText size={12} weight="semibold" color={colors.text}>
                        {language === 'ar' ? 'رفع صورة' : 'Upload'}
                      </AppText>
                    </Pressable>
                  </View>
                </View>

                {/* Back Side */}
                {needsBackSide && (
                  <View
                    style={[
                      styles.docSlot,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                  >
                    <View style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                      <AppText size={12.5} weight="bold" color={colors.text}>
                        {language === 'ar' ? 'الوجه الخلفي للبطاقة' : 'Back Side of ID'}
                      </AppText>
                      {backUri && <CheckCircle2 size={15} color={colors.like} />}
                    </View>

                    {backUri ? (
                      <Image source={{ uri: backUri }} style={styles.idPreviewLarge} contentFit="cover" />
                    ) : null}

                    <View style={[styles.slotActions, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                      <Pressable
                        onPress={() => setCameraMode('id_back')}
                        style={[styles.slotBtnPrimary, { backgroundColor: colors.verified }]}
                      >
                        <Camera size={15} color="#FFFFFF" />
                        <AppText size={12} weight="bold" color="#FFFFFF">
                          {language === 'ar' ? 'تصوير بالكاميرا' : 'Capture'}
                        </AppText>
                      </Pressable>
                      <Pressable
                        onPress={() => void pickGalleryPhoto('back')}
                        style={[
                          styles.slotBtnSecondary,
                          { backgroundColor: colors.card, borderColor: colors.borderStrong },
                        ]}
                      >
                        <ImagePlus size={15} color={colors.text} />
                        <AppText size={12} weight="semibold" color={colors.text}>
                          {language === 'ar' ? 'رفع صورة' : 'Upload'}
                        </AppText>
                      </Pressable>
                    </View>
                  </View>
                )}

                <GradientButton
                  title={
                    submittingId
                      ? language === 'ar'
                        ? 'جاري التشفير والإرسال...'
                        : 'Encrypting & submitting...'
                      : language === 'ar'
                      ? 'إرسال الوثيقة للمراجعة الآمنة'
                      : 'Submit ID for Verification'
                  }
                  disabled={submittingId}
                  variant="diamond"
                  onPress={() => void handleSubmitId()}
                />
              </>
            )}
          </View>
        </KeyboardSafeScrollView>
      )}

      {cameraMode && (
        <CameraCaptureModal
          key={cameraMode}
          visible={Boolean(cameraMode)}
          mode={cameraMode}
          challenge={cameraMode === 'selfie' ? selfieSession?.challenge : null}
          onClose={() => setCameraMode(null)}
          onCaptured={(uri) => void handleCaptured(uri)}
        />
      )}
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
    paddingTop: 14,
    paddingHorizontal: 18,
    paddingBottom: 12,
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
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 38,
    gap: 14,
  },
  heroBanner: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    gap: 8,
  },
  heroIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 2,
  },
  perkNote: {
    alignItems: 'center',
    gap: 9,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 12,
  },
  noticeCard: {
    alignItems: 'center',
    gap: 9,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 12,
  },
  card: {
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  rowBetween: {
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  inline: {
    alignItems: 'center',
    gap: 7,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statusTag: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: RADIUS.pill,
  },
  pendingBox: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 13,
    gap: 6,
  },
  verifiedBox: {
    alignItems: 'center',
    gap: 9,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 13,
  },
  docTypeRow: {
    gap: 7,
  },
  docChip: {
    flex: 1,
    paddingVertical: 9,
    paddingHorizontal: 8,
    borderRadius: RADIUS.pill,
    borderWidth: 1.2,
    alignItems: 'center',
  },
  idFieldsStack: {
    gap: 10,
    width: '100%',
  },
  fieldGroup: {
    gap: 5,
    width: '100%',
  },
  input: {
    height: 46,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 13,
    fontSize: 14,
  },
  docSlot: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  idPreviewLarge: {
    width: '100%',
    height: 155,
    borderRadius: RADIUS.sm,
  },
  slotActions: {
    gap: 8,
  },
  slotBtnPrimary: {
    flex: 1,
    height: 40,
    borderRadius: RADIUS.pill,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  slotBtnSecondary: {
    flex: 1,
    height: 40,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
});
