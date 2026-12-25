import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PhotoRevealStatus, UserStatus } from '@prisma/client';
import * as crypto from 'node:crypto';
import { calculateProfileCompletionPct } from '../common/utils/profile-completion.util';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeService } from '../realtime/realtime.service';
import { MediaProcessorService } from '../storage/media-processor.service';
import { StorageService } from '../storage/storage.service';

const MAX_USER_PHOTOS = 6;

@Injectable()
export class MediaService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly mediaProcessor: MediaProcessorService,
    private readonly realtime: RealtimeService
  ) {}

  async uploadMyPhoto(userId: string, file: Express.Multer.File | undefined) {
    if (!file) {
      throw new BadRequestException('Image file (field "file") is required.');
    }

    const existingCount = await this.prisma.userPhoto.count({ where: { userId } });
    if (existingCount >= MAX_USER_PHOTOS) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'MAX_PHOTOS_REACHED',
        message: {
          ar: `الحد الأقصى للصور الشخصية هو ${MAX_USER_PHOTOS} صور.`,
          en: `Maximum allowed profile photos is ${MAX_USER_PHOTOS}.`,
        },
      });
    }

    const processed = await this.mediaProcessor.processProfilePhoto(file.buffer);
    const photoUuid = crypto.randomUUID();
    const originalObjectKey = `users/${userId}/photos/${photoUuid}.${processed.ext}`;
    const blurredObjectKey = `users/${userId}/photos/${photoUuid}_blur.${processed.ext}`;

    await Promise.all([
      this.storage.putObject({
        bucket: this.storage.bucketPrivateMedia,
        key: originalObjectKey,
        body: processed.originalBuffer,
        contentType: processed.contentType,
        cacheControl: 'private, no-store',
      }),
      this.storage.putObject({
        bucket: this.storage.bucketPublicBlurred,
        key: blurredObjectKey,
        body: processed.blurredBuffer,
        contentType: processed.contentType,
        cacheControl: 'public, max-age=86400, immutable',
      }),
    ]);

    const photo = await this.prisma.userPhoto.create({
      data: {
        id: photoUuid,
        userId,
        originalObjectKey,
        blurredObjectKey,
        isPrimary: existingCount === 0,
        sortOrder: existingCount,
        exifStripped: true,
      },
    });

    const originalUrl = await this.storage.getSignedReadUrl(
      this.storage.bucketPrivateMedia,
      photo.originalObjectKey,
      this.storage.defaultSignedUrlTtlSeconds
    );

    return {
      id: photo.id,
      isPrimary: photo.isPrimary,
      sortOrder: photo.sortOrder,
      exifStripped: photo.exifStripped,
      blurredUrl: this.storage.getPublicBlurredUrl(photo.blurredObjectKey),
      originalUrl,
      createdAt: photo.createdAt,
    };
  }

  async getMyPhotos(userId: string) {
    const photos = await this.prisma.userPhoto.findMany({
      where: { userId },
      orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }, { createdAt: 'asc' }],
    });

    const items = await Promise.all(
      photos.map(async (photo) => ({
        id: photo.id,
        isPrimary: photo.isPrimary,
        sortOrder: photo.sortOrder,
        exifStripped: photo.exifStripped,
        blurredUrl: this.storage.getPublicBlurredUrl(photo.blurredObjectKey),
        originalUrl: await this.storage.getSignedReadUrl(
          this.storage.bucketPrivateMedia,
          photo.originalObjectKey,
          this.storage.defaultSignedUrlTtlSeconds
        ),
        createdAt: photo.createdAt,
      }))
    );

    return { photos: items };
  }

  async setPrimaryPhoto(userId: string, photoId: string) {
    const target = await this.prisma.userPhoto.findFirst({
      where: { id: photoId, userId },
    });
    if (!target) {
      throw new NotFoundException('Photo not found.');
    }

    await this.prisma.$transaction([
      this.prisma.userPhoto.updateMany({
        where: { userId, isPrimary: true },
        data: { isPrimary: false },
      }),
      this.prisma.userPhoto.update({
        where: { id: photoId },
        data: { isPrimary: true },
      }),
    ]);

    return { photoId, isPrimary: true };
  }

  async reorderMyPhotos(userId: string, photoIds: string[]) {
    const owned = await this.prisma.userPhoto.findMany({
      where: { userId },
      select: { id: true },
    });

    const ownedSet = new Set(owned.map((p) => p.id));
    for (const id of photoIds) {
      if (!ownedSet.has(id)) {
        throw new ForbiddenException({
          statusCode: 403,
          error: 'PHOTO_NOT_OWNED',
          message: {
            ar: 'لا يمكن إعادة ترتيب صور لا تنتمي لحسابك.',
            en: 'Cannot reorder photos that do not belong to your account.',
          },
        });
      }
    }

    if (photoIds.length !== owned.length) {
      throw new BadRequestException({
        statusCode: 400,
        error: 'INCOMPLETE_PHOTO_ORDER',
        message: {
          ar: 'يرجى تمرير جميع معرّفات صورك الحالية بالترتيب المطلوب.',
          en: 'Please provide all of your current photo IDs in the desired order.',
        },
      });
    }

    await this.prisma.$transaction(
      photoIds.map((id, idx) =>
        this.prisma.userPhoto.update({
          where: { id },
          data: {
            sortOrder: idx,
            isPrimary: idx === 0,
          },
        })
      )
    );

    return this.getMyPhotos(userId);
  }

  async deleteMyPhoto(userId: string, photoId: string) {
    const target = await this.prisma.userPhoto.findFirst({
      where: { id: photoId, userId },
    });
    if (!target) {
      throw new NotFoundException('Photo not found.');
    }

    await Promise.all([
      this.storage.deleteObject(this.storage.bucketPrivateMedia, target.originalObjectKey),
      this.storage.deleteObject(this.storage.bucketPublicBlurred, target.blurredObjectKey),
    ]);

    await this.prisma.$transaction(async (tx) => {
      await tx.userPhoto.delete({ where: { id: photoId } });

      if (target.isPrimary) {
        const nextPhoto = await tx.userPhoto.findFirst({
          where: { userId },
          orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
        });
        if (nextPhoto) {
          await tx.userPhoto.update({
            where: { id: nextPhoto.id },
            data: { isPrimary: true },
          });
        }
      }
    });

    return { deleted: true, photoId };
  }

  async uploadVoiceBio(
    userId: string,
    file: Express.Multer.File | undefined,
    durationSeconds: number
  ) {
    if (!file) {
      throw new BadRequestException('Audio file (field "file") is required.');
    }

    const { ext, contentType } = this.mediaProcessor.validateVoiceBio(file, durationSeconds);

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true },
    });
    if (!user) throw new NotFoundException('User not found.');

    const previousKey = user.profile?.voiceBioKey;
    const newKey = `users/${userId}/voice/${crypto.randomUUID()}.${ext}`;

    await this.storage.putObject({
      bucket: this.storage.bucketPrivateMedia,
      key: newKey,
      body: file.buffer,
      contentType,
      cacheControl: 'private, no-store',
    });

    const nextProfile = {
      ...user.profile,
      voiceBioKey: newKey,
      voiceBioSeconds: durationSeconds,
    };
    const completionPct = calculateProfileCompletionPct(user, nextProfile);

    await this.prisma.profile.upsert({
      where: { userId },
      update: {
        voiceBioKey: newKey,
        voiceBioSeconds: durationSeconds,
        completionPct,
      },
      create: {
        userId,
        voiceBioKey: newKey,
        voiceBioSeconds: durationSeconds,
        completionPct,
      },
    });

    if (previousKey) {
      await this.storage.deleteObject(this.storage.bucketPrivateMedia, previousKey);
    }

    const signedUrl = await this.storage.getSignedReadUrl(
      this.storage.bucketPrivateMedia,
      newKey,
      this.storage.defaultSignedUrlTtlSeconds
    );

    return {
      hasVoiceBio: true,
      durationSeconds,
      url: signedUrl,
      completionPct,
    };
  }

  async deleteVoiceBio(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true },
    });
    if (!user) throw new NotFoundException('User not found.');

    if (user.profile?.voiceBioKey) {
      await this.storage.deleteObject(this.storage.bucketPrivateMedia, user.profile.voiceBioKey);
    }

    const nextProfile = {
      ...user.profile,
      voiceBioKey: null,
      voiceBioSeconds: null,
    };
    const completionPct = calculateProfileCompletionPct(user, nextProfile);

    await this.prisma.profile.updateMany({
      where: { userId },
      data: {
        voiceBioKey: null,
        voiceBioSeconds: null,
        completionPct,
      },
    });

    return {
      deleted: true,
      hasVoiceBio: false,
      completionPct,
    };
  }

  async listRevealPermissions(userId: string) {
    const [owned, outgoing] = await Promise.all([
      this.prisma.photoRevealPermission.findMany({
        where: { ownerUserId: userId, status: { in: ['requested', 'approved'] } },
        include: {
          viewer: {
            select: {
              id: true,
              selfieVerified: true,
              idVerified: true,
              profile: { select: { firstName: true, age: true, cityCode: true } },
            },
          },
        },
        orderBy: { requestedAt: 'desc' },
      }),
      this.prisma.photoRevealPermission.findMany({
        where: { viewerUserId: userId },
        include: {
          owner: {
            select: {
              id: true,
              selfieVerified: true,
              idVerified: true,
              profile: { select: { firstName: true, age: true, cityCode: true } },
            },
          },
        },
        orderBy: { requestedAt: 'desc' },
      }),
    ]);

    const mapUser = (u: {
      id: string;
      selfieVerified: boolean;
      idVerified: boolean;
      profile: { firstName: string | null; age: number | null; cityCode: string | null } | null;
    }) => ({
      userId: u.id,
      firstName: u.profile?.firstName ?? null,
      age: u.profile?.age ?? null,
      cityCode: u.profile?.cityCode ?? null,
      selfieVerified: u.selfieVerified,
      idVerified: u.idVerified,
    });

    return {
      incomingRequests: owned
        .filter((p) => p.status === PhotoRevealStatus.requested)
        .map((p) => ({
          id: p.id,
          status: p.status,
          requestedAt: p.requestedAt,
          viewer: mapUser(p.viewer),
        })),
      approvedViewers: owned
        .filter((p) => p.status === PhotoRevealStatus.approved)
        .map((p) => ({
          id: p.id,
          status: p.status,
          requestedAt: p.requestedAt,
          respondedAt: p.respondedAt,
          viewer: mapUser(p.viewer),
        })),
      outgoingRequests: outgoing.map((p) => ({
        id: p.id,
        status: p.status,
        requestedAt: p.requestedAt,
        respondedAt: p.respondedAt,
        revokedAt: p.revokedAt,
        owner: mapUser(p.owner),
      })),
    };
  }

  async requestPhotoReveal(viewerUserId: string, targetUserId: string) {
    if (viewerUserId === targetUserId) {
      throw new BadRequestException('Cannot request photo reveal for your own profile.');
    }

    const [viewer, target, block] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: viewerUserId },
        select: { id: true, gender: true },
      }),
      this.prisma.user.findUnique({
        where: { id: targetUserId },
        select: { id: true, gender: true, status: true, deletedAt: true },
      }),
      this.prisma.blockedUser.findFirst({
        where: {
          OR: [
            { blockerId: viewerUserId, blockedId: targetUserId },
            { blockerId: targetUserId, blockedId: viewerUserId },
          ],
        },
        select: { id: true },
      }),
    ]);

    if (!target || target.status !== UserStatus.active || target.deletedAt) {
      throw new NotFoundException('Target user not found.');
    }

    if (block) {
      throw new ForbiddenException('Cannot interact with a blocked user.');
    }

    if (!viewer?.gender || !target.gender || viewer.gender === target.gender) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'OPPOSITE_GENDER_REQUIRED',
        message: {
          ar: 'طلبات كشف الصور متاحة فقط بين الجنسين المختلفين بعد إتمام التسجيل.',
          en: 'Photo reveal requests are only permitted between opposite genders after onboarding.',
        },
      });
    }

    const existing = await this.prisma.photoRevealPermission.findUnique({
      where: { ownerUserId_viewerUserId: { ownerUserId: targetUserId, viewerUserId } },
    });

    if (existing && existing.status === PhotoRevealStatus.approved) {
      return {
        id: existing.id,
        ownerUserId: targetUserId,
        viewerUserId,
        status: existing.status,
      };
    }

    const record = await this.prisma.photoRevealPermission.upsert({
      where: { ownerUserId_viewerUserId: { ownerUserId: targetUserId, viewerUserId } },
      update: {
        status: PhotoRevealStatus.requested,
        requestedAt: new Date(),
        revokedAt: null,
      },
      create: {
        ownerUserId: targetUserId,
        viewerUserId,
        status: PhotoRevealStatus.requested,
      },
    });

    this.realtime.emitToUser(targetUserId, 'photo:reveal.updated', {
      ownerUserId: record.ownerUserId,
      viewerUserId: record.viewerUserId,
      status: record.status,
      requestedAt: record.requestedAt,
    });

    return {
      id: record.id,
      ownerUserId: record.ownerUserId,
      viewerUserId: record.viewerUserId,
      status: record.status,
      requestedAt: record.requestedAt,
    };
  }

  async approvePhotoReveal(ownerUserId: string, viewerUserId: string) {
    if (ownerUserId === viewerUserId) {
      throw new BadRequestException('Invalid viewerUserId.');
    }

    const [owner, viewer, block, existing] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: ownerUserId },
        select: { id: true, gender: true, status: true, deletedAt: true },
      }),
      this.prisma.user.findUnique({
        where: { id: viewerUserId },
        select: { id: true, gender: true, status: true, deletedAt: true },
      }),
      this.prisma.blockedUser.findFirst({
        where: {
          OR: [
            { blockerId: ownerUserId, blockedId: viewerUserId },
            { blockerId: viewerUserId, blockedId: ownerUserId },
          ],
        },
        select: { id: true },
      }),
      this.prisma.photoRevealPermission.findUnique({
        where: { ownerUserId_viewerUserId: { ownerUserId, viewerUserId } },
      }),
    ]);

    if (block) {
      throw new ForbiddenException('Cannot grant photo reveal to a blocked user.');
    }

    if (!viewer || viewer.status !== UserStatus.active || viewer.deletedAt) {
      throw new NotFoundException('Viewer user not found.');
    }

    if (!owner?.gender || !viewer.gender || owner.gender === viewer.gender) {
      throw new ForbiddenException({
        statusCode: 403,
        error: 'OPPOSITE_GENDER_REQUIRED',
        message: 'Photo reveal approvals are only permitted between opposite genders.',
      });
    }

    if (!existing) {
      throw new NotFoundException({
        statusCode: 404,
        error: 'REVEAL_REQUEST_NOT_FOUND',
        message: 'No photo reveal request exists for this member.',
      });
    }

    const now = new Date();
    const record = await this.prisma.photoRevealPermission.update({
      where: { id: existing.id },
      data: {
        status: PhotoRevealStatus.approved,
        respondedAt: now,
        revokedAt: null,
      },
    });

    this.realtime.emitToUser(viewerUserId, 'photo:reveal.updated', {
      ownerUserId: record.ownerUserId,
      viewerUserId: record.viewerUserId,
      status: record.status,
      respondedAt: record.respondedAt,
    });

    return {
      id: record.id,
      ownerUserId: record.ownerUserId,
      viewerUserId: record.viewerUserId,
      status: record.status,
      respondedAt: record.respondedAt,
    };
  }

  async revokePhotoReveal(ownerUserId: string, viewerUserId: string) {
    const existing = await this.prisma.photoRevealPermission.findUnique({
      where: { ownerUserId_viewerUserId: { ownerUserId, viewerUserId } },
    });

    if (!existing) {
      throw new NotFoundException({
        statusCode: 404,
        error: 'REVEAL_PERMISSION_NOT_FOUND',
        message: 'Photo reveal permission not found.',
      });
    }

    const updated = await this.prisma.photoRevealPermission.update({
      where: { id: existing.id },
      data: {
        status: PhotoRevealStatus.revoked,
        revokedAt: new Date(),
      },
    });

    this.realtime.emitToUser(viewerUserId, 'photo:reveal.updated', {
      ownerUserId,
      viewerUserId,
      status: updated.status,
      revokedAt: updated.revokedAt,
    });

    return {
      revoked: true,
      viewerUserId,
      status: updated.status,
      revokedAt: updated.revokedAt,
    };
  }
}
