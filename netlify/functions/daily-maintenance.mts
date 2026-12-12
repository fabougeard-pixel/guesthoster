declare const Netlify: {
    env: {
        get(key: string): string | undefined;
    };
};

export default async function dailyMaintenance() {
    const siteUrl = (Netlify.env.get('URL') || Netlify.env.get('APP_URL') || '').replace(/\/+$/, '');
    const cronSecret = Netlify.env.get('CRON_SECRET')?.trim();

    if (!siteUrl || !cronSecret) {
        console.warn('[daily-maintenance] Missing URL or CRON_SECRET environment variable.');
        return;
    }

    const response = await fetch(`${siteUrl}/internal/cron`, {
        method: 'GET',
        headers: {
            Authorization: `Bearer ${cronSecret}`,
        },
    });

    if (!response.ok) {
        const body = await response.text().catch(() => '');
        throw new Error(`Maintenance cron failed (${response.status}): ${body}`);
    }

    const summary = await response.json().catch(() => ({}));
    console.log('[daily-maintenance] Completed:', JSON.stringify(summary));
}

export const config = {
    schedule: '0 3 * * *', // 03:00 UTC daily (matches vercel.json)
};
