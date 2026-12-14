'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, useTransition } from 'react';
import { usePathname } from 'next/navigation';
import { useAppState } from '@/components/providers';
import {
    SUPPORT_CATEGORIES,
    SUPPORT_CATEGORY_DESCRIPTIONS,
    SUPPORT_CATEGORY_ICONS,
    type SupportCategory,
} from '@/lib/domain/enums';
import {
    createSupportTicketAction,
    getSupportTicketAction,
    listAdminSupportTicketsAction,
    sendSupportTicketMessageAction,
    updateSupportTicketStatusAction,
    type AdminSupportTicketSummary,
} from '@/lib/actions/support';
import {
    getChatPushPermission,
    playChatSound,
    requestChatPushPermission,
    sendChatPushNotification,
} from '@/lib/chat-notifications';
import type { SupportTicketDetail, SupportTicketMessage } from '@/types';
import { cn } from '@/lib/utils';

const STORAGE_KEY = 'guesthoster_active_support_ref';

function formatMessageTime(iso: string | null) {
    if (!iso) return '';
    return new Intl.DateTimeFormat('fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
    }).format(new Date(iso));
}

export function SiteSupportChatWidget() {
    const pathname = usePathname();
    const { user } = useAppState();
    const isAdminUser = user?.role === 'admin';
    const [isOpen, setIsOpen] = useState(false);
    const [activeRef, setActiveRef] = useState<string | null>(() => {
        if (typeof window === 'undefined') return null;
        try {
            return window.sessionStorage.getItem(STORAGE_KEY);
        } catch {
            return null;
        }
    });
    const [ticket, setTicket] = useState<SupportTicketDetail | null>(null);
    const [messages, setMessages] = useState<SupportTicketMessage[]>([]);
    const [adminTickets, setAdminTickets] = useState<AdminSupportTicketSummary[]>([]);
    const [loadingAdminTickets, setLoadingAdminTickets] = useState(false);
    const [isResolving, setIsResolving] = useState(false);
    const loadingTicket = Boolean(
        activeRef && isOpen && (!ticket || ticket.reference !== activeRef),
    );

    // Form states for new ticket
    const [selectedCategory, setSelectedCategory] = useState<SupportCategory>("Demandes d'information");
    const [name, setName] = useState(user?.name ?? '');
    const [email, setEmail] = useState(user?.email ?? '');
    const [prevUserId, setPrevUserId] = useState(user?.id);

    if (user && user.id !== prevUserId) {
        setPrevUserId(user.id);
        setName(user.name);
        setEmail(user.email);
    }
    const [phone, setPhone] = useState('');
    const [initialMessage, setInitialMessage] = useState('');
    const [formErrors, setFormErrors] = useState<Record<string, string>>({});
    const [isCreating, startCreating] = useTransition();

    // Message reply state
    const [replyText, setReplyText] = useState('');
    const [isSending, setIsSending] = useState(false);
    const [pushPermission, setPushPermission] = useState<NotificationPermission | 'unsupported'>(() =>
        getChatPushPermission(),
    );
    const endRef = useRef<HTMLDivElement>(null);
    const seenMessageIdsRef = useRef<Set<number>>(new Set());
    const activeRefForSeedRef = useRef<string | null>(null);
    const seenAdminTicketsRef = useRef<Map<string, string | null>>(new Map());
    const hasLoadedAdminInboxRef = useRef(false);
    const isOpenRef = useRef(isOpen);
    const activeRefRef = useRef(activeRef);

    useEffect(() => {
        isOpenRef.current = isOpen;
    }, [isOpen]);

    useEffect(() => {
        activeRefRef.current = activeRef;
    }, [activeRef]);

    async function handleEnablePush() {
        const perm = await requestChatPushPermission();
        setPushPermission(perm);
    }

    // Charger les messages du ticket actif + détecter les nouveaux messages (son + push)
    useEffect(() => {
        if (!activeRef) {
            seenMessageIdsRef.current.clear();
            activeRefForSeedRef.current = null;
            return;
        }

        let isMounted = true;
        const applyTicketMessages = (fetchedTicket: SupportTicketDetail, isInitial: boolean) => {
            if (activeRefForSeedRef.current !== fetchedTicket.reference) {
                activeRefForSeedRef.current = fetchedTicket.reference;
                seenMessageIdsRef.current = new Set(fetchedTicket.messages.map((m) => m.id));
            } else if (!isInitial) {
                const incoming = fetchedTicket.messages.filter((m) => {
                    if (seenMessageIdsRef.current.has(m.id)) return false;
                    return isAdminUser ? m.sender_role === 'user' : m.sender_role === 'admin';
                });

                for (const m of fetchedTicket.messages) {
                    seenMessageIdsRef.current.add(m.id);
                }

                if (incoming.length > 0) {
                    const latest = incoming[incoming.length - 1];
                    playChatSound('incoming_message');
                    if (!isOpenRef.current || (typeof document !== 'undefined' && document.hidden)) {
                        sendChatPushNotification({
                            title: isAdminUser
                                ? `Nouveau message · ${fetchedTicket.subject || fetchedTicket.category}`
                                : 'Réponse du Support Guest Hoster',
                            body: `${latest.sender_name} : ${latest.body.slice(0, 120)}`,
                            tag: `chat-msg-${fetchedTicket.reference}-${latest.id}`,
                            onClick: () => setIsOpen(true),
                        });
                    }
                }
            }

            setTicket(fetchedTicket);
            setMessages(fetchedTicket.messages);
        };

        void getSupportTicketAction(activeRef).then((res) => {
            if (!isMounted) return;
            if (res.ok && res.data) {
                applyTicketMessages(res.data.ticket, true);
            } else {
                setActiveRef(null);
                try {
                    window.sessionStorage.removeItem(STORAGE_KEY);
                } catch {}
            }
        });

        // Polling en direct (4s ouvert, 8s réduit) pour notifier chaque nouveau message
        const interval = window.setInterval(() => {
            void getSupportTicketAction(activeRef).then((res) => {
                if (!isMounted) return;
                if (res.ok && res.data) {
                    applyTicketMessages(res.data.ticket, false);
                }
            });
        }, isOpen ? 4000 : 8000);

        return () => {
            isMounted = false;
            window.clearInterval(interval);
        };
    }, [activeRef, isOpen, isAdminUser]);

    // Surveillance temps réel pour l'Admin : détecte chaque nouveau chat initié + nouveaux messages (son + push)
    useEffect(() => {
        if (!isAdminUser) return;

        let isMounted = true;
        const load = () => {
            void listAdminSupportTicketsAction().then((res) => {
                if (!isMounted) return;
                if (res.ok && res.data) {
                    const fetched = res.data.tickets;

                    if (!hasLoadedAdminInboxRef.current) {
                        hasLoadedAdminInboxRef.current = true;
                        const nextMap = new Map<string, string | null>();
                        for (const t of fetched) {
                            nextMap.set(t.reference, t.updated_at);
                        }
                        seenAdminTicketsRef.current = nextMap;
                    } else {
                        for (const t of fetched) {
                            const prevUpdatedAt = seenAdminTicketsRef.current.get(t.reference);
                            if (prevUpdatedAt === undefined) {
                                // Nouveau chat initié par un client
                                playChatSound('new_chat');
                                sendChatPushNotification({
                                    title: `Nouveau chat · ${t.category}`,
                                    body: `${t.name} : ${t.last_message_preview}`,
                                    tag: `new-chat-${t.reference}`,
                                    onClick: () => {
                                        setActiveRef(t.reference);
                                        setIsOpen(true);
                                    },
                                });
                            } else if (
                                prevUpdatedAt !== t.updated_at &&
                                t.last_sender_role === 'user' &&
                                activeRefRef.current !== t.reference
                            ) {
                                // Nouveau message client sur un autre ticket
                                playChatSound('incoming_message');
                                sendChatPushNotification({
                                    title: `Nouveau message · ${t.category}`,
                                    body: `${t.name} : ${t.last_message_preview}`,
                                    tag: `chat-update-${t.reference}-${t.updated_at ?? ''}`,
                                    onClick: () => {
                                        setActiveRef(t.reference);
                                        setIsOpen(true);
                                    },
                                });
                            }
                            seenAdminTicketsRef.current.set(t.reference, t.updated_at);
                        }
                    }

                    setAdminTickets(fetched);
                }
                setLoadingAdminTickets(false);
            });
        };

        load();
        const interval = window.setInterval(load, 10000);
        return () => {
            isMounted = false;
            window.clearInterval(interval);
        };
    }, [isAdminUser]);

    // Défiler vers le bas à chaque nouveau message
    useEffect(() => {
        if (isOpen && activeRef) {
            endRef.current?.scrollIntoView({ behavior: 'smooth' });
        }
    }, [messages.length, isOpen, activeRef]);

    function handleCreateTicket(e: React.FormEvent) {
        e.preventDefault();
        setFormErrors({});

        startCreating(async () => {
            const res = await createSupportTicketAction({
                name: name.trim() || user?.name || 'Visiteur',
                email: email.trim() || user?.email || '',
                phone: phone.trim() || undefined,
                category: selectedCategory,
                message: initialMessage.trim(),
            });

            const data = res.ok ? res.data : undefined;
            if (data?.ticket) {
                const newTicket = data.ticket;
                activeRefForSeedRef.current = newTicket.reference;
                seenMessageIdsRef.current = new Set(newTicket.messages.map((m) => m.id));
                setTicket(newTicket);
                setMessages(newTicket.messages);
                setActiveRef(newTicket.reference);
                setInitialMessage('');
                playChatSound('new_chat');
                void requestChatPushPermission().then((perm) => {
                    setPushPermission(perm);
                    if (perm === 'granted') {
                        sendChatPushNotification({
                            title: `Chat initié · ${newTicket.category}`,
                            body: 'Votre demande a été transmise au support Guest Hoster.',
                            tag: `chat-started-${newTicket.reference}`,
                            onClick: () => setIsOpen(true),
                        });
                    }
                });
                try {
                    window.sessionStorage.setItem(STORAGE_KEY, newTicket.reference);
                } catch {}
            } else if (!res.ok) {
                if (res.fieldErrors) {
                    setFormErrors(res.fieldErrors);
                } else if (res.error) {
                    setFormErrors({ general: res.error });
                }
            }
        });
    }

    async function handleSendReply(e?: React.FormEvent) {
        if (e) e.preventDefault();
        if (!replyText.trim() || !activeRef || isSending) return;

        const text = replyText.trim();
        setIsSending(true);
        setReplyText('');

        try {
            const res = await sendSupportTicketMessageAction({
                reference: activeRef,
                body: text,
            });

            const data = res.ok ? res.data : undefined;
            if (data?.message) {
                seenMessageIdsRef.current.add(data.message.id);
                setMessages((prev) => [...prev, data.message]);
                playChatSound('outgoing_message');
            } else {
                alert(!res.ok && res.error ? res.error : 'Erreur lors de l’envoi.');
                setReplyText(text);
            }
        } finally {
            setIsSending(false);
        }
    }

    function handleNewRequest() {
        setActiveRef(null);
        setTicket(null);
        setMessages([]);
        setInitialMessage('');
        if (!isAdminUser) {
            try {
                window.sessionStorage.removeItem(STORAGE_KEY);
            } catch {}
        }
    }

    async function handleResolveTicket() {
        if (!activeRef || isResolving) return;
        setIsResolving(true);
        try {
            const res = await updateSupportTicketStatusAction({
                reference: activeRef,
                status: 'resolved',
            });
            if (res.ok) {
                setAdminTickets((prev) => prev.filter((t) => t.reference !== activeRef));
                setActiveRef(null);
                setTicket(null);
                setMessages([]);
            }
        } finally {
            setIsResolving(false);
        }
    }

    if (pathname === '/maintenance') {
        return null;
    }

    return (
        <>
            {/* Bouton Flottant Déclencheur en bas à droite */}
            <div className="fixed bottom-5 right-5 z-40 print:hidden">
                {!isOpen && (
                    <button
                        type="button"
                        onClick={() => {
                            if (isAdminUser && !activeRef) {
                                setLoadingAdminTickets(true);
                            }
                            if (pushPermission === 'default') {
                                void handleEnablePush();
                            }
                            setIsOpen(true);
                        }}
                        className="group flex items-center gap-2.5 rounded-full bg-gradient-to-r from-primary-600 to-primary-700 px-4 py-3 text-white shadow-xl ring-4 ring-primary-500/20 transition hover:scale-105 hover:from-primary-700 hover:to-primary-800 active:scale-95"
                        aria-label="Contacter le support client Guest Hoster"
                    >
                        <div className="relative flex size-7 shrink-0 items-center justify-center rounded-full bg-white shadow-xs">
                            {/* Logo Icon */}
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                src="/images/logos/logo-icon.svg"
                                alt="Support"
                                className="size-4.5 object-contain"
                            />
                            <span className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-emerald-500 ring-2 ring-white" />
                        </div>
                        <div className="flex flex-col text-left">
                            <span className="text-xs font-bold leading-tight tracking-wide flex items-center gap-1.5">
                                <span>Support Client</span>
                                {isAdminUser && adminTickets.length > 0 && (
                                    <span className="inline-flex min-w-4 items-center justify-center rounded-full bg-white px-1.5 py-0.2 text-[10px] font-extrabold text-primary-700">
                                        {adminTickets.length}
                                    </span>
                                )}
                            </span>
                            <span className="text-[10px] text-primary-100 font-medium leading-tight">
                                {isAdminUser ? 'Répondre aux clients' : 'Besoin d’aide ? Écrivez-nous'}
                            </span>
                        </div>
                    </button>
                )}
            </div>

            {/* Fenêtre / Drawer de Chat Support */}
            {isOpen && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="support-chat-title"
                    className={cn(
                        'fixed bottom-4 right-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm sm:max-w-md max-h-[calc(100vh-2rem)] flex-col overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-2xl dark:border-zinc-800 dark:bg-zinc-900 animate-in slide-in-from-bottom-5 duration-200',
                        activeRef || isAdminUser ? 'h-[500px]' : 'h-auto',
                    )}
                >
                    {/* Header */}
                    <header className="flex shrink-0 items-center justify-between border-b border-zinc-100 bg-gradient-to-r from-primary-600 via-primary-700 to-purple-800 px-4 py-2.5 text-white">
                        <div className="flex items-center gap-2.5">
                            <div className="flex size-8 shrink-0 items-center justify-center rounded-full bg-white p-1 ring-2 ring-white/30 shadow-xs">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                    src="/images/logos/logo-icon.svg"
                                    alt="Guest Hoster"
                                    className="size-5 object-contain"
                                />
                            </div>
                            <div>
                                <h3 id="support-chat-title" className="text-sm font-bold flex items-center gap-1.5">
                                    <span>Guest Hoster</span>
                                    <span className="inline-flex items-center gap-0.5 rounded-full bg-white/20 px-1.5 py-0.2 text-[10px] font-medium backdrop-blur-xs">
                                        🛡️ Officiel
                                    </span>
                                </h3>
                                <p className="text-[11px] text-primary-100 flex items-center gap-1">
                                    <span className="size-1.5 rounded-full bg-emerald-400 inline-block animate-pulse" />
                                    Support Client · En direct
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-1">
                            {pushPermission === 'default' && (
                                <button
                                    type="button"
                                    onClick={() => void handleEnablePush()}
                                    title="Activer les notifications push"
                                    aria-label="Activer les notifications push"
                                    className="flex size-7 items-center justify-center rounded-full text-xs text-white/85 hover:bg-white/20 hover:text-white transition"
                                >
                                    🔔
                                </button>
                            )}
                            {activeRef && (
                                <button
                                    type="button"
                                    onClick={handleNewRequest}
                                    title={isAdminUser ? 'Retour à la liste des clients' : 'Démarrer une nouvelle demande'}
                                    className="rounded-lg p-1.5 text-xs text-white/80 hover:bg-white/10 hover:text-white transition"
                                >
                                    {isAdminUser ? '← Tickets' : '+ Nouvelle'}
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => setIsOpen(false)}
                                aria-label="Fermer le support"
                                className="flex size-7 items-center justify-center rounded-full text-white/80 hover:bg-white/20 hover:text-white transition"
                            >
                                ✕
                            </button>
                        </div>
                    </header>

                    {/* Contenu : Admin (liste clients + réponses) OU Client (formulaire catégorisé + discussion) */}
                    {!activeRef && isAdminUser ? (
                        /* Vue Admin : Boîte de réception directe des demandes clients */
                        <div className="flex-1 flex flex-col justify-between overflow-hidden text-xs">
                            <div className="flex items-center justify-between border-b border-zinc-100 bg-zinc-50 px-4 py-2 dark:border-zinc-800 dark:bg-zinc-800/50">
                                <span className="font-semibold text-zinc-700 dark:text-zinc-200">
                                    Demandes clients en cours ({adminTickets.length})
                                </span>
                                <span className="text-[10px] text-zinc-400">Temps réel</span>
                            </div>

                            <div className="flex-1 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800">
                                {loadingAdminTickets && adminTickets.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center py-16 text-zinc-400">
                                        <div className="size-5 animate-spin rounded-full border-2 border-primary-600 border-t-transparent" />
                                        <p className="mt-2">Chargement des conversations…</p>
                                    </div>
                                ) : adminTickets.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center px-6 py-16 text-center text-zinc-500 dark:text-zinc-400">
                                        <span className="text-2xl mb-2">✓</span>
                                        <p className="font-semibold text-zinc-700 dark:text-zinc-200">
                                            Aucune demande client en attente
                                        </p>
                                        <p className="mt-1 text-[11px]">
                                            Les nouveaux messages du support apparaîtront automatiquement ici.
                                        </p>
                                    </div>
                                ) : (
                                    adminTickets.map((item) => (
                                        <button
                                            key={item.reference}
                                            type="button"
                                            onClick={() => setActiveRef(item.reference)}
                                            className="flex w-full flex-col gap-1 px-4 py-3 text-left transition hover:bg-zinc-50 dark:hover:bg-zinc-800/60"
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="flex items-center gap-1.5 font-bold text-primary-900 dark:text-primary-200 truncate">
                                                    {item.priority === 'urgent' && (
                                                        <span className="size-2 shrink-0 rounded-full bg-red-500" title="Urgent" />
                                                    )}
                                                    <span>{SUPPORT_CATEGORY_ICONS[item.category] || '📁'}</span>
                                                    <span className="truncate">{item.category}</span>
                                                </span>
                                                <span className="shrink-0 text-[10px] text-zinc-400">
                                                    {formatMessageTime(item.updated_at)}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-1.5 text-[11px] font-medium text-zinc-700 dark:text-zinc-300">
                                                <span className="truncate">{item.name}</span>
                                                <span className="text-zinc-300 dark:text-zinc-600">·</span>
                                                <span className="font-mono text-[10px] text-zinc-400">{item.reference}</span>
                                            </div>
                                            <p className="line-clamp-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                                                {item.last_sender_role === 'admin' ? 'Vous : ' : ''}
                                                {item.last_message_preview}
                                            </p>
                                        </button>
                                    ))
                                )}
                            </div>

                            <footer className="border-t border-zinc-200 bg-zinc-50/80 px-4 py-2.5 dark:border-zinc-800 dark:bg-zinc-900">
                                <Link
                                    href="/admin/messages"
                                    onClick={() => setIsOpen(false)}
                                    className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                                >
                                    <span>Ouvrir Messages & Support</span>
                                    <span>→</span>
                                </Link>
                            </footer>
                        </div>
                    ) : !activeRef ? (
                        /* Vue 1 : Accueil & Catégorisation */
                        <form
                            onSubmit={handleCreateTicket}
                            className="flex flex-col overflow-y-auto p-3.5 gap-2.5 text-xs"
                        >
                            <div className="space-y-2.5">
                                <div className="space-y-0.5">
                                    <h4 className="font-bold text-zinc-900 dark:text-zinc-100 text-sm">
                                        Comment pouvons-nous vous aider ?
                                    </h4>
                                    <p className="text-zinc-500 dark:text-zinc-400 text-[11px] leading-snug">
                                        Sélectionnez une catégorie pour être orienté vers le conseiller dédié :
                                    </p>
                                </div>

                                {/* Grille des 4 Catégories */}
                                <div className="grid grid-cols-2 gap-1.5">
                                    {SUPPORT_CATEGORIES.map((cat) => {
                                        const isSelected = selectedCategory === cat;
                                        return (
                                            <button
                                                type="button"
                                                key={cat}
                                                onClick={() => setSelectedCategory(cat)}
                                                className={cn(
                                                    'flex flex-col items-start p-2 rounded-xl border text-left transition relative',
                                                    isSelected
                                                        ? 'border-primary-600 bg-primary-50/80 ring-2 ring-primary-500/20 text-primary-950 dark:bg-primary-950/40 dark:border-primary-500 dark:text-primary-100'
                                                        : 'border-zinc-200 bg-zinc-50/70 hover:bg-zinc-100/80 text-zinc-800 dark:border-zinc-800 dark:bg-zinc-800/40 dark:text-zinc-200 dark:hover:bg-zinc-800',
                                                )}
                                            >
                                                <div className="flex items-center gap-1.5 mb-0.5 pr-4">
                                                    <span className="text-sm">{SUPPORT_CATEGORY_ICONS[cat]}</span>
                                                    <span className="font-bold text-[11px] leading-tight">{cat}</span>
                                                </div>
                                                <span className="text-[10px] text-zinc-500 dark:text-zinc-400 line-clamp-2 leading-tight">
                                                    {SUPPORT_CATEGORY_DESCRIPTIONS[cat]}
                                                </span>
                                                {isSelected && (
                                                    <span className="absolute top-1.5 right-2 text-primary-600 dark:text-primary-400 text-[11px] font-bold">
                                                        ✓
                                                    </span>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>

                                {/* Coordonnées si non connecté */}
                                {!user && (
                                    <div className="space-y-1.5 pt-1.5 border-t border-zinc-100 dark:border-zinc-800">
                                        <div className="grid grid-cols-2 gap-2">
                                            <div>
                                                <label className="block text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 mb-0.5">
                                                    Nom & Prénom *
                                                </label>
                                                <input
                                                    type="text"
                                                    required
                                                    value={name}
                                                    onChange={(e) => setName(e.target.value)}
                                                    placeholder="Votre nom"
                                                    className="w-full rounded-xl border border-zinc-200 px-2.5 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 mb-0.5">
                                                    Adresse e-mail *
                                                </label>
                                                <input
                                                    type="email"
                                                    required
                                                    value={email}
                                                    onChange={(e) => setEmail(e.target.value)}
                                                    placeholder="votre@email.com"
                                                    className="w-full rounded-xl border border-zinc-200 px-2.5 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                                                />
                                            </div>
                                        </div>
                                        <div>
                                            <label className="block text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 mb-0.5">
                                                Téléphone (optionnel)
                                            </label>
                                            <input
                                                type="tel"
                                                value={phone}
                                                onChange={(e) => setPhone(e.target.value)}
                                                placeholder="+33 6 12 34 56 78"
                                                className="w-full rounded-xl border border-zinc-200 px-2.5 py-1.5 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                                            />
                                        </div>
                                    </div>
                                )}

                                {/* Saisie du message */}
                                <div>
                                    <label className="block text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 mb-0.5">
                                        Votre message *
                                    </label>
                                    <textarea
                                        required
                                        rows={2}
                                        value={initialMessage}
                                        onChange={(e) => setInitialMessage(e.target.value)}
                                        placeholder={`Détaillez votre question concernant « ${selectedCategory} »...`}
                                        className="w-full resize-none rounded-xl border border-zinc-200 p-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-primary-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                                    />
                                    {formErrors.message && (
                                        <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">{formErrors.message}</p>
                                    )}
                                    {formErrors.general && (
                                        <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">{formErrors.general}</p>
                                    )}
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={isCreating || !initialMessage.trim()}
                                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-primary-600 px-4 py-2 text-xs font-bold text-white shadow-md transition hover:bg-primary-700 active:scale-98 disabled:opacity-60"
                            >
                                <span>💬</span>
                                <span>{isCreating ? 'Connexion au support…' : 'Démarrer la discussion'}</span>
                            </button>
                        </form>
                    ) : (
                        /* Vue 2 : Discussion active */
                        <div className="flex-1 flex flex-col justify-between overflow-hidden">
                            {/* Bannière de la catégorie sélectionnée */}
                            {ticket && (
                                <div className="flex items-center justify-between gap-2 border-b border-zinc-100 bg-zinc-50 px-3.5 py-2 text-[11px] text-zinc-600 dark:border-zinc-800 dark:bg-zinc-800/50 dark:text-zinc-300">
                                    <div className="min-w-0 flex flex-col">
                                        <span className="flex items-center gap-1 font-bold text-primary-800 dark:text-primary-300 truncate">
                                            <span>{SUPPORT_CATEGORY_ICONS[ticket.category as SupportCategory] || '📁'}</span>
                                            <span className="truncate">{ticket.subject || ticket.category}</span>
                                        </span>
                                        {isAdminUser && (
                                            <span className="truncate text-[10px] text-zinc-500 dark:text-zinc-400">
                                                {ticket.name} ({ticket.email})
                                            </span>
                                        )}
                                    </div>
                                    {isAdminUser ? (
                                        <button
                                            type="button"
                                            onClick={handleResolveTicket}
                                            disabled={isResolving}
                                            className="shrink-0 rounded-lg bg-emerald-600 px-2 py-1 text-[10px] font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                                        >
                                            {isResolving ? '…' : 'Résolu ✓'}
                                        </button>
                                    ) : (
                                        <span className="shrink-0 font-mono text-[10px] text-zinc-400">
                                            Réf: {ticket.reference}
                                        </span>
                                    )}
                                </div>
                            )}

                            {/* Liste des messages */}
                            <div className="flex-1 overflow-y-auto p-4 space-y-3">
                                {loadingTicket ? (
                                    <div className="flex flex-col items-center justify-center py-20 text-xs text-zinc-400">
                                        <div className="size-6 animate-spin rounded-full border-2 border-primary-600 border-t-transparent" />
                                        <p className="mt-2">Chargement de vos échanges…</p>
                                    </div>
                                ) : (
                                    messages.map((m) => {
                                        const isUserMsg = m.sender_role === 'user';
                                        const isMine = isAdminUser ? !isUserMsg : isUserMsg;
                                        return (
                                            <div
                                                key={m.id}
                                                className={cn('flex flex-col', isMine ? 'items-end' : 'items-start')}
                                            >
                                                <div className="mb-1 flex items-center gap-1 text-[10px] font-medium text-zinc-400">
                                                    {!isUserMsg && (
                                                        /* eslint-disable-next-line @next/next/no-img-element */
                                                        <img
                                                            src="/images/logos/logo-icon.svg"
                                                            alt="Guest Hoster"
                                                            className="size-3 object-contain"
                                                        />
                                                    )}
                                                    <span>
                                                        {isAdminUser
                                                            ? isUserMsg
                                                                ? ticket?.name || m.sender_name
                                                                : 'Vous (Support)'
                                                            : isUserMsg
                                                              ? 'Vous'
                                                              : 'Support Guest Hoster'}
                                                    </span>
                                                </div>
                                                <div
                                                    className={cn(
                                                        'max-w-[85%] rounded-2xl px-3.5 py-2 text-xs leading-relaxed shadow-2xs',
                                                        isMine
                                                            ? 'bg-primary-600 text-white rounded-br-xs'
                                                            : 'bg-zinc-100 text-zinc-900 rounded-bl-xs border border-zinc-200/80 dark:bg-zinc-800 dark:text-zinc-100 dark:border-zinc-700',
                                                    )}
                                                >
                                                    {m.body}
                                                </div>
                                                <span className="mt-1 text-[9px] text-zinc-400">
                                                    {formatMessageTime(m.created_at)}
                                                </span>
                                            </div>
                                        );
                                    })
                                )}
                                <div ref={endRef} />
                            </div>

                            {/* Zone de réponse */}
                            <footer className="border-t border-zinc-200 p-2.5 dark:border-zinc-800 bg-white dark:bg-zinc-900">
                                <form onSubmit={handleSendReply} className="flex items-center gap-2">
                                    <input
                                        type="text"
                                        value={replyText}
                                        onChange={(e) => setReplyText(e.target.value)}
                                        placeholder={isAdminUser ? 'Répondre au client...' : 'Votre message...'}
                                        className="flex-1 rounded-xl border border-zinc-200 px-3 py-2 text-xs text-zinc-900 placeholder:text-zinc-400 focus:border-primary-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100"
                                    />
                                    <button
                                        type="submit"
                                        disabled={isSending || !replyText.trim()}
                                        className="inline-flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary-600 text-white shadow-xs transition hover:bg-primary-700 active:scale-95 disabled:opacity-50"
                                        aria-label="Envoyer"
                                    >
                                        ➤
                                    </button>
                                </form>
                            </footer>
                        </div>
                    )}
                </div>
            )}
        </>
    );
}
