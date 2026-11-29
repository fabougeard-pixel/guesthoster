'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { BookingStatusBadge } from '@/components/booking-status-badge';
import { BookingTransferActions } from '@/components/booking-transfer-actions';
import { Button, buttonClasses } from '@/components/button';
import { Card } from '@/components/card';
import { Label, Textarea } from '@/components/form';
import { Modal } from '@/components/modal';
import { useActionFeedback } from '@/components/use-action-feedback';
import { cancelBookingAction } from '@/lib/actions/bookings';
import { formatDate, formatDateTime, formatPrice, plural } from '@/lib/format';
import type { AdminBookingDetail } from '@/types';

export function AdminBookingDetailClient({
    booking,
}: {
    booking: AdminBookingDetail;
}) {
    const router = useRouter();
    const { applyResult, pushToast } = useActionFeedback();
    const [cancelModalOpen, setCancelModalOpen] = useState(false);
    const [cancelReason, setCancelReason] = useState('');
    const [isCancelling, setIsCancelling] = useState(false);

    async function handleCancelSubmit(e: React.FormEvent) {
        e.preventDefault();
        setIsCancelling(true);

        try {
            const res = await cancelBookingAction({
                reference: booking.reference,
                reason: cancelReason.trim() || 'Annulation administrative',
            });
            applyResult(res, {
                onSuccess: () => {
                    setCancelModalOpen(false);
                    setCancelReason('');
                    router.refresh();
                },
            });
        } catch {
            pushToast({
                type: 'error',
                message: 'Impossible d’annuler la réservation.',
            });
        } finally {
            setIsCancelling(false);
        }
    }

    const canBeCancelled =
        booking.status !== 'cancelled' &&
        booking.status !== 'declined' &&
        booking.status !== 'completed';

    return (
        <div className="flex flex-col gap-8 pb-16">
            {/* Navigation & Header */}
            <div>
                <Link
                    href="/admin/reservations"
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-500 transition-colors hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                >
                    <svg
                        className="size-4"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        aria-hidden="true"
                    >
                        <path d="m15 18-6-6 6-6" />
                    </svg>
                    Retour aux réservations
                </Link>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-5 dark:border-zinc-800">
                    <div className="flex flex-wrap items-center gap-3">
                        <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100 sm:text-3xl">
                            Réservation {booking.reference}
                        </h1>
                        <BookingStatusBadge
                            status={booking.status}
                            label={booking.status_label}
                        />
                        <span className="inline-flex items-center rounded-md bg-zinc-100 px-2.5 py-0.5 text-xs font-semibold text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                            {booking.mode_label}
                        </span>
                        {booking.rental_duration === 'long_term' && (
                            <span className="inline-flex items-center rounded-md bg-secondary-100 px-2 py-0.5 text-xs font-bold text-secondary-900 dark:bg-secondary-950 dark:text-secondary-300">
                                Location classique
                            </span>
                        )}
                    </div>

                    <div className="flex items-center gap-2">
                        <Link
                            href={`/reservations/${booking.reference}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={buttonClasses({
                                variant: 'outline',
                                size: 'sm',
                            })}
                        >
                            <span>Aperçu public voyageur ↗</span>
                        </Link>
                    </div>
                </div>
            </div>

            {/* Layout in 2 columns */}
            <div className="grid gap-6 lg:grid-cols-[1fr_24rem]">
                {/* Colonne gauche : Séjour, Logement, Voyageur, Hôte */}
                <div className="flex flex-col gap-6">
                    {/* Carte 1 : Détails du séjour */}
                    <Card className="flex flex-col gap-6 p-6 sm:p-7">
                        <div className="border-b border-zinc-100 pb-3 dark:border-zinc-800">
                            <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                                Dates et détails du séjour
                            </h2>
                        </div>

                        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                            <div className="flex flex-col rounded-xl bg-zinc-50 p-3 dark:bg-zinc-800/60">
                                <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                                    Arrivée (Check-in)
                                </span>
                                <span className="mt-1 font-bold text-zinc-900 dark:text-zinc-100">
                                    {formatDate(booking.check_in)}
                                </span>
                                <span className="text-xs text-zinc-500">
                                    à partir de {booking.property.check_in_time}
                                </span>
                            </div>

                            <div className="flex flex-col rounded-xl bg-zinc-50 p-3 dark:bg-zinc-800/60">
                                <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                                    Départ (Check-out)
                                </span>
                                <span className="mt-1 font-bold text-zinc-900 dark:text-zinc-100">
                                    {formatDate(booking.check_out)}
                                </span>
                                <span className="text-xs text-zinc-500">
                                    jusqu&apos;à {booking.property.check_out_time}
                                </span>
                            </div>

                            <div className="flex flex-col rounded-xl bg-zinc-50 p-3 dark:bg-zinc-800/60">
                                <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                                    Durée
                                </span>
                                <span className="mt-1 font-bold text-zinc-900 dark:text-zinc-100">
                                    {plural(booking.nights, 'nuit')}
                                </span>
                            </div>

                            <div className="flex flex-col rounded-xl bg-zinc-50 p-3 dark:bg-zinc-800/60">
                                <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                                    Voyageurs
                                </span>
                                <span className="mt-1 font-bold text-zinc-900 dark:text-zinc-100">
                                    {plural(booking.guests, 'voyageur')}
                                </span>
                            </div>
                        </div>

                        {booking.special_requests && (
                            <div className="rounded-xl border border-zinc-200 bg-zinc-50/60 p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
                                <span className="text-xs font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                    Demandes particulières du voyageur :
                                </span>
                                <p className="mt-1 text-sm text-zinc-700 dark:text-zinc-300">
                                    {booking.special_requests}
                                </p>
                            </div>
                        )}
                    </Card>

                    {/* Carte 2 : Logement associé */}
                    <Card className="flex flex-col gap-5 p-6 sm:p-7">
                        <div className="border-b border-zinc-100 pb-3 dark:border-zinc-800">
                            <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                                Logement réservé
                            </h2>
                        </div>

                        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                            {booking.property.cover_url && (
                                <div className="size-20 shrink-0 overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-700">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                        src={booking.property.cover_url}
                                        alt={booking.property.title}
                                        className="h-full w-full object-cover"
                                    />
                                </div>
                            )}
                            <div className="min-w-0 flex-1">
                                <Link
                                    href={`/logements/${booking.property.slug}`}
                                    target="_blank"
                                    className="font-bold text-zinc-900 hover:text-primary-600 hover:underline dark:text-zinc-100 dark:hover:text-primary-400 sm:text-lg"
                                >
                                    {booking.property.title}
                                </Link>
                                <p className="text-sm text-zinc-500 dark:text-zinc-400">
                                    {[booking.property.city, booking.property.country]
                                        .filter(Boolean)
                                        .join(', ')}
                                </p>
                                {booking.property.address && (
                                    <p className="mt-0.5 text-xs text-zinc-400 dark:text-zinc-500">
                                        📍 {booking.property.address}
                                    </p>
                                )}
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-2">
                            <Link
                                href={`/admin/logements/${booking.property.slug}/modifier/details`}
                                className={buttonClasses({
                                    variant: 'outline',
                                    size: 'sm',
                                })}
                            >
                                Gérer ce logement dans l’admin
                            </Link>
                            <Link
                                href={`/logements/${booking.property.slug}`}
                                target="_blank"
                                className={buttonClasses({
                                    variant: 'ghost',
                                    size: 'sm',
                                })}
                            >
                                Voir l’annonce publique ↗
                            </Link>
                        </div>
                    </Card>

                    {/* Carte 3 : Intervenants (Voyageur & Hôte) */}
                    <div className="grid gap-6 sm:grid-cols-2">
                        {/* Voyageur */}
                        <Card className="flex flex-col justify-between p-6">
                            <div>
                                <span className="text-xs font-bold uppercase tracking-wider text-primary-600 dark:text-primary-400">
                                    Voyageur / Client
                                </span>
                                <h3 className="mt-1 text-base font-bold text-zinc-900 dark:text-zinc-100">
                                    {booking.guest.name}
                                </h3>
                                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                                    Email :{' '}
                                    <a
                                        href={`mailto:${booking.guest.email}`}
                                        className="font-medium text-primary-600 hover:underline dark:text-primary-400"
                                    >
                                        {booking.guest.email}
                                    </a>
                                </p>
                            </div>
                            <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                                <Link
                                    href={`/admin/utilisateurs?search=${encodeURIComponent(booking.guest.email)}`}
                                    className="text-xs font-semibold text-zinc-600 hover:text-zinc-900 hover:underline dark:text-zinc-400 dark:hover:text-zinc-200"
                                >
                                    Fiche utilisateur admin →
                                </Link>
                            </div>
                        </Card>

                        {/* Hôte */}
                        <Card className="flex flex-col justify-between p-6">
                            <div>
                                <span className="text-xs font-bold uppercase tracking-wider text-secondary-600 dark:text-secondary-400">
                                    Hôte / Propriétaire
                                </span>
                                <h3 className="mt-1 text-base font-bold text-zinc-900 dark:text-zinc-100">
                                    {booking.host.name}
                                </h3>
                                <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                                    Email :{' '}
                                    <a
                                        href={`mailto:${booking.host.email}`}
                                        className="font-medium text-secondary-600 hover:underline dark:text-secondary-400"
                                    >
                                        {booking.host.email}
                                    </a>
                                </p>
                                {booking.host.profession && (
                                    <p className="mt-0.5 text-xs text-zinc-400">
                                        Activité : {booking.host.profession}
                                    </p>
                                )}
                            </div>
                            <div className="mt-4 pt-3 border-t border-zinc-100 dark:border-zinc-800">
                                <Link
                                    href={`/admin/proprietaires?search=${encodeURIComponent(booking.host.email)}`}
                                    className="text-xs font-semibold text-zinc-600 hover:text-zinc-900 hover:underline dark:text-zinc-400 dark:hover:text-zinc-200"
                                >
                                    Fiche propriétaire admin →
                                </Link>
                            </div>
                        </Card>
                    </div>

                    {/* Carte 4 : Historique et horodatages */}
                    <Card className="flex flex-col gap-3 p-6 text-xs text-zinc-500 dark:text-zinc-400">
                        <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                            Traçabilité & Horodatages
                        </span>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                            <div>
                                <span>Créée le :</span>{' '}
                                <strong className="text-zinc-800 dark:text-zinc-200">
                                    {booking.created_at ? formatDateTime(booking.created_at) : 'N/A'}
                                </strong>
                            </div>
                            <div>
                                <span>Paiement effectué :</span>{' '}
                                <strong className="text-zinc-800 dark:text-zinc-200">
                                    {booking.paid_at ? formatDateTime(booking.paid_at) : 'Non payé'}
                                </strong>
                            </div>
                            {booking.cancelled_at && (
                                <div>
                                    <span>Annulée le :</span>{' '}
                                    <strong className="text-red-600 dark:text-red-400">
                                        {formatDateTime(booking.cancelled_at)}
                                    </strong>
                                </div>
                            )}
                        </div>
                        {booking.cancellation_reason && (
                            <p className="mt-1 rounded-lg bg-red-50 p-2.5 text-red-700 dark:bg-red-950/40 dark:text-red-300">
                                <strong>Motif d&apos;annulation :</strong> {booking.cancellation_reason}
                            </p>
                        )}
                    </Card>
                </div>

                {/* Colonne droite : Finances, Paiement & Actions */}
                <div className="flex flex-col gap-6">
                    {/* Carte Décomposition financière */}
                    <Card className="flex flex-col gap-4 p-6 sm:p-7">
                        <div className="border-b border-zinc-100 pb-3 dark:border-zinc-800">
                            <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                                Décomposition financière
                            </h2>
                        </div>

                        <div className="flex flex-col divide-y divide-zinc-100 text-sm dark:divide-zinc-800">
                            <div className="flex justify-between py-2.5">
                                <span className="text-zinc-600 dark:text-zinc-400">
                                    {formatPrice(booking.price_per_night)} × {plural(booking.nights, 'nuit')}
                                </span>
                                <span className="font-medium text-zinc-900 dark:text-zinc-100">
                                    {formatPrice(booking.price_per_night * booking.nights)}
                                </span>
                            </div>

                            {booking.cleaning_fee > 0 && (
                                <div className="flex justify-between py-2.5">
                                    <span className="text-zinc-600 dark:text-zinc-400">
                                        Frais de ménage
                                    </span>
                                    <span className="font-medium text-zinc-900 dark:text-zinc-100">
                                        {formatPrice(booking.cleaning_fee)}
                                    </span>
                                </div>
                            )}

                            <div className="flex justify-between py-2.5">
                                <span className="text-zinc-600 dark:text-zinc-400">
                                    Commission plateforme (service)
                                </span>
                                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                                    {formatPrice(booking.service_fee)}
                                </span>
                            </div>

                            <div className="flex justify-between py-2.5">
                                <span className="text-zinc-600 dark:text-zinc-400">
                                    Net hôte estimé
                                </span>
                                <span className="font-medium text-zinc-900 dark:text-zinc-100">
                                    {formatPrice(booking.host_payout)}
                                </span>
                            </div>

                            <div className="flex items-center justify-between pt-3 text-base font-bold">
                                <span>Total client TTC</span>
                                <span className="text-lg text-primary-600 dark:text-primary-400">
                                    {formatPrice(booking.total_price)}
                                </span>
                            </div>
                        </div>

                        {booking.refunded_amount > 0 && (
                            <div className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
                                Montant remboursé : {formatPrice(booking.refunded_amount)}
                            </div>
                        )}
                    </Card>

                    {/* Carte État du paiement & Virement */}
                    <Card className="flex flex-col gap-4 p-6 sm:p-7">
                        <div className="border-b border-zinc-100 pb-3 dark:border-zinc-800">
                            <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                                Règlement & Paiement
                            </h2>
                        </div>

                        <div className="flex flex-col gap-3 text-sm">
                            <div className="flex justify-between items-center">
                                <span className="text-zinc-500">Mode :</span>
                                <span className="font-semibold capitalize text-zinc-900 dark:text-zinc-100">
                                    {booking.payment_method === 'bank_transfer'
                                        ? `Virement ${booking.transfer_type === 'instant' ? 'Instantané' : 'SEPA'}`
                                        : booking.payment_method || 'Carte bancaire'}
                                </span>
                            </div>

                            <div className="flex justify-between items-center">
                                <span className="text-zinc-500">Statut :</span>
                                <span
                                    className={`font-semibold ${
                                        booking.paid
                                            ? 'text-emerald-600 dark:text-emerald-400'
                                            : 'text-amber-600 dark:text-amber-400'
                                    }`}
                                >
                                    {booking.paid ? '✓ Payé' : '⏳ En attente de paiement'}
                                </span>
                            </div>

                            {booking.transfer_bank_reference && (
                                <div className="flex justify-between items-center text-xs">
                                    <span className="text-zinc-500">Réf. virement :</span>
                                    <span className="font-mono font-medium">
                                        {booking.transfer_bank_reference}
                                    </span>
                                </div>
                            )}

                            {booking.transfer_receipt_url && (
                                <div className="mt-2 flex flex-col gap-1.5 rounded-xl border border-blue-200 bg-blue-50/60 p-3 dark:border-blue-900/60 dark:bg-blue-950/40">
                                    <span className="text-xs font-semibold text-blue-900 dark:text-blue-200">
                                        Justificatif transmis par le client
                                    </span>
                                    <a
                                        href={booking.transfer_receipt_url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 hover:underline dark:text-blue-300"
                                    >
                                        📄 Télécharger / Consulter le reçu ↗
                                    </a>
                                </div>
                            )}

                            {/* Actions de validation de virement bancaire si applicable */}
                            {booking.status === 'awaiting_payment' &&
                                booking.payment_method === 'bank_transfer' && (
                                    <div className="mt-3 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                                        <span className="block text-xs font-semibold text-zinc-500 mb-2">
                                            Action sur le virement :
                                        </span>
                                        <BookingTransferActions
                                            booking={{
                                                reference: booking.reference,
                                                status: booking.status,
                                                payment_method: booking.payment_method,
                                                transfer_type: booking.transfer_type,
                                                transfer_receipt_url: booking.transfer_receipt_url,
                                                transfer_bank_reference: booking.transfer_bank_reference,
                                                transfer_declared_at: booking.transfer_declared_at,
                                                guest: { name: booking.guest.name },
                                            }}
                                        />
                                    </div>
                                )}
                        </div>
                    </Card>

                    {/* Carte Actions administratives */}
                    {canBeCancelled && (
                        <Card className="flex flex-col gap-3 p-6 sm:p-7 border-red-200 bg-red-50/30 dark:border-red-900/40 dark:bg-red-950/20">
                            <h3 className="text-sm font-bold text-red-900 dark:text-red-300">
                                Annulation administrative
                            </h3>
                            <p className="text-xs text-zinc-600 dark:text-zinc-400">
                                Vous pouvez annuler cette réservation si nécessaire. Le voyageur et l&apos;hôte seront automatiquement notifiés.
                            </p>
                            <Button
                                variant="danger"
                                size="sm"
                                onClick={() => setCancelModalOpen(true)}
                                className="mt-2"
                            >
                                Annuler cette réservation
                            </Button>
                        </Card>
                    )}
                </div>
            </div>

            {/* Modal d'annulation */}
            <Modal
                open={cancelModalOpen}
                onClose={() => setCancelModalOpen(false)}
                title="Confirmer l'annulation de la réservation"
            >
                <form onSubmit={handleCancelSubmit} className="flex flex-col gap-4">
                    <p className="text-sm text-zinc-600 dark:text-zinc-300">
                        Êtes-vous sûr de vouloir annuler la réservation{' '}
                        <strong>{booking.reference}</strong> pour le logement{' '}
                        <strong>{booking.property.title}</strong> ?
                    </p>

                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="cancelReason">
                            Motif de l&apos;annulation (transmis aux parties)
                        </Label>
                        <Textarea
                            id="cancelReason"
                            rows={3}
                            value={cancelReason}
                            onChange={(e) => setCancelReason(e.target.value)}
                            placeholder="Ex : Demande du client, impayé, indisponibilité..."
                            required
                        />
                    </div>

                    <div className="mt-2 flex items-center justify-end gap-3">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => setCancelModalOpen(false)}
                            disabled={isCancelling}
                        >
                            Retour
                        </Button>
                        <Button
                            type="submit"
                            variant="danger"
                            loading={isCancelling}
                        >
                            Confirmer l&apos;annulation
                        </Button>
                    </div>
                </form>
            </Modal>
        </div>
    );
}
