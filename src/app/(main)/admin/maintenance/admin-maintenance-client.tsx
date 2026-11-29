'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Input, Label, Textarea } from '@/components/form';
import { MaintenanceView } from '@/components/maintenance-view';
import { updatePlatformMaintenanceSettingsAction } from '@/lib/actions/admin-settings';
import type { PlatformMaintenanceSettings } from '@/lib/domain/platform-settings';

export function AdminMaintenanceClient({
    initialSettings,
}: {
    initialSettings: PlatformMaintenanceSettings;
}) {
    const router = useRouter();
    const [settings, setSettings] =
        useState<PlatformMaintenanceSettings>(initialSettings);
    const [isSaving, setIsSaving] = useState(false);
    const [statusMessage, setStatusMessage] = useState<{
        type: 'success' | 'error';
        text: string;
    } | null>(null);
    const [showPreview, setShowPreview] = useState(false);

    async function handleSave(newSettings: PlatformMaintenanceSettings) {
        setIsSaving(true);
        setStatusMessage(null);

        try {
            const res =
                await updatePlatformMaintenanceSettingsAction(newSettings);
            if (!res.ok) {
                setStatusMessage({
                    type: 'error',
                    text:
                        res.error ??
                        'Une erreur est survenue lors de l’enregistrement.',
                });
            } else if (res.data) {
                setSettings(res.data);
                setStatusMessage({
                    type: 'success',
                    text: res.toast?.message ?? 'Paramètres enregistrés avec succès.',
                });
                router.refresh();
            }
        } catch (err) {
            setStatusMessage({
                type: 'error',
                text:
                    err instanceof Error
                        ? err.message
                        : 'Erreur inattendue lors de la sauvegarde.',
            });
        } finally {
            setIsSaving(false);
        }
    }

    async function handleToggleStatus() {
        const updated = {
            ...settings,
            enabled: !settings.enabled,
        };
        await handleSave(updated);
    }

    async function handleSubmit(e: React.FormEvent) {
        e.preventDefault();
        await handleSave(settings);
    }

    // Convert ISO string to datetime-local format YYYY-MM-DDTHH:mm
    const datetimeLocalValue = settings.estimatedEndTime
        ? (() => {
              try {
                  const d = new Date(settings.estimatedEndTime);
                  return new Date(d.getTime() - d.getTimezoneOffset() * 60000)
                      .toISOString()
                      .slice(0, 16);
              } catch {
                  return '';
              }
          })()
        : '';

    return (
        <form onSubmit={handleSubmit} className="flex flex-col gap-8 pb-16">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-5 dark:border-zinc-800">
                <div>
                    <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-100 sm:text-3xl">
                        Mode Maintenance
                    </h1>
                    <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                        Activez ou désactivez l&apos;accès public à la plateforme pendant vos opérations techniques.
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    <Button
                        type="button"
                        variant="outline"
                        onClick={() => setShowPreview(!showPreview)}
                    >
                        {showPreview ? 'Masquer l’aperçu' : 'Afficher l’aperçu'}
                    </Button>
                    <Button type="submit" disabled={isSaving} className="shadow-md">
                        {isSaving ? 'Enregistrement...' : 'Enregistrer les modifications'}
                    </Button>
                </div>
            </div>

            {/* Alert Status Message */}
            {statusMessage && (
                <div
                    role="alert"
                    className={`rounded-2xl border p-4 text-sm font-medium ${
                        statusMessage.type === 'success'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300'
                            : 'border-red-200 bg-red-50 text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300'
                    }`}
                >
                    {statusMessage.text}
                </div>
            )}

            {/* Live Status Banner Card */}
            <Card
                className={`flex flex-col gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-7 ${
                    settings.enabled
                        ? 'border-amber-300 bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-transparent dark:border-amber-700/80 dark:from-amber-950/40 dark:via-amber-950/20'
                        : 'border-emerald-300 bg-gradient-to-r from-emerald-500/10 via-emerald-500/5 to-transparent dark:border-emerald-700/80 dark:from-emerald-950/40 dark:via-emerald-950/20'
                }`}
            >
                <div className="flex items-start gap-4">
                    <div
                        className={`flex size-12 shrink-0 items-center justify-center rounded-2xl p-2.5 ${
                            settings.enabled
                                ? 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400'
                                : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400'
                        }`}
                    >
                        {settings.enabled ? (
                            <svg
                                className="size-6 animate-pulse"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                            >
                                <circle cx="12" cy="12" r="10" />
                                <line x1="12" y1="8" x2="12" y2="12" />
                                <line x1="12" y1="16" x2="12.01" y2="16" />
                            </svg>
                        ) : (
                            <svg
                                className="size-6"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                aria-hidden="true"
                            >
                                <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
                                <polyline points="22 4 12 14.01 9 11.01" />
                            </svg>
                        )}
                    </div>
                    <div>
                        <div className="flex items-center gap-2">
                            <span
                                className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                                    settings.enabled
                                        ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-300'
                                        : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300'
                                }`}
                            >
                                <span
                                    className={`size-2 rounded-full ${
                                        settings.enabled
                                            ? 'animate-ping bg-amber-500'
                                            : 'bg-emerald-500'
                                    }`}
                                />
                                {settings.enabled
                                    ? 'MODE MAINTENANCE ACTIF'
                                    : 'PLATEFORME EN LIGNE'}
                            </span>
                        </div>
                        <p className="mt-1.5 text-sm text-zinc-600 dark:text-zinc-300">
                            {settings.enabled
                                ? 'La plateforme est actuellement masquée pour les visiteurs publics. Seuls les administrateurs connectés peuvent y accéder.'
                                : 'La plateforme est accessible normalement à tous les visiteurs et clients pour la consultation et les réservations.'}
                        </p>
                    </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                    <Button
                        type="button"
                        variant={settings.enabled ? 'danger' : 'primary'}
                        onClick={handleToggleStatus}
                        disabled={isSaving}
                    >
                        {settings.enabled
                            ? 'Désactiver la maintenance'
                            : 'Activer la maintenance'}
                    </Button>
                </div>
            </Card>

            {/* Live Preview Panel (toggleable) */}
            {showPreview && (
                <div className="flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-zinc-800 dark:text-zinc-200">
                            Aperçu en direct de la page de maintenance
                        </span>
                        <Link
                            href="/maintenance"
                            target="_blank"
                            className="text-xs font-semibold text-primary-600 hover:underline dark:text-primary-400"
                        >
                            Ouvrir /maintenance en plein écran ↗
                        </Link>
                    </div>
                    <div className="overflow-hidden rounded-2xl border border-zinc-300 bg-white shadow-lg dark:border-zinc-700">
                        <MaintenanceView settings={settings} isPreview />
                    </div>
                </div>
            )}

            {/* SECTION 1 : CONFIGURATION D'ACCÈS */}
            <Card className="flex flex-col gap-6 p-6 sm:p-8">
                <div className="border-b border-zinc-100 pb-4 dark:border-zinc-800">
                    <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                        1. Paramètres d&apos;accès et contournement
                    </h2>
                    <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                        Définissez qui peut accéder à la plateforme lorsque la maintenance est activée.
                    </p>
                </div>

                <div className="flex flex-col gap-5">
                    {/* Switch: Activer mode maintenance */}
                    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-zinc-200 p-4 transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900/60">
                        <input
                            type="checkbox"
                            checked={settings.enabled}
                            onChange={(e) =>
                                setSettings({
                                    ...settings,
                                    enabled: e.target.checked,
                                })
                            }
                            className="mt-1 size-5 rounded border-zinc-300 text-primary-600 focus:ring-primary-500"
                        />
                        <div>
                            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                Activer le mode maintenance
                            </span>
                            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                                Dès l&apos;activation, les visiteurs publics verront immédiatement la page de maintenance au lieu du site normal.
                            </p>
                        </div>
                    </label>

                    {/* Switch: Autoriser les administrateurs */}
                    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-zinc-200 p-4 transition-colors hover:bg-zinc-50 dark:border-zinc-800 dark:hover:bg-zinc-900/60">
                        <input
                            type="checkbox"
                            checked={settings.allowAdminBypass}
                            onChange={(e) =>
                                setSettings({
                                    ...settings,
                                    allowAdminBypass: e.target.checked,
                                })
                            }
                            className="mt-1 size-5 rounded border-zinc-300 text-primary-600 focus:ring-primary-500"
                        />
                        <div>
                            <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                Autoriser les administrateurs connectés
                            </span>
                            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                                Recommandé. Permet à l&apos;équipe d&apos;administration de continuer à naviguer sur le site, tester les fonctionnalités et accéder au panneau d&apos;administration.
                            </p>
                        </div>
                    </label>

                    {/* Clé secrète de contournement */}
                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="secretBypassKey">
                            Clé secrète de contournement URL (optionnel)
                        </Label>
                        <Input
                            id="secretBypassKey"
                            name="secretBypassKey"
                            placeholder="ex: acces-equipe-2026"
                            value={settings.secretBypassKey || ''}
                            onChange={(e) =>
                                setSettings({
                                    ...settings,
                                    secretBypassKey: e.target.value.trim() || null,
                                })
                            }
                        />
                        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                            Permet à des personnes sans compte admin (prestataires, testeurs) de visualiser le site en ajoutant{' '}
                            <code className="rounded bg-zinc-100 px-1 py-0.5 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
                                ?bypass_maintenance={settings.secretBypassKey || 'VOTRE_CLE'}
                            </code>{' '}
                            à la fin de l&apos;adresse du site.
                        </p>
                    </div>
                </div>
            </Card>

            {/* SECTION 2 : MESSAGE & TEXTES */}
            <Card className="flex flex-col gap-6 p-6 sm:p-8">
                <div className="border-b border-zinc-100 pb-4 dark:border-zinc-800">
                    <h2 className="text-lg font-bold text-zinc-900 dark:text-zinc-100">
                        2. Textes et informations affichés aux visiteurs
                    </h2>
                    <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                        Personnalisez le message pour informer clairement vos visiteurs.
                    </p>
                </div>

                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                    <div className="flex flex-col gap-1.5 sm:col-span-2">
                        <Label htmlFor="headline">
                            Titre principal de la page de maintenance
                        </Label>
                        <Input
                            id="headline"
                            name="headline"
                            required
                            value={settings.headline}
                            onChange={(e) =>
                                setSettings({
                                    ...settings,
                                    headline: e.target.value,
                                })
                            }
                            placeholder="Maintenance technique en cours"
                        />
                    </div>

                    <div className="flex flex-col gap-1.5 sm:col-span-2">
                        <Label htmlFor="message">
                            Message explicatif
                        </Label>
                        <Textarea
                            id="message"
                            name="message"
                            rows={4}
                            required
                            value={settings.message}
                            onChange={(e) =>
                                setSettings({
                                    ...settings,
                                    message: e.target.value,
                                })
                            }
                            placeholder="Expliquez la raison de l'intervention et rassurez les visiteurs..."
                        />
                    </div>

                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="estimatedEndTime">
                            Date et heure estimée de réouverture (optionnel)
                        </Label>
                        <Input
                            type="datetime-local"
                            id="estimatedEndTime"
                            name="estimatedEndTime"
                            value={datetimeLocalValue}
                            onChange={(e) => {
                                const val = e.target.value;
                                setSettings({
                                    ...settings,
                                    estimatedEndTime: val
                                        ? new Date(val).toISOString()
                                        : null,
                                });
                            }}
                        />
                        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                            Si renseignée, un compte à rebours s&apos;affichera automatiquement sur la page.
                        </p>
                    </div>

                    <div className="flex flex-col gap-1.5">
                        <Label htmlFor="contactEmail">
                            Email de contact ou d&apos;assistance
                        </Label>
                        <Input
                            type="email"
                            id="contactEmail"
                            name="contactEmail"
                            placeholder="contact@guesthoster.com"
                            value={settings.contactEmail || ''}
                            onChange={(e) =>
                                setSettings({
                                    ...settings,
                                    contactEmail: e.target.value.trim() || null,
                                })
                            }
                        />
                        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                            Permet aux clients ayant une réservation en cours de contacter l&apos;équipe en cas d&apos;urgence.
                        </p>
                    </div>
                </div>
            </Card>

            {/* Bottom action bar */}
            <div className="flex items-center justify-end gap-4 border-t border-zinc-200 pt-5 dark:border-zinc-800">
                <Button
                    type="submit"
                    disabled={isSaving}
                    className="shadow-md"
                >
                    {isSaving ? 'Enregistrement en cours...' : 'Enregistrer les modifications'}
                </Button>
            </div>
        </form>
    );
}
