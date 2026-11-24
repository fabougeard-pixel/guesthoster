import type { ReactNode } from 'react';
import { PublicLayout } from '@/components/layouts/public-layout';
import { getCurrentUser } from '@/lib/auth/session';
import { getCachedActiveDestinations } from '@/lib/cache';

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

    let destinations: string[] | undefined;
    try {
        destinations = await getCachedActiveDestinations();
    } catch {
        // Fallback default
    }

    return (
        <PublicLayout user={user} destinations={destinations}>
            {children}
        </PublicLayout>
    );
}
