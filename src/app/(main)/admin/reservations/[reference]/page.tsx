import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ErrorView } from '@/components/error-view';
import { requireAdminAccess } from '@/lib/auth/session';
import {
    BOOKING_MODE_LABELS,
    BOOKING_STATUS_LABELS,
    type BookingMode,
    type BookingStatus,
} from '@/lib/domain/enums';
import { resolveThumbnailUrl } from '@/lib/domain/properties';
import { toIsoDate } from '@/lib/format';
import { prisma } from '@/lib/prisma';
import type { AdminBookingDetail } from '@/types';
import { AdminBookingDetailClient } from './admin-booking-detail-client';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
    params,
}: {
    params: Promise<{ reference: string }>;
}): Promise<Metadata> {
    const { reference } = await params;
    return {
        title: `Réservation ${reference} · Administration`,
    };
}

export default async function AdminBookingDetailPage({
    params,
}: {
    params: Promise<{ reference: string }>;
}) {
    const admin = await requireAdminAccess('/admin/reservations');
    if (!admin) {
        return <ErrorView status={403} />;
    }

    const { reference } = await params;

    const record = await prisma.booking.findUnique({
        where: { reference },
        include: {
            guest: {
                select: {
                    id: true,
                    name: true,
                    email: true,
                },
            },
            property: {
                include: {
                    city: {
                        include: { country: true },
                    },
                    owner: {
                        select: {
                            id: true,
                            name: true,
                            email: true,
                            profession: true,
                            companyName: true,
                        },
                    },
                    images: {
                        where: { processedAt: { not: null } },
                        orderBy: { position: 'asc' },
                        take: 1,
                    },
                },
            },
        },
    });

    if (!record) {
        notFound();
    }

    const status = record.status as BookingStatus;
    const coverImage = record.property.images[0];
    const coverUrl = coverImage
        ? resolveThumbnailUrl(
              coverImage.thumbnailPath,
              coverImage.path,
              coverImage.cloudinaryPublicId,
          )
        : null;

    const detail: AdminBookingDetail = {
        reference: record.reference,
        status,
        status_label: BOOKING_STATUS_LABELS[status] ?? status,
        mode_label:
            BOOKING_MODE_LABELS[record.bookingMode as BookingMode] ??
            record.bookingMode,
        rental_duration: record.rentalDuration,
        check_in: toIsoDate(record.checkIn),
        check_out: toIsoDate(record.checkOut),
        nights: record.nights,
        guests: record.guests,
        price_per_night: record.pricePerNight,
        cleaning_fee: record.cleaningFee,
        service_fee: record.serviceFee,
        total_price: record.totalPrice,
        host_payout: Math.max(0, record.totalPrice - record.serviceFee),
        monthly_rent: record.monthlyRent,
        security_deposit: record.securityDeposit,
        refunded_amount: record.refundedAmount,
        paid: record.paidAt !== null,
        paid_at: record.paidAt ? record.paidAt.toISOString() : null,
        payment_method: record.paymentMethod ?? null,
        transfer_type:
            record.transferType === 'instant' || record.transferType === 'sepa'
                ? record.transferType
                : null,
        transfer_receipt_url: record.transferReceiptUrl ?? null,
        transfer_bank_reference: record.transferBankReference ?? null,
        transfer_declared_at: record.transferDeclaredAt
            ? record.transferDeclaredAt.toISOString()
            : null,
        special_requests: record.specialRequests,
        cancellation_reason: record.cancellationReason,
        cancelled_at: record.cancelledAt
            ? record.cancelledAt.toISOString()
            : null,
        created_at: record.createdAt ? record.createdAt.toISOString() : null,
        property: {
            id: record.property.id,
            slug: record.property.slug,
            title: record.property.title,
            city: record.property.city?.name ?? null,
            country: record.property.city?.country.name ?? null,
            address: record.property.address ?? null,
            cover_url: coverUrl,
            check_in_time: record.property.checkInTime.slice(0, 5),
            check_out_time: record.property.checkOutTime.slice(0, 5),
        },
        guest: {
            id: record.guest.id,
            name: record.guest.name,
            email: record.guest.email,
        },
        host: {
            id: record.property.owner.id,
            name: record.property.owner.name,
            email: record.property.owner.email,
            profession: record.property.owner.profession,
            company_name: record.property.owner.companyName,
        },
    };

    return <AdminBookingDetailClient booking={detail} />;
}
