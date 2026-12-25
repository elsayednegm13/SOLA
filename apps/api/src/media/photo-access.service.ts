import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Gender, PhotoRevealStatus, UserStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { StorageService } from '../storage/storage.service';

export interface ResolvedPhotoItem {
  id: string;
  isPrimary: boolean;
  sortOrder: number;
  isBlurred: boolean;
  blurredUrl: string;
  originalUrl: string | null;
  createdAt: Date;
}

export interface ResolvedViewerPhotosResponse {
  ownerUserId: string;
  isBlurred: boolean;
  revealStatus: 'owner' | 'public' | 'none' | PhotoRevealStatus;
  photos: ResolvedPhotoItem[];
  voiceBio: {
    url: string;
    durationSeconds: number | null;
  } | null;
}

@Injectable()
export class PhotoAccessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService
  ) {}

  /**
   * Single Source of Truth for resolving any user's photos for a given viewer.
   * Guarantees zero leakage of originalObjectKey or originalUrl unless explicitly authorized.
   */
  async resolveUserPhotosForViewer(
    viewerUserId: string,
    ownerUserId: string
  ): Promise<ResolvedViewerPhotosResponse> {
    if (viewerUserId !== ownerUserId) {
      const block = await this.prisma.blockedUser.findFirst({
        where: {
          OR: [
            { blockerId: viewerUserId, blockedId: ownerUserId },
            { blockerId: ownerUserId, blockedId: viewerUserId },
          ],
        },
        select: { id: true },
      });

      if (block) {
        throw new ForbiddenException({
          statusCode: 403,
          error: 'USER_BLOCKED',
          message: {
            ar: 'لا يمكن الوصول إلى صور هذا الحساب.',
            en: 'Access to this user’s photos is not permitted.',
          },
        });
      }
    }

    const owner = await this.prisma.user.findUnique({
      where: { id: ownerUserId },
      select: {
        id: true,
        gender: true,
        status: true,
        deletedAt: true,
        privacySettings: { select: { blurMyPhotos: true } },
        profile: { select: { voiceBioKey: true, voiceBioSeconds: true } },
        photos: {
          orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
        },
      },
    });

    if (!owner || owner.status !== UserStatus.active || owner.deletedAt) {
      throw new NotFoundException('User not found.');
    }

    const signedTtl = this.storage.defaultSignedUrlTtlSeconds;

    let canSeeClear = false;
    let revealStatus: ResolvedViewerPhotosResponse['revealStatus'] = 'none';

    if (viewerUserId === ownerUserId) {
      canSeeClear = true;
      revealStatus = 'owner';
    } else {
      const shouldBlur = owner.privacySettings?.blurMyPhotos ?? owner.gender === Gender.female;
      const perm = await this.prisma.photoRevealPermission.findUnique({
        where: { ownerUserId_viewerUserId: { ownerUserId, viewerUserId } },
        select: { status: true },
      });

      if (!shouldBlur) {
        canSeeClear = true;
        revealStatus = perm ? perm.status : 'public';
      } else {
        revealStatus = perm ? perm.status : 'none';
        canSeeClear = perm?.status === PhotoRevealStatus.approved;
      }
    }

    const photos: ResolvedPhotoItem[] = await Promise.all(
      owner.photos.map(async (photo) => {
        const blurredUrl = this.storage.getPublicBlurredUrl(photo.blurredObjectKey);
        const originalUrl = canSeeClear
          ? await this.storage.getSignedReadUrl(
              this.storage.bucketPrivateMedia,
              photo.originalObjectKey,
              signedTtl
            )
          : null;

        return {
          id: photo.id,
          isPrimary: photo.isPrimary,
          sortOrder: photo.sortOrder,
          isBlurred: !canSeeClear,
          blurredUrl,
          originalUrl,
          createdAt: photo.createdAt,
        };
      })
    );

    const voiceBio = owner.profile?.voiceBioKey
      ? {
          url: await this.storage.getSignedReadUrl(
            this.storage.bucketPrivateMedia,
            owner.profile.voiceBioKey,
            signedTtl
          ),
          durationSeconds: owner.profile.voiceBioSeconds,
        }
      : null;

    return {
      ownerUserId: owner.id,
      isBlurred: !canSeeClear,
      revealStatus,
      photos,
      voiceBio,
    };
  }
}
