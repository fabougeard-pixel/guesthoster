import type { Metadata } from 'next';
import { ErrorView } from '@/components/error-view';
import { resolveAdminAccess } from '@/lib/auth/session';
import { getPlatformMaintenanceSettings } from '@/lib/domain/platform-settings';
import { AdminMaintenanceClient } from './admin-maintenance-client';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
    title: 'Mode Maintenance · Administration',
};

export default async function AdminMaintenancePage() {
    const access = await resolveAdminAccess('/admin/maintenance');
    if (access === 'setup' || access === 'forbidden') {
        return <ErrorView status={403} />;
    }

    const settings = await getPlatformMaintenanceSettings();

    return <AdminMaintenanceClient initialSettings={settings} />;
}
