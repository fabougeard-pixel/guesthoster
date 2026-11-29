import type { User as PrismaUser } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import {
    DEFAULT_PLATFORM_MAINTENANCE_SETTINGS,
    MAINTENANCE_SETTINGS_KEY,
    type PlatformMaintenanceSettings,
} from '@/lib/domain/platform-settings';
import { updatePlatformMaintenanceSettingsAction } from '@/lib/actions/admin-settings';

// Mock resolveAdminAccess and prisma
vi.mock('@/lib/auth/session', () => ({
    resolveAdminAccess: vi.fn(),
}));

vi.mock('@/lib/prisma', () => ({
    prisma: {
        platformSetting: {
            upsert: vi.fn().mockResolvedValue({}),
            findUnique: vi.fn().mockResolvedValue(null),
        },
    },
}));

vi.mock('next/cache', () => ({
    revalidatePath: vi.fn(),
    revalidateTag: vi.fn(),
    updateTag: vi.fn(),
    unstable_cache: <T extends (...args: unknown[]) => unknown>(fn: T) => fn,
}));

import { resolveAdminAccess } from '@/lib/auth/session';

const mockAdminUser = {
    id: 1,
    name: 'Admin',
    email: 'admin@guesthoster.com',
    role: 'admin',
    accountType: 'individual',
    emailVerifiedAt: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
} as unknown as PrismaUser;

describe('Platform Maintenance Settings & Domain', () => {
    it('provides sensible default maintenance settings with maintenance disabled', () => {
        expect(DEFAULT_PLATFORM_MAINTENANCE_SETTINGS.enabled).toBe(false);
        expect(DEFAULT_PLATFORM_MAINTENANCE_SETTINGS.allowAdminBypass).toBe(true);
        expect(DEFAULT_PLATFORM_MAINTENANCE_SETTINGS.headline).toContain('Maintenance');
        expect(DEFAULT_PLATFORM_MAINTENANCE_SETTINGS.message.length).toBeGreaterThan(20);
        expect(MAINTENANCE_SETTINGS_KEY).toBe('platform_maintenance_settings');
    });

    it('denies update when user does not have admin access', async () => {
        vi.mocked(resolveAdminAccess).mockResolvedValueOnce('forbidden');

        const res = await updatePlatformMaintenanceSettingsAction({
            ...DEFAULT_PLATFORM_MAINTENANCE_SETTINGS,
            enabled: true,
        });

        expect(res.ok).toBe(false);
        if (!res.ok) {
            expect(res.error).toBe('Accès réservé aux administrateurs.');
        }
    });

    it('rejects invalid maintenance headline and message lengths', async () => {
        vi.mocked(resolveAdminAccess).mockResolvedValueOnce(mockAdminUser);

        const res = await updatePlatformMaintenanceSettingsAction({
            ...DEFAULT_PLATFORM_MAINTENANCE_SETTINGS,
            headline: 'Hi', // too short
        });

        expect(res.ok).toBe(false);
        if (!res.ok) {
            expect(res.error).toContain('3 caractères');
        }
    });

    it('rejects invalid contact email', async () => {
        vi.mocked(resolveAdminAccess).mockResolvedValueOnce(mockAdminUser);

        const res = await updatePlatformMaintenanceSettingsAction({
            ...DEFAULT_PLATFORM_MAINTENANCE_SETTINGS,
            contactEmail: 'not-an-email',
        });

        expect(res.ok).toBe(false);
        if (!res.ok) {
            expect(res.error).toContain('email');
        }
    });

    it('accepts valid maintenance configuration and activates maintenance mode', async () => {
        vi.mocked(resolveAdminAccess).mockResolvedValueOnce(mockAdminUser);

        const validConfig: PlatformMaintenanceSettings = {
            enabled: true,
            headline: 'Mise à jour majeure du système',
            message: 'Nous déployons de nouvelles fonctionnalités de réservation. Retour prévu à 14h00.',
            estimatedEndTime: '2026-11-29T14:00:00.000Z',
            contactEmail: 'support@guesthoster.com',
            allowAdminBypass: true,
            secretBypassKey: 'preview-key-123',
        };

        const res = await updatePlatformMaintenanceSettingsAction(validConfig);

        expect(res.ok).toBe(true);
        if (res.ok) {
            expect(res.data?.enabled).toBe(true);
            expect(res.data?.headline).toBe('Mise à jour majeure du système');
            expect(res.toast?.type).toBe('success');
            expect(res.toast?.message).toContain('activé');
        }
    });

    it('correctly determines whether a request should be bypassed or intercepted', () => {
        function shouldInterceptRequest({
            maintenance,
            userRole,
            pathname,
            bypassCookie,
        }: {
            maintenance: PlatformMaintenanceSettings;
            userRole: string | null;
            pathname: string;
            bypassCookie?: string;
        }): boolean {
            if (!maintenance.enabled) return false;

            const isAdmin = userRole === 'admin';
            const isAdminRoute = pathname.startsWith('/admin');
            const hasBypassKey =
                Boolean(maintenance.secretBypassKey) &&
                bypassCookie === maintenance.secretBypassKey;

            return !isAdmin && !isAdminRoute && !hasBypassKey;
        }

        const activeMaintenance: PlatformMaintenanceSettings = {
            enabled: true,
            headline: 'Maintenance',
            message: 'Intervention technique en cours sur le serveur.',
            estimatedEndTime: null,
            contactEmail: 'contact@guesthoster.com',
            allowAdminBypass: true,
            secretBypassKey: 'secret789',
        };

        // 1. Public visitor on homepage -> blocked
        expect(
            shouldInterceptRequest({
                maintenance: activeMaintenance,
                userRole: null,
                pathname: '/',
            }),
        ).toBe(true);

        // 2. Public visitor on listing page -> blocked
        expect(
            shouldInterceptRequest({
                maintenance: activeMaintenance,
                userRole: 'traveler',
                pathname: '/logements/villa-soleil',
            }),
        ).toBe(true);

        // 3. Admin user browsing public site -> allowed
        expect(
            shouldInterceptRequest({
                maintenance: activeMaintenance,
                userRole: 'admin',
                pathname: '/logements/villa-soleil',
            }),
        ).toBe(false);

        // 4. Any user accessing admin panel -> allowed
        expect(
            shouldInterceptRequest({
                maintenance: activeMaintenance,
                userRole: null,
                pathname: '/admin/maintenance',
            }),
        ).toBe(false);

        // 5. Visitor with valid secret bypass key -> allowed
        expect(
            shouldInterceptRequest({
                maintenance: activeMaintenance,
                userRole: null,
                pathname: '/logements',
                bypassCookie: 'secret789',
            }),
        ).toBe(false);

        // 6. Visitor with wrong bypass key -> blocked
        expect(
            shouldInterceptRequest({
                maintenance: activeMaintenance,
                userRole: null,
                pathname: '/logements',
                bypassCookie: 'wrong-key',
            }),
        ).toBe(true);

        // 7. When maintenance is disabled -> everyone allowed
        expect(
            shouldInterceptRequest({
                maintenance: { ...activeMaintenance, enabled: false },
                userRole: null,
                pathname: '/',
            }),
        ).toBe(false);
    });
});
