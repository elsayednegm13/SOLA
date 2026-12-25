import * as ScreenCapture from 'expo-screen-capture';
import { useEffect } from 'react';
import { Alert, Platform } from 'react-native';
import { useLanguage } from '@/providers/LanguageProvider';
import { ChatApi } from '@/services/api/chat.api';

interface UseScreenProtectionOptions {
  /** Optional active conversation ID — reports iOS screenshot attempts to the server */
  conversationId?: string;
  /** Unique protection key so nested screens do not prematurely unlock each other */
  screenKey?: string;
  enabled?: boolean;
}

export function useScreenProtection(options: UseScreenProtectionOptions = {}): void {
  const { conversationId, screenKey = 'sola_sensitive_screen', enabled = true } = options;
  const { language } = useLanguage();

  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;

    let active = true;
    ScreenCapture.preventScreenCaptureAsync(screenKey).catch(() => {});

    const subscription = ScreenCapture.addScreenshotListener(() => {
      if (!active) return;

      if (conversationId) {
        ChatApi.recordScreenshotEvent(conversationId).catch(() => {});
      }

      Alert.alert(
        language === 'ar' ? 'تنبيه الخصوصية والأمان' : 'Privacy & Safety Notice',
        language === 'ar'
          ? 'حفاظاً على خصوصية الأعضاء في سولا، تُحظر لقطات الشاشة داخل الشاشات والمحادثات المحمية.'
          : 'To protect member privacy on Sola, screenshots are restricted on sensitive screens and chats.'
      );
    });

    return () => {
      active = false;
      subscription.remove();
      ScreenCapture.allowScreenCaptureAsync(screenKey).catch(() => {});
    };
  }, [enabled, screenKey, conversationId, language]);
}
