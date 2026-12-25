import {
  CITY_LOOKUPS,
  COUNTRY_LOOKUPS,
  GOVERNORATE_LOOKUPS,
  findGovernorateByCityCode,
  getCitiesByGovernorate,
  getGovernoratesByCountry,
  isCityInGovernorate,
  searchCitiesInCountry,
  searchGovernoratesInCountry,
  type CityCode,
  type CountryCode,
  type GovernorateCode,
} from '@sola/shared';
import {
  Check,
  ChevronDown,
  Lock,
  MapPin,
  Search,
  X,
} from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { AppText } from '@/components/AppText';
import { KeyboardSafeModal } from '@/components/KeyboardSafeView';
import { tText } from '@/constants/i18n';
import { Fonts, RADIUS } from '@/constants/theme';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';

export interface LocationCascadePickerProps {
  countryCode: CountryCode;
  governorateCode: GovernorateCode | null | undefined;
  cityCode: CityCode | null | undefined;
  onChange: (next: {
    governorateCode: GovernorateCode | null;
    cityCode: CityCode | null;
  }) => void;
  allowAll?: boolean;
  required?: boolean;
  errors?: {
    governorate?: string;
    city?: string;
  };
}

type SheetKind = 'quick_city' | 'governorate' | 'city' | null;

export function LocationCascadePicker({
  countryCode,
  governorateCode,
  cityCode,
  onChange,
  allowAll = false,
  required = false,
  errors,
}: LocationCascadePickerProps) {
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();

  const [openSheet, setOpenSheet] = useState<SheetKind>(null);
  const [query, setQuery] = useState('');

  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  const prevCountryRef = useRef(countryCode);
  useEffect(() => {
    if (prevCountryRef.current !== countryCode) {
      prevCountryRef.current = countryCode;
      onChangeRef.current({ governorateCode: null, cityCode: null });
    }
  }, [countryCode]);

  // Infer governorate safely if legacy profile only had cityCode
  const effectiveGovCode: GovernorateCode | null = useMemo(() => {
    if (governorateCode && GOVERNORATE_LOOKUPS[governorateCode]?.countryCode === countryCode) {
      return governorateCode;
    }
    if (cityCode && CITY_LOOKUPS[cityCode]?.countryCode === countryCode) {
      return findGovernorateByCityCode(cityCode)?.code ?? null;
    }
    return null;
  }, [countryCode, governorateCode, cityCode]);

  const effectiveCityCode: CityCode | null = useMemo(() => {
    if (!effectiveGovCode || !cityCode) return null;
    return isCityInGovernorate(cityCode, effectiveGovCode) ? cityCode : null;
  }, [effectiveGovCode, cityCode]);

  const countryMeta = COUNTRY_LOOKUPS[countryCode];
  const selectedGov = effectiveGovCode ? GOVERNORATE_LOOKUPS[effectiveGovCode] : null;
  const selectedCity = effectiveCityCode ? CITY_LOOKUPS[effectiveCityCode] : null;

  const governorateResults = useMemo(
    () =>
      query.trim()
        ? searchGovernoratesInCountry(countryCode, query)
        : getGovernoratesByCountry(countryCode),
    [countryCode, query]
  );

  const cityResults = useMemo(() => {
    if (!effectiveGovCode) return [];
    if (query.trim()) {
      return searchCitiesInCountry(countryCode, query, effectiveGovCode).map((r) => r.city);
    }
    return getCitiesByGovernorate(effectiveGovCode);
  }, [countryCode, effectiveGovCode, query]);

  const quickCityResults = useMemo(
    () => searchCitiesInCountry(countryCode, query),
    [countryCode, query]
  );

  const openModal = (kind: SheetKind) => {
    setQuery('');
    setOpenSheet(kind);
  };

  const closeModal = () => {
    setOpenSheet(null);
    setQuery('');
  };

  const handleSelectGovernorate = (code: GovernorateCode | null) => {
    if (code === null) {
      onChange({ governorateCode: null, cityCode: null });
    } else if (code !== effectiveGovCode) {
      // Changing governorate always resets cityCode cleanly
      onChange({ governorateCode: code, cityCode: null });
    }
    closeModal();
  };

  const handleSelectCity = (code: CityCode | null) => {
    onChange({ governorateCode: effectiveGovCode, cityCode: code });
    closeModal();
  };

  const handleSelectQuickCity = (govCode: GovernorateCode, nextCityCode: CityCode) => {
    onChange({ governorateCode: govCode, cityCode: nextCityCode });
    closeModal();
  };

  const cityLocked = !effectiveGovCode;

  return (
    <View style={styles.root}>
      {/* Quick City Search Trigger */}
      <Pressable
        onPress={() => openModal('quick_city')}
        style={[
          styles.quickSearchBtn,
          {
            backgroundColor: colors.brandSoft,
            borderColor: colors.brandBorder,
            flexDirection: isRTL ? 'row-reverse' : 'row',
          },
        ]}
        accessibilityRole="button"
      >
        <Search size={15} color={colors.brand} />
        <AppText size={12.5} weight="bold" color={colors.brand} style={{ flex: 1 }}>
          {language === 'ar'
            ? `بحث سريع باسم المدينة في ${countryMeta.flag} ${countryMeta.name.ar}`
            : `Quick search by city in ${countryMeta.flag} ${countryMeta.name.en}`}
        </AppText>
      </Pressable>

      {/* Select 1: Governorate / Region */}
      <View style={styles.fieldGroup}>
        <View style={[styles.labelRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <MapPin size={14} color={colors.brand} />
          <AppText size={12.5} weight="semibold" color={colors.textSecondary}>
            {language === 'ar' ? 'المحافظة / المنطقة' : 'Governorate / Region'}
          </AppText>
          {required ? (
            <AppText size={13} weight="bold" color={colors.danger}>
              *
            </AppText>
          ) : null}
        </View>

        <Pressable
          onPress={() => openModal('governorate')}
          style={[
            styles.selectBox,
            {
              backgroundColor: colors.inputBg,
              borderColor: errors?.governorate
                ? colors.danger
                : selectedGov
                ? colors.brandBorder
                : colors.borderStrong,
              flexDirection: isRTL ? 'row-reverse' : 'row',
            },
          ]}
          accessibilityRole="button"
        >
          <AppText
            size={14}
            weight={selectedGov ? 'semibold' : 'regular'}
            color={selectedGov ? colors.text : colors.textMuted}
            style={{ flex: 1 }}
            numberOfLines={1}
          >
            {selectedGov
              ? tText(selectedGov.label, language)
              : allowAll
              ? language === 'ar'
                ? 'كل المحافظات'
                : 'All Governorates'
              : language === 'ar'
              ? 'اختر المحافظة أو المنطقة'
              : 'Select governorate or region'}
          </AppText>
          <ChevronDown size={17} color={colors.textMuted} />
        </Pressable>

        {errors?.governorate ? (
          <AppText size={11.5} weight="semibold" color={colors.danger}>
            {errors.governorate}
          </AppText>
        ) : null}
      </View>

      {/* Select 2: City (Locked until Governorate is chosen) */}
      <View style={styles.fieldGroup}>
        <View style={[styles.labelRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
          <MapPin size={14} color={cityLocked ? colors.textMuted : colors.verified} />
          <AppText size={12.5} weight="semibold" color={colors.textSecondary}>
            {language === 'ar' ? 'المدينة / المركز' : 'City / Area'}
          </AppText>
          {required ? (
            <AppText size={13} weight="bold" color={colors.danger}>
              *
            </AppText>
          ) : null}
        </View>

        <Pressable
          disabled={cityLocked}
          onPress={() => openModal('city')}
          style={[
            styles.selectBox,
            {
              backgroundColor: cityLocked ? colors.surface : colors.inputBg,
              borderColor: errors?.city
                ? colors.danger
                : selectedCity
                ? colors.verifiedBorder
                : colors.borderStrong,
              opacity: cityLocked ? 0.68 : 1,
              flexDirection: isRTL ? 'row-reverse' : 'row',
            },
          ]}
          accessibilityRole="button"
          accessibilityState={{ disabled: cityLocked }}
        >
          {cityLocked ? <Lock size={15} color={colors.textMuted} /> : null}
          <AppText
            size={14}
            weight={selectedCity ? 'semibold' : 'regular'}
            color={selectedCity ? colors.text : colors.textMuted}
            style={{ flex: 1 }}
            numberOfLines={1}
          >
            {cityLocked
              ? language === 'ar'
                ? 'اختر المحافظة أولاً'
                : 'Select governorate first'
              : selectedCity
              ? tText(selectedCity.label, language)
              : allowAll && selectedGov
              ? language === 'ar'
                ? `كل مدن ${selectedGov.nameAr}`
                : `All cities in ${selectedGov.nameEn}`
              : language === 'ar'
              ? 'اختر المدينة'
              : 'Select city'}
          </AppText>
          {!cityLocked ? <ChevronDown size={17} color={colors.textMuted} /> : null}
        </Pressable>

        {errors?.city ? (
          <AppText size={11.5} weight="semibold" color={colors.danger}>
            {errors.city}
          </AppText>
        ) : null}
      </View>

      {/* Unified Keyboard-Safe Picker Bottom Sheet */}
      <KeyboardSafeModal
        visible={openSheet !== null}
        onClose={closeModal}
        variant="sheet"
        maxHeight="84%"
      >
        <View style={styles.sheetInner}>
          {/* Handle */}
          <View style={styles.handleWrap}>
            <View style={[styles.handle, { backgroundColor: colors.borderStrong }]} />
          </View>

          {/* Sheet Header */}
          <View
            style={[
              styles.sheetHeader,
              {
                borderBottomColor: colors.divider,
                flexDirection: isRTL ? 'row-reverse' : 'row',
              },
            ]}
          >
            <AppText weight="bold" size={16.5} color={colors.text} style={{ flex: 1 }}>
              {openSheet === 'quick_city'
                ? language === 'ar'
                  ? `بحث سريع عن مدينة (${countryMeta.name.ar})`
                  : `Quick City Search (${countryMeta.name.en})`
                : openSheet === 'governorate'
                ? language === 'ar'
                  ? `اختر المحافظة (${countryMeta.name.ar})`
                  : `Select Governorate (${countryMeta.name.en})`
                : language === 'ar'
                ? `اختر المدينة (${selectedGov?.nameAr ?? ''})`
                : `Select City (${selectedGov?.nameEn ?? ''})`}
            </AppText>
            <Pressable
              onPress={closeModal}
              style={[styles.closeCircle, { backgroundColor: colors.surface }]}
              accessibilityLabel="Close location picker"
            >
              <X size={18} color={colors.text} />
            </Pressable>
          </View>

          {/* Live Search Input */}
          <View style={styles.searchWrap}>
            <View
              style={[
                styles.searchBar,
                {
                  backgroundColor: colors.inputBg,
                  borderColor: colors.borderStrong,
                  flexDirection: isRTL ? 'row-reverse' : 'row',
                },
              ]}
            >
              <Search size={16} color={colors.textMuted} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                autoFocus={openSheet === 'quick_city'}
                placeholder={
                  openSheet === 'governorate'
                    ? language === 'ar'
                      ? 'ابحث بالاسم العربي أو الإنجليزي (مثال: الشرقية)...'
                      : 'Search governorate (Arabic or English)...'
                    : language === 'ar'
                    ? 'اكتب اسم المدينة (مثال: الزقازيق، المعادي، الدوحة)...'
                    : 'Type city name (Arabic or English)...'
                }
                placeholderTextColor={colors.textMuted}
                style={[
                  styles.searchInput,
                  {
                    color: colors.text,
                    textAlign: isRTL ? 'right' : 'left',
                    fontFamily: language === 'ar' ? Fonts.ar.medium : Fonts.en.medium,
                  },
                ]}
              />
              {query.length > 0 ? (
                <Pressable onPress={() => setQuery('')}>
                  <X size={15} color={colors.textMuted} />
                </Pressable>
              ) : null}
            </View>
          </View>

          {/* List Body */}
          {openSheet === 'quick_city' ? (
            <FlatList
              data={quickCityResults}
              keyExtractor={(item) => item.city.code}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.listContent}
              ListEmptyComponent={
                <View style={styles.emptyWrap}>
                  <AppText size={13.5} color={colors.textMuted} align="center">
                    {language === 'ar'
                      ? 'لا توجد مدن مطابقة لبحثك في هذه الدولة.'
                      : 'No matching cities found in this country.'}
                  </AppText>
                </View>
              }
              renderItem={({ item }) => {
                const active = item.city.code === effectiveCityCode;
                return (
                  <Pressable
                    onPress={() => handleSelectQuickCity(item.governorate.code, item.city.code)}
                    style={[
                      styles.optionRow,
                      {
                        backgroundColor: active ? colors.brandSoft : colors.card,
                        borderBottomColor: colors.divider,
                        flexDirection: isRTL ? 'row-reverse' : 'row',
                      },
                    ]}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <AppText
                        size={14.5}
                        weight={active ? 'bold' : 'semibold'}
                        color={active ? colors.brand : colors.text}
                      >
                        {tText(item.city.label, language)} •{' '}
                        <AppText size={13} color={colors.textSecondary} weight="medium">
                          {tText(item.governorate.label, language)}
                        </AppText>
                      </AppText>
                    </View>
                    {active ? <Check size={17} color={colors.brand} /> : null}
                  </Pressable>
                );
              }}
            />
          ) : openSheet === 'governorate' ? (
            <FlatList
              data={governorateResults}
              keyExtractor={(item) => item.code}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.listContent}
              ListHeaderComponent={
                allowAll && !query.trim() ? (
                  <Pressable
                    onPress={() => handleSelectGovernorate(null)}
                    style={[
                      styles.optionRow,
                      {
                        backgroundColor: !effectiveGovCode ? colors.brandSoft : colors.card,
                        borderBottomColor: colors.divider,
                        flexDirection: isRTL ? 'row-reverse' : 'row',
                      },
                    ]}
                  >
                    <AppText
                      size={14.5}
                      weight={!effectiveGovCode ? 'bold' : 'semibold'}
                      color={!effectiveGovCode ? colors.brand : colors.text}
                      style={{ flex: 1 }}
                    >
                      {language === 'ar' ? 'كل المحافظات' : 'All Governorates'}
                    </AppText>
                    {!effectiveGovCode ? <Check size={17} color={colors.brand} /> : null}
                  </Pressable>
                ) : undefined
              }
              ListEmptyComponent={
                <View style={styles.emptyWrap}>
                  <AppText size={13.5} color={colors.textMuted} align="center">
                    {language === 'ar'
                      ? 'لا توجد محافظات مطابقة.'
                      : 'No matching governorates found.'}
                  </AppText>
                </View>
              }
              renderItem={({ item }) => {
                const active = item.code === effectiveGovCode;
                const cityCount = getCitiesByGovernorate(item.code).length;
                return (
                  <Pressable
                    onPress={() => handleSelectGovernorate(item.code)}
                    style={[
                      styles.optionRow,
                      {
                        backgroundColor: active ? colors.brandSoft : colors.card,
                        borderBottomColor: colors.divider,
                        flexDirection: isRTL ? 'row-reverse' : 'row',
                      },
                    ]}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <AppText
                        size={14.5}
                        weight={active ? 'bold' : 'semibold'}
                        color={active ? colors.brand : colors.text}
                      >
                        {tText(item.label, language)}
                      </AppText>
                      <AppText size={11.5} color={colors.textMuted}>
                        {language === 'ar' ? `${cityCount} مدن / مراكز` : `${cityCount} cities`}
                      </AppText>
                    </View>
                    {active ? <Check size={17} color={colors.brand} /> : null}
                  </Pressable>
                );
              }}
            />
          ) : (
            <FlatList
              data={cityResults}
              keyExtractor={(item) => item.code}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={styles.listContent}
              ListHeaderComponent={
                allowAll && selectedGov && !query.trim() ? (
                  <Pressable
                    onPress={() => handleSelectCity(null)}
                    style={[
                      styles.optionRow,
                      {
                        backgroundColor: !effectiveCityCode ? colors.verifiedSoft : colors.card,
                        borderBottomColor: colors.divider,
                        flexDirection: isRTL ? 'row-reverse' : 'row',
                      },
                    ]}
                  >
                    <AppText
                      size={14.5}
                      weight={!effectiveCityCode ? 'bold' : 'semibold'}
                      color={!effectiveCityCode ? colors.verified : colors.text}
                      style={{ flex: 1 }}
                    >
                      {language === 'ar'
                        ? `كل مدن ${selectedGov.nameAr}`
                        : `All cities in ${selectedGov.nameEn}`}
                    </AppText>
                    {!effectiveCityCode ? <Check size={17} color={colors.verified} /> : null}
                  </Pressable>
                ) : undefined
              }
              ListEmptyComponent={
                <View style={styles.emptyWrap}>
                  <AppText size={13.5} color={colors.textMuted} align="center">
                    {language === 'ar'
                      ? 'لا توجد مدن مطابقة داخل هذه المحافظة.'
                      : 'No matching cities in this governorate.'}
                  </AppText>
                </View>
              }
              renderItem={({ item }) => {
                const active = item.code === effectiveCityCode;
                return (
                  <Pressable
                    onPress={() => handleSelectCity(item.code)}
                    style={[
                      styles.optionRow,
                      {
                        backgroundColor: active ? colors.verifiedSoft : colors.card,
                        borderBottomColor: colors.divider,
                        flexDirection: isRTL ? 'row-reverse' : 'row',
                      },
                    ]}
                  >
                    <AppText
                      size={14.5}
                      weight={active ? 'bold' : 'semibold'}
                      color={active ? colors.verified : colors.text}
                      style={{ flex: 1 }}
                    >
                      {tText(item.label, language)}
                    </AppText>
                    {active ? <Check size={17} color={colors.verified} /> : null}
                  </Pressable>
                );
              }}
            />
          )}
        </View>
      </KeyboardSafeModal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 11,
  },
  quickSearchBtn: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 13,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    borderWidth: 1,
  },
  fieldGroup: {
    gap: 5,
  },
  labelRow: {
    alignItems: 'center',
    gap: 5,
  },
  selectBox: {
    height: 48,
    borderRadius: RADIUS.md,
    borderWidth: 1.2,
    paddingHorizontal: 13,
    alignItems: 'center',
    gap: 8,
  },
  sheetInner: {
    maxHeight: '100%',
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
    paddingVertical: 12,
    borderBottomWidth: 1,
    alignItems: 'center',
    gap: 10,
  },
  closeCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: 'center',
    alignItems: 'center',
  },
  searchWrap: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 8,
  },
  searchBar: {
    height: 44,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    height: '100%',
    fontSize: 13.5,
  },
  listContent: {
    paddingBottom: 28,
  },
  optionRow: {
    paddingHorizontal: 18,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    gap: 10,
  },
  emptyWrap: {
    paddingVertical: 32,
    paddingHorizontal: 24,
    alignItems: 'center',
  },
});
