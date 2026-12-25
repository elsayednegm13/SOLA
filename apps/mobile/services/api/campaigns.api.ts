import type {
  CampaignCtaAction,
  CampaignFrequency,
  CampaignInteractionAction,
  CampaignThemeCode,
  CampaignType,
} from '@sola/shared';
import { apiRequest } from '../api-client';

export interface ActiveCampaignDto {
  id: string;
  type: CampaignType;
  themeCode: CampaignThemeCode;
  titleAr: string;
  titleEn: string;
  bodyAr: string;
  bodyEn: string;
  badgeAr: string | null;
  badgeEn: string | null;
  imageUrl: string | null;
  ctaLabelAr: string | null;
  ctaLabelEn: string | null;
  ctaAction: CampaignCtaAction;
  ctaExternalUrl: string | null;
  dismissLabelAr: string | null;
  dismissLabelEn: string | null;
  priority: number;
  frequency: CampaignFrequency;
  startsAt: string;
  endsAt: string;
}

export interface ActiveCampaignsResponse {
  campaigns: ActiveCampaignDto[];
}

export const CampaignsApi = {
  /**
   * Fetches up to 3 eligible active in-app campaigns for the current authenticated user.
   * Silently falls back to an empty list on transient network errors so app launch is never blocked.
   */
  async getActiveCampaigns(): Promise<ActiveCampaignDto[]> {
    try {
      const res = await apiRequest<ActiveCampaignsResponse>('/campaigns/active');
      return Array.isArray(res?.campaigns) ? res.campaigns : [];
    } catch {
      return [];
    }
  },

  /**
   * Fire-and-forget safe interaction tracker (`viewed` | `clicked` | `dismissed`).
   */
  async recordInteraction(
    campaignId: string,
    action: CampaignInteractionAction
  ): Promise<void> {
    try {
      await apiRequest<{ ok: boolean; deduplicated?: boolean }>(
        `/campaigns/${encodeURIComponent(campaignId)}/interact`,
        {
          method: 'POST',
          json: { action },
        }
      );
    } catch {
      // Never interrupt user UX if telemetry request fails transiently
    }
  },
};
