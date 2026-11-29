import { unstable_cache, updateTag, revalidateTag } from 'next/cache';
import { prisma } from '@/lib/prisma';
import {
    getPlatformMaintenanceSettings,
    getPlatformPaymentSettings,
    getPlatformRentalSettings,
    getPlatformSeoSettings,
} from '@/lib/domain/platform-settings';
import {
    PROPERTY_CARD_SELECT,
    serializePropertyCard,
} from '@/lib/domain/properties';
import type { PropertyCard } from '@/types';

export const CACHE_TAGS = {
    seoSettings: 'platform-seo-settings',
    rentalSettings: 'platform-rental-settings',
    paymentSettings: 'platform-payment-settings',
    maintenanceSettings: 'platform-maintenance-settings',
    destinations: 'platform-destinations',
    catalogFilters: 'platform-catalog-filters',
    homepageData: 'platform-homepage-data',
} as const;

export function invalidateCacheTag(tag: string): void {
    try {
        updateTag(tag);
    } catch {
        try {
            revalidateTag(tag, { expire: 0 });
        } catch {
            // Fallback gracefully
        }
    }
}

export const getCachedPlatformSeoSettings = unstable_cache(
    async () => {
        return getPlatformSeoSettings();
    },
    ['platform-seo-settings'],
    {
        revalidate: 3600,
        tags: [CACHE_TAGS.seoSettings],
    },
);

export const getCachedPlatformRentalSettings = unstable_cache(
    async () => {
        return getPlatformRentalSettings();
    },
    ['platform-rental-settings'],
    {
        revalidate: 3600,
        tags: [CACHE_TAGS.rentalSettings],
    },
);

export const getCachedPlatformPaymentSettings = unstable_cache(
    async () => {
        return getPlatformPaymentSettings();
    },
    ['platform-payment-settings'],
    {
        revalidate: 3600,
        tags: [CACHE_TAGS.paymentSettings],
    },
);

export const getCachedPlatformMaintenanceSettings = unstable_cache(
    async () => {
        return getPlatformMaintenanceSettings();
    },
    ['platform-maintenance-settings'],
    {
        revalidate: 3600,
        tags: [CACHE_TAGS.maintenanceSettings],
    },
);

export const getCachedActiveDestinations = unstable_cache(
    async (): Promise<string[]> => {
        const cities = await prisma.city.findMany({
            where: { isActive: true },
            select: { name: true },
            orderBy: [{ isPopular: 'desc' }, { sortOrder: 'asc' }],
            take: 20,
        });
        return cities.map((c) => c.name);
    },
    ['platform-active-destinations'],
    {
        revalidate: 3600,
        tags: [CACHE_TAGS.destinations],
    },
);

export interface CatalogFilterOptions {
    types: { value: string; label: string }[];
    amenities: { slug: string; name: string }[];
    destinations: string[];
}

export const getCachedCatalogFilterOptions = unstable_cache(
    async (): Promise<CatalogFilterOptions> => {
        const [types, amenities, cities] = await Promise.all([
            prisma.propertyType.findMany({
                where: { isActive: true },
                orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
                select: { slug: true, name: true },
            }),
            prisma.amenity.findMany({
                orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
                select: { slug: true, name: true },
            }),
            prisma.city.findMany({
                where: { isActive: true },
                orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
                select: { name: true },
            }),
        ]);

        return {
            types: types.map((t) => ({ value: t.slug, label: t.name })),
            amenities,
            destinations: cities.map((c) => c.name),
        };
    },
    ['platform-catalog-filters'],
    {
        revalidate: 3600,
        tags: [CACHE_TAGS.catalogFilters],
    },
);

export interface FeaturedCity {
    name: string;
    country: string;
    isPopular: boolean;
    sortOrder: number;
    listings: number;
}

export interface HomepageData {
    destinations: string[];
    featuredCities: FeaturedCity[];
    shortTermProperties: PropertyCard[];
    longTermProperties: PropertyCard[];
    chalets: PropertyCard[];
    latestProperties: PropertyCard[];
}

const publishedWhere = {
    status: 'published',
    owner: { is: { suspendedAt: null } },
} as const;

export const getCachedHomepageData = unstable_cache(
    async (): Promise<HomepageData> => {
        const [activeCities, shortTermRows, longTermRows, chaletRows, latestRows] =
            await Promise.all([
                prisma.city.findMany({
                    where: { isActive: true },
                    orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
                    select: {
                        name: true,
                        isPopular: true,
                        sortOrder: true,
                        country: { select: { name: true } },
                        _count: {
                            select: {
                                properties: { where: publishedWhere },
                            },
                        },
                    },
                }),
                prisma.property.findMany({
                    where: {
                        ...publishedWhere,
                        rentalDuration: 'short_term',
                    },
                    select: PROPERTY_CARD_SELECT,
                    orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
                    take: 4,
                }),
                prisma.property.findMany({
                    where: {
                        ...publishedWhere,
                        rentalDuration: 'long_term',
                    },
                    select: PROPERTY_CARD_SELECT,
                    orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
                    take: 4,
                }),
                prisma.property.findMany({
                    where: {
                        ...publishedWhere,
                        propertyType: { is: { slug: 'chalet' } },
                    },
                    select: PROPERTY_CARD_SELECT,
                    orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
                    take: 4,
                }),
                prisma.property.findMany({
                    where: publishedWhere,
                    select: PROPERTY_CARD_SELECT,
                    orderBy: [{ publishedAt: 'desc' }, { id: 'desc' }],
                    take: 8,
                }),
            ]);

        const destinations = activeCities.map((c) => c.name);
        const featuredCities: FeaturedCity[] = activeCities
            .map((city) => ({
                name: city.name,
                country: city.country.name,
                isPopular: city.isPopular,
                sortOrder: city.sortOrder,
                listings: city._count.properties,
            }))
            .sort(
                (a, b) =>
                    b.listings - a.listings ||
                    Number(b.isPopular) - Number(a.isPopular) ||
                    a.sortOrder - b.sortOrder ||
                    a.name.localeCompare(b.name),
            )
            .slice(0, 8);

        return {
            destinations,
            featuredCities,
            shortTermProperties: shortTermRows.map(serializePropertyCard),
            longTermProperties: longTermRows.map(serializePropertyCard),
            chalets: chaletRows.map(serializePropertyCard),
            latestProperties: latestRows.map(serializePropertyCard),
        };
    },
    ['platform-homepage-data'],
    {
        revalidate: 1800,
        tags: [CACHE_TAGS.homepageData],
    },
);
