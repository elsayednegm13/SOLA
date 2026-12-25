import React, {
  type ComponentRef,
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  Dimensions,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
  type DimensionValue,
  type KeyboardEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollViewProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useTheme } from '@/providers/ThemeProvider';

/**
 * Computes how much vertical bottom inset is actually needed when the soft
 * keyboard opens on Android (handles both edge-to-edge full-screen windows and
 * adjustResize windows without double-padding).
 */
function useAndroidKeyboardLift(
  containerRef: React.RefObject<ComponentRef<typeof View> | null>,
  enabled: boolean
) {
  const [liftHeight, setLiftHeight] = useState(0);

  useEffect(() => {
    if (!enabled || Platform.OS !== 'android') {
      return;
    }

    const handleShow = (event: KeyboardEvent) => {
      const kbHeight = event.endCoordinates?.height ?? 0;
      const kbScreenY = event.endCoordinates?.screenY ?? Dimensions.get('window').height - kbHeight;

      const node = containerRef.current;
      if (node && typeof node.measureInWindow === 'function') {
        node.measureInWindow((_x: number, y: number, _w: number, h: number) => {
          const containerBottom = y + h;
          const overlap = Math.max(0, containerBottom - kbScreenY);
          // If the OS already resized the window above the keyboard, overlap is ~0.
          setLiftHeight(overlap > 4 ? overlap : 0);
        });
      } else {
        setLiftHeight(kbHeight);
      }
    };

    const handleHide = () => {
      setLiftHeight(0);
    };

    const showSub = Keyboard.addListener('keyboardDidShow', handleShow);
    const hideSub = Keyboard.addListener('keyboardDidHide', handleHide);

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [containerRef, enabled]);

  return Platform.OS === 'android' && enabled ? liftHeight : 0;
}

export interface KeyboardSafeScrollViewProps extends ScrollViewProps {
  /** Extra spacing added below the content when keyboard is open (default 24). */
  extraBottomPadding?: number;
  /** Optional iOS KeyboardAvoidingView vertical offset. */
  keyboardVerticalOffset?: number;
  /** Optional sticky footer rendered below the ScrollView, lifted cleanly above the keyboard. */
  footer?: React.ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
}

/**
 * Unified keyboard-safe ScrollView for Android, iOS, and Web:
 * - Combines KeyboardAvoidingView (iOS) + live Keyboard listener (Android edge-to-edge)
 * - Adds dynamic paddingBottom (+24px) while keyboard is visible
 * - Automatically scrolls the currently focused TextInput smoothly above the keyboard
 */
export const KeyboardSafeScrollView = forwardRef<
  ComponentRef<typeof ScrollView>,
  KeyboardSafeScrollViewProps
>(
  function KeyboardSafeScrollView(
    {
      children,
      extraBottomPadding = 24,
      keyboardVerticalOffset = 0,
      footer,
      containerStyle,
      contentContainerStyle,
      onScroll,
      scrollEventThrottle = 16,
      keyboardShouldPersistTaps = 'handled',
      ...rest
    },
    forwardedRef
  ) {
    const innerScrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
    const outerViewRef = useRef<ComponentRef<typeof View>>(null);
    const scrollOffsetRef = useRef(0);
    const [activeKeyboardHeight, setActiveKeyboardHeight] = useState(0);

    useImperativeHandle(
      forwardedRef,
      () => innerScrollRef.current as ComponentRef<typeof ScrollView>
    );

    const androidLift = useAndroidKeyboardLift(outerViewRef, Boolean(footer));

    const scrollFocusedInputIntoView = useCallback(
      (kbScreenY: number) => {
        if (Platform.OS === 'web') return;
        const focusedInput = TextInput.State.currentlyFocusedInput?.() as
          | {
              measureInWindow?: (
                cb: (x: number, y: number, width: number, height: number) => void
              ) => void;
            }
          | null
          | undefined;

        if (!focusedInput || typeof focusedInput.measureInWindow !== 'function') {
          return;
        }

        focusedInput.measureInWindow((_x, y, _w, h) => {
          const inputBottom = y + h;
          const footerAllowance = footer ? 76 : 0;
          const safeBottom = kbScreenY - footerAllowance - extraBottomPadding;
          if (inputBottom > safeBottom) {
            const delta = inputBottom - safeBottom;
            innerScrollRef.current?.scrollTo({
              y: Math.max(0, scrollOffsetRef.current + delta),
              animated: true,
            });
          }
        });
      },
      [extraBottomPadding, footer]
    );

    useEffect(() => {
      if (Platform.OS === 'web') return;

      const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
      const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

      const showSub = Keyboard.addListener(showEvent, (e) => {
        const kbHeight = e.endCoordinates?.height ?? 0;
        const kbScreenY =
          e.endCoordinates?.screenY ?? Dimensions.get('window').height - kbHeight;
        setActiveKeyboardHeight(kbHeight);
        // Let layout settle slightly before scrolling focused field above keyboard
        setTimeout(() => scrollFocusedInputIntoView(kbScreenY), 60);
      });

      const hideSub = Keyboard.addListener(hideEvent, () => {
        setActiveKeyboardHeight(0);
      });

      return () => {
        showSub.remove();
        hideSub.remove();
      };
    }, [scrollFocusedInputIntoView]);

    const handleScroll = useCallback(
      (event: NativeSyntheticEvent<NativeScrollEvent>) => {
        scrollOffsetRef.current = event.nativeEvent.contentOffset.y;
        onScroll?.(event);
      },
      [onScroll]
    );

    // When no sticky footer is lifting the whole view, apply keyboard height directly
    // as dynamic ScrollView bottom padding so fields at the bottom remain reachable.
    const dynamicScrollBottomPad =
      activeKeyboardHeight > 0
        ? footer
          ? extraBottomPadding
          : Platform.OS === 'android'
          ? activeKeyboardHeight + extraBottomPadding
          : extraBottomPadding
        : 0;

    return (
      <View
        ref={outerViewRef}
        style={[
          styles.flex1,
          androidLift > 0 ? { paddingBottom: androidLift } : undefined,
          containerStyle,
        ]}
      >
        <KeyboardAvoidingView
          style={styles.flex1}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          keyboardVerticalOffset={keyboardVerticalOffset}
        >
          <ScrollView
            ref={innerScrollRef}
            keyboardShouldPersistTaps={keyboardShouldPersistTaps}
            automaticallyAdjustKeyboardInsets
            scrollEventThrottle={scrollEventThrottle}
            onScroll={handleScroll}
            contentContainerStyle={[
              contentContainerStyle,
              dynamicScrollBottomPad > 0 ? { paddingBottom: dynamicScrollBottomPad + 24 } : undefined,
            ]}
            {...rest}
          >
            {children}
          </ScrollView>
          {footer}
        </KeyboardAvoidingView>
      </View>
    );
  }
);

export interface KeyboardSafeContainerProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  keyboardVerticalOffset?: number;
}

/**
 * Keyboard-safe flex container for screens with a dedicated sticky input composer
 * at the bottom (such as Chat and Support Ticket Detail).
 */
export function KeyboardSafeContainer({
  children,
  style,
  keyboardVerticalOffset = 0,
}: KeyboardSafeContainerProps) {
  const containerRef = useRef<ComponentRef<typeof View>>(null);
  const androidLift = useAndroidKeyboardLift(containerRef, true);

  return (
    <View
      ref={containerRef}
      style={[
        styles.flex1,
        androidLift > 0 ? { paddingBottom: androidLift } : undefined,
        style,
      ]}
    >
      <KeyboardAvoidingView
        style={styles.flex1}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={keyboardVerticalOffset}
      >
        {children}
      </KeyboardAvoidingView>
    </View>
  );
}

export interface KeyboardSafeModalProps {
  visible: boolean;
  onClose: () => void;
  variant?: 'sheet' | 'center';
  maxHeight?: DimensionValue;
  children: React.ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  backdropClosable?: boolean;
}

/**
 * Unified keyboard-safe Modal / Bottom Sheet wrapper.
 * Automatically lifts sheet/dialog inputs and action buttons above the keyboard
 * on Android, iOS, and Web without clipping.
 */
export function KeyboardSafeModal({
  visible,
  onClose,
  variant = 'sheet',
  maxHeight = '88%',
  children,
  contentStyle,
  backdropClosable = true,
}: KeyboardSafeModalProps) {
  const { colors } = useTheme();
  const [androidKbHeight, setAndroidKbHeight] = useState(0);

  useEffect(() => {
    if (!visible || Platform.OS !== 'android') {
      return;
    }
    const showSub = Keyboard.addListener('keyboardDidShow', (e) => {
      setAndroidKbHeight(e.endCoordinates?.height ?? 0);
    });
    const hideSub = Keyboard.addListener('keyboardDidHide', () => {
      setAndroidKbHeight(0);
    });
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [visible]);

  const effectiveAndroidPad = visible && Platform.OS === 'android' ? androidKbHeight : 0;

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType={variant === 'sheet' ? 'slide' : 'fade'}
      onRequestClose={onClose}
    >
      <View
        style={[
          styles.modalRoot,
          variant === 'center' ? styles.modalCenter : styles.modalSheetAlign,
          {
            backgroundColor: colors.overlay,
            paddingBottom: effectiveAndroidPad,
          },
        ]}
      >
        {backdropClosable ? (
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        ) : null}

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={[
            styles.kavWrap,
            variant === 'center' ? styles.kavCenter : styles.kavSheet,
          ]}
          pointerEvents="box-none"
        >
          <View
            style={[
              variant === 'sheet'
                ? [
                    styles.sheetBox,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.border,
                      maxHeight,
                    },
                  ]
                : [
                    styles.centerBox,
                    {
                      backgroundColor: colors.card,
                      borderColor: colors.border,
                      maxHeight,
                    },
                  ],
              contentStyle,
            ]}
          >
            {children}
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex1: {
    flex: 1,
  },
  modalRoot: {
    flex: 1,
  },
  modalSheetAlign: {
    justifyContent: 'flex-end',
  },
  modalCenter: {
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  kavWrap: {
    flex: 1,
    width: '100%',
  },
  kavSheet: {
    justifyContent: 'flex-end',
  },
  kavCenter: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  sheetBox: {
    width: '100%',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: 1,
    overflow: 'hidden',
  },
  centerBox: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 24,
    borderWidth: 1,
    overflow: 'hidden',
  },
});
