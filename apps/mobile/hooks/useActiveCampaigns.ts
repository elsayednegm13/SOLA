import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAppUpdates } from '@/hooks/useAppUpdates';
import { useAuth } from '@/providers/AuthProvider';
import { useRealtime } from '@/providers/RealtimeProvider';
import { CampaignsApi, type ActiveCampaignDto } from '@/services/api/campaigns.api';
import { ConfigApi } from '@/services/api/config.api';
import { QueryKeys } from '@/services/query-keys';

export function useActiveCampaigns() {
  const { isReady, isAuthenticated, me } = useAuth();
  const { pendingMutualMatch } = useRealtime();
  const { isUpdateModalVisible } = useAppUpdates({ autoCheck: false });

  const userId = me?.user.id ?? null;
  const isOnboarded = isReady && isAuthenticated && Boolean(me?.user.onboardingCompleted);

  const bootstrapQuery = useQuery({
    queryKey: QueryKeys.bootstrap,
    queryFn: () => ConfigApi.getBootstrap(),
    staleTime: 5 * 60_000,
    enabled: isOnboarded,
  });

  const isMaintenance = Boolean(bootstrapQuery.data?.remoteConfig?.maintenance_mode);

  const [queue, setQueue] = useState<ActiveCampaignDto[]>([]);
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);

  const fetchedForUserRef = useRef<string | null>(null);
  const dismissedIdsRef = useRef<Set<string>>(new Set());
  const viewedIdsRef = useRef<Set<string>>(new Set());

  // Reset session state cleanly on sign-out or user switch
  useEffect(() => {
    if (!isOnboarded || !userId) {
      fetchedForUserRef.current = null;
      dismissedIdsRef.current = new Set();
      viewedIdsRef.current = new Set();
      setQueue([]);
      setDismissedIds([]);
    }
  }, [isOnboarded, userId]);

  // Fetch once per authenticated onboarded session (skipping maintenance mode)
  useEffect(() => {
    if (!isOnboarded || !userId || isMaintenance) {
      return;
    }
    if (fetchedForUserRef.current === userId) {
      return;
    }

    let cancelled = false;
    fetchedForUserRef.current = userId;

    void CampaignsApi.getActiveCampaigns().then((campaigns) => {
      if (cancelled) return;
      const ordered = [...campaigns]
        .sort((a, b) => b.priority - a.priority)
        .slice(0, 3);
      setQueue(ordered);
    });

    return () => {
      cancelled = true;
    };
  }, [isOnboarded, userId, isMaintenance]);

  const remainingCampaigns = useMemo(
    () => queue.filter((item) => !dismissedIds.includes(item.id)),
    [queue, dismissedIds]
  );

  // Never overlap UpdateAvailableModal, MutualMatchModal, or render during maintenance / pre-onboarding
  const currentCampaign = useMemo<ActiveCampaignDto | null>(() => {
    if (!isOnboarded || isMaintenance || pendingMutualMatch || isUpdateModalVisible) {
      return null;
    }
    return remainingCampaigns[0] ?? null;
  }, [isOnboarded, isMaintenance, pendingMutualMatch, isUpdateModalVisible, remainingCampaigns]);

  // Record `viewed` once per campaign when it actually becomes visible
  useEffect(() => {
    if (!currentCampaign) return;
    if (viewedIdsRef.current.has(currentCampaign.id)) return;
    viewedIdsRef.current.add(currentCampaign.id);
    void CampaignsApi.recordInteraction(currentCampaign.id, 'viewed');
  }, [currentCampaign]);

  const markClosedInSession = useCallback((campaignId: string) => {
    if (dismissedIdsRef.current.has(campaignId)) return;
    dismissedIdsRef.current.add(campaignId);
    setDismissedIds((prev) => (prev.includes(campaignId) ? prev : [...prev, campaignId]));
  }, []);

  const dismissCurrent = useCallback(() => {
    if (!currentCampaign) return;
    const id = currentCampaign.id;
    markClosedInSession(id);
    void CampaignsApi.recordInteraction(id, 'dismissed');
  }, [currentCampaign, markClosedInSession]);

  const clickCurrent = useCallback((): ActiveCampaignDto | null => {
    if (!currentCampaign) return null;
    const target = currentCampaign;
    markClosedInSession(target.id);
    void CampaignsApi.recordInteraction(target.id, 'clicked');
    return target;
  }, [currentCampaign, markClosedInSession]);

  return {
    currentCampaign,
    remainingCount: remainingCampaigns.length,
    totalCount: queue.length,
    dismissCurrent,
    clickCurrent,
  };
}
