import type { Metadata } from 'next';
import Link from 'next/link';
import { buttonClasses } from '@/components/button';
import { Card } from '@/components/card';
import { getEffectiveHostContext } from '@/lib/auth/managed-host';
import {
    PROPERTY_STATUS_LABELS,
    type PropertyStatus,
    type RentalDuration,
} from '@/lib/domain/enums';
import { resolveThumbnailUrl } from '@/lib/domain/properties';
import { parseDate, todayIso } from '@/lib/format';
import { prisma } from '@/lib/prisma';
import { HostPropertiesClient } from './host-properties-client';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
    title: 'Mes logements',
};

export default async function HostDashboardPage() {
    const hostContext = await getEffectiveHostContext();
    const activeHost = hostContext.activeHost;
    const targetUserId = activeHost ? activeHost.id : hostContext.user.id;
    const todayDate = parseDate(todayIso());

    const rows = await prisma.property.findMany({
        where: { userId: targetUserId },
        select: {
            id: true,
            slug: true,
            title: true,
            rentalDuration: true,
            status: true,
            pricePerNight: true,
            monthlyRent: true,
            city: { select: { name: true } },
            images: {
                where: { processedAt: { not: null } },
                orderBy: { position: 'asc' },
                take: 1,
                select: {
                    thumbnailPath: true,
                    path: true,
                    cloudinaryPublicId: true,
                },
            },
            bookings: {
                where: {
                    status: 'confirmed',
                    checkOut: { gt: todayDate },
                },
                select: { id: true },
            },
        },
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
    });

    const properties = rows.map((row) => {
        const status = row.status as PropertyStatus;
        const cover = row.images[0];
        return {
            id: row.id,
            slug: row.slug,
            title: row.title,
            rental_duration: row.rentalDuration as RentalDuration,
            city: row.city?.name ?? null,
            status,
            status_label: PROPERTY_STATUS_LABELS[status] ?? status,
            price_per_night: row.pricePerNight,
            monthly_rent: row.monthlyRent,
            cover_url: cover
                ? resolveThumbnailUrl(
                    cover.thumbnailPath,
                    cover.path,
                    cover.cloudinaryPublicId,
                )
                : null,
            upcoming_bookings: row.bookings.length,
        };
    });

    const hasLongTerm = properties.some((p) => p.rental_duration === 'long_term');
    const hasShortTerm = properties.some((p) => p.rental_duration === 'short_term');

    const [upcomingVisitsCount] = await Promise.all([
        hasLongTerm
            ? prisma.propertyVisit.count({
                  where: {
                      property: { userId: targetUserId },
                      status: { in: ['confirmed', 'pending'] },
                      visitDate: { gte: todayDate },
                  },
              })
            : 0,
    ]);

    const stats = {
        published: properties.filter((p) => p.status === 'published').length,
        pending: properties.filter((p) => p.status === 'pending').length,
        drafts: properties.filter(
            (p) => p.status === 'draft' || p.status === 'rejected',
        ).length,
        upcoming_bookings: properties.reduce(
            (sum, p) => sum + p.upcoming_bookings,
            0,
        ),
    };

    const tiles: { label: string; value: number; href?: string }[] = [
        { label: 'En ligne', value: stats.published },
        { label: 'En validation', value: stats.pending },
        { label: 'Brouillons à compléter', value: stats.drafts },
    ];

    if (hasShortTerm || !hasLongTerm) {
        tiles.push({
            label: 'Séjours à venir',
            value: stats.upcoming_bookings,
            href: '/hote/reservations?filtre=a-venir',
        });
    }

    if (hasLongTerm) {
        tiles.push({
            label: 'Visites programmées',
            value: upcomingVisitsCount,
            href: '/hote/visites?status=upcoming',
        });
    }

    const pageHeading =
        hostContext.isAdmin && activeHost
            ? `Logements gérés pour ${activeHost.name}`
            : 'Mes logements';

    return (
        <>
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-semibold">{pageHeading}</h1>
                    {hostContext.isAdmin && activeHost && (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                            Attribués au profil {activeHost.host_type} ({activeHost.email})
                        </p>
                    )}
                </div>
                <Link href="/hote/logements/nouveau" className={buttonClasses()}>
                    Ajouter un logement
                </Link>
            </div>

            <dl className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4 xl:grid-cols-5">
                {tiles.map((tile) => {
                    const content = (
                        <Card
                            key={tile.label}
                            className={`p-5 transition ${tile.href ? 'hover:border-primary-500 hover:shadow-xs cursor-pointer' : ''}`}
                        >
                            <dt className="text-sm text-zinc-500 dark:text-zinc-400">
                                {tile.label}
                            </dt>
                            <dd className="mt-1 text-3xl font-semibold text-zinc-900 dark:text-zinc-100">
                                {tile.value}
                            </dd>
                        </Card>
                    );

                    return tile.href ? (
                        <Link key={tile.label} href={tile.href} className="block">
                            {content}
                        </Link>
                    ) : (
                        content
                    );
                })}
            </dl>

            {properties.length === 0 ? (
                <Card className="mt-8 px-6 py-16 text-center">
                    <p className="font-medium">
                        {hostContext.isAdmin && activeHost
                            ? `${activeHost.name} n’a pas encore de logement enregistré.`
                            : 'Vous n’avez pas encore de logement.'}
                    </p>
                    <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                        {hostContext.isAdmin && activeHost
                            ? `Cliquez ci-dessous pour ajouter un bien directement attribué à ${activeHost.name}.`
                            : 'Décrivez votre logement en quelques étapes, nous le validons puis il apparaît dans les recherches.'}
                    </p>
                    <Link
                        href="/hote/logements/nouveau"
                        className={buttonClasses({ className: 'mt-6' })}
                    >
                        Créer un premier logement
                    </Link>
                </Card>
            ) : (
                <HostPropertiesClient properties={properties} />
            )}
        </>
    );
}

