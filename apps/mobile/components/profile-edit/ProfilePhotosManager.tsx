import { Image } from 'expo-image';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Plus,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react-native';
import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { RADIUS } from '@/constants/theme';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';

export interface EditableProfilePhoto {
  id: string;
  originalUrl?: string | null;
  blurredUrl?: string | null;
  isPrimary: boolean;
}

export interface ProfilePhotosManagerProps {
  photos: EditableProfilePhoto[];
  maxSlots?: number;
  uploading: boolean;
  reordering?: boolean;
  onUploadPress: () => void;
  onSetPrimary: (photoId: string) => void;
  onRequestDelete: (photoId: string) => void;
  onReorder?: (photoId: string, direction: 'prev' | 'next') => void;
}

export const ProfilePhotosManager = React.memo(function ProfilePhotosManager({
  photos,
  maxSlots = 6,
  uploading,
  reordering = false,
  onUploadPress,
  onSetPrimary,
  onRequestDelete,
  onReorder,
}: ProfilePhotosManagerProps) {
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();

  const photoSlots = Array.from({ length: maxSlots }, (_, idx) => photos[idx] ?? null);

  return (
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
        <Camera size={16} color={colors.brand} />
        <AppText weight="bold" size={15} color={colors.text} style={{ flex: 1 }}>
          {language === 'ar'
            ? `صوري الشخصية (${photos.length}/${maxSlots})`
            : `Profile Photos (${photos.length}/${maxSlots})`}
        </AppText>
      </View>

      <View
        style={[
          styles.exifNotice,
          { backgroundColor: colors.likeSoft, flexDirection: isRTL ? 'row-reverse' : 'row' },
        ]}
      >
        <ShieldCheck size={15} color={colors.like} />
        <AppText size={11.5} color={colors.textSecondary} style={{ flex: 1 }}>
          {photos.length > 1 && onReorder
            ? language === 'ar'
              ? 'يزيل الخادم GPS/EXIF ويموّه صورك تلقائياً. استخدم أسهم الترتيب ◀ ▶ (الصورة الأولى هي الرئيسية).'
              : 'Server strips EXIF & blurs photos. Use ◀ ▶ arrows to reorder (slot 1 is main).'
            : language === 'ar'
            ? 'يزيل الخادم بيانات GPS/EXIF ويموّه صورك تلقائياً قبل ظهورها لأي عضو.'
            : 'Server strips GPS/EXIF metadata and auto-blurs every uploaded photo.'}
        </AppText>
      </View>

      <View style={[styles.tinderGrid, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        {photoSlots.map((photo, idx) =>
          photo ? (
            <View
              key={photo.id}
              style={[
                styles.gridTile,
                {
                  borderColor: photo.isPrimary ? colors.brand : colors.border,
                  backgroundColor: colors.surface,
                },
              ]}
            >
              <Image
                source={{ uri: photo.originalUrl ?? photo.blurredUrl ?? undefined }}
                style={styles.photoImg}
                contentFit="cover"
              />
              {photo.isPrimary ? (
                <View style={[styles.primaryBadge, { backgroundColor: colors.brand }]}>
                  <Star size={10} color="#FFFFFF" fill="#FFFFFF" />
                  <AppText size={9.5} weight="bold" color="#FFFFFF">
                    {language === 'ar' ? 'رئيسية' : 'Main'}
                  </AppText>
                </View>
              ) : (
                <Pressable
                  onPress={() => onSetPrimary(photo.id)}
                  style={styles.setMainBtn}
                  accessibilityLabel={language === 'ar' ? 'تعيين كصورة رئيسية' : 'Set as primary'}
                >
                  <Star size={12} color={colors.gold} />
                </Pressable>
              )}

              {onReorder && photos.length > 1 ? (
                <View
                  style={[
                    styles.reorderRow,
                    { flexDirection: isRTL ? 'row-reverse' : 'row' },
                  ]}
                >
                  {idx > 0 ? (
                    <Pressable
                      disabled={reordering}
                      hitSlop={4}
                      onPress={() => onReorder(photo.id, 'prev')}
                      style={[styles.reorderBtn, reordering && { opacity: 0.55 }]}
                      accessibilityLabel={
                        language === 'ar' ? 'تقديم الصورة للأمام' : 'Move photo earlier'
                      }
                    >
                      {isRTL ? (
                        <ChevronRight size={13} color="#FFFFFF" />
                      ) : (
                        <ChevronLeft size={13} color="#FFFFFF" />
                      )}
                    </Pressable>
                  ) : null}
                  {idx < photos.length - 1 ? (
                    <Pressable
                      disabled={reordering}
                      hitSlop={4}
                      onPress={() => onReorder(photo.id, 'next')}
                      style={[styles.reorderBtn, reordering && { opacity: 0.55 }]}
                      accessibilityLabel={
                        language === 'ar' ? 'تأخير الصورة للخلف' : 'Move photo later'
                      }
                    >
                      {isRTL ? (
                        <ChevronLeft size={13} color="#FFFFFF" />
                      ) : (
                        <ChevronRight size={13} color="#FFFFFF" />
                      )}
                    </Pressable>
                  ) : null}
                </View>
              ) : null}

              <Pressable
                onPress={() => onRequestDelete(photo.id)}
                style={[
                  styles.removeBadge,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
                accessibilityLabel={language === 'ar' ? 'حذف الصورة' : 'Delete photo'}
              >
                <X size={13} color={colors.danger} />
              </Pressable>
            </View>
          ) : (
            <Pressable
              key={`empty-${idx}`}
              disabled={uploading}
              onPress={onUploadPress}
              style={[
                styles.gridTileEmpty,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.borderStrong,
                },
              ]}
              accessibilityLabel={language === 'ar' ? 'إضافة صورة' : 'Add photo'}
            >
              {uploading && idx === photos.length ? (
                <ActivityIndicator size="small" color={colors.brand} />
              ) : (
                <View style={[styles.plusBubble, { backgroundColor: colors.brand }]}>
                  <Plus size={15} color="#FFFFFF" strokeWidth={2.8} />
                </View>
              )}
            </Pressable>
          )
        )}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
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
  exifNotice: {
    alignItems: 'center',
    gap: 8,
    borderRadius: RADIUS.md,
    padding: 10,
  },
  tinderGrid: {
    flexWrap: 'wrap',
    gap: 9,
  },
  gridTile: {
    width: '31%',
    aspectRatio: 0.78,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    overflow: 'hidden',
    position: 'relative',
  },
  gridTileEmpty: {
    width: '31%',
    aspectRatio: 0.78,
    borderRadius: RADIUS.md,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
  },
  photoImg: {
    width: '100%',
    height: '100%',
  },
  primaryBadge: {
    position: 'absolute',
    top: 6,
    left: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    borderRadius: RADIUS.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  setMainBtn: {
    position: 'absolute',
    top: 6,
    left: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(17, 20, 24, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  reorderRow: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    gap: 4,
  },
  reorderBtn: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(17, 20, 24, 0.74)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  removeBadge: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  plusBubble: {
    width: 30,
    height: 30,
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
