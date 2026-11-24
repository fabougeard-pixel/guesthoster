import type { MetadataRoute } from 'next';
import { getCachedPlatformSeoSettings } from '@/lib/cache';
import { env } from '@/lib/env';

const PRIVATE_PATHS = [
    '/admin',
    '/hote',
    '/settings',
    '/voyages',
    '/reservations',
    '/messages',
    '/favoris',
    '/notifications',
    '/logements/*/reserver',
    '/login',
    '/register',
    '/forgot-password',
    '/reset-password',
    '/email',
];

const BAD_BOTS = [
    'SemrushBot',
    'AhrefsBot',
    'PetalBot',
    'MJ12bot',
    'DotBot',
    'Bytespider',
    'ClaudeBot',
    'GPTBot',
    'CCBot',
    'Amazonbot',
];

const CRAWLER_DISALLOW = [
    ...PRIVATE_PATHS,
    '/api/*',
    '/*?*sort=*',
    '/*?*page=*',
    '/*?*filter=*',
    '/*?*q=*',
    '/*?*destination=*',
    '/*?*rental_duration=*',
    '/*?*price_min=*',
    '/*?*price_max=*',
    '/*?*check_in=*',
    '/*?*check_out=*',
];

export default async function robots(): Promise<MetadataRoute.Robots> {
    let baseUrl = env.appUrl;
    let noIndex = false;

    try {
        const seo = await getCachedPlatformSeoSettings();
        if (seo.canonicalBaseUrl.trim()) {
            baseUrl = seo.canonicalBaseUrl.trim().replace(/\/$/, '');
        }
        if (seo.robotsIndexing === 'noindex_nofollow') {
            noIndex = true;
        }
    } catch {
        // Fallback default
    }

    if (!env.isProduction || noIndex) {
        return {
            rules: {
                userAgent: '*',
                disallow: '/',
            },
        };
    }

    return {
        rules: [
            {
                userAgent: BAD_BOTS,
                disallow: '/',
            },
            {
                userAgent: '*',
                allow: '/',
                disallow: CRAWLER_DISALLOW,
            },
        ],
        sitemap: `${baseUrl}/sitemap.xml`,
    };
}


