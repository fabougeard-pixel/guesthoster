import type { Metadata } from 'next';
import { MaintenanceView } from '@/components/maintenance-view';
import { getCachedPlatformMaintenanceSettings } from '@/lib/cache';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
    title: 'Plateforme en maintenance · GuestHoster',
    description:
        'Notre plateforme fait actuellement l’objet d’une mise à jour technique. Nous serons de retour très rapidement.',
    robots: {
        index: false,
        follow: false,
    },
};

export default async function PublicMaintenancePage() {
    const settings = await getCachedPlatformMaintenanceSettings();

    return <MaintenanceView settings={settings} />;
}
