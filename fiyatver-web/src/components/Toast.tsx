'use client';

import { useState, useCallback, useRef, createContext, useContext } from 'react';
import Image from 'next/image';
import { CheckCircle, AlertCircle, Info } from 'lucide-react';

export type ToastType = 'success' | 'error' | 'info' | 'loading' | 'custom';

export interface ToastAction {
    label: string;
    onClick: () => void;
}

export interface ToastOptions {
    type?: ToastType;
    duration?: number;
    action?: ToastAction;
    icon?: React.ReactNode;
    avatarUrl?: string; // Profil resmi veya avatar
    id?: string | number; // Aynı adayı güncellemek için (loading -> success)
}

interface Notification {
    id: string | number;
    message: string;
    type: ToastType;
    exiting: boolean;
    action?: ToastAction;
    icon?: React.ReactNode;
    avatarUrl?: string;
    duration: number;
}

interface ToastContextType {
    showToast: (message: string, optionsOrType?: ToastType | ToastOptions) => string | number;
    toastPromise: <T>(
        promise: Promise<T>,
        msgs: { loading: string; success: string | ((data: T) => string); error: string | ((err: unknown) => string) }
    ) => Promise<T>;
    dismissToast: () => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export function ToastProvider({ children }: { children: React.ReactNode }) {
    const [notif, setNotif] = useState<Notification | null>(null);
    const dismissTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
    const exitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    const dismissToast = useCallback(() => {
        if (dismissTimer.current) clearTimeout(dismissTimer.current);
        if (exitTimer.current) clearTimeout(exitTimer.current);

        setNotif(prev => prev ? { ...prev, exiting: true } : null);
        exitTimer.current = setTimeout(() => setNotif(null), 420);
    }, []);

    const showToast = useCallback((message: string, optionsOrType?: ToastType | ToastOptions) => {
        if (dismissTimer.current) clearTimeout(dismissTimer.current);
        if (exitTimer.current) clearTimeout(exitTimer.current);

        let type: ToastType = 'info';
        let options: ToastOptions = {};

        if (typeof optionsOrType === 'string') {
            type = optionsOrType;
        } else if (optionsOrType) {
            options = optionsOrType;
            type = options.type || 'info';
        }

        const duration = options.duration ?? 3400;
        const id = options.id ?? Date.now();

        // React state'i hemen güncelleyerek animasyonlu geçişi sağla (Island Morph)
        setNotif({
            id,
            message,
            type,
            exiting: false,
            action: options.action,
            icon: options.icon,
            avatarUrl: options.avatarUrl,
            duration,
        });

        // Haptic Feedback (Mobil Titreşim Desteği)
        if (typeof navigator !== 'undefined' && navigator.vibrate) {
            try {
                if (type === 'error') navigator.vibrate([50, 50, 50]);
                else if (type === 'success') navigator.vibrate([50]);
                else if (type !== 'loading') navigator.vibrate([20]); // Minimal geri bildirim
            } catch {
                // Tarayıcı desteklemiyorsa görmezden gel
            }
        }

        /* Loading sonsuza kadar açık kalır (update edilene veya manuel kapanana kadar) */
        if (type === 'loading' && !options.duration) return id;

        // Belli zaman sonra otomatik kapat
        dismissTimer.current = setTimeout(() => {
            setNotif(prev => prev ? { ...prev, exiting: true } : null);
            exitTimer.current = setTimeout(() => setNotif(null), 420);
        }, duration);

        return id;
    }, []);

    // Otomatik Promise çevirimi (Loading -> Success / Error)
    const toastPromise = useCallback(async <T,>(
        promise: Promise<T>,
        msgs: { loading: string; success: string | ((data: T) => string); error: string | ((err: unknown) => string) }
    ) => {
        const id = Date.now();
        showToast(msgs.loading, { type: 'loading', id });
        try {
            const data = await promise;
            showToast(
                typeof msgs.success === 'function' ? msgs.success(data) : msgs.success,
                { type: 'success', id }
            );
            return data;
        } catch (err) {
            showToast(
                typeof msgs.error === 'function' ? msgs.error(err) : msgs.error,
                { type: 'error', id }
            );
            throw err;
        }
    }, [showToast]);

    return (
        <ToastContext.Provider value={{ showToast, toastPromise, dismissToast }}>
            {children}

            {notif && (
                <div
                    className={`di di--${notif.type} ${notif.exiting ? 'di--out' : 'di--in'}`}
                    role="alert"
                    aria-live="polite"
                >
                    {/* ICON / AVATAR */}
                    <div className={`di__icon di__icon--${notif.type}`}>
                        {notif.avatarUrl ? (
                            <Image src={notif.avatarUrl} alt="Avatar" width={24} height={24} className="di__avatar" unoptimized />
                        ) : notif.icon ? (
                            notif.icon
                        ) : (
                            <>
                                {notif.type === 'loading' && <span className="di__spinner" />}
                                {notif.type === 'success' && <CheckCircle size={18} strokeWidth={2.5} />}
                                {notif.type === 'error' && <AlertCircle size={18} strokeWidth={2.5} />}
                                {notif.type === 'info' && <Info size={18} strokeWidth={2.5} />}
                            </>
                        )}
                    </div>

                    {/* MESSAGE */}
                    <span className="di__text">{notif.message}</span>

                    {/* ACTION BUTTON */}
                    {notif.action && (
                        <button
                            className="di__action"
                            onClick={() => {
                                notif.action?.onClick();
                                dismissToast();
                            }}
                        >
                            {notif.action.label}
                        </button>
                    )}
                </div>
            )}

            <style jsx global>{`
                /*
                 * Dynamic Island — Header'ın doğrudan uzantısı
                 */
                .di {
                    position: fixed;
                    top: 52px; /* GhHeader yüksekliğinin hemen arkası */
                    left: 50%;
                    z-index: 99;

                    display: flex;
                    align-items: center;
                    gap: 12px;
                    padding: 12px 24px 14px 20px;

                    background: rgba(0, 0, 0, 0.55);
                    backdrop-filter: blur(48px) saturate(300%) brightness(0.85);
                    -webkit-backdrop-filter: blur(48px) saturate(300%) brightness(0.85);
                    
                    border: 1px solid rgba(255, 255, 255, 0.03);
                    border-top: none;
                    border-radius: 0 0 99px 99px;

                    white-space: nowrap;
                    transform-origin: top center;
                    will-change: transform, opacity, width, box-shadow;
                    transition: transform 0.4s cubic-bezier(0.16, 1, 0.3, 1), 
                                opacity 0.4s cubic-bezier(0.16, 1, 0.3, 1),
                                box-shadow 0.4s ease,
                                background-color 0.4s ease;
                }

                /* 5. Gelişmiş Yanıp Sönen Glow (Pulsing Border Glow) */
                .di--success, .di--error {
                    border-color: transparent !important;
                }
                .di--success::after, .di--error::after {
                    content: "";
                    position: absolute;
                    inset: 0;
                    border-radius: inherit;
                    pointer-events: none;
                    z-index: -1;
                    border: 1px solid transparent; 
                    border-top: none;
                }

                .di--success::after {
                    box-shadow: 0 4px 24px rgba(0, 0, 0, 0.4), inset 0 0.5px 0 rgba(255, 255, 255, 0.05);
                    animation: di-pulse-success 1.1s ease-in-out infinite alternate;
                }

                .di--error::after {
                    box-shadow: 0 4px 24px rgba(0, 0, 0, 0.4), inset 0 0.5px 0 rgba(255, 255, 255, 0.05);
                    animation: di-pulse-error 1.1s ease-in-out infinite alternate;
                }

                @keyframes di-pulse-success {
                    0%   { 
                        border-color: rgba(16, 185, 129, 0.1);
                        box-shadow: 0 2px 14px rgba(0, 0, 0, 0.4), inset 0 0.5px 0 rgba(255, 255, 255, 0.05), 0 0 10px rgba(16, 185, 129, 0); 
                    }
                    100% { 
                        border-color: rgba(16, 185, 129, 0.8);
                        box-shadow: 0 4px 24px rgba(0, 0, 0, 0.4), inset 0 0.5px 0 rgba(255, 255, 255, 0.05), 0 0 24px rgba(16, 185, 129, 0.4); 
                    }
                }

                @keyframes di-pulse-error {
                    0%   { 
                        border-color: rgba(239, 68, 68, 0.1);
                        box-shadow: 0 2px 14px rgba(0, 0, 0, 0.4), inset 0 0.5px 0 rgba(255, 255, 255, 0.05), 0 0 10px rgba(239, 68, 68, 0); 
                    }
                    100% { 
                        border-color: rgba(239, 68, 68, 0.8);
                        box-shadow: 0 4px 24px rgba(0, 0, 0, 0.4), inset 0 0.5px 0 rgba(255, 255, 255, 0.05), 0 0 24px rgba(239, 68, 68, 0.4); 
                    }
                }

                .di--info, .di--loading, .di--custom {
                    box-shadow: 0 4px 24px rgba(0, 0, 0, 0.4), 
                                inset 0 0.5px 0 rgba(255, 255, 255, 0.05);
                }

                /* ── animasyonlar ── */
                .di--in  { animation: di-drop 0.55s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
                .di--out { animation: di-lift 0.36s cubic-bezier(0.4, 0, 1, 1)    forwards; }

                @keyframes di-drop {
                    0%   { opacity: 0; transform: translateX(-50%) translateY(-28px) scaleX(0.4) scaleY(0.15); }
                    65%  { opacity: 1; transform: translateX(-50%) translateY(5px)   scaleX(1.02) scaleY(1.02); }
                    100% { opacity: 1; transform: translateX(-50%) translateY(0)     scaleX(1) scaleY(1); }
                }
                @keyframes di-lift {
                    0%   { opacity: 1; transform: translateX(-50%) translateY(0)     scaleX(1) scaleY(1); }
                    100% { opacity: 0; transform: translateX(-50%) translateY(-24px) scaleX(0.45) scaleY(0.15); }
                }

                /* ── ikon ── */
                .di__icon { 
                    display: flex; 
                    align-items: center; 
                    justify-content: center; 
                    flex-shrink: 0; 
                    position: relative; 
                    width: 22px; 
                    height: 22px; 
                    transition: color 0.3s ease; 
                }
                .di__icon--success { color: #10b981; }
                .di__icon--error   { color: #ef4444; }
                .di__icon--info    { color: #60a5fa; }
                .di__icon--loading { color: rgba(255, 255, 255, 0.82); }

                /* 3. Özel Avatar */
                .di__avatar {
                    width: 24px;
                    height: 24px;
                    border-radius: 50%;
                    object-fit: cover;
                    border: 1.5px solid rgba(255, 255, 255, 0.12);
                    position: absolute;
                    box-shadow: 0 2px 8px rgba(0,0,0,0.5);
                }

                /* ── yükleniyor spinner ── */
                .di__spinner {
                    width: 18px; 
                    height: 18px; 
                    flex-shrink: 0;
                    border: 2px solid rgba(255, 255, 255, 0.12);
                    border-top-color: currentColor;
                    border-radius: 50%;
                    animation: di-spin 0.65s linear infinite;
                    position: absolute;
                }
                @keyframes di-spin { to { transform: rotate(360deg); } }

                /* ── metin ── */
                .di__text {
                    font-size: 0.86rem;
                    font-weight: 650;
                    color: var(--fg-primary, rgba(255, 255, 255, 0.95));
                    letter-spacing: 0.01em;
                    transition: color 0.3s ease;
                }

                /* 1. İşlem (Action) Butonu */
                .di__action {
                    font-size: 0.78rem;
                    font-weight: 700;
                    color: rgba(255, 255, 255, 0.75);
                    background: rgba(255, 255, 255, 0.08);
                    border: 1px solid rgba(255, 255, 255, 0.05);
                    border-radius: 99px;
                    padding: 5px 12px;
                    margin-left: 8px;
                    cursor: pointer;
                    transition: all 0.25s ease;
                }
                .di__action:hover {
                    color: #fff;
                    background: rgba(255, 255, 255, 0.15);
                    transform: scale(1.03);
                }
                .di__action:active {
                    transform: scale(0.96);
                }

                /* ── açık tema ── */
                [data-theme='light'] .di {
                    background: rgba(255, 255, 255, 0.96);
                    backdrop-filter: blur(24px) saturate(160%);
                    -webkit-backdrop-filter: blur(24px) saturate(160%);
                    box-shadow: 0 10px 30px -8px rgba(20, 20, 18, 0.14), 0 2px 6px rgba(20, 20, 18, 0.05);
                    border-color: rgba(24, 24, 21, 0.12);
                }
                [data-theme='light'] .di--success {
                    box-shadow: 0 10px 30px -8px rgba(20, 20, 18, 0.14);
                    border-color: rgba(4, 120, 87, 0.28) !important;
                }
                [data-theme='light'] .di--error {
                    box-shadow: 0 10px 30px -8px rgba(20, 20, 18, 0.14);
                    border-color: rgba(185, 28, 28, 0.28) !important;
                }
                [data-theme='light'] .di--success::after,
                [data-theme='light'] .di--error::after {
                    animation: none;
                    box-shadow: none;
                    border: none;
                }
                [data-theme='light'] .di__icon--success { color: #047857; }
                [data-theme='light'] .di__icon--error   { color: #b91c1c; }
                [data-theme='light'] .di__icon--info    { color: #1d4ed8; }
                [data-theme='light'] .di__icon--loading { color: #141412; }
                
                [data-theme='light'] .di__avatar {
                     border-color: rgba(24, 24, 21, 0.12);
                     box-shadow: 0 2px 8px rgba(20, 20, 18, 0.1);
                }

                [data-theme='light'] .di__action {
                    color: #141412;
                    background: #f3f2ee;
                    border-color: rgba(24, 24, 21, 0.12);
                }
                [data-theme='light'] .di__action:hover {
                    color: #141412;
                    background: #eae8e1;
                }
                [data-theme='light'] .di__text { color: #141412; }
            `}</style>
        </ToastContext.Provider>
    );
}

export function useToast() {
    const context = useContext(ToastContext);
    if (!context) throw new Error('useToast must be used within ToastProvider');
    return context;
}
