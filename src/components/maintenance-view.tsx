'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AppLogo } from '@/components/app-logo';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import type { PlatformMaintenanceSettings } from '@/lib/domain/platform-settings';

function formatCountdown(targetDate: string): {
    days: number;
    hours: number;
    minutes: number;
    seconds: number;
    isPast: boolean;
} {
    const diff = new Date(targetDate).getTime() - Date.now();
    if (isNaN(diff) || diff <= 0) {
        return { days: 0, hours: 0, minutes: 0, seconds: 0, isPast: true };
    }

    const days = Math.floor(diff / (1000 * 60 * 60 * 24));
    const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
    const minutes = Math.floor((diff / (1000 * 60)) % 60);
    const seconds = Math.floor((diff / 1000) % 60);

    return { days, hours, minutes, seconds, isPast: false };
}

export function MaintenanceView({
    settings,
    isPreview = false,
}: {
    settings: PlatformMaintenanceSettings;
    isPreview?: boolean;
}) {
    const [, setTick] = useState(0);
    const [isRefreshing, setIsRefreshing] = useState(false);

    useEffect(() => {
        if (!settings.estimatedEndTime) {
            return;
        }

        const interval = setInterval(() => {
            setTick((t) => t + 1);
        }, 1000);

        return () => clearInterval(interval);
    }, [settings.estimatedEndTime]);

    const countdown = settings.estimatedEndTime
        ? formatCountdown(settings.estimatedEndTime)
        : null;

    function handleRefresh() {
        setIsRefreshing(true);
        if (typeof window !== 'undefined') {
            window.location.reload();
        }
    }

    const formattedEndTime = settings.estimatedEndTime
        ? (() => {
              try {
                  return new Intl.DateTimeFormat('fr-FR', {
                      dateStyle: 'full',
                      timeStyle: 'short',
                  }).format(new Date(settings.estimatedEndTime));
              } catch {
                  return settings.estimatedEndTime;
              }
          })()
        : null;

    return (
        <div className="relative flex min-h-screen flex-col items-center justify-between bg-zinc-50 px-4 py-8 text-zinc-900 selection:bg-primary-500 selection:text-white dark:bg-zinc-950 dark:text-zinc-100 sm:px-6 lg:px-8">
            {/* Background decorative mesh gradient */}
            <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 overflow-hidden"
            >
                <div className="absolute -top-32 left-1/2 h-96 w-[40rem] -translate-x-1/2 rounded-full bg-gradient-to-tr from-amber-400/20 via-primary-500/15 to-secondary-500/20 blur-3xl dark:from-amber-500/10 dark:via-primary-500/10 dark:to-secondary-500/10" />
                <div className="absolute -bottom-32 right-1/4 h-80 w-80 rounded-full bg-secondary-400/15 blur-3xl dark:bg-secondary-500/10" />
            </div>

            {/* Header with App Logo */}
            <header className="relative z-10 flex w-full max-w-4xl items-center justify-between pb-6">
                <Link
                    href="/"
                    aria-label="GuestHoster"
                    className="inline-flex items-center gap-2 transition-transform hover:scale-[1.02]"
                >
                    <AppLogo />
                </Link>

                <div className="inline-flex items-center gap-2 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 shadow-xs dark:border-amber-800/80 dark:bg-amber-950/60 dark:text-amber-300">
                    <span className="relative flex size-2">
                        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
                        <span className="relative inline-flex size-2 rounded-full bg-amber-500" />
                    </span>
                    {isPreview ? 'Aperçu du mode maintenance' : 'Maintenance en cours'}
                </div>
            </header>

            {/* Main content container */}
            <main className="relative z-10 my-auto flex w-full max-w-2xl flex-col items-center text-center">
                <Card className="flex w-full flex-col items-center p-6 shadow-xl sm:p-10">
                    {/* Visual icon illustration */}
                    <div className="mb-6 flex size-20 items-center justify-center rounded-3xl bg-gradient-to-tr from-amber-100 to-amber-50 p-4 text-amber-600 shadow-inner ring-1 ring-amber-200 dark:from-amber-950/80 dark:to-zinc-900 dark:text-amber-400 dark:ring-amber-900/60">
                        <svg
                            className="size-10 animate-spin-slow"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            aria-hidden="true"
                        >
                            <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
                            <circle cx="12" cy="12" r="3" />
                        </svg>
                    </div>

                    {/* Headline */}
                    <h1 className="text-2xl font-bold tracking-tight text-zinc-900 dark:text-zinc-50 sm:text-3xl">
                        {settings.headline || 'Maintenance technique en cours'}
                    </h1>

                    {/* Explanatory Message */}
                    <p className="mt-4 max-w-lg text-base leading-relaxed text-zinc-600 dark:text-zinc-300">
                        {settings.message ||
                            'Notre plateforme fait actuellement l’objet d’une mise à jour technique afin de vous offrir une meilleure expérience. Nous serons de retour très prochainement.'}
                    </p>

                    {/* Countdown / Estimated Time section */}
                    {settings.estimatedEndTime && (
                        <div className="mt-8 flex w-full flex-col items-center rounded-2xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60 sm:p-5">
                            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                                Réouverture estimée
                            </span>
                            <div className="mt-1 text-sm font-medium text-zinc-900 dark:text-zinc-200">
                                {formattedEndTime}
                            </div>

                            {countdown && !countdown.isPast && (
                                <div className="mt-4 grid grid-cols-4 gap-2 text-center sm:gap-3">
                                    <div className="flex flex-col rounded-xl bg-white p-2 shadow-xs dark:bg-zinc-900">
                                        <span className="text-xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50 sm:text-2xl">
                                            {countdown.days}
                                        </span>
                                        <span className="text-[10px] font-medium uppercase text-zinc-500 dark:text-zinc-400">
                                            Jours
                                        </span>
                                    </div>
                                    <div className="flex flex-col rounded-xl bg-white p-2 shadow-xs dark:bg-zinc-900">
                                        <span className="text-xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50 sm:text-2xl">
                                            {String(countdown.hours).padStart(2, '0')}
                                        </span>
                                        <span className="text-[10px] font-medium uppercase text-zinc-500 dark:text-zinc-400">
                                            Heures
                                        </span>
                                    </div>
                                    <div className="flex flex-col rounded-xl bg-white p-2 shadow-xs dark:bg-zinc-900">
                                        <span className="text-xl font-bold tabular-nums text-zinc-900 dark:text-zinc-50 sm:text-2xl">
                                            {String(countdown.minutes).padStart(2, '0')}
                                        </span>
                                        <span className="text-[10px] font-medium uppercase text-zinc-500 dark:text-zinc-400">
                                            Minutes
                                        </span>
                                    </div>
                                    <div className="flex flex-col rounded-xl bg-white p-2 shadow-xs dark:bg-zinc-900">
                                        <span className="text-xl font-bold tabular-nums text-primary-600 dark:text-primary-400 sm:text-2xl">
                                            {String(countdown.seconds).padStart(2, '0')}
                                        </span>
                                        <span className="text-[10px] font-medium uppercase text-zinc-500 dark:text-zinc-400">
                                            Secondes
                                        </span>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* Action buttons */}
                    <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
                        <Button
                            variant="primary"
                            onClick={handleRefresh}
                            loading={isRefreshing}
                            className="shadow-sm"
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
                                <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
                                <path d="M3 3v5h5" />
                                <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
                                <path d="M16 16h5v5" />
                            </svg>
                            Vérifier la disponibilité
                        </Button>

                        {settings.contactEmail && (
                            <a
                                href={`mailto:${settings.contactEmail}?subject=Renseignement%20pendant%20la%20maintenance`}
                                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-zinc-300 bg-white px-4 text-sm font-semibold text-zinc-700 shadow-xs transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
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
                                    <rect width="20" height="16" x="2" y="4" rx="2" />
                                    <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                                </svg>
                                Contacter l&apos;assistance
                            </a>
                        )}
                    </div>
                </Card>
            </main>

            {/* Footer with admin access link */}
            <footer className="relative z-10 flex w-full max-w-4xl flex-col items-center justify-between gap-3 pt-6 text-xs text-zinc-500 dark:text-zinc-500 sm:flex-row">
                <p>
                    &copy; {new Date().getFullYear()} GuestHoster. Tous droits réservés.
                </p>

                <div className="flex items-center gap-4">
                    <Link
                        href="/login?redirect=/admin"
                        className="font-medium underline decoration-zinc-300 underline-offset-4 transition-colors hover:text-zinc-900 dark:decoration-zinc-700 dark:hover:text-zinc-100"
                    >
                        Accès réservé aux administrateurs
                    </Link>
                </div>
            </footer>
        </div>
    );
}
