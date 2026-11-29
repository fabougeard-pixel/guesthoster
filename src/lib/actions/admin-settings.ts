'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import type { ActionResult } from '@/lib/actions/types';
import { resolveAdminAccess } from '@/lib/auth/session';
import { CACHE_TAGS, invalidateCacheTag } from '@/lib/cache';
import {
    MAINTENANCE_SETTINGS_KEY,
    PAYMENT_SETTINGS_KEY,
    SEO_SETTINGS_KEY,
    type PlatformMaintenanceSettings,
    type PlatformPaymentSettings,
    type PlatformRentalSettings,
    type PlatformSeoSettings,
} from '@/lib/domain/platform-settings';
import { prisma } from '@/lib/prisma';

const settingsSchema = z.object({
    longTermVisitFeeMode: z.enum(['individual', 'global']),
    longTermGlobalVisitFee: z.number().int().min(0).max(1000),
    longTermWidgetButtonLabel: z.string().trim().min(2).max(60),
    longTermDefaultMinLeaseMonths: z.number().int().min(1).max(120),
    longTermShowDepositOnWidget: z.boolean(),
    longTermShowChargesOnWidget: z.boolean(),
    shortTermServiceFeeRate: z.number().min(0).max(50),
    shortTermDefaultCancellationDays: z.number().int().min(0).max(90),
});

export async function updatePlatformRentalSettingsAction(
    input: PlatformRentalSettings,
): Promise<ActionResult<PlatformRentalSettings>> {
    const access = await resolveAdminAccess('/admin/parametres');
    if (access === 'setup' || access === 'forbidden') {
        return { ok: false, error: 'Accès réservé aux administrateurs.' };
    }

    const parsed = settingsSchema.safeParse(input);
    if (!parsed.success) {
        return {
            ok: false,
            error:
                parsed.error.issues[0]?.message ??
                'Les paramètres fournis sont invalides.',
        };
    }

    const value = JSON.stringify(parsed.data);

    await prisma.platformSetting.upsert({
        where: { key: 'platform_rental_settings' },
        create: {
            key: 'platform_rental_settings',
            value,
            description: 'Configuration globale des locations saisonnières et standards',
        },
        update: {
            value,
        },
    });

    invalidateCacheTag(CACHE_TAGS.rentalSettings);
    revalidatePath('/admin');
    revalidatePath('/admin/parametres');
    revalidatePath('/logements');
    revalidatePath('/');

    return {
        ok: true,
        data: parsed.data,
        toast: {
            type: 'success',
            message: 'Paramètres de configuration enregistrés avec succès.',
        },
    };
}

const paymentSettingsSchema = z
    .object({
        enableCard: z.boolean(),
        enablePaypal: z.boolean(),
        enableBankTransfer: z.boolean(),
        bankAccountHolder: z.string().trim().max(120),
        bankName: z.string().trim().max(120),
        bankIban: z.string().trim().max(40),
        bankBic: z.string().trim().max(20),
        bankInstructions: z.string().trim().max(500),
    })
    .refine((v) => v.enableCard || v.enablePaypal || v.enableBankTransfer, {
        message: 'Activez au moins un moyen de paiement.',
    })
    .refine((v) => !v.enableBankTransfer || (v.bankIban && v.bankAccountHolder), {
        message: 'Renseignez le titulaire et l’IBAN pour activer le virement.',
    });

export async function updatePlatformPaymentSettingsAction(
    input: PlatformPaymentSettings,
): Promise<ActionResult<PlatformPaymentSettings>> {
    const access = await resolveAdminAccess('/admin/paiements');
    if (access === 'setup' || access === 'forbidden') {
        return { ok: false, error: 'Accès réservé aux administrateurs.' };
    }

    const parsed = paymentSettingsSchema.safeParse(input);
    if (!parsed.success) {
        return {
            ok: false,
            error: parsed.error.issues[0]?.message ?? 'Paramètres invalides.',
        };
    }

    const value = JSON.stringify(parsed.data);
    await prisma.platformSetting.upsert({
        where: { key: PAYMENT_SETTINGS_KEY },
        create: {
            key: PAYMENT_SETTINGS_KEY,
            value,
            description: 'Moyens de paiement activés et coordonnées bancaires',
        },
        update: { value },
    });

    invalidateCacheTag(CACHE_TAGS.paymentSettings);
    revalidatePath('/admin/paiements');
    revalidatePath('/logements', 'layout');
    revalidatePath('/reservations', 'layout');

    return {
        ok: true,
        data: parsed.data,
        toast: { type: 'success', message: 'Moyens de paiement enregistrés.' },
    };
}

const seoSettingsSchema = z.object({
    metaTitle: z.string().trim().max(160),
    metaDescription: z.string().trim().max(320),
    metaKeywords: z.string().trim().max(300),
    canonicalBaseUrl: z.string().trim().max(200),
    ogImage: z.string().trim().max(500),
    twitterCard: z.enum(['summary', 'summary_large_image']),
    twitterHandle: z.string().trim().max(60),
    googleSiteVerification: z.string().trim().max(120),
    googleAnalyticsId: z.string().trim().max(50),
    robotsIndexing: z.enum(['index_follow', 'noindex_nofollow']),
    organizationName: z.string().trim().max(120),
    businessType: z.enum([
        'LodgingBusiness',
        'RealEstateAgent',
        'LocalBusiness',
        'Organization',
    ]),
    storeCountry: z.string().trim().max(10),
    storeCity: z.string().trim().max(100),
    storePostalCode: z.string().trim().max(20),
    storeStreetAddress: z.string().trim().max(200),
    storePhone: z.string().trim().max(50),
    storeEmail: z.string().trim().max(120),
    storePriceRange: z.string().trim().max(30),
    rssBeforeContent: z.string().trim().max(500),
    rssAfterContent: z.string().trim().max(500),
});

export async function updatePlatformSeoSettingsAction(
    input: PlatformSeoSettings,
): Promise<ActionResult<PlatformSeoSettings>> {
    const access = await resolveAdminAccess('/admin/seo');
    if (access === 'setup' || access === 'forbidden') {
        return { ok: false, error: 'Accès réservé aux administrateurs.' };
    }

    const parsed = seoSettingsSchema.safeParse(input);
    if (!parsed.success) {
        return {
            ok: false,
            error: parsed.error.issues[0]?.message ?? 'Paramètres SEO invalides.',
        };
    }

    const value = JSON.stringify(parsed.data);
    await prisma.platformSetting.upsert({
        where: { key: SEO_SETTINGS_KEY },
        create: {
            key: SEO_SETTINGS_KEY,
            value,
            description: 'Configuration SEO, OpenGraph, JSON-LD et moteurs de recherche',
        },
        update: { value },
    });

    invalidateCacheTag(CACHE_TAGS.seoSettings);
    revalidatePath('/admin/seo');
    revalidatePath('/', 'layout');
    revalidatePath('/logements', 'layout');

    return {
        ok: true,
        data: parsed.data,
        toast: {
            type: 'success',
            message: 'Paramètres SEO et métadonnées enregistrés avec succès.',
        },
    };
}

const maintenanceSettingsSchema = z.object({
    enabled: z.boolean(),
    headline: z
        .string()
        .trim()
        .min(3, 'Le titre doit comporter au moins 3 caractères.')
        .max(120, 'Le titre ne peut pas dépasser 120 caractères.'),
    message: z
        .string()
        .trim()
        .min(10, 'Le message explicatif doit comporter au moins 10 caractères.')
        .max(1000, 'Le message ne peut pas dépasser 1000 caractères.'),
    estimatedEndTime: z.string().nullable().optional(),
    contactEmail: z
        .string()
        .trim()
        .email('Adresse email de contact invalide.')
        .nullable()
        .optional()
        .or(z.literal('')),
    allowAdminBypass: z.boolean(),
    secretBypassKey: z.string().trim().max(60).nullable().optional(),
});

export async function updatePlatformMaintenanceSettingsAction(
    input: PlatformMaintenanceSettings,
): Promise<ActionResult<PlatformMaintenanceSettings>> {
    const access = await resolveAdminAccess('/admin/maintenance');
    if (access === 'setup' || access === 'forbidden') {
        return { ok: false, error: 'Accès réservé aux administrateurs.' };
    }

    const parsed = maintenanceSettingsSchema.safeParse(input);
    if (!parsed.success) {
        return {
            ok: false,
            error:
                parsed.error.issues[0]?.message ??
                'Paramètres de maintenance invalides.',
        };
    }

    const sanitizedData: PlatformMaintenanceSettings = {
        enabled: parsed.data.enabled,
        headline: parsed.data.headline,
        message: parsed.data.message,
        estimatedEndTime: parsed.data.estimatedEndTime || null,
        contactEmail: parsed.data.contactEmail || null,
        allowAdminBypass: parsed.data.allowAdminBypass,
        secretBypassKey: parsed.data.secretBypassKey || null,
    };

    const value = JSON.stringify(sanitizedData);
    await prisma.platformSetting.upsert({
        where: { key: MAINTENANCE_SETTINGS_KEY },
        create: {
            key: MAINTENANCE_SETTINGS_KEY,
            value,
            description: 'Configuration du mode maintenance de la plateforme',
        },
        update: { value },
    });

    invalidateCacheTag(CACHE_TAGS.maintenanceSettings);
    revalidatePath('/admin/maintenance');
    revalidatePath('/', 'layout');
    revalidatePath('/maintenance');

    return {
        ok: true,
        data: sanitizedData,
        toast: {
            type: 'success',
            message: sanitizedData.enabled
                ? 'Mode maintenance activé. La plateforme est désormais fermée aux visiteurs publics.'
                : 'Mode maintenance désactivé. La plateforme est de nouveau accessible au public.',
        },
    };
}


