import { PROFILE_LIMITS } from '@sola/shared';
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { Mic, Pause, Play, Square, Trash2 } from 'lucide-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/AppText';
import { RADIUS } from '@/constants/theme';
import { useLanguage } from '@/providers/LanguageProvider';
import { useTheme } from '@/providers/ThemeProvider';
import { useToast } from '@/providers/ToastProvider';
import { MediaApi } from '@/services/api/media.api';
import { translateApiError } from '@/services/api-client';

interface VoiceBioCardProps {
  hasVoiceBio: boolean;
  voiceBioUrl: string | null;
  voiceBioSeconds: number | null;
  onChanged: () => Promise<void> | void;
}

function VoicePlayerBar({
  uri,
  durationSeconds,
  onDelete,
  deleting,
}: {
  uri: string;
  durationSeconds: number | null;
  onDelete: () => void;
  deleting: boolean;
}) {
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();
  const player = useAudioPlayer({ uri });
  const status = useAudioPlayerStatus(player);

  const togglePlay = () => {
    if (status.playing) {
      player.pause();
    } else {
      if (status.duration && status.currentTime >= status.duration - 0.15) {
        void player.seekTo(0);
      }
      player.play();
    }
  };

  return (
    <View
      style={[
        styles.playerRow,
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          flexDirection: isRTL ? 'row-reverse' : 'row',
        },
      ]}
    >
      <Pressable onPress={togglePlay} style={[styles.playBtn, { backgroundColor: colors.like }]}>
        {status.playing ? (
          <Pause size={15} color="#FFFFFF" />
        ) : (
          <Play size={15} color="#FFFFFF" />
        )}
      </Pressable>
      <View style={{ flex: 1 }}>
        <AppText weight="semibold" size={13} color={colors.text}>
          {status.playing
            ? language === 'ar'
              ? 'جاري التشغيل...'
              : 'Playing voice bio...'
            : language === 'ar'
            ? 'تشغيل النبذة الصوتية'
            : 'Play Voice Bio'}
        </AppText>
        <AppText latin size={11.5} color={colors.textSecondary}>
          {Math.floor(status.currentTime)}s /{' '}
          {Math.max(1, Math.round(status.duration || durationSeconds || 1))}s
        </AppText>
      </View>
      <Pressable
        disabled={deleting}
        onPress={onDelete}
        style={[styles.trashBtn, { backgroundColor: colors.dangerSoft }]}
      >
        {deleting ? (
          <ActivityIndicator size="small" color={colors.danger} />
        ) : (
          <Trash2 size={15} color={colors.danger} />
        )}
      </Pressable>
    </View>
  );
}

export function VoiceBioCard({
  hasVoiceBio,
  voiceBioUrl,
  voiceBioSeconds,
  onChanged,
}: VoiceBioCardProps) {
  const { language, isRTL } = useLanguage();
  const { colors } = useTheme();
  const toast = useToast();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder, 250);

  const [uploading, setUploading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [localUrl, setLocalUrl] = useState<string | null>(null);
  const [localDuration, setLocalDuration] = useState<number | null>(null);
  const maxDurationTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopAndUploadRef = useRef<() => Promise<void>>(async () => {});

  const activeUrl = localUrl ?? voiceBioUrl;
  const activeSeconds = localDuration ?? voiceBioSeconds;
  const recordedSeconds = Math.floor((recorderState.durationMillis ?? 0) / 1000);

  const clearMaxTimer = () => {
    if (maxDurationTimerRef.current) {
      clearTimeout(maxDurationTimerRef.current);
      maxDurationTimerRef.current = null;
    }
  };

  const stopAndUpload = async () => {
    clearMaxTimer();
    setUploading(true);
    try {
      const durationSec = Math.max(
        1,
        Math.min(
          PROFILE_LIMITS.MAX_VOICE_BIO_SECONDS,
          Math.ceil((recorderState.durationMillis ?? 1000) / 1000)
        )
      );
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});

      const recordedUri = recorder.uri;
      if (!recordedUri) {
        throw new Error(
          language === 'ar'
            ? 'تعذّر حفظ التسجيل الصوتي.'
            : 'Recorded audio file was not saved.'
        );
      }

      const uploaded = await MediaApi.uploadVoiceBio(recordedUri, durationSec, 'audio/mp4');
      setLocalUrl(uploaded.url);
      setLocalDuration(uploaded.durationSeconds);
      await onChanged();
      toast.success(
        language === 'ar'
          ? 'تم حفظ النبذة الصوتية بنجاح'
          : 'Voice bio saved successfully'
      );
    } catch (err) {
      toast.error(translateApiError(err, language));
    } finally {
      setUploading(false);
    }
  };

  useEffect(() => {
    stopAndUploadRef.current = stopAndUpload;
  });

  useEffect(() => {
    return () => {
      clearMaxTimer();
    };
  }, []);

  const startRecording = async () => {
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) {
        toast.error(
          language === 'ar'
            ? 'يرجى السماح بالوصول إلى الميكروفون لتسجيل النبذة الصوتية.'
            : 'Microphone permission is required to record a voice bio.'
        );
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      clearMaxTimer();
      maxDurationTimerRef.current = setTimeout(() => {
        void stopAndUploadRef.current();
      }, PROFILE_LIMITS.MAX_VOICE_BIO_SECONDS * 1000);
    } catch (err) {
      clearMaxTimer();
      toast.error(translateApiError(err, language));
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await MediaApi.deleteVoiceBio();
      setLocalUrl(null);
      setLocalDuration(null);
      await onChanged();
      toast.success(
        language === 'ar' ? 'تم حذف النبذة الصوتية بنجاح' : 'Voice bio deleted'
      );
    } catch (err) {
      toast.error(translateApiError(err, language));
    } finally {
      setDeleting(false);
    }
  };

  const saved = hasVoiceBio || Boolean(localUrl);

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.card,
          borderColor: saved ? colors.likeBorder : colors.border,
        },
      ]}
    >
      <View style={[styles.headRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        <View
          style={[
            styles.micBox,
            {
              backgroundColor: recorderState.isRecording
                ? colors.brandSoft
                : saved
                ? colors.likeSoft
                : colors.surface,
            },
          ]}
        >
          <Mic
            size={19}
            color={
              recorderState.isRecording
                ? colors.brand
                : saved
                ? colors.like
                : colors.textSecondary
            }
          />
        </View>
        <View style={{ flex: 1 }}>
          <AppText weight="bold" size={14.5} color={colors.text}>
            {language === 'ar'
              ? `النبذة الصوتية (حتى ${PROFILE_LIMITS.MAX_VOICE_BIO_SECONDS} ثانية)`
              : `Voice Bio (up to ${PROFILE_LIMITS.MAX_VOICE_BIO_SECONDS}s)`}
          </AppText>
          <AppText size={12} color={colors.textSecondary}>
            {recorderState.isRecording
              ? language === 'ar'
                ? `جاري التسجيل... ${recordedSeconds} / ${PROFILE_LIMITS.MAX_VOICE_BIO_SECONDS} ثانية`
                : `Recording... ${recordedSeconds}s / ${PROFILE_LIMITS.MAX_VOICE_BIO_SECONDS}s`
              : saved
              ? language === 'ar'
                ? 'محفوظة بأمان وتزيد نسبة اكتمال ملفك'
                : 'Saved securely & boosts profile completion'
              : language === 'ar'
              ? 'سجّل تعارفاً صوتياً محترماً وهادئاً يعكس جديتك'
              : 'Record a respectful voice introduction'}
          </AppText>
        </View>
      </View>

      {activeUrl && !recorderState.isRecording ? (
        <VoicePlayerBar
          key={activeUrl}
          uri={activeUrl}
          durationSeconds={activeSeconds}
          onDelete={() => void handleDelete()}
          deleting={deleting}
        />
      ) : null}

      <Pressable
        disabled={uploading || deleting}
        onPress={() => (recorderState.isRecording ? void stopAndUpload() : void startRecording())}
        style={[
          styles.recordBtn,
          {
            backgroundColor: recorderState.isRecording ? colors.danger : colors.brand,
            flexDirection: isRTL ? 'row-reverse' : 'row',
          },
        ]}
      >
        {uploading ? (
          <ActivityIndicator size="small" color="#FFFFFF" />
        ) : recorderState.isRecording ? (
          <Square size={14} color="#FFFFFF" />
        ) : (
          <Mic size={15} color="#FFFFFF" />
        )}
        <AppText size={13} weight="bold" color="#FFFFFF">
          {uploading
            ? language === 'ar'
              ? 'جاري رفع النبذة الصوتية...'
              : 'Uploading voice bio...'
            : recorderState.isRecording
            ? language === 'ar'
              ? `إيقاف وحفظ (${recordedSeconds}ث)`
              : `Stop & Save (${recordedSeconds}s)`
            : saved
            ? language === 'ar'
              ? 'إعادة تسجيل النبذة الصوتية'
              : 'Re-record Voice Bio'
            : language === 'ar'
            ? 'بدء التسجيل الصوتي'
            : 'Start Voice Recording'}
        </AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    padding: 15,
    gap: 12,
  },
  headRow: {
    alignItems: 'center',
    gap: 12,
  },
  micBox: {
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
  },
  playerRow: {
    alignItems: 'center',
    gap: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    padding: 10,
  },
  playBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
  },
  trashBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: 'center',
    alignItems: 'center',
  },
  recordBtn: {
    height: 44,
    borderRadius: RADIUS.pill,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
});
