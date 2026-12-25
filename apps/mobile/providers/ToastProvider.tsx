import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
} from 'lucide-react-native';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  AccessibilityInfo,
  Platform,
  Pressable,
  StatusBar,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';
import { AppText } from '@/components/AppText';
import { Shadows } from '@/constants/theme';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';

export type MobileToastTone = 'success' | 'error' | 'warning' | 'info';

export interface ShowToastOptions {
  message: string;
  tone?: MobileToastTone;
  title?: string;
  durationMs?: number;
}

interface MobileToastItem {
  id: string;
  message: string;
  title?: string;
  tone: MobileToastTone;
  durationMs: number;
}

export interface ToastContextValue {
  showToast: (options: ShowToastOptions) => void;
  success: (message: string, title?: string, durationMs?: number) => void;
  error: (message: string, title?: string, durationMs?: number) => void;
  warning: (message: string, title?: string, durationMs?: number) => void;
  info: (message: string, title?: string, durationMs?: number) => void;
  dismissToast: (id: string) => void;
}

interface ToastStateContextValue {
  toasts: MobileToastItem[];
  reduceMotion: boolean;
}

const MAX_VISIBLE_TOASTS = 3;
const DEDUPE_WINDOW_MS = 1000;
const SUCCESS_INFO_DURATION_MS = 2800;
const ERROR_WARNING_DURATION_MS = 4200;

const ToastActionsContext = createContext<ToastContextValue | null>(null);
const ToastStateContext = createContext<ToastStateContextValue | null>(null);

function getDefaultDuration(tone: MobileToastTone): number {
  return tone === 'error' || tone === 'warning'
    ? ERROR_WARNING_DURATION_MS
    : SUCCESS_INFO_DURATION_MS;
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<MobileToastItem[]>([]);
  const [reduceMotion, setReduceMotion] = useState(false);

  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const recentSignaturesRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) setReduceMotion(Boolean(enabled));
      })
      .catch(() => {});

    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', (enabled) => {
      if (active) setReduceMotion(Boolean(enabled));
    });

    return () => {
      active = false;
      sub?.remove?.();
    };
  }, []);

  const clearTimerFor = useCallback((id: string) => {
    const existing = timersRef.current.get(id);
    if (existing !== undefined) {
      clearTimeout(existing);
      timersRef.current.delete(id);
    }
  }, []);

  const dismissToast = useCallback(
    (id: string) => {
      clearTimerFor(id);
      setToasts((prev) => prev.filter((item) => item.id !== id));
    },
    [clearTimerFor]
  );

  const showToast = useCallback(
    (options: ShowToastOptions) => {
      const trimmedMsg = options.message.trim();
      if (!trimmedMsg) return;

      const tone: MobileToastTone = options.tone ?? 'info';
      const trimmedTitle = options.title?.trim() || undefined;
      const now = Date.now();
      const signature = `${tone}::${trimmedTitle ?? ''}::${trimmedMsg}`;

      // Prune expired signatures & deduplicate identical messages within 1s
      for (const [sig, ts] of recentSignaturesRef.current.entries()) {
        if (now - ts >= DEDUPE_WINDOW_MS) {
          recentSignaturesRef.current.delete(sig);
        }
      }
      const lastSeen = recentSignaturesRef.current.get(signature);
      if (lastSeen !== undefined && now - lastSeen < DEDUPE_WINDOW_MS) {
        return;
      }
      recentSignaturesRef.current.set(signature, now);

      const durationMs =
        typeof options.durationMs === 'number' && Number.isFinite(options.durationMs)
          ? Math.max(1000, options.durationMs)
          : getDefaultDuration(tone);

      const id = `${now}-${Math.random().toString(36).slice(2, 7)}`;
      const nextItem: MobileToastItem = {
        id,
        message: trimmedMsg,
        title: trimmedTitle,
        tone,
        durationMs,
      };

      setToasts((prev) => {
        const combined = [...prev, nextItem];
        if (combined.length > MAX_VISIBLE_TOASTS) {
          const overflow = combined.length - MAX_VISIBLE_TOASTS;
          const evicted = combined.slice(0, overflow);
          evicted.forEach((item) => clearTimerFor(item.id));
          return combined.slice(overflow);
        }
        return combined;
      });

      const timer = setTimeout(() => {
        dismissToast(id);
      }, durationMs);
      timersRef.current.set(id, timer);
    },
    [clearTimerFor, dismissToast]
  );

  const success = useCallback(
    (message: string, title?: string, durationMs?: number) => {
      showToast({ message, title, tone: 'success', durationMs });
    },
    [showToast]
  );

  const error = useCallback(
    (message: string, title?: string, durationMs?: number) => {
      showToast({ message, title, tone: 'error', durationMs });
    },
    [showToast]
  );

  const warning = useCallback(
    (message: string, title?: string, durationMs?: number) => {
      showToast({ message, title, tone: 'warning', durationMs });
    },
    [showToast]
  );

  const info = useCallback(
    (message: string, title?: string, durationMs?: number) => {
      showToast({ message, title, tone: 'info', durationMs });
    },
    [showToast]
  );

  useEffect(() => {
    const timers = timersRef.current;
    const recent = recentSignaturesRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
      recent.clear();
    };
  }, []);

  const actionsValue = useMemo<ToastContextValue>(
    () => ({
      showToast,
      success,
      error,
      warning,
      info,
      dismissToast,
    }),
    [showToast, success, error, warning, info, dismissToast]
  );

  const stateValue = useMemo<ToastStateContextValue>(
    () => ({
      toasts,
      reduceMotion,
    }),
    [toasts, reduceMotion]
  );

  return (
    <ToastActionsContext.Provider value={actionsValue}>
      <ToastStateContext.Provider value={stateValue}>{children}</ToastStateContext.Provider>
    </ToastActionsContext.Provider>
  );
}

interface ToastCardProps {
  item: MobileToastItem;
  reduceMotion: boolean;
  onDismiss: (id: string) => void;
}

const ToastItemCard = React.memo(function ToastItemCard({
  item,
  reduceMotion,
  onDismiss,
}: ToastCardProps) {
  const { isRTL, language } = useLanguage();
  const { colors } = useTheme();

  const translateY = useSharedValue(reduceMotion ? 0 : -24);
  const opacity = useSharedValue(0);
  const dragY = useSharedValue(0);

  const dismissingRef = useRef(false);
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (reduceMotion) {
      translateY.set(0);
      opacity.set(withTiming(1, { duration: 120, easing: Easing.out(Easing.quad) }));
    } else {
      translateY.set(
        withSpring(0, {
          damping: 18,
          stiffness: 220,
          mass: 0.85,
        })
      );
      opacity.set(
        withTiming(1, {
          duration: 190,
          easing: Easing.out(Easing.cubic),
        })
      );
    }

    return () => {
      if (exitTimerRef.current) {
        clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
      cancelAnimation(translateY);
      cancelAnimation(opacity);
      cancelAnimation(dragY);
    };
  }, [reduceMotion, translateY, opacity, dragY]);

  const finishDismiss = useCallback(() => {
    onDismiss(item.id);
  }, [item.id, onDismiss]);

  const handleTapDismiss = useCallback(() => {
    if (dismissingRef.current) return;
    dismissingRef.current = true;
    if (reduceMotion) {
      finishDismiss();
      return;
    }
    translateY.set(withTiming(-18, { duration: 130, easing: Easing.in(Easing.quad) }));
    opacity.set(withTiming(0, { duration: 130, easing: Easing.in(Easing.quad) }));
    exitTimerRef.current = setTimeout(() => {
      finishDismiss();
    }, 135);
  }, [finishDismiss, opacity, reduceMotion, translateY]);

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .minDistance(8)
        .onUpdate((event) => {
          dragY.value =
            event.translationY < 0 ? event.translationY : event.translationY * 0.15;
        })
        .onEnd((event) => {
          if (event.translationY < -24 || event.velocityY < -420) {
            opacity.value = withTiming(0, { duration: 120 });
            dragY.value = withTiming(-44, { duration: 120 }, () => {
              scheduleOnRN(finishDismiss);
            });
          } else {
            dragY.value = withSpring(0, { damping: 18, stiffness: 260 });
          }
        }),
    [dragY, finishDismiss, opacity]
  );

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateY: translateY.value + dragY.value }],
  }));

  const palette = useMemo(() => {
    switch (item.tone) {
      case 'success':
        return {
          accent: '#00C389',
          iconBg: colors.likeSoft,
          border: colors.likeBorder,
          Icon: CheckCircle2,
        };
      case 'error':
        return {
          accent: '#E11D48',
          iconBg: colors.dangerSoft,
          border: colors.dangerBorder,
          Icon: AlertCircle,
        };
      case 'warning':
        return {
          accent: colors.warning,
          iconBg: colors.warningSoft,
          border: colors.warningBorder,
          Icon: AlertTriangle,
        };
      case 'info':
      default:
        return {
          accent: colors.verified,
          iconBg: colors.verifiedSoft,
          border: colors.verifiedBorder,
          Icon: Info,
        };
    }
  }, [colors, item.tone]);

  const ToneIcon = palette.Icon;

  const cardInner = (
    <Animated.View style={animatedStyle}>
      <Pressable
        onPress={handleTapDismiss}
        accessibilityRole="alert"
        accessibilityLabel={item.title ? `${item.title}. ${item.message}` : item.message}
        style={[
          styles.card,
          Shadows.card,
          {
            backgroundColor: colors.card,
            borderColor: palette.border,
            flexDirection: isRTL ? 'row-reverse' : 'row',
          },
        ]}
      >
        <View style={[styles.accentRail, { backgroundColor: palette.accent }]} />

        <View
          style={[
            styles.contentRow,
            { flexDirection: isRTL ? 'row-reverse' : 'row' },
          ]}
        >
          <View
            style={[
              styles.iconWrap,
              {
                backgroundColor: palette.iconBg,
                borderColor: palette.border,
              },
            ]}
          >
            <ToneIcon size={17} color={palette.accent} />
          </View>

          <View style={styles.textWrap}>
            {item.title ? (
              <AppText
                weight="bold"
                size={13.5}
                color={colors.text}
                align={isRTL ? 'right' : 'left'}
                numberOfLines={1}
              >
                {item.title}
              </AppText>
            ) : null}
            <AppText
              weight={item.title ? 'medium' : 'semibold'}
              size={13}
              color={item.title ? colors.textSecondary : colors.text}
              align={isRTL ? 'right' : 'left'}
              lineHeight={19}
              numberOfLines={3}
            >
              {item.message}
            </AppText>
          </View>

          <Pressable
            onPress={handleTapDismiss}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={language === 'ar' ? 'إغلاق الإشعار' : 'Dismiss notification'}
            style={[styles.closeBtn, { backgroundColor: colors.surface }]}
          >
            <X size={14} color={colors.textMuted} />
          </Pressable>
        </View>
      </Pressable>
    </Animated.View>
  );

  if (Platform.OS === 'web') {
    return cardInner;
  }

  return <GestureDetector gesture={panGesture}>{cardInner}</GestureDetector>;
});

export function ToastViewport() {
  const actions = useContext(ToastActionsContext);
  const state = useContext(ToastStateContext);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  if (!actions || !state || state.toasts.length === 0) {
    return null;
  }

  const isWideWeb = Platform.OS === 'web' && width > 560;
  const topOffset =
    Math.max(
      insets.top,
      Platform.OS === 'android' ? (StatusBar.currentHeight ?? 24) : 12
    ) + 10;

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.viewport,
        {
          top: topOffset,
        },
      ]}
    >
      <View
        pointerEvents="box-none"
        style={[styles.stack, isWideWeb && styles.stackWideWeb]}
      >
        {state.toasts.map((item) => (
          <ToastItemCard
            key={item.id}
            item={item}
            reduceMotion={state.reduceMotion}
            onDismiss={actions.dismissToast}
          />
        ))}
      </View>
    </View>
  );
}

export function useToast(): ToastContextValue {
  const actions = useContext(ToastActionsContext);
  if (!actions) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return actions;
}

const styles = StyleSheet.create({
  viewport: {
    position: 'absolute',
    left: 16,
    right: 16,
    zIndex: 9000,
    elevation: 9000,
    alignItems: 'center',
  },
  stack: {
    width: '100%',
    gap: 8,
  },
  stackWideWeb: {
    maxWidth: 428,
    alignSelf: 'center',
  },
  card: {
    width: '100%',
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'stretch',
  },
  accentRail: {
    width: 4,
  },
  contentRow: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 11,
    paddingHorizontal: 12,
    gap: 10,
  },
  iconWrap: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  textWrap: {
    flex: 1,
    gap: 2,
  },
  closeBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
