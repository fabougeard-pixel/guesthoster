'use server';

import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { hashPassword } from '@/lib/auth/password';
import { getFreshSessionUser, isAdmin } from '@/lib/auth/session';
import { CACHE_TAGS, invalidateCacheTag } from '@/lib/cache';
import {
    AMENITY_CATEGORIES,
    canPropertyTransitionTo,
    type PropertyStatus,
    USER_ROLES,
} from '@/lib/domain/enums';
import {
    notifyPropertyPublished,
    notifyPropertyRejected,
} from '@/lib/notifications/service';
import { buildUniquePropertyTypeSlug } from '@/lib/domain/taxonomy';
import { deletePropertyImageFiles } from '@/lib/domain/properties';
import { env } from '@/lib/env';
import { prisma } from '@/lib/prisma';
import {
    isCloudinaryConfigured,
    uploadImageBufferToCloudinary,
} from '@/lib/services/cloudinary';
import { slugify } from '@/lib/utils';
import { type ActionResult, zodToFieldErrors } from './types';

async function requireAdminActor() {
    const user = await getFreshSessionUser();
    if (!user || !user.emailVerifiedAt || !isAdmin(user)) {
        return null;
    }
    return user;
}

export async function publishPropertyAction(
    slug: string,
): Promise<ActionResult> {
    const admin = await requireAdminActor();
    if (!admin) {
        return { ok: false, error: 'Accès administrateur requis.' };
    }

    const property = await prisma.property.findUnique({ where: { slug } });
    if (!property) {
        return { ok: false, error: 'Logement introuvable.' };
    }

    const currentStatus = property.status as PropertyStatus;
    if (!canPropertyTransitionTo(currentStatus, 'published')) {
        return {
            ok: false,
            error: 'Ce logement ne peut pas être publié dans son état actuel.',
        };
    }

    await prisma.property.update({
        where: { id: property.id },
        data: {
            status: 'published',
            publishedAt: property.publishedAt ?? new Date(),
            rejectionReason: null,
        },
    });

    await notifyPropertyPublished(property.id);

    invalidateCacheTag(CACHE_TAGS.homepageData);
    revalidatePath('/admin/logements');
    revalidatePath(`/logements/${property.slug}`);
    return {
        ok: true,
        toast: { type: 'success', message: 'Logement publié et visible.' },
    };
}

export async function rejectPropertyAction(input: {
    slug: string;
    reason: string;
}): Promise<ActionResult> {
    const admin = await requireAdminActor();
    if (!admin) {
        return { ok: false, error: 'Accès administrateur requis.' };
    }

    const reasonSchema = z.object({
        reason: z
            .string()
            .trim()
            .min(10, 'Précisez le motif en au moins 10 caractères.')
            .max(1000, 'Le motif ne doit pas dépasser 1000 caractères.'),
    });
    const parsed = reasonSchema.safeParse(input);
    if (!parsed.success) {
        return { ok: false, fieldErrors: zodToFieldErrors(parsed.error) };
    }

    const property = await prisma.property.findUnique({
        where: { slug: input.slug },
    });
    if (!property) {
        return { ok: false, error: 'Logement introuvable.' };
    }

    const currentStatus = property.status as PropertyStatus;
    if (!canPropertyTransitionTo(currentStatus, 'rejected')) {
        return {
            ok: false,
            error: 'Ce logement ne peut pas être refusé dans son état actuel.',
        };
    }

    const wasPublished = currentStatus === 'published';
    await prisma.property.update({
        where: { id: property.id },
        data: {
            status: 'rejected',
            rejectionReason: parsed.data.reason,
        },
    });

    await notifyPropertyRejected(property.id, wasPublished);

    invalidateCacheTag(CACHE_TAGS.homepageData);
    revalidatePath('/admin/logements');
    revalidatePath(`/logements/${property.slug}`);
    return {
        ok: true,
        toast: {
            type: 'info',
            message: wasPublished
                ? 'Logement retiré du catalogue.'
                : 'Logement refusé et hôte notifié.',
        },
    };
}

export async function updateUserRoleAction(input: {
    userId: number;
    role: string;
}): Promise<ActionResult> {
    const admin = await requireAdminActor();
    if (!admin) {
        return { ok: false, error: 'Accès administrateur requis.' };
    }

    if (!USER_ROLES.includes(input.role as (typeof USER_ROLES)[number])) {
        return { ok: false, error: 'Rôle invalide.' };
    }

    const target = await prisma.user.findUnique({ where: { id: input.userId } });
    if (!target) {
        return { ok: false, error: 'Utilisateur introuvable.' };
    }

    await prisma.user.update({
        where: { id: target.id },
        data: { role: input.role },
    });

    revalidatePath('/admin/utilisateurs');
    return {
        ok: true,
        toast: {
            type: 'success',
            message: `Rôle de ${target.name} mis à jour.`,
        },
    };
}

export async function suspendUserAction(userId: number): Promise<ActionResult> {
    const admin = await requireAdminActor();
    if (!admin) {
        return { ok: false, error: 'Accès administrateur requis.' };
    }

    if (userId === admin.id) {
        return {
            ok: false,
            error: 'Vous ne pouvez pas suspendre votre propre compte.',
        };
    }

    const target = await prisma.user.findUnique({ where: { id: userId } });
    if (!target) {
        return { ok: false, error: 'Utilisateur introuvable.' };
    }

    await prisma.user.update({
        where: { id: target.id },
        data: { suspendedAt: new Date() },
    });

    revalidatePath('/admin/utilisateurs');
    return {
        ok: true,
        toast: {
            type: 'info',
            message: `Le compte de ${target.name} est suspendu.`,
        },
    };
}

export async function reinstateUserAction(userId: number): Promise<ActionResult> {
    const admin = await requireAdminActor();
    if (!admin) {
        return { ok: false, error: 'Accès administrateur requis.' };
    }

    const target = await prisma.user.findUnique({ where: { id: userId } });
    if (!target) {
        return { ok: false, error: 'Utilisateur introuvable.' };
    }

    await prisma.user.update({
        where: { id: target.id },
        data: { suspendedAt: null },
    });

    revalidatePath('/admin/utilisateurs');
    return {
        ok: true,
        toast: {
            type: 'success',
            message: `Le compte de ${target.name} est réactivé.`,
        },
    };
}

const countrySchema = z.object({
    name: z.string().trim().min(2, 'Nom requis.').max(120),
    code: z
        .string()
        .trim()
        .length(2, 'Code ISO à 2 lettres.')
        .transform((v) => v.toUpperCase()),
    flag_emoji: z.string().trim().max(16).optional().nullable(),
    is_active: z.boolean().default(true),
    sort_order: z.coerce.number().int().min(0).max(9999).default(0),
});

export async function saveCountryAction(input: {
    id?: number;
    values: Record<string, unknown>;
}): Promise<ActionResult> {
    const admin = await requireAdminActor();
    if (!admin) {
        return { ok: false, error: 'Accès administrateur requis.' };
    }

    const parsed = countrySchema.safeParse(input.values);
    if (!parsed.success) {
        return { ok: false, fieldErrors: zodToFieldErrors(parsed.error) };
    }

    const collision = await prisma.country.findFirst({
        where: {
            code: parsed.data.code,
            ...(input.id ? { id: { not: input.id } } : {}),
        },
        select: { id: true },
    });

    if (collision) {
        return {
            ok: false,
            fieldErrors: { code: 'Ce code pays existe déjà.' },
        };
    }

    const data = {
        name: parsed.data.name,
        code: parsed.data.code,
        flagEmoji: parsed.data.flag_emoji || null,
        isActive: parsed.data.is_active,
        sortOrder: parsed.data.sort_order,
    };

    if (input.id) {
        await prisma.country.update({ where: { id: input.id }, data });
    } else {
        await prisma.country.create({ data });
    }

    revalidatePath('/admin/pays');
    return {
        ok: true,
        toast: {
            type: 'success',
            message: input.id ? 'Pays mis à jour.' : 'Pays ajouté.',
        },
    };
}

export async function deleteCountryAction(id: number): Promise<ActionResult> {
    const admin = await requireAdminActor();
    if (!admin) {
        return { ok: false, error: 'Accès administrateur requis.' };
    }

    const hasCities = await prisma.city.findFirst({
        where: { countryId: id },
        select: { id: true },
    });
    if (hasCities) {
        return {
            ok: false,
            error: 'Ce pays a des villes : désactivez-le plutôt.',
        };
    }

    await prisma.country.delete({ where: { id } });
    revalidatePath('/admin/pays');
    return { ok: true, toast: { type: 'success', message: 'Pays supprimé.' } };
}

const citySchema = z.object({
    country_id: z.coerce.number().int().positive('Choisissez un pays.'),
    name: z.string().trim().min(2, 'Nom requis.').max(120),
    latitude: z.preprocess(
        (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
        z.number().min(-90).max(90).nullable(),
    ),
    longitude: z.preprocess(
        (v) => (v === '' || v === null || v === undefined ? null : Number(v)),
        z.number().min(-180).max(180).nullable(),
    ),
    is_popular: z.boolean().default(false),
    is_active: z.boolean().default(true),
    sort_order: z.coerce.number().int().min(0).max(9999).default(0),
});

export async function saveCityAction(input: {
    id?: number;
    values: Record<string, unknown>;
}): Promise<ActionResult> {
    const admin = await requireAdminActor();
    if (!admin) {
        return { ok: false, error: 'Accès administrateur requis.' };
    }

    const parsed = citySchema.safeParse(input.values);
    if (!parsed.success) {
        return { ok: false, fieldErrors: zodToFieldErrors(parsed.error) };
    }

    let slug = slugify(parsed.data.name) || 'ville';
    const collision = await prisma.city.findFirst({
        where: {
            countryId: parsed.data.country_id,
            slug,
            ...(input.id ? { id: { not: input.id } } : {}),
        },
        select: { id: true },
    });

    if (collision) {
        slug = `${slug}-${crypto.randomBytes(2).toString('hex')}`;
    }

    const data = {
        countryId: parsed.data.country_id,
        name: parsed.data.name,
        slug,
        latitude: parsed.data.latitude,
        longitude: parsed.data.longitude,
        isPopular: parsed.data.is_popular,
        isActive: parsed.data.is_active,
        sortOrder: parsed.data.sort_order,
    };

    if (input.id) {
        await prisma.city.update({ where: { id: input.id }, data });
    } else {
        await prisma.city.create({ data });
    }

    invalidateCacheTag(CACHE_TAGS.destinations);
    invalidateCacheTag(CACHE_TAGS.catalogFilters);
    invalidateCacheTag(CACHE_TAGS.homepageData);
    revalidatePath('/admin/villes');
    return {
        ok: true,
        toast: {
            type: 'success',
            message: input.id ? 'Ville mise à jour.' : 'Ville ajoutée.',
        },
    };
}

export async function deleteCityAction(id: number): Promise<ActionResult> {
    const admin = await requireAdminActor();
    if (!admin) {
        return { ok: false, error: 'Accès administrateur requis.' };
    }

    const hasProperties = await prisma.property.findFirst({
        where: { cityId: id },
        select: { id: true },
    });
    if (hasProperties) {
        return {
            ok: false,
            error:
                'Des logements sont situés dans cette ville : désactivez-la plutôt.',
        };
    }

    await prisma.city.delete({ where: { id } });
    invalidateCacheTag(CACHE_TAGS.destinations);
    invalidateCacheTag(CACHE_TAGS.catalogFilters);
    invalidateCacheTag(CACHE_TAGS.homepageData);
    revalidatePath('/admin/villes');
    return { ok: true, toast: { type: 'success', message: 'Ville supprimée.' } };
}

const amenitySchema = z.object({
    name: z.string().trim().min(2, 'Nom requis.').max(120),
    category: z.enum(AMENITY_CATEGORIES),
    icon: z.string().trim().max(60).optional().nullable(),
    sort_order: z.coerce.number().int().min(0).max(9999).default(0),
});

export async function saveAmenityAction(input: {
    id?: number;
    values: Record<string, unknown>;
}): Promise<ActionResult> {
    const admin = await requireAdminActor();
    if (!admin) {
        return { ok: false, error: 'Accès administrateur requis.' };
    }

    const parsed = amenitySchema.safeParse(input.values);
    if (!parsed.success) {
        return { ok: false, fieldErrors: zodToFieldErrors(parsed.error) };
    }

    const data = {
        name: parsed.data.name,
        category: parsed.data.category,
        icon: parsed.data.icon || null,
        sortOrder: parsed.data.sort_order,
    };

    if (input.id) {
        await prisma.amenity.update({ where: { id: input.id }, data });
    } else {
        let slug = slugify(parsed.data.name) || 'equipement';
        const collision = await prisma.amenity.findUnique({
            where: { slug },
            select: { id: true },
        });
        if (collision) {
            slug = `${slug}-${crypto.randomBytes(2).toString('hex')}`;
        }
        await prisma.amenity.create({ data: { ...data, slug } });
    }

    invalidateCacheTag(CACHE_TAGS.catalogFilters);
    revalidatePath('/admin/equipements');
    return {
        ok: true,
        toast: {
            type: 'success',
            message: input.id ? 'Équipement mis à jour.' : 'Équipement ajouté.',
        },
    };
}

export async function deleteAmenityAction(id: number): Promise<ActionResult> {
    const admin = await requireAdminActor();
    if (!admin) {
        return { ok: false, error: 'Accès administrateur requis.' };
    }

    const used = await prisma.amenityProperty.findFirst({
        where: { amenityId: id },
        select: { propertyId: true },
    });
    if (used) {
        return {
            ok: false,
            error: 'Cet équipement est utilisé par des logements.',
        };
    }

    await prisma.amenity.delete({ where: { id } });
    invalidateCacheTag(CACHE_TAGS.catalogFilters);
    revalidatePath('/admin/equipements');
    return {
        ok: true,
        toast: { type: 'success', message: 'Équipement supprimé.' },
    };
}

const propertyTypeSchema = z.object({
    name: z.string().trim().min(2, 'Nom requis.').max(120),
    is_active: z.boolean().default(true),
    sort_order: z.coerce.number().int().min(0).max(9999).default(0),
});

export async function savePropertyTypeAction(input: {
    id?: number;
    values: Record<string, unknown>;
}): Promise<ActionResult> {
    const admin = await requireAdminActor();
    if (!admin) {
        return { ok: false, error: 'Accès administrateur requis.' };
    }

    const parsed = propertyTypeSchema.safeParse(input.values);
    if (!parsed.success) {
        return { ok: false, fieldErrors: zodToFieldErrors(parsed.error) };
    }

    const nameCollision = await prisma.propertyType.findFirst({
        where: {
            name: parsed.data.name,
            ...(input.id ? { id: { not: input.id } } : {}),
        },
        select: { id: true },
    });
    if (nameCollision) {
        return {
            ok: false,
            fieldErrors: { name: 'Ce type existe déjà.' },
        };
    }

    const data = {
        name: parsed.data.name,
        isActive: parsed.data.is_active,
        sortOrder: parsed.data.sort_order,
    };

    if (input.id) {
        await prisma.propertyType.update({ where: { id: input.id }, data });
    } else {
        const slug = await buildUniquePropertyTypeSlug(parsed.data.name);
        await prisma.propertyType.create({ data: { ...data, slug } });
    }

    invalidateCacheTag(CACHE_TAGS.catalogFilters);
    invalidateCacheTag(CACHE_TAGS.homepageData);
    revalidatePath('/admin/types-de-logement');
    return {
        ok: true,
        toast: {
            type: 'success',
            message: input.id
                ? 'Type de logement mis à jour.'
                : 'Type de logement ajouté.',
        },
    };
}

export async function deletePropertyTypeAction(
    id: number,
): Promise<ActionResult> {
    const admin = await requireAdminActor();
    if (!admin) {
        return { ok: false, error: 'Accès administrateur requis.' };
    }

    const used = await prisma.property.findFirst({
        where: { propertyTypeId: id },
        select: { id: true },
    });
    if (used) {
        return {
            ok: false,
            error:
                'Ce type est utilisé par des logements : désactivez-le plutôt.',
        };
    }

    await prisma.propertyType.delete({ where: { id } });
    invalidateCacheTag(CACHE_TAGS.catalogFilters);
    invalidateCacheTag(CACHE_TAGS.homepageData);
    revalidatePath('/admin/types-de-logement');
    return {
        ok: true,
        toast: { type: 'success', message: 'Type de logement supprimé.' },
    };
}

const managedOwnerSchema = z.object({
    name: z
        .string()
        .trim()
        .min(2, 'Le nom doit comporter au moins 2 caractères.')
        .max(120),
    email: z
        .string()
        .trim()
        .toLowerCase()
        .email('Adresse e-mail invalide.')
        .max(255)
        .optional()
        .or(z.literal('')),
    ownerIdCode: z.string().trim().max(50).optional().or(z.literal('')),
    password: z
        .string()
        .min(8, 'Le mot de passe doit comporter au moins 8 caractères.')
        .max(128)
        .optional()
        .or(z.literal('')),
    hostType: z.string().trim().max(80).optional().or(z.literal('')),
    accountType: z.enum(['individual', 'company']).default('individual'),
    companyName: z.string().trim().max(120).optional().or(z.literal('')),
    companyRegistration: z.string().trim().max(60).optional().or(z.literal('')),
    profession: z.string().trim().max(120).optional().or(z.literal('')),
    bio: z.string().trim().max(2000).optional().or(z.literal('')),
    spokenLanguages: z.string().trim().max(255).optional().or(z.literal('')),
    responseTime: z.string().trim().max(50).optional().or(z.literal('')),
    responseRate: z.coerce.number().min(0).max(100).optional().nullable(),
    avatarUrl: z.string().trim().optional().or(z.literal('')),
});

export async function uploadOwnerAvatarAction(
    formData: FormData,
): Promise<ActionResult<{ url: string }>> {
    const admin = await requireAdminActor();
    if (!admin) {
        return { ok: false, error: 'Accès administrateur requis.' };
    }

    const file = formData.get('file');
    if (!(file instanceof File)) {
        return { ok: false, error: 'Fichier invalide.' };
    }

    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
        return { ok: false, error: 'Format non supporté (JPEG, PNG, WebP requis).' };
    }

    if (file.size > 5 * 1024 * 1024) {
        return { ok: false, error: 'La taille maximale autorisée est de 5 Mo.' };
    }

    const targetIdRaw = formData.get('ownerId');
    const targetId = targetIdRaw ? Number(targetIdRaw) : null;
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    let finalUrl: string | null = null;

    // 1. Tenter l'upload direct vers Cloudinary
    if (isCloudinaryConfigured()) {
        const folder = env.cloudinaryFolder ? `${env.cloudinaryFolder}/avatars` : 'avatars';
        const publicId = targetId && !isNaN(targetId) ? `owner-${targetId}-${Date.now()}` : `avatar-${Date.now()}`;
        const cloudinaryRes = await uploadImageBufferToCloudinary(buffer, folder, publicId);
        if (cloudinaryRes?.secure_url) {
            finalUrl = cloudinaryRes.secure_url;
        }
    }

    // 2. Si non configuré ou échec de Cloudinary, fallback Data URL (base64) garanti d'afficher partout sans 404
    if (!finalUrl) {
        finalUrl = `data:${file.type};base64,${buffer.toString('base64')}`;
    }

    // Sauvegarde locale de confort si le système de fichiers est accessible
    try {
        const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
        const fileName = `avatar-owner-${targetId ?? 'new'}-${Date.now()}.${ext}`;
        const uploadDir = path.join(process.cwd(), 'public', 'uploads', 'avatars');
        await fs.mkdir(uploadDir, { recursive: true });
        await fs.writeFile(path.join(uploadDir, fileName), buffer);
    } catch {
        // En lecture seule sur Vercel, ignoré silencieusement
    }

    // Si on modifie un propriétaire existant, mettre à jour immédiatement son profil en base
    if (targetId && !isNaN(targetId)) {
        await prisma.user.update({
            where: { id: targetId },
            data: { avatarUrl: finalUrl },
        });
        revalidatePath('/admin/proprietaires');
    }

    return {
        ok: true,
        data: { url: finalUrl },
        toast: {
            type: 'success',
            message: 'Photo de profil mise à jour avec succès.',
        },
    };
}

export async function createManagedOwnerAction(input: {
    name: string;
    email?: string | null;
    ownerIdCode?: string | null;
    password?: string | null;
    hostType?: string | null;
    accountType?: 'individual' | 'company';
    companyName?: string | null;
    companyRegistration?: string | null;
    profession?: string | null;
    bio?: string | null;
    spokenLanguages?: string | null;
    responseTime?: string | null;
    responseRate?: number | null;
    avatarUrl?: string | null;
}): Promise<ActionResult<{ ownerId: number }>> {
    const admin = await requireAdminActor();
    if (!admin) {
        return { ok: false, error: 'Accès administrateur requis.' };
    }

    const parsed = managedOwnerSchema.safeParse(input);
    if (!parsed.success) {
        return { ok: false, fieldErrors: zodToFieldErrors(parsed.error) };
    }

    const idCode = (
        parsed.data.ownerIdCode?.trim().toUpperCase() ||
        `GHOSTER-${crypto.randomInt(1000, 9999)}`
    );
    let email = parsed.data.email?.trim().toLowerCase();
    if (!email) {
        email = `${idCode.toLowerCase()}@guesthoster.local`;
    }

    const hostType = parsed.data.hostType?.trim() || 'Hôte Standard';
    const isCompany = parsed.data.accountType === 'company';
    const companyName = isCompany ? parsed.data.companyName?.trim() || parsed.data.name : null;
    const companyRegistration = isCompany ? parsed.data.companyRegistration?.trim() || null : null;
    const avatarUrl = parsed.data.avatarUrl?.trim() || null;

    let existing = await prisma.user.findUnique({
        where: { email },
        select: { id: true, role: true, suspendedAt: true },
    });

    if (existing) {
        if (email.endsWith('@guesthoster.local')) {
            // Collision sur email généré : régénérer avec un suffixe hexadécimal unique
            email = `${idCode.toLowerCase()}-${crypto.randomBytes(2).toString('hex')}@guesthoster.local`;
            existing = await prisma.user.findUnique({
                where: { email },
                select: { id: true, role: true, suspendedAt: true },
            });
        }
    }

    if (existing) {
        if (existing.suspendedAt) {
            return {
                ok: false,
                error: 'Un compte avec cette adresse e-mail existe déjà et est actuellement suspendu.',
            };
        }
        if (existing.role !== 'host') {
            await prisma.user.update({
                where: { id: existing.id },
                data: {
                    role: 'host',
                    hostType,
                    accountType: parsed.data.accountType,
                    companyName,
                    companyRegistration,
                    profession: parsed.data.profession?.trim() || null,
                    bio: parsed.data.bio?.trim() || null,
                    spokenLanguages: parsed.data.spokenLanguages?.trim() || 'Français',
                    responseTime: parsed.data.responseTime?.trim() || "dans l'heure",
                    responseRate: parsed.data.responseRate ?? 100,
                    ...(avatarUrl ? { avatarUrl } : {}),
                },
            });
            revalidatePath('/admin/proprietaires');
            revalidatePath('/admin/logements/nouveau');
            return {
                ok: true,
                data: { ownerId: existing.id },
                toast: {
                    type: 'success',
                    message:
                        'Compte existant mis à jour avec le rôle Propriétaire en gestion.',
                },
            };
        }
        return {
            ok: false,
            error: 'Ce propriétaire est déjà enregistré dans le système.',
        };
    }

    const rawPassword =
        parsed.data.password?.trim() ||
        `Host_${crypto.randomBytes(4).toString('hex')}!2026`;
    const passwordHash = await hashPassword(rawPassword);

    const created = await prisma.user.create({
        data: {
            name: parsed.data.name,
            email,
            password: passwordHash,
            role: 'host',
            hostType,
            accountType: parsed.data.accountType,
            companyName,
            companyRegistration,
            profession: parsed.data.profession?.trim() || null,
            bio: parsed.data.bio?.trim() || null,
            spokenLanguages: parsed.data.spokenLanguages?.trim() || 'Français',
            responseTime: parsed.data.responseTime?.trim() || "dans l'heure",
            responseRate: parsed.data.responseRate ?? 100,
            avatarUrl,
            emailVerifiedAt: new Date(),
        },
        select: { id: true },
    });

    revalidatePath('/admin/proprietaires');
    revalidatePath('/admin/logements/nouveau');
    revalidatePath('/admin/utilisateurs');

    return {
        ok: true,
        data: { ownerId: created.id },
        toast: {
            type: 'success',
            message: 'Nouveau propriétaire enregistré avec succès.',
        },
    };
}

export async function updateManagedOwnerAction(input: {
    id: number;
    name: string;
    email?: string | null;
    ownerIdCode?: string | null;
    password?: string | null;
    hostType?: string | null;
    accountType?: 'individual' | 'company';
    companyName?: string | null;
    companyRegistration?: string | null;
    profession?: string | null;
    bio?: string | null;
    spokenLanguages?: string | null;
    responseTime?: string | null;
    responseRate?: number | null;
    avatarUrl?: string | null;
}): Promise<ActionResult> {
    const admin = await requireAdminActor();
    if (!admin) {
        return { ok: false, error: 'Accès administrateur requis.' };
    }

    const parsed = managedOwnerSchema.safeParse(input);
    if (!parsed.success) {
        return { ok: false, fieldErrors: zodToFieldErrors(parsed.error) };
    }

    const owner = await prisma.user.findUnique({
        where: { id: input.id },
        select: { id: true, email: true },
    });

    if (!owner) {
        return { ok: false, error: 'Propriétaire introuvable.' };
    }

    const email = parsed.data.email?.trim().toLowerCase() || owner.email;
    if (email !== owner.email) {
        const collision = await prisma.user.findFirst({
            where: { email, id: { not: owner.id } },
            select: { id: true },
        });
        if (collision) {
            return {
                ok: false,
                fieldErrors: {
                    email: 'Cette adresse e-mail est déjà utilisée par un autre compte.',
                },
            };
        }
    }

    const isCompany = parsed.data.accountType === 'company';
    const companyName = isCompany ? parsed.data.companyName?.trim() || parsed.data.name : null;
    const companyRegistration = isCompany ? parsed.data.companyRegistration?.trim() || null : null;
    const avatarUrl = parsed.data.avatarUrl !== undefined ? parsed.data.avatarUrl?.trim() || null : undefined;

    const dataToUpdate: Record<string, unknown> = {
        name: parsed.data.name,
        email,
        hostType: parsed.data.hostType?.trim() || 'Hôte Standard',
        accountType: parsed.data.accountType,
        companyName,
        companyRegistration,
        profession: parsed.data.profession?.trim() || null,
        bio: parsed.data.bio?.trim() || null,
        spokenLanguages: parsed.data.spokenLanguages?.trim() || 'Français',
        responseTime: parsed.data.responseTime?.trim() || "dans l'heure",
        responseRate: parsed.data.responseRate ?? 100,
    };

    if (avatarUrl !== undefined) {
        dataToUpdate.avatarUrl = avatarUrl;
    }

    if (parsed.data.password && parsed.data.password.trim().length >= 8) {
        dataToUpdate.password = await hashPassword(parsed.data.password.trim());
    }

    await prisma.user.update({
        where: { id: owner.id },
        data: dataToUpdate,
    });

    revalidatePath('/admin/proprietaires');
    revalidatePath('/admin/utilisateurs');
    revalidatePath('/', 'layout');

    return {
        ok: true,
        toast: {
            type: 'success',
            message: `Le profil de « ${parsed.data.name} » a été mis à jour avec succès.`,
        },
    };
}

export async function deleteManagedOwnerAction(
    ownerId: number,
): Promise<ActionResult> {
    const admin = await requireAdminActor();
    if (!admin) {
        return { ok: false, error: 'Accès administrateur requis.' };
    }

    if (admin.id === ownerId) {
        return {
            ok: false,
            error: 'Vous ne pouvez pas supprimer votre propre compte administrateur.',
        };
    }

    const owner = await prisma.user.findUnique({
        where: { id: ownerId },
        include: {
            properties: {
                include: {
                    images: true,
                },
            },
        },
    });

    if (!owner) {
        return { ok: false, error: 'Propriétaire introuvable.' };
    }

    // Supprimer les fichiers images du stockage
    const allImages = owner.properties.flatMap((p) => p.images);
    await Promise.all(allImages.map((img) => deletePropertyImageFiles(img)));

    const propertyIds = owner.properties.map((p) => p.id);

    await prisma.$transaction(async (tx) => {
        if (propertyIds.length > 0) {
            await tx.propertyInquiryMessage.deleteMany({
                where: { inquiry: { propertyId: { in: propertyIds } } },
            });
            await tx.propertyInquiry.deleteMany({
                where: { propertyId: { in: propertyIds } },
            });
            await tx.message.deleteMany({
                where: { booking: { propertyId: { in: propertyIds } } },
            });
            await tx.review.deleteMany({
                where: { propertyId: { in: propertyIds } },
            });
            await tx.booking.deleteMany({
                where: { propertyId: { in: propertyIds } },
            });
            await tx.favorite.deleteMany({
                where: { propertyId: { in: propertyIds } },
            });
            await tx.blockedPeriod.deleteMany({
                where: { propertyId: { in: propertyIds } },
            });
            await tx.amenityProperty.deleteMany({
                where: { propertyId: { in: propertyIds } },
            });
            await tx.propertyImage.deleteMany({
                where: { propertyId: { in: propertyIds } },
            });
            await tx.property.deleteMany({
                where: { id: { in: propertyIds } },
            });
        }

        // Nettoyer les interactions de l'utilisateur
        await tx.propertyInquiryMessage.deleteMany({
            where: { senderId: ownerId },
        });
        await tx.propertyInquiry.deleteMany({
            where: { OR: [{ guestId: ownerId }, { hostId: ownerId }] },
        });
        await tx.message.deleteMany({ where: { userId: ownerId } });
        await tx.review.deleteMany({ where: { userId: ownerId } });
        await tx.favorite.deleteMany({ where: { userId: ownerId } });
        await tx.booking.deleteMany({ where: { userId: ownerId } });
        await tx.user.delete({ where: { id: ownerId } });
    });

    revalidatePath('/admin/proprietaires');
    revalidatePath('/admin/logements');
    revalidatePath('/admin/utilisateurs');

    return {
        ok: true,
        toast: {
            type: 'success',
            message: `Le profil du propriétaire « ${owner.name} » a été supprimé.`,
        },
    };
}

export async function updateOwnerHostTypeAction(input: {
    ownerId: number;
    hostType: string;
}): Promise<ActionResult> {
    const admin = await requireAdminActor();
    if (!admin) {
        return { ok: false, error: 'Accès administrateur requis.' };
    }

    await prisma.user.update({
        where: { id: input.ownerId },
        data: { hostType: input.hostType.trim() || 'Hôte Standard' },
    });

    revalidatePath('/admin/proprietaires');
    return {
        ok: true,
        toast: { type: 'success', message: 'Type d’hôte mis à jour.' },
    };
}

