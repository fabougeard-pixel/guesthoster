import type { ReactNode } from 'react';
import { cookies, headers } from 'next/headers';
import Link from 'next/link';
import { PublicLayout } from '@/components/layouts/public-layout';
import { MaintenanceView } from '@/components/maintenance-view';
import { getCurrentUser } from '@/lib/auth/session';
import {
    getCachedActiveDestinations,
    getCachedPlatformMaintenanceSettings,
} from '@/lib/cache';

export default async function MainGroupLayout({
    children,
}: {
    children: ReactNode;
}) {
    let user = null;
    try {
        user = await getCurrentUser();
    } catch {
        // Fallback shell
    }

    let maintenance = null;
    try {
        maintenance = await getCachedPlatformMaintenanceSettings();
    } catch {
        // Fallback default
    }

    let destinations: string[] | undefined;
    try {
        destinations = await getCachedActiveDestinations();
    } catch {
        // Fallback default
    }

    // Interception Mode Maintenance
    if (maintenance?.enabled) {
        const headerList = await headers();
        const pathname = headerList.get('x-pathname') || '';
        const cookieStore = await cookies();
        const bypassCookie = cookieStore.get('gh_maintenance_bypass')?.value;

        const isAdmin = user?.role === 'admin';
        const isAdminRoute = pathname.startsWith('/admin');
        const hasBypassKey =
            Boolean(maintenance.secretBypassKey) &&
            bypassCookie === maintenance.secretBypassKey;

        // Si non administrateur et sans clé de contournement et hors de /admin, afficher la page de maintenance
        if (!isAdmin && !isAdminRoute && !hasBypassKey) {
            return <MaintenanceView settings={maintenance} />;
        }

        // Si administrateur naviguant sur le site public, afficher un bandeau d'alerte discret
        if (isAdmin && !isAdminRoute) {
            return (
                <div className="flex min-h-screen flex-col">
                    <aside
                        role="status"
                        aria-label="Avertissement mode maintenance"
                        className="sticky top-0 z-50 flex items-center justify-between gap-3 border-b border-amber-600 bg-amber-500 px-4 py-2.5 text-xs font-semibold text-amber-950 shadow-md sm:px-6"
                    >
                        <div className="flex items-center gap-2">
                            <span className="relative flex size-2.5">
                                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-900 opacity-75" />
                                <span className="relative inline-flex size-2.5 rounded-full bg-amber-900" />
                            </span>
                            <span>
                                <strong>MODE MAINTENANCE ACTIF :</strong> La plateforme est masquée pour les visiteurs publics. Vous naviguez en tant qu&apos;administrateur.
                            </span>
                        </div>
                        <Link
                            href="/admin/maintenance"
                            className="shrink-0 rounded-lg bg-amber-950 px-3 py-1 text-xs font-bold text-amber-100 transition-colors hover:bg-black"
                        >
                            Gérer la maintenance →
                        </Link>
                    </aside>
                    <PublicLayout user={user} destinations={destinations}>
                        {children}
                    </PublicLayout>
                </div>
            );
        }
    }

    return (
        <PublicLayout user={user} destinations={destinations}>
            {children}
        </PublicLayout>
    );
}
