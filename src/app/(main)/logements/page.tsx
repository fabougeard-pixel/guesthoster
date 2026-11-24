import type { Metadata } from 'next';
import { getCachedCatalogFilterOptions } from '@/lib/cache';
import { PROPERTY_SORT_OPTIONS } from '@/lib/domain/enums';
import {
    parseSearchFilters,
    searchPublishedProperties,
} from '@/lib/domain/properties';
import { CatalogClient } from './catalog-client';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
    const sp = await searchParams;
    const filters = parseSearchFilters(sp);
    const cityLabel = filters.destination
        ? `${filters.destination.charAt(0).toUpperCase()}${filters.destination.slice(1)}`
        : null;
    const heading =
        filters.rental_duration === 'long_term'
            ? cityLabel
                ? `Locations longue durée à ${cityLabel}`
                : 'Locations longue durée'
            : cityLabel
              ? `Logements à ${cityLabel}`
              : 'Tous les logements';

    return {
        title: heading,
        description: `${heading} : comparez les prix, les équipements et les disponibilités, puis réservez en ligne sur GuestHoster.`,
    };
}

export default async function PropertiesPage({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
    const sp = await searchParams;
    const filters = parseSearchFilters(sp);
    const rawPage = Array.isArray(sp.page) ? sp.page[0] : sp.page;
    const page = rawPage && /^\d+$/.test(rawPage) ? Number.parseInt(rawPage, 10) : 1;

    const [{ properties, total }, filterOptions] = await Promise.all([
        searchPublishedProperties(filters, page, 12),
        getCachedCatalogFilterOptions(),
    ]);

    const cityLabel = filters.destination
        ? `${filters.destination.charAt(0).toUpperCase()}${filters.destination.slice(1)}`
        : null;
    const heading =
        filters.rental_duration === 'long_term'
            ? cityLabel
                ? `Locations longue durée à ${cityLabel}`
                : 'Locations longue durée'
            : cityLabel
              ? `Logements à ${cityLabel}`
              : 'Tous les logements';

    return (
        <CatalogClient
            properties={properties}
            total={total}
            filters={filters}
            heading={heading}
            options={{
                types: filterOptions.types,
                sorts: PROPERTY_SORT_OPTIONS,
                amenities: filterOptions.amenities,
                destinations: filterOptions.destinations,
            }}
        />
    );
}

