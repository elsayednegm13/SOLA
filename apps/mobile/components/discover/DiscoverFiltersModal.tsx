import type { CityCode, CountryCode, GovernorateCode } from '@sola/shared';
import { BadgeCheck, Check, Crown, SlidersHorizontal, X } from 'lucide-react-native';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { GradientButton } from '@/components/GradientButton';
import { KeyboardSafeModal } from '@/components/KeyboardSafeView';
import { LocationCascadePicker } from '@/components/LocationCascadePicker';
import { RADIUS } from '@/constants/theme';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';

const AGE_RANGES: readonly {
  labelAr: string;
  labelEn: string;
  min?: number;
  max?: number;
}[] = [
  { labelAr: 'الكل', labelEn: 'Any', min: undefined, max: undefined },
  { labelAr: '18 – 26', labelEn: '18 – 26', min: 18, max: 26 },
  { labelAr: '25 – 34', labelEn: '25 – 34', min: 25, max: 34 },
  { labelAr: '32 – 45', labelEn: '32 – 45', min: 32, max: 45 },
];

export interface DiscoverFiltersModalProps {
  visible: boolean;
  canUsePremium: boolean;
  filterCountryCode: CountryCode;
  draftGovernorate?: GovernorateCode;
  draftCity?: CityCode;
  draftVerifiedOnly: boolean;
  draftMinAge?: number;
  draftMaxAge?: number;
  onChangeLocation: (next: {
    governorateCode?: GovernorateCode;
    cityCode?: CityCode;
  }) => void;
  onToggleVerifiedOnly: () => void;
  onChangeAgeRange: (min?: number, max?: number) => void;
  onReset: () => void;
  onApply: () => void;
  onClose: () => void;
}

export const DiscoverFiltersModal = React.memo(function DiscoverFiltersModal({
  visible,
  canUsePremium,
  filterCountryCode,
  draftGovernorate,
  draftCity,
  draftVerifiedOnly,
  draftMinAge,
  draftMaxAge,
  onChangeLocation,
  onToggleVerifiedOnly,
  onChangeAgeRange,
  onReset,
  onApply,
  onClose,
}: DiscoverFiltersModalProps) {
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();

  return (
    <KeyboardSafeModal
      visible={visible}
      onClose={onClose}
      variant="sheet"
      maxHeight="86%"
    >
      <View style={styles.modalSheet}>
        <View style={[styles.rowBetween, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <View style={[styles.inline, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
            <SlidersHorizontal size={18} color={colors.brand} />
            <AppText weight="bold" size={18} color={colors.text}>
              {language === 'ar' ? 'فلاتر البحث المتقدمة' : 'Discovery Filters'}
            </AppText>
          </View>
          <Pressable
            onPress={onClose}
            style={[styles.closeCircle, { backgroundColor: colors.surface }]}
          >
            <X size={18} color={colors.text} />
          </Pressable>
        </View>

        {!canUsePremium && (
          <View
            style={[
              styles.goldGate,
              {
                backgroundColor: colors.goldSoft,
                borderColor: colors.goldBorder,
                flexDirection: isRTL ? 'row-reverse' : 'row',
              },
            ]}
          >
            <Crown size={17} color={colors.goldDeep} />
            <AppText size={12.5} color={colors.goldDeep} weight="semibold" style={{ flex: 1 }}>
              {language === 'ar'
                ? 'الفلاتر المتقدمة متاحة في الباقة الذهبية (ومجاناً للفتيات الموثّقات).'
                : 'Advanced filters require Sola Gold (always free for verified women).'}
            </AppText>
          </View>
        )}

        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ gap: 14, paddingBottom: 12 }}
        >
          {/* Verified ID Toggle */}
          <Pressable
            onPress={onToggleVerifiedOnly}
            style={[
              styles.verifiedToggleRow,
              {
                backgroundColor: draftVerifiedOnly ? colors.verifiedSoft : colors.surface,
                borderColor: draftVerifiedOnly ? colors.verified : colors.border,
                flexDirection: isRTL ? 'row-reverse' : 'row',
              },
            ]}
          >
            <BadgeCheck
              size={19}
              color={draftVerifiedOnly ? colors.verified : colors.textMuted}
            />
            <AppText weight="bold" size={14} color={colors.text} style={{ flex: 1 }}>
              {language === 'ar' ? 'حسابات موثّقة بالهوية فقط' : 'ID-Verified Profiles Only'}
            </AppText>
            {draftVerifiedOnly ? <Check size={17} color={colors.verified} /> : null}
          </Pressable>

          {/* Age Ranges */}
          <View style={{ gap: 8 }}>
            <AppText weight="bold" size={13.5} color={colors.textSecondary}>
              {language === 'ar' ? 'الفئة العمرية' : 'Age Range'}
            </AppText>
            <View style={[styles.chipsWrap, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              {AGE_RANGES.map((r) => {
                const active = draftMinAge === r.min && draftMaxAge === r.max;
                return (
                  <Pressable
                    key={r.labelEn}
                    onPress={() => onChangeAgeRange(r.min, r.max)}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: active ? colors.brandSoft : colors.surface,
                        borderColor: active ? colors.brand : colors.border,
                      },
                    ]}
                  >
                    <AppText
                      size={12.5}
                      weight={active ? 'bold' : 'medium'}
                      color={active ? colors.brand : colors.textSecondary}
                    >
                      {language === 'ar' ? r.labelAr : r.labelEn}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Hierarchical Governorate & City Filter */}
          <View style={{ gap: 8 }}>
            <AppText weight="bold" size={13.5} color={colors.textSecondary}>
              {language === 'ar' ? 'المحافظة والمدينة' : 'Governorate & City'}
            </AppText>
            <LocationCascadePicker
              countryCode={filterCountryCode}
              governorateCode={draftGovernorate}
              cityCode={draftCity}
              allowAll
              onChange={({ governorateCode: nextGov, cityCode: nextCity }) => {
                onChangeLocation({
                  governorateCode: nextGov ?? undefined,
                  cityCode: nextCity ?? undefined,
                });
              }}
            />
          </View>
        </ScrollView>

        <View style={[styles.modalFooter, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <View style={{ flex: 1 }}>
            <GradientButton
              title={language === 'ar' ? 'مسح الكل' : 'Reset'}
              variant="secondary"
              size="md"
              onPress={onReset}
            />
          </View>
          <View style={{ flex: 1.5 }}>
            <GradientButton
              title={
                canUsePremium
                  ? language === 'ar'
                    ? 'تطبيق الفلاتر'
                    : 'Apply Filters'
                  : language === 'ar'
                  ? 'الترقية للذهبية'
                  : 'Upgrade to Gold'
              }
              variant={canUsePremium ? 'primary' : 'gold'}
              size="md"
              onPress={onApply}
            />
          </View>
        </View>
      </View>
    </KeyboardSafeModal>
  );
});

const styles = StyleSheet.create({
  modalSheet: {
    maxHeight: '100%',
    padding: 18,
    gap: 14,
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
  closeCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: 'center',
    alignItems: 'center',
  },
  goldGate: {
    alignItems: 'center',
    gap: 9,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 11,
  },
  verifiedToggleRow: {
    alignItems: 'center',
    gap: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1.2,
    padding: 13,
  },
  chipsWrap: {
    flexWrap: 'wrap',
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    borderWidth: 1.2,
  },
  modalFooter: {
    gap: 10,
    paddingTop: 6,
  },
});
