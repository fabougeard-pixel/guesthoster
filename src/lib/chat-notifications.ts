'use client';

export type ChatSoundType = 'new_chat' | 'incoming_message' | 'outgoing_message';

let sharedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') {
        return null;
    }

    const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;

    if (!AudioCtx) {
        return null;
    }

    if (!sharedAudioContext) {
        sharedAudioContext = new AudioCtx();
    }

    if (sharedAudioContext.state === 'suspended') {
        void sharedAudioContext.resume().catch(() => {});
    }

    return sharedAudioContext;
}

function playTone(
    ctx: AudioContext,
    frequency: number,
    startOffset: number,
    duration: number,
    peakGain: number,
    type: OscillatorType = 'sine',
) {
    const now = ctx.currentTime + startOffset;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();

    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    oscillator.connect(gain);
    gain.connect(ctx.destination);

    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
}

/**
 * Émet un son synthétisé (Web Audio API, sans fichier externe) pour les événements de chat :
 * - `new_chat` : double carillon montant lors de l'initiation d'une conversation
 * - `incoming_message` : notification claire lors de la réception d'un nouveau message
 * - `outgoing_message` : léger bip doux de confirmation lors de l'envoi d'un message
 */
export function playChatSound(sound: ChatSoundType): void {
    try {
        const ctx = getAudioContext();
        if (!ctx) return;

        if (sound === 'new_chat') {
            playTone(ctx, 523.25, 0, 0.14, 0.16, 'triangle'); // C5
            playTone(ctx, 659.25, 0.11, 0.14, 0.16, 'triangle'); // E5
            playTone(ctx, 783.99, 0.22, 0.24, 0.18, 'triangle'); // G5
            return;
        }

        if (sound === 'incoming_message') {
            playTone(ctx, 659.25, 0, 0.11, 0.14, 'sine'); // E5
            playTone(ctx, 880.0, 0.09, 0.18, 0.15, 'sine'); // A5
            return;
        }

        // outgoing_message
        playTone(ctx, 587.33, 0, 0.08, 0.07, 'sine'); // D5
    } catch {
        // Autoplay bloqué ou environnement sans audio : ignorer silencieusement
    }
}

export function getChatPushPermission(): NotificationPermission | 'unsupported' {
    if (typeof window === 'undefined' || !('Notification' in window)) {
        return 'unsupported';
    }
    return window.Notification.permission;
}

export async function requestChatPushPermission(): Promise<NotificationPermission | 'unsupported'> {
    if (typeof window === 'undefined' || !('Notification' in window)) {
        return 'unsupported';
    }
    if (window.Notification.permission === 'granted' || window.Notification.permission === 'denied') {
        return window.Notification.permission;
    }
    try {
        return await window.Notification.requestPermission();
    } catch {
        return window.Notification.permission;
    }
}

export function sendChatPushNotification(options: {
    title: string;
    body: string;
    tag?: string;
    url?: string;
    onClick?: () => void;
}): boolean {
    if (typeof window === 'undefined' || !('Notification' in window)) {
        return false;
    }
    if (window.Notification.permission !== 'granted') {
        return false;
    }

    try {
        const notification = new window.Notification(options.title, {
            body: options.body,
            icon: '/images/logos/logo-icon.svg',
            badge: '/images/logos/logo-icon.svg',
            tag: options.tag,
        });

        notification.onclick = () => {
            window.focus();
            if (options.onClick) {
                options.onClick();
            } else if (options.url) {
                window.location.href = options.url;
            }
            notification.close();
        };

        return true;
    } catch {
        return false;
    }
}
