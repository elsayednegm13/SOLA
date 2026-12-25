import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AppState, Platform } from 'react-native';

export type AppUpdateStatus =
  | 'unsupported'
  | 'idle'
  | 'checking'
  | 'downloading'
  | 'ready'
  | 'up_to_date'
  | 'error';

export interface CheckForUpdatesOptions {
  force?: boolean;
}

const AUTO_CHECK_COOLDOWN_MS = 60_000;

// Shared module-level guards & dismissal store so UpdateAvailableModal,
// Profile tab badge, ProfileScreen, and useActiveCampaigns stay in sync.
let sharedCheckInFlight = false;
let sharedLastAutoCheckAt = 0;
let sharedDismissedKey: string | null = null;
const dismissListeners = new Set<() => void>();

function subscribeDismissedKey(listener: () => void) {
  dismissListeners.add(listener);
  return () => {
    dismissListeners.delete(listener);
  };
}

function getDismissedKeySnapshot(): string | null {
  return sharedDismissedKey;
}

function setSharedDismissedKey(next: string | null) {
  if (sharedDismissedKey === next) return;
  sharedDismissedKey = next;
  for (const listener of dismissListeners) {
    listener();
  }
}

export function useAppUpdates(options?: { autoCheck?: boolean }) {
  const autoCheck = options?.autoCheck ?? true;
  const isSupported = !__DEV__ && Platform.OS !== 'web' && Updates.isEnabled;

  // Single Source of Truth driven directly by expo-updates' native state machine.
  const updatesState = Updates.useUpdates();
  const { currentlyRunning } = updatesState;

  const [manualPhase, setManualPhase] = useState<
    'idle' | 'checking' | 'downloading' | 'up_to_date' | 'error'
  >('idle');
  const [isReloadingLocal, setIsReloadingLocal] = useState(false);
  const [reloadError, setReloadError] = useState<string | null>(null);

  const pendingKey =
    updatesState.downloadedUpdate?.updateId ??
    updatesState.availableUpdate?.updateId ??
    'pending';
  const dismissedKey = useSyncExternalStore(
    subscribeDismissedKey,
    getDismissedKeySnapshot,
    getDismissedKeySnapshot
  );
  const dismissed = dismissedKey !== null && dismissedKey === pendingKey;

  const manualCheckInFlightRef = useRef(false);
  const lastCheckAtRef = useRef(0);
  const reloadingRef = useRef(false);

  const liveStateRef = useRef({
    isStartupProcedureRunning: updatesState.isStartupProcedureRunning,
    isUpdatePending: updatesState.isUpdatePending,
    isDownloading: updatesState.isDownloading,
    isChecking: updatesState.isChecking,
    lastCheckForUpdateTimeSinceRestart: updatesState.lastCheckForUpdateTimeSinceRestart,
  });

  useEffect(() => {
    liveStateRef.current = {
      isStartupProcedureRunning: updatesState.isStartupProcedureRunning,
      isUpdatePending: updatesState.isUpdatePending,
      isDownloading: updatesState.isDownloading,
      isChecking: updatesState.isChecking,
      lastCheckForUpdateTimeSinceRestart: updatesState.lastCheckForUpdateTimeSinceRestart,
    };
  }, [
    updatesState.isStartupProcedureRunning,
    updatesState.isUpdatePending,
    updatesState.isDownloading,
    updatesState.isChecking,
    updatesState.lastCheckForUpdateTimeSinceRestart,
  ]);

  const appVersion = Constants.expoConfig?.version ?? '1.0.0';
  const rawUpdateId = currentlyRunning.updateId ?? Updates.updateId ?? null;
  const shortUpdateId = rawUpdateId ? rawUpdateId.slice(0, 8) : 'embedded';
  const isEmbeddedLaunch = Boolean(currentlyRunning.isEmbeddedLaunch);
  const isEmergencyLaunch = Boolean(currentlyRunning.isEmergencyLaunch);
  const emergencyLaunchReason =
    currentlyRunning.emergencyLaunchReason ?? Updates.emergencyLaunchReason ?? null;
  const channel = currentlyRunning.channel || Updates.channel || '—';
  const runtimeVersion = currentlyRunning.runtimeVersion || Updates.runtimeVersion || '—';
  const createdAt = currentlyRunning.createdAt ?? Updates.createdAt ?? null;

  const isUpdateReady = isSupported && updatesState.isUpdatePending;
  const isUpdateAvailable = isSupported && Boolean(updatesState.isUpdateAvailable);
  const hasPendingUpdate = isUpdateReady || isUpdateAvailable;
  const isUpdateModalVisible = (isUpdateReady || Boolean(reloadError)) && !dismissed;

  const isChecking =
    isSupported &&
    !isUpdateReady &&
    (updatesState.isChecking ||
      updatesState.isStartupProcedureRunning ||
      manualPhase === 'checking');
  const isDownloading =
    isSupported &&
    !isUpdateReady &&
    (updatesState.isDownloading || manualPhase === 'downloading');
  const isReloading = isReloadingLocal || updatesState.isRestarting;

  const nativeError =
    updatesState.downloadError?.message ?? updatesState.checkError?.message ?? null;

  const status: AppUpdateStatus = (() => {
    if (!isSupported) return 'unsupported';
    if (isUpdateReady) return 'ready';
    if (isDownloading) return 'downloading';
    if (isChecking) return 'checking';
    if (manualPhase === 'error' || Boolean(nativeError)) return 'error';
    if (manualPhase === 'up_to_date') return 'up_to_date';
    return 'idle';
  })();

  const checkForUpdates = useCallback(
    async (checkOptions?: CheckForUpdatesOptions) => {
      const force = checkOptions?.force ?? false;

      if (!isSupported) {
        return { updated: false, status: 'unsupported' as const };
      }

      const live = liveStateRef.current;

      if (live.isUpdatePending) {
        return { updated: true, status: 'ready' as const };
      }

      if (
        live.isStartupProcedureRunning ||
        live.isDownloading ||
        live.isChecking ||
        manualCheckInFlightRef.current ||
        sharedCheckInFlight
      ) {
        return {
          updated: false,
          status: live.isDownloading ? ('downloading' as const) : ('checking' as const),
        };
      }

      const now = Date.now();
      if (!force) {
        const lastNativeCheckMs = live.lastCheckForUpdateTimeSinceRestart?.getTime() ?? 0;
        const mostRecentCheckMs = Math.max(
          lastCheckAtRef.current,
          sharedLastAutoCheckAt,
          lastNativeCheckMs
        );
        if (now - mostRecentCheckMs < AUTO_CHECK_COOLDOWN_MS) {
          return { updated: false, status: 'idle' as const };
        }
      }

      manualCheckInFlightRef.current = true;
      sharedCheckInFlight = true;
      lastCheckAtRef.current = now;
      if (!force) {
        sharedLastAutoCheckAt = now;
      }
      setManualPhase('checking');

      try {
        const check = await Updates.checkForUpdateAsync();
        if (!check.isAvailable) {
          setManualPhase('up_to_date');
          return { updated: false, status: 'up_to_date' as const };
        }

        setManualPhase('downloading');
        const fetched = await Updates.fetchUpdateAsync();
        if (fetched.isNew) {
          setManualPhase('idle');
          return { updated: true, status: 'ready' as const };
        }

        setManualPhase('up_to_date');
        return { updated: false, status: 'up_to_date' as const };
      } catch {
        setManualPhase('error');
        return { updated: false, status: 'error' as const };
      } finally {
        manualCheckInFlightRef.current = false;
        sharedCheckInFlight = false;
      }
    },
    [isSupported]
  );

  const applyUpdate = useCallback(async () => {
    if (!isSupported || reloadingRef.current) return;
    reloadingRef.current = true;
    setReloadError(null);
    setIsReloadingLocal(true);
    try {
      await Updates.reloadAsync();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setReloadError(msg || 'Failed to reload update');
      setIsReloadingLocal(false);
      reloadingRef.current = false;
    }
  }, [isSupported]);

  const dismissUpdatePrompt = useCallback(() => {
    setSharedDismissedKey(pendingKey);
    setReloadError(null);
  }, [pendingKey]);

  const readLastUpdateError = useCallback(async (): Promise<string | null> => {
    if (Platform.OS === 'web') return null;
    try {
      const entries = await Updates.readLogEntriesAsync(3_600_000);
      if (!Array.isArray(entries) || entries.length === 0) {
        return null;
      }
      const sorted = [...entries].sort((a, b) => a.timestamp - b.timestamp);
      for (let i = sorted.length - 1; i >= 0; i--) {
        const entry = sorted[i];
        const level = String(entry.level ?? '').toLowerCase();
        if (level === 'error' || level === 'fatal' || level === 'warn') {
          const code = String(entry.code ?? '');
          const codePrefix = code && code !== 'None' ? `[${code}] ` : '';
          const message = entry.message?.trim() || 'Unknown update error';
          return `${codePrefix}${message}`;
        }
      }
      return null;
    } catch {
      return null;
    }
  }, []);

  useEffect(() => {
    if (!autoCheck || !isSupported) return;

    void checkForUpdates();

    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void checkForUpdates();
      }
    });

    return () => {
      sub.remove();
    };
  }, [autoCheck, isSupported, checkForUpdates]);

  return {
    isSupported,
    status,
    isChecking,
    isDownloading,
    isUpdateReady,
    isUpdateAvailable,
    hasPendingUpdate,
    isUpdateModalVisible,
    isReloading,
    reloadError,
    nativeError,
    dismissed,
    appVersion,
    shortUpdateId,
    isEmbeddedLaunch,
    isEmergencyLaunch,
    emergencyLaunchReason,
    runtimeVersion,
    channel,
    createdAt,
    checkForUpdates,
    applyUpdate,
    dismissUpdatePrompt,
    dismissBanner: dismissUpdatePrompt,
    readLastUpdateError,
  };
}
