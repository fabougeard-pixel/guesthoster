import type { Metadata } from 'next';
import { requireAuthenticatedUser } from '@/lib/auth/session';
import {
    PROPERTY_CARD_SELECT,
    serializePropertyCard,
} from '@/lib/domain/properties';
import { prisma } from '@/lib/prisma';
import { FavoritesClient } from './favorites-client';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
    title: 'Mes favoris',
};

export default async function FavoritesPage() {
    const user = await requireAuthenticatedUser();

    const rows = await prisma.favorite.findMany({
        where: {
            userId: user.id,
            property: {
                status: 'published',
                owner: { is: { suspendedAt: null } },
            },
        },
        select: {
            property: {
                select: PROPERTY_CARD_SELECT,
            },
        },
        orderBy: { createdAt: 'desc' },
    });

    const properties = rows.map((row) => serializePropertyCard(row.property));

    return <FavoritesClient properties={properties} />;
}

