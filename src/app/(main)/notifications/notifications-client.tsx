'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { Pagination } from '@/components/pagination';
import { useActionFeedback } from '@/components/use-action-feedback';
import {
    markAllNotificationsReadAction,
    markNotificationReadAction,
} from '@/lib/actions/bookings';
import { formatDateTime } from '@/lib/format';
import type { Paginated } from '@/types';

export type AppNotificationItem = {
    id: string;
    title: string;
    body: string;
    read: boolean;
    created_at: string | null;
};

export function NotificationsClient({
    notifications,
}: {
    notifications: Paginated<AppNotificationItem>;
}) {
    const router = useRouter();
    const { applyResult } = useActionFeedback();
    const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => new Set());
    const [loading, setLoading] = useState(false);

    const visibleItems = notifications.data.filter((n) => !dismissedIds.has(n.id));

    async function markAllRead() {
        setLoading(true);
        try {
            const res = await markAllNotificationsReadAction();
            if (res.ok) {
                setDismissedIds(new Set(notifications.data.map((n) => n.id)));
            }
            applyResult(res);
            router.refresh();
        } finally {
            setLoading(false);
        }
    }

    function dismissOne(id: string) {
        setDismissedIds((prev) => {
            const next = new Set(prev);
            next.add(id);
            return next;
        });
        void markNotificationReadAction(id).then(() => {
            router.refresh();
        });
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl font-semibold text-zinc-900 dark:text-zinc-100">
                        Notifications
                    </h1>
                    <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                        {visibleItems.length > 0
                            ? `${visibleItems.length} notification${visibleItems.length > 1 ? 's' : ''} non lue${visibleItems.length > 1 ? 's' : ''}`
                            : 'Toutes vos notifications ont été lues.'}
                    </p>
                </div>
                {visibleItems.length > 0 && (
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        loading={loading}
                        onClick={() => void markAllRead()}
                    >
                        Tout marquer comme lu
                    </Button>
                )}
            </div>

            {visibleItems.length === 0 ? (
                <Card className="px-6 py-16 text-center text-sm text-zinc-500 dark:text-zinc-400">
                    Vous n’avez aucune notification non lue.
                </Card>
            ) : (
                <ul className="flex flex-col divide-y divide-zinc-200 overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:divide-zinc-800 dark:border-zinc-800 dark:bg-zinc-900">
                    {visibleItems.map((notification) => (
                        <li
                            key={notification.id}
                            className="flex items-start gap-3 bg-primary-50/40 px-5 py-4 transition-colors hover:bg-zinc-50 dark:bg-primary-950/20 dark:hover:bg-zinc-800/50"
                        >
                            <a
                                href={`/notifications/${notification.id}`}
                                onClick={() => {
                                    setDismissedIds((prev) => {
                                        const next = new Set(prev);
                                        next.add(notification.id);
                                        return next;
                                    });
                                }}
                                className="flex min-w-0 flex-1 gap-3"
                            >
                                <span
                                    className="mt-2 size-2 shrink-0 rounded-full bg-primary-600"
                                    aria-hidden="true"
                                />
                                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                                    <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                                        {notification.title}
                                        <span className="sr-only"> (non lue)</span>
                                    </span>
                                    <span className="text-sm text-zinc-600 dark:text-zinc-400">
                                        {notification.body}
                                    </span>
                                    {notification.created_at && (
                                        <span className="text-xs text-zinc-500 dark:text-zinc-400">
                                            {formatDateTime(notification.created_at)}
                                        </span>
                                    )}
                                </span>
                            </a>
                            <button
                                type="button"
                                onClick={() => dismissOne(notification.id)}
                                title="Marquer comme lue"
                                aria-label="Marquer comme lue"
                                className="shrink-0 rounded-lg px-2 py-1 text-xs font-medium text-zinc-400 transition hover:bg-zinc-200/70 hover:text-zinc-700 dark:hover:bg-zinc-700 dark:hover:text-zinc-200"
                            >
                                ✕
                            </button>
                        </li>
                    ))}
                </ul>
            )}

            {visibleItems.length > 0 && (
                <Pagination paginator={notifications} noun="notification" />
            )}
        </div>
    );
}
