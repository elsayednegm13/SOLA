import type { CityCode } from '@sola/shared';
import { apiRequest, appendFileToFormData } from '../api-client';

export interface UserPhotoItem {
  id: string;
  isPrimary: boolean;
  sortOrder: number;
  exifStripped?: boolean;
  isBlurred?: boolean;
  blurredUrl: string;
  originalUrl: string | null;
  createdAt: string;
}

export interface ResolvedProfilePhotosResponse {
  ownerUserId: string;
  isBlurred: boolean;
  revealStatus: 'owner' | 'public' | 'none' | 'requested' | 'approved' | 'revoked';
  photos: UserPhotoItem[];
  voiceBio: {
    url: string;
    durationSeconds: number | null;
  } | null;
}

export interface RevealPermissionUser {
  userId: string;
  firstName: string | null;
  age: number | null;
  cityCode: CityCode | null;
  selfieVerified: boolean;
  idVerified: boolean;
}

export interface RevealPermissionsResponse {
  incomingRequests: Array<{
    id: string;
    status: string;
    requestedAt: string;
    viewer: RevealPermissionUser;
  }>;
  approvedViewers: Array<{
    id: string;
    status: string;
    requestedAt: string;
    respondedAt: string | null;
    viewer: RevealPermissionUser;
  }>;
  outgoingRequests: Array<{
    id: string;
    status: string;
    requestedAt: string;
    respondedAt: string | null;
    revokedAt: string | null;
    owner: RevealPermissionUser;
  }>;
}

export const MediaApi = {
  getMyPhotos(): Promise<{ photos: UserPhotoItem[] }> {
    return apiRequest<{ photos: UserPhotoItem[] }>('/me/photos');
  },

  async uploadMyPhoto(uri: string, mimeType = 'image/jpeg'): Promise<UserPhotoItem> {
    const formData = new FormData();
    const ext = mimeType.includes('png') ? 'png' : mimeType.includes('webp') ? 'webp' : 'jpg';
    await appendFileToFormData(formData, 'file', uri, `photo_${Date.now()}.${ext}`, mimeType);
    return apiRequest<UserPhotoItem>('/me/photos', { method: 'POST', formData });
  },

  setPrimaryPhoto(photoId: string): Promise<{ photoId: string; isPrimary: boolean }> {
    return apiRequest(`/me/photos/${photoId}/primary`, { method: 'PATCH' });
  },

  reorderPhotos(photoIds: string[]): Promise<{ photos: UserPhotoItem[] }> {
    return apiRequest<{ photos: UserPhotoItem[] }>('/me/photos/reorder', {
      method: 'PATCH',
      json: { photoIds },
    });
  },

  deleteMyPhoto(photoId: string): Promise<{ deleted: boolean; photoId: string }> {
    return apiRequest(`/me/photos/${photoId}`, { method: 'DELETE' });
  },

  async uploadVoiceBio(
    uri: string,
    durationSeconds: number,
    mimeType = 'audio/mp4'
  ): Promise<{ hasVoiceBio: boolean; durationSeconds: number; url: string; completionPct: number }> {
    const formData = new FormData();
    const ext = mimeType.includes('wav')
      ? 'wav'
      : mimeType.includes('ogg')
      ? 'ogg'
      : mimeType.includes('mpeg')
      ? 'mp3'
      : 'm4a';
    await appendFileToFormData(formData, 'file', uri, `voice_bio_${Date.now()}.${ext}`, mimeType);
    formData.append('durationSeconds', String(Math.max(1, Math.min(30, Math.round(durationSeconds)))));
    return apiRequest('/me/voice-bio', { method: 'POST', formData });
  },

  deleteVoiceBio(): Promise<{ deleted: boolean; hasVoiceBio: boolean; completionPct: number }> {
    return apiRequest('/me/voice-bio', { method: 'DELETE' });
  },

  getProfilePhotos(userId: string): Promise<ResolvedProfilePhotosResponse> {
    return apiRequest<ResolvedProfilePhotosResponse>(`/profiles/${userId}/photos`);
  },

  listRevealPermissions(): Promise<RevealPermissionsResponse> {
    return apiRequest<RevealPermissionsResponse>('/photos/reveal-permissions');
  },

  requestPhotoReveal(targetUserId: string) {
    return apiRequest('/photos/reveal-request', { method: 'POST', json: { targetUserId } });
  },

  approvePhotoReveal(viewerUserId: string) {
    return apiRequest(`/photos/reveal-permissions/${viewerUserId}/approve`, { method: 'POST' });
  },

  revokePhotoReveal(viewerUserId: string) {
    return apiRequest(`/photos/reveal-permissions/${viewerUserId}`, { method: 'DELETE' });
  },
};
