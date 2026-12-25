import { CameraType, CameraView, useCameraPermissions } from 'expo-camera';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import {
  Camera,
  Check,
  ImagePlus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { AppText } from '@/components/AppText';
import { GradientButton } from '@/components/GradientButton';
import { RADIUS } from '@/constants/theme';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';
import type { SelfieChallenge } from '@/services/api/verification.api';

export type CaptureMode = 'selfie' | 'id_front' | 'id_back';

const CHALLENGE_LABELS: Record<SelfieChallenge, { ar: string; en: string }> = {
  look_straight: {
    ar: 'تحدي الحيوية: انظر مباشرةً نحو الكاميرا',
    en: 'Liveness Challenge: Look straight at the camera',
  },
  turn_slightly_left: {
    ar: 'تحدي الحيوية: أدر وجهك قليلاً نحو اليسار',
    en: 'Liveness Challenge: Turn your head slightly left',
  },
  smile_naturally: {
    ar: 'تحدي الحيوية: ابتسم ابتسامة طبيعية هادئة',
    en: 'Liveness Challenge: Give a natural smile',
  },
};

interface CameraCaptureModalProps {
  visible: boolean;
  mode: CaptureMode;
  challenge?: SelfieChallenge | null;
  onClose: () => void;
  onCaptured: (uri: string, meta?: { width?: number; height?: number }) => void;
}

export function CameraCaptureModal({
  visible,
  mode,
  challenge,
  onClose,
  onCaptured,
}: CameraCaptureModalProps) {
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();
  const isSelfie = mode === 'selfie';
  const [permission, requestPermission] = useCameraPermissions();
  const cameraRef = useRef<CameraView>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  // Live selfie is strictly locked to the front camera
  const [facing, setFacing] = useState<CameraType>(isSelfie ? 'front' : 'back');
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturing, setCapturing] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [previewMeta, setPreviewMeta] = useState<{ width?: number; height?: number }>({});

  const scanY = useSharedValue(0);

  useEffect(() => {
    if (!visible) {
      cancelAnimation(scanY);
      return;
    }
    scanY.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.ease) }),
          withTiming(0, { duration: 1800, easing: Easing.inOut(Easing.ease) })
        ),
        -1,
        true
      )
    );
    return () => {
      cancelAnimation(scanY);
    };
  }, [visible, scanY]);

  const scanLineStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: scanY.value * (isSelfie ? 230 : 168) }],
  }));

  const title = isSelfie
    ? language === 'ar'
      ? 'التقاط صورة حيّة'
      : 'Live Selfie Verification'
    : mode === 'id_front'
    ? language === 'ar'
      ? 'تصوير الوجه الأمامي للهوية'
      : 'Capture ID Front'
    : language === 'ar'
    ? 'تصوير الوجه الخلفي للهوية'
    : 'Capture ID Back';

  const tip = isSelfie
    ? language === 'ar'
      ? 'ضع وجهك داخل الإطار البيضاوي بإضاءة واضحة — يُلتقط السيلفي من الكاميرا المباشرة فقط'
      : 'Center your face in the oval frame — live selfie requires direct camera capture only'
    : language === 'ar'
    ? 'أظهر الزوايا الأربع للهوية بوضوح وتجنب الانعكاس الضوئي'
    : 'Keep all four corners inside the frame without glare';

  const activeChallengeText =
    isSelfie && challenge ? CHALLENGE_LABELS[challenge][language] : null;

  const performSnap = async () => {
    if (!cameraRef.current || capturing) return;
    setCapturing(true);
    try {
      const result = await cameraRef.current.takePictureAsync({
        quality: 0.78,
        shutterSound: false,
      });
      if (result?.uri) {
        setPreviewUri(result.uri);
        setPreviewMeta({ width: result.width, height: result.height });
      } else {
        setCameraError(
          language === 'ar'
            ? 'تعذّر حفظ الصورة، يرجى إعادة المحاولة بإضاءة واضحة.'
            : 'Could not capture photo. Please retry in clear lighting.'
        );
      }
    } catch {
      setCameraError(
        language === 'ar'
          ? 'حدث خطأ أثناء الالتقاط. تأكد من صلاحية الكاميرا وحاول مجدداً.'
          : 'Capture failed. Please check camera permissions and try again.'
      );
    } finally {
      setCapturing(false);
      setCountdown(null);
    }
  };

  const handleShutter = () => {
    if (capturing || countdown !== null) return;
    if (isSelfie) {
      setCountdown(3);
      let left = 3;
      if (timerRef.current) clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        left -= 1;
        if (left <= 0) {
          if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
          }
          setCountdown(null);
          void performSnap();
        } else {
          setCountdown(left);
        }
      }, 650);
    } else {
      void performSnap();
    }
  };

  // SECURITY INVARIANT: Gallery upload is strictly forbidden for live selfie mode.
  const handlePickFile = async () => {
    if (isSelfie) return;
    try {
      if (Platform.OS !== 'web') {
        const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (!perm.granted) {
          setCameraError(
            language === 'ar'
              ? 'يرجى السماح بالوصول للصور لاختيار صورة الهوية.'
              : 'Please allow photo library access to pick an ID image.'
          );
          return;
        }
      }
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.82,
        allowsEditing: false,
      });
      if (!res.canceled && res.assets?.[0]?.uri) {
        setPreviewUri(res.assets[0].uri);
        setPreviewMeta({
          width: res.assets[0].width,
          height: res.assets[0].height,
        });
        setCameraError(null);
      }
    } catch {
      setCameraError(
        language === 'ar' ? 'تعذّر فتح معرض الصور.' : 'Could not open photo library.'
      );
    }
  };

  const handleConfirm = () => {
    if (!previewUri) return;
    onCaptured(previewUri, previewMeta);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" transparent={false} onRequestClose={onClose}>
      <View style={styles.root}>
        {/* Top bar */}
        <View style={[styles.topBar, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <Pressable onPress={onClose} style={styles.circleBtn} accessibilityLabel="Close camera">
            <X size={20} color="#FFFFFF" />
          </Pressable>
          <View style={{ flex: 1, alignItems: 'center' }}>
            <AppText weight="bold" size={16} color="#FFFFFF" align="center">
              {title}
            </AppText>
            <View style={[styles.encRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <ShieldCheck size={12} color={colors.like} />
              <AppText size={11} color={colors.like} weight="semibold">
                {language === 'ar' ? 'مشفّر وخاص تماماً' : 'Private & encrypted'}
              </AppText>
            </View>
          </View>
          {!previewUri && !isSelfie ? (
            <Pressable
              onPress={() => setFacing((f) => (f === 'front' ? 'back' : 'front'))}
              style={styles.circleBtn}
              accessibilityLabel="Flip camera"
            >
              <RefreshCw size={18} color="#FFFFFF" />
            </Pressable>
          ) : (
            <View style={{ width: 40 }} />
          )}
        </View>

        {/* Camera / Preview Canvas */}
        <View style={styles.stage}>
          {previewUri ? (
            <View style={styles.previewWrap}>
              <Image
                source={{ uri: previewUri }}
                style={[
                  isSelfie ? styles.selfiePreview : styles.idPreview,
                  { borderColor: colors.like },
                ]}
                contentFit="cover"
              />
              <View
                style={[
                  styles.capturedBadge,
                  { backgroundColor: colors.like, flexDirection: isRTL ? 'row-reverse' : 'row' },
                ]}
              >
                <Check size={14} color="#FFFFFF" />
                <AppText size={12} weight="bold" color="#FFFFFF">
                  {language === 'ar' ? 'تم الالتقاط بنجاح — راجع الوضوح' : 'Captured — check clarity'}
                </AppText>
              </View>
            </View>
          ) : !permission ? (
            <View style={styles.centerCard}>
              <ActivityIndicator size="large" color={colors.brand} />
              <AppText size={13.5} color="#CBD5E1" align="center">
                {language === 'ar' ? 'جاري التحقق من إذن الكاميرا...' : 'Checking camera permission...'}
              </AppText>
            </View>
          ) : !permission.granted ? (
            <View style={styles.centerCard}>
              <View style={[styles.permIcon, { backgroundColor: 'rgba(254, 60, 114, 0.16)' }]}>
                <Camera size={30} color={colors.brand} />
              </View>
              <AppText weight="bold" size={18} align="center" color="#FFFFFF">
                {language === 'ar' ? 'نحتاج إذن الكاميرا للتوثيق' : 'Camera Permission Needed'}
              </AppText>
              <AppText size={13.5} color="#9CA3AF" align="center">
                {language === 'ar'
                  ? 'نستخدم الكاميرا فقط للتحقق الفوري من هويتك ولا تُعرض الصور لأي مستخدم.'
                  : 'Used strictly for verifying your real identity. Never shown to other members.'}
              </AppText>
              <GradientButton
                title={language === 'ar' ? 'السماح بفتح الكاميرا' : 'Allow Camera Access'}
                variant="primary"
                onPress={requestPermission}
              />
              {!isSelfie && (
                <GradientButton
                  title={language === 'ar' ? 'أو رفع صورة من الجهاز' : 'Or upload from device'}
                  variant="secondary"
                  size="md"
                  icon={<ImagePlus size={17} color={colors.text} />}
                  onPress={handlePickFile}
                />
              )}
            </View>
          ) : (
            <View style={styles.cameraContainer}>
              {visible && (
                <CameraView
                  ref={cameraRef}
                  style={StyleSheet.absoluteFill}
                  facing={isSelfie ? 'front' : facing}
                  mirror={isSelfie || facing === 'front'}
                  animateShutter
                  onCameraReady={() => {
                    setCameraReady(true);
                    setCameraError(null);
                  }}
                  onMountError={(e) => {
                    setCameraError(
                      e?.message ||
                        (isSelfie
                          ? language === 'ar'
                            ? 'يلزم وجود كاميرا أمامية فعّالة لإتمام توثيق السيلفي الحي.'
                            : 'An active front camera is required for live selfie liveness check.'
                          : language === 'ar'
                          ? 'لم يتم العثور على كاميرا متصلة. يمكنك رفع صورة الوثيقة من جهازك.'
                          : 'No active camera found. You can upload your ID photo from your device.')
                    );
                  }}
                />
              )}

              {/* Reticle guide + server liveness challenge banner */}
              <View pointerEvents="none" style={styles.reticleOverlay}>
                {activeChallengeText ? (
                  <View
                    style={[
                      styles.challengeBanner,
                      { flexDirection: isRTL ? 'row-reverse' : 'row' },
                    ]}
                  >
                    <Sparkles size={15} color={colors.gold} />
                    <AppText weight="bold" size={13} color="#FFFFFF" align="center">
                      {activeChallengeText}
                    </AppText>
                  </View>
                ) : null}

                <View
                  style={[
                    isSelfie ? styles.ovalFrame : styles.cardFrame,
                    { borderColor: isSelfie ? colors.brand : colors.verified },
                  ]}
                >
                  <Animated.View
                    style={[
                      styles.scanBeam,
                      { backgroundColor: isSelfie ? colors.brand : colors.verified },
                      scanLineStyle,
                    ]}
                  />
                  {!isSelfie && (
                    <>
                      <View style={[styles.corner, styles.cTL, { borderColor: colors.verified }]} />
                      <View style={[styles.corner, styles.cTR, { borderColor: colors.verified }]} />
                      <View style={[styles.corner, styles.cBL, { borderColor: colors.verified }]} />
                      <View style={[styles.corner, styles.cBR, { borderColor: colors.verified }]} />
                    </>
                  )}
                </View>

                {countdown !== null && (
                  <View style={[styles.countdownCircle, { backgroundColor: colors.brand }]}>
                    <AppText latin weight="bold" size={44} color="#FFFFFF" align="center">
                      {countdown}
                    </AppText>
                  </View>
                )}

                {!cameraReady && !cameraError && (
                  <View style={styles.loadingPill}>
                    <ActivityIndicator size="small" color={colors.brand} />
                    <AppText size={12} color="#FFFFFF">
                      {language === 'ar' ? 'جاري تشغيل الكاميرا...' : 'Starting camera...'}
                    </AppText>
                  </View>
                )}
              </View>
            </View>
          )}
        </View>

        {/* Bottom guidance & shutter controls */}
        <View style={styles.bottomBar}>
          {cameraError ? (
            <View style={styles.errorBox}>
              <AppText size={12.5} color="#FCA5A5" align="center">
                {cameraError}
              </AppText>
            </View>
          ) : (
            <AppText size={13} color="#9CA3AF" align="center">
              {tip}
            </AppText>
          )}

          {previewUri ? (
            <View style={[styles.previewActions, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <View style={{ flex: 1 }}>
                <GradientButton
                  title={language === 'ar' ? 'إعادة الالتقاط' : 'Retake'}
                  variant="secondary"
                  size="md"
                  icon={<RotateCcw size={16} color={colors.text} />}
                  onPress={() => {
                    setPreviewUri(null);
                    setCameraError(null);
                  }}
                />
              </View>
              <View style={{ flex: 1.3 }}>
                <GradientButton
                  title={language === 'ar' ? 'اعتماد هذه الصورة' : 'Use This Photo'}
                  variant="emerald"
                  size="md"
                  icon={<Check size={17} color="#FFFFFF" />}
                  onPress={handleConfirm}
                />
              </View>
            </View>
          ) : (
            <View style={[styles.controlsRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              {/* SECURITY: Upload button is NEVER rendered in selfie mode */}
              {!isSelfie ? (
                <Pressable onPress={handlePickFile} style={styles.sideAction}>
                  <ImagePlus size={20} color="#FFFFFF" />
                  <AppText size={10.5} color="#9CA3AF" align="center">
                    {language === 'ar' ? 'رفع ملف' : 'Upload'}
                  </AppText>
                </Pressable>
              ) : (
                <View style={styles.sideAction} />
              )}

              <Pressable
                onPress={handleShutter}
                disabled={!permission?.granted || capturing || countdown !== null}
                style={[
                  styles.shutterOuter,
                  (!permission?.granted || capturing) && { opacity: 0.45 },
                ]}
                accessibilityLabel="Capture photo"
              >
                <View style={[styles.shutterInner, { backgroundColor: colors.brand }]}>
                  {capturing ? (
                    <ActivityIndicator color="#FFFFFF" size="small" />
                  ) : (
                    <Camera size={24} color="#FFFFFF" />
                  )}
                </View>
              </Pressable>

              {!isSelfie ? (
                <Pressable
                  onPress={() => setFacing((f) => (f === 'front' ? 'back' : 'front'))}
                  style={styles.sideAction}
                >
                  <RefreshCw size={20} color="#FFFFFF" />
                  <AppText size={10.5} color="#9CA3AF" align="center">
                    {language === 'ar' ? 'تبديل' : 'Flip'}
                  </AppText>
                </Pressable>
              ) : (
                <View style={styles.sideAction} />
              )}
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#0E1116',
  },
  topBar: {
    paddingTop: Platform.OS === 'ios' ? 52 : 20,
    paddingHorizontal: 18,
    paddingBottom: 14,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: '#161B22',
    borderBottomWidth: 1,
    borderBottomColor: '#2B313B',
  },
  circleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#222831',
    borderWidth: 1,
    borderColor: '#373F4C',
    justifyContent: 'center',
    alignItems: 'center',
  },
  encRow: {
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  stage: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#0A0D12',
  },
  cameraContainer: {
    width: '100%',
    height: '100%',
    position: 'relative',
    overflow: 'hidden',
  },
  reticleOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(10, 13, 18, 0.34)',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
  },
  challengeBanner: {
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(14, 17, 22, 0.88)',
    borderWidth: 1,
    borderColor: 'rgba(212, 160, 23, 0.5)',
    borderRadius: RADIUS.pill,
    paddingHorizontal: 16,
    paddingVertical: 9,
    maxWidth: '90%',
  },
  ovalFrame: {
    width: 248,
    height: 320,
    borderRadius: 160,
    borderWidth: 2.5,
    overflow: 'hidden',
    backgroundColor: 'transparent',
  },
  cardFrame: {
    width: '86%',
    maxWidth: 360,
    aspectRatio: 1.58,
    borderRadius: 18,
    borderWidth: 2,
    overflow: 'hidden',
    position: 'relative',
  },
  corner: {
    position: 'absolute',
    width: 28,
    height: 28,
  },
  cTL: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 14 },
  cTR: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 14 },
  cBL: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 14 },
  cBR: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 14 },
  scanBeam: {
    position: 'absolute',
    top: 20,
    left: 10,
    right: 10,
    height: 2.5,
    borderRadius: 2,
    opacity: 0.85,
  },
  countdownCircle: {
    position: 'absolute',
    width: 88,
    height: 88,
    borderRadius: 44,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingPill: {
    position: 'absolute',
    bottom: 28,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(14, 17, 22, 0.86)',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
  },
  previewWrap: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
    gap: 16,
  },
  selfiePreview: {
    width: 270,
    height: 350,
    borderRadius: 140,
    borderWidth: 3,
  },
  idPreview: {
    width: '92%',
    maxWidth: 380,
    aspectRatio: 1.58,
    borderRadius: 18,
    borderWidth: 2.5,
  },
  capturedBadge: {
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: RADIUS.pill,
  },
  centerCard: {
    width: '88%',
    maxWidth: 360,
    backgroundColor: '#1C2128',
    borderRadius: RADIUS.xl,
    borderWidth: 1,
    borderColor: '#2B313B',
    padding: 24,
    alignItems: 'center',
    gap: 14,
  },
  permIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
  bottomBar: {
    backgroundColor: '#161B22',
    borderTopWidth: 1,
    borderTopColor: '#2B313B',
    paddingHorizontal: 22,
    paddingTop: 16,
    paddingBottom: Platform.OS === 'ios' ? 34 : 22,
    gap: 16,
  },
  errorBox: {
    backgroundColor: 'rgba(220, 38, 38, 0.16)',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'rgba(220, 38, 38, 0.36)',
    padding: 10,
  },
  controlsRow: {
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  sideAction: {
    width: 64,
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
  },
  shutterOuter: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    padding: 4,
    justifyContent: 'center',
    alignItems: 'center',
  },
  shutterInner: {
    width: '100%',
    height: '100%',
    borderRadius: 34,
    justifyContent: 'center',
    alignItems: 'center',
  },
  previewActions: {
    gap: 10,
    alignItems: 'center',
  },
});
