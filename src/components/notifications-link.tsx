'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { useAppState } from '@/components/providers';
import {
    getRecentNotificationsAction,
    markAllNotificationsReadAction,
    markNotificationReadAction,
    type RecentNotificationItem,
} from '@/lib/actions/bookings';
import { cn } from '@/lib/utils';

function formatNotifDate(iso: string | null): string {
    if (!iso) return '';
    return new Intl.DateTimeFormat('fr-FR', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
    }).format(new Date(iso));
}

export function NotificationsLink() {
    const router = useRouter();
    const { unreadNotifications } = useAppState();
    const [isOpen, setIsOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [items, setItems] = useState<RecentNotificationItem[]>([]);
    const [localUnread, setLocalUnread] = useState<number | null>(null);
    const [isMarkingAll, startMarkingAll] = useTransition();
    const containerRef = useRef<HTMLDivElement>(null);

    const badgeCount = localUnread ?? unreadNotifications;

    useEffect(() => {
        if (!isOpen) return;

        function handleClickOutside(event: MouseEvent) {
            if (
                containerRef.current &&
                !containerRef.current.contains(event.target as Node)
            ) {
                setIsOpen(false);
            }
        }

        function handleKeyDown(event: KeyboardEvent) {
            if (event.key === 'Escape') {
                setIsOpen(false);
            }
        }

        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [isOpen]);

    function handleToggle() {
        const nextOpen = !isOpen;
        setIsOpen(nextOpen);
        if (nextOpen) {
            setLoading(true);
            void getRecentNotificationsAction().then((res) => {
                if (res.ok && res.data) {
                    setItems(res.data.items);
                    setLocalUnread(res.data.unreadCount);
                }
                setLoading(false);
            });
        }
    }

    function handleMarkAllRead() {
        startMarkingAll(async () => {
            const res = await markAllNotificationsReadAction();
            if (res.ok) {
                setItems([]);
                setLocalUnread(0);
                router.refresh();
            }
        });
    }

    function handleDismissOne(id: string) {
        setItems((prev) => prev.filter((n) => n.id !== id));
        setLocalUnread((prev) => Math.max(0, (prev ?? badgeCount) - 1));
        void markNotificationReadAction(id).then(() => {
            router.refresh();
        });
    }

    return (
        <div ref={containerRef} className="relative">
            <button
                type="button"
                onClick={handleToggle}
                aria-expanded={isOpen}
                aria-haspopup="dialog"
                className={cn(
                    'relative rounded-lg p-2 text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800',
                    isOpen && 'bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100',
                )}
                aria-label={
                    badgeCount > 0
                        ? `Notifications, ${badgeCount} non lue${badgeCount > 1 ? 's' : ''}`
                        : 'Notifications'
                }
            >
                <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth={1.8}
                    className="size-6"
                    aria-hidden="true"
                >
                    <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0"
                    />
                </svg>
                {badgeCount > 0 && (
                    <span
                        className="absolute -top-0.5 -right-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary-600 px-1 text-xs font-semibold text-white"
                        aria-hidden="true"
                    >
                        {badgeCount > 9 ? '9+' : badgeCount}
                    </span>
                )}
            </button>

            {isOpen && (
                <div
                    role="dialog"
                    aria-label="Notifications récentes"
                    className="absolute right-0 z-50 mt-2 flex w-80 sm:w-96 flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xl dark:border-zinc-800 dark:bg-zinc-900"
                >
                    <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3 dark:border-zinc-800">
                        <div className="flex items-center gap-2">
                            <h3 className="text-sm font-bold text-zinc-900 dark:text-zinc-100">
                                Notifications
                            </h3>
                            {badgeCount > 0 && (
                                <span className="rounded-full bg-primary-100 px-2 py-0.5 text-[11px] font-semibold text-primary-700 dark:bg-primary-950/60 dark:text-primary-300">
                                    {badgeCount} non lue{badgeCount > 1 ? 's' : ''}
                                </span>
                            )}
                        </div>
                        {badgeCount > 0 && (
                            <button
                                type="button"
                                onClick={handleMarkAllRead}
                                disabled={isMarkingAll}
                                className="text-xs font-semibold text-primary-600 hover:underline disabled:opacity-50 dark:text-primary-400"
                            >
                                {isMarkingAll ? '…' : 'Tout lire'}
                            </button>
                        )}
                    </div>

                    <div className="max-h-96 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800">
                        {loading && items.length === 0 ? (
                            <div className="flex items-center justify-center py-10 text-xs text-zinc-400">
                                <div className="size-5 animate-spin rounded-full border-2 border-primary-600 border-t-transparent" />
                            </div>
                        ) : items.length === 0 ? (
                            <div className="px-4 py-10 text-center text-xs text-zinc-500 dark:text-zinc-400">
                                Aucune notification pour le moment.
                            </div>
                        ) : (
                            items.map((item) => (
                                <div
                                    key={item.id}
                                    className="flex items-start gap-2 bg-primary-50/40 px-4 py-3 transition hover:bg-zinc-50 dark:bg-primary-950/15 dark:hover:bg-zinc-800/60"
                                >
                                    <a
                                        href={`/notifications/${item.id}`}
                                        onClick={() => {
                                            setItems((prev) => prev.filter((n) => n.id !== item.id));
                                            setLocalUnread((prev) => Math.max(0, (prev ?? badgeCount) - 1));
                                            setIsOpen(false);
                                        }}
                                        className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                                    >
                                        <span
                                            className="mt-1.5 size-2 shrink-0 rounded-full bg-primary-600"
                                            aria-hidden="true"
                                        />
                                        <div className="min-w-0 flex-1">
                                            <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                                                {item.title}
                                            </p>
                                            {item.body && (
                                                <p className="mt-0.5 line-clamp-2 text-xs text-zinc-600 dark:text-zinc-400">
                                                    {item.body}
                                                </p>
                                            )}
                                            {item.created_at && (
                                                <p className="mt-1 text-[10px] text-zinc-400">
                                                    {formatNotifDate(item.created_at)}
                                                </p>
                                            )}
                                        </div>
                                    </a>
                                    <button
                                        type="button"
                                        onClick={() => handleDismissOne(item.id)}
                                        title="Marquer comme lue"
                                        aria-label="Marquer comme lue"
                                        className="shrink-0 rounded-md p-1 text-[11px] text-zinc-400 transition hover:bg-zinc-200/70 hover:text-zinc-700 dark:hover:bg-zinc-700 dark:hover:text-zinc-200"
                                    >
                                        ✕
                                    </button>
                                </div>
                            ))
                        )}
                    </div>

                    <div className="border-t border-zinc-100 bg-zinc-50/70 px-4 py-2.5 text-center dark:border-zinc-800 dark:bg-zinc-900">
                        <Link
                            href="/notifications"
                            onClick={() => setIsOpen(false)}
                            className="text-xs font-semibold text-primary-600 hover:underline dark:text-primary-400"
                        >
                            Voir toutes les notifications →
                        </Link>
                    </div>
                </div>
            )}
        </div>
    );
}
