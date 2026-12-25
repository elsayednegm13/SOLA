import { useQuery } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, router } from 'expo-router';
import {
  ArrowLeft,
  ArrowRight,
  Globe,
  HeartHandshake,
  MessageSquareQuote,
  ShieldCheck,
} from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { AppText } from '@/components/AppText';
import { GradientButton } from '@/components/GradientButton';
import { ScreenShell } from '@/components/ScreenShell';
import { SolaLoader } from '@/components/SolaLoader';
import { SolaLogo } from '@/components/SolaLogo';
import { Strings, tText } from '@/constants/i18n';
import { RADIUS, Shadows } from '@/constants/theme';
import { useAuth } from '@/providers/AuthProvider';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { ConfigApi } from '@/services/api/config.api';
import { QueryKeys } from '@/services/query-keys';

const HERO_ART = require('@/assets/images/welcome_hero.jpg');

interface SlideItem {
  id: string;
  tag: { ar: string; en: string };
  title: { ar: string; en: string };
  desc: { ar: string; en: string };
  tone: 'brand' | 'like' | 'verified';
  icon: 'quote' | 'shield' | 'handshake';
}

const SLIDES: SlideItem[] = [
  {
    id: '1',
    tag: { ar: 'ميزة سولا الأولى', en: 'Sola Signature' },
    title: Strings.welcome.slide1Title,
    desc: Strings.welcome.slide1Desc,
    tone: 'brand',
    icon: 'quote',
  },
  {
    id: '2',
    tag: { ar: 'حماية مجانية للفتاة', en: 'Women Safety Suite' },
    title: Strings.welcome.slide2Title,
    desc: Strings.welcome.slide2Desc,
    tone: 'like',
    icon: 'shield',
  },
  {
    id: '3',
    tag: { ar: 'بموافقة الطرفين فقط', en: 'Mutual Consent' },
    title: Strings.welcome.slide3Title,
    desc: Strings.welcome.slide3Desc,
    tone: 'verified',
    icon: 'handshake',
  },
];

export default function WelcomeScreen() {
  const { language, isRTL, toggleLanguage } = useLanguage();
  const { colors, isDark } = useTheme();
  const { isReady, isAuthenticated, me, isLoadingMe } = useAuth();
  const { height: windowH } = useWindowDimensions();

  const bootstrapQuery = useQuery({
    queryKey: QueryKeys.bootstrap,
    queryFn: () => ConfigApi.getBootstrap(),
    staleTime: 60_000,
    retry: 1,
  });

  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % SLIDES.length);
    }, 5200);
    return () => clearInterval(id);
  }, []);

  if (!isReady || isLoadingMe) {
    return <SolaLoader />;
  }

  if (isAuthenticated && me?.user.onboardingCompleted) {
    return <Redirect href="/(tabs)" />;
  }

  const activeSlide = SLIDES[activeIndex];
  const activeCountryCount = bootstrapQuery.data?.countries?.length ?? 6;
  const heroHeight = Math.min(Math.max(windowH * 0.34, 210), 300);

  const tonePalette = (tone: SlideItem['tone']) => {
    if (tone === 'like') {
      return { color: colors.like, bg: colors.likeSoft, border: colors.likeBorder };
    }
    if (tone === 'verified') {
      return { color: colors.verified, bg: colors.verifiedSoft, border: colors.verifiedBorder };
    }
    return { color: colors.brand, bg: colors.brandSoft, border: colors.brandBorder };
  };

  const slideTone = tonePalette(activeSlide.tone);

  const renderSlideIcon = (slide: SlideItem, color: string) => {
    if (slide.icon === 'shield') return <ShieldCheck size={14} color={color} />;
    if (slide.icon === 'handshake') return <HeartHandshake size={14} color={color} />;
    return <MessageSquareQuote size={14} color={color} />;
  };

  const handleStartAuth = () => {
    router.push('/onboarding');
  };

  return (
    <ScreenShell intensity="high" edges={['top', 'bottom']}>
      <View style={styles.root}>
        {/* Crisp editorial top bar */}
        <Animated.View
          entering={Platform.OS === 'web' ? undefined : FadeIn.duration(320)}
          style={[styles.topBar, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}
        >
          <SolaLogo size={36} showWordmark wordmarkSize={24} />
          <Pressable
            onPress={toggleLanguage}
            style={[
              styles.langPill,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
            accessibilityLabel="Switch language"
          >
            <Globe size={14} color={colors.textSecondary} />
            <AppText latin weight="semibold" size={12.5} color={colors.text}>
              {language === 'ar' ? 'EN' : 'عربي'}
            </AppText>
          </Pressable>
        </Animated.View>

        {/* Framed warm hero card */}
        <Animated.View
          entering={Platform.OS === 'web' ? undefined : FadeInDown.delay(60).duration(360)}
          style={styles.heroWrap}
        >
          <View
            style={[
              styles.heroFrame,
              Shadows.card,
              {
                height: heroHeight,
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
            ]}
          >
            <Image
              source={HERO_ART}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              contentPosition="center"
            />
            <LinearGradient
              colors={
                isDark
                  ? ['rgba(14, 17, 22, 0.08)', 'rgba(14, 17, 22, 0.72)']
                  : ['rgba(17, 20, 24, 0.04)', 'rgba(17, 20, 24, 0.62)']
              }
              style={StyleSheet.absoluteFill}
            />
            <View
              style={[
                styles.heroBadge,
                {
                  backgroundColor: 'rgba(255, 255, 255, 0.94)',
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                },
              ]}
            >
              <View style={[styles.liveDot, { backgroundColor: colors.like }]} />
              <AppText size={12} weight="bold" color="#111418">
                {language === 'ar'
                  ? `متاح في ${activeCountryCount} دول عربية • زواج جاد وهادئ`
                  : `Live in ${activeCountryCount} Arab countries • Serious marriage`}
              </AppText>
            </View>
          </View>
        </Animated.View>

        {/* Clean value proposition carousel */}
        <Animated.View
          entering={Platform.OS === 'web' ? undefined : FadeInDown.delay(120).duration(360)}
          style={styles.carouselWrap}
        >
          <Pressable
            onPress={() => setActiveIndex((prev) => (prev + 1) % SLIDES.length)}
            style={styles.slide}
          >
            <View
              style={[
                styles.slideTag,
                {
                  backgroundColor: slideTone.bg,
                  borderColor: slideTone.border,
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                },
              ]}
            >
              {renderSlideIcon(activeSlide, slideTone.color)}
              <AppText size={11.5} weight="bold" color={slideTone.color}>
                {tText(activeSlide.tag, language)}
              </AppText>
            </View>

            <AppText
              weight="bold"
              size={25}
              align="center"
              color={colors.text}
              lineHeight={36}
              style={styles.slideTitle}
            >
              {tText(activeSlide.title, language)}
            </AppText>

            <AppText
              size={14}
              align="center"
              color={colors.textSecondary}
              lineHeight={22}
              style={styles.slideDesc}
            >
              {tText(activeSlide.desc, language)}
            </AppText>
          </Pressable>

          <View style={styles.dotsRow}>
            {SLIDES.map((s, i) => {
              const active = i === activeIndex;
              return (
                <Pressable key={s.id} onPress={() => setActiveIndex(i)}>
                  <View
                    style={[
                      styles.dot,
                      {
                        backgroundColor: active ? colors.brand : colors.borderStrong,
                        width: active ? 24 : 7,
                      },
                    ]}
                  />
                </Pressable>
              );
            })}
          </View>
        </Animated.View>

        <View style={{ flex: 1 }} />

        {/* Crisp bottom CTA dock */}
        <Animated.View
          entering={Platform.OS === 'web' ? undefined : FadeInDown.delay(180).duration(380)}
          style={styles.ctaContainer}
        >
          <GradientButton
            title={
              isAuthenticated
                ? language === 'ar'
                  ? 'استكمال إنشاء ملفك الشخصي'
                  : 'Complete Your Profile'
                : tText(Strings.welcome.getStarted, language)
            }
            onPress={handleStartAuth}
            variant="primary"
            size="lg"
            icon={
              isRTL ? (
                <ArrowLeft size={18} color="#FFFFFF" />
              ) : (
                <ArrowRight size={18} color="#FFFFFF" />
              )
            }
          />

          {!isAuthenticated ? (
            <GradientButton
              title={
                language === 'ar'
                  ? 'لديك حساب بالفعل؟ تسجيل الدخول برقم الجوال'
                  : 'Already have an account? Sign in with phone'
              }
              onPress={handleStartAuth}
              variant="secondary"
              size="md"
            />
          ) : null}

          <View style={[styles.trustRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <ShieldCheck size={14} color={colors.like} />
            <AppText size={11.5} color={colors.textMuted} weight="medium" align="center">
              {tText(Strings.welcome.principle, language)}
            </AppText>
          </View>
        </Animated.View>
      </View>
    </ScreenShell>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  topBar: {
    paddingTop: 14,
    paddingHorizontal: 20,
    paddingBottom: 10,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  langPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderWidth: 1,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 13,
    paddingVertical: 7,
  },
  heroWrap: {
    paddingHorizontal: 20,
    marginTop: 4,
  },
  heroFrame: {
    width: '100%',
    borderRadius: RADIUS.xl,
    overflow: 'hidden',
    borderWidth: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    padding: 14,
  },
  heroBadge: {
    alignItems: 'center',
    gap: 7,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  carouselWrap: {
    marginTop: 22,
    paddingHorizontal: 24,
  },
  slide: {
    width: '100%',
    minHeight: 150,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  slideTag: {
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
  },
  slideTitle: {
    maxWidth: 340,
  },
  slideDesc: {
    maxWidth: 330,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 7,
    marginTop: 12,
  },
  dot: {
    height: 7,
    borderRadius: 4,
  },
  ctaContainer: {
    paddingHorizontal: 20,
    paddingBottom: 20,
    paddingTop: 8,
    gap: 10,
  },
  trustRow: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingTop: 4,
  },
});
