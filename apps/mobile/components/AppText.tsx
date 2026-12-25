import React from 'react';
import { Text, TextProps, TextStyle } from 'react-native';
import { Fonts } from '@/constants/theme';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';

export type FontWeightName = 'regular' | 'medium' | 'semibold' | 'bold';

interface AppTextProps extends TextProps {
  weight?: FontWeightName;
  color?: string;
  size?: number;
  align?: TextStyle['textAlign'];
  latin?: boolean;
  lineHeight?: number;
}

const ARABIC_RE = /[\u0600-\u06FF]/;

export function AppText({
  weight = 'regular',
  color,
  size = 15,
  align,
  latin,
  lineHeight,
  style,
  children,
  ...rest
}: AppTextProps) {
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();

  const textSample =
    typeof children === 'string'
      ? children
      : Array.isArray(children)
      ? children.filter((c) => typeof c === 'string').join('')
      : '';

  const useArabicFont = !latin && (ARABIC_RE.test(textSample) || language === 'ar');
  const fontFamily = useArabicFont ? Fonts.ar[weight] : Fonts.en[weight];
  const computedLineHeight =
    lineHeight ?? Math.round(size * (useArabicFont ? 1.5 : 1.36));

  return (
    <Text
      style={[
        {
          fontFamily,
          color: color ?? colors.text,
          fontSize: size,
          lineHeight: computedLineHeight,
          textAlign: align ?? (isRTL ? 'right' : 'left'),
          includeFontPadding: false,
        },
        style,
      ]}
      {...rest}
    >
      {children}
    </Text>
  );
}
