'use client'

import { useEffect, useState, useCallback } from 'react'
import { Check, LogOut } from 'lucide-react'

type Variant = 'success' | 'logout'

interface Props {
    message?: string
    subMessage?: string
    variant?: Variant
    onComplete: () => void
}

const SCHEME = {
    success: {
        circleGradient: 'linear-gradient(135deg, #15803d 0%, #22c55e 100%)',
        ringColor: 'rgba(34, 197, 94, 0.5)',
        glowStart: 'rgba(34, 197, 94, 0.25)',
        glowEnd: 'rgba(34, 197, 94, 0.45)',
        particleColors: ['#22c55e', '#4ade80', '#86efac', '#a3e635'],
    },
    logout: {
        circleGradient: 'linear-gradient(135deg, #991b1b 0%, #ef4444 100%)',
        ringColor: 'rgba(239, 68, 68, 0.5)',
        glowStart: 'rgba(239, 68, 68, 0.25)',
        glowEnd: 'rgba(239, 68, 68, 0.45)',
        particleColors: ['#ef4444', '#f87171', '#fca5a5', '#dc2626'],
    },
} as const

function makeParticles(colors: readonly string[]) {
    return [0, 45, 90, 135, 180, 225, 270, 315].map((angle, i) => ({
        angle,
        distance: 72 + (i % 3) * 14,
        color: colors[i % colors.length],
        size: 6 + (i % 3) * 3,
    }))
}

export function SuccessRedirectOverlay({
    message = 'Giriş Başarılı!',
    subMessage = 'Ana sayfaya yönlendiriliyorsunuz...',
    variant = 'success',
    onComplete,
}: Props) {
    const [mounted, setMounted] = useState(false)
    const [exiting, setExiting] = useState(false)

    const stableComplete = useCallback(() => {
        onComplete()
    }, [onComplete])

    useEffect(() => {
        const raf = requestAnimationFrame(() => setMounted(true))
        const t1 = setTimeout(() => setExiting(true), 1800)
        const t2 = setTimeout(stableComplete, 2300)
        return () => {
            cancelAnimationFrame(raf)
            clearTimeout(t1)
            clearTimeout(t2)
        }
    }, [stableComplete])

    const scheme = SCHEME[variant]
    const particles = makeParticles(scheme.particleColors)
    const Icon = variant === 'logout' ? LogOut : Check

    return (
        <>
            <style>{`
                @keyframes sv-bounce-in {
                    0%   { transform: scale(0.15) rotate(-15deg); opacity: 0; }
                    55%  { transform: scale(1.1) rotate(4deg); opacity: 1; }
                    75%  { transform: scale(0.96) rotate(-1deg); }
                    100% { transform: scale(1) rotate(0deg); opacity: 1; }
                }
                @keyframes sv-ring {
                    0%   { transform: scale(1);   opacity: 0.65; }
                    100% { transform: scale(2.6); opacity: 0;    }
                }
                @keyframes sv-particle {
                    0%   { transform: translate(0,0) scale(1);   opacity: 1; }
                    100% { transform: translate(var(--tx),var(--ty)) scale(0); opacity: 0; }
                }
                @keyframes sv-fade-up {
                    0%   { transform: translateY(16px); opacity: 0; }
                    100% { transform: translateY(0);    opacity: 1; }
                }
                @keyframes sv-dot {
                    0%, 80%, 100% { opacity: 0.25; transform: scale(0.75); }
                    40%           { opacity: 1;    transform: scale(1);     }
                }
                @keyframes sv-glow-pulse {
                    0%, 100% { box-shadow: 0 0 30px var(--sv-glow-start), 0 8px 48px var(--sv-glow-start); }
                    50%      { box-shadow: 0 0 60px var(--sv-glow-end),   0 8px 48px var(--sv-glow-end);   }
                }
            `}</style>

            <div
                style={{
                    position: 'fixed',
                    inset: 0,
                    zIndex: 9999,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'rgba(9, 9, 11, 0.88)',
                    backdropFilter: 'blur(18px)',
                    WebkitBackdropFilter: 'blur(18px)',
                    transition: 'opacity 0.45s ease',
                    opacity: mounted && !exiting ? 1 : 0,
                    pointerEvents: exiting ? 'none' : 'all',
                }}
            >
                {/* Icon area */}
                <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', width: 110, height: 110 }}>

                    {/* Ripple rings */}
                    {[0, 0.5, 1].map((delay, i) => (
                        <div
                            key={i}
                            style={{
                                position: 'absolute',
                                width: 88,
                                height: 88,
                                borderRadius: '50%',
                                border: `1.5px solid ${scheme.ringColor}`,
                                animation: `sv-ring 2.1s ease-out ${delay}s infinite`,
                            }}
                        />
                    ))}

                    {/* Particles */}
                    {particles.map((p, i) => {
                        const rad = (p.angle * Math.PI) / 180
                        const tx = Math.cos(rad) * p.distance
                        const ty = Math.sin(rad) * p.distance
                        return (
                            <div
                                key={i}
                                style={{
                                    position: 'absolute',
                                    width: p.size,
                                    height: p.size,
                                    borderRadius: '50%',
                                    background: p.color,
                                    '--tx': `${tx}px`,
                                    '--ty': `${ty}px`,
                                    animation: `sv-particle 0.75s cubic-bezier(0.25, 0.46, 0.45, 0.94) ${0.12 + i * 0.03}s both`,
                                } as React.CSSProperties}
                            />
                        )
                    })}

                    {/* Check/Logout circle */}
                    <div
                        style={{
                            width: 88,
                            height: 88,
                            borderRadius: '50%',
                            background: scheme.circleGradient,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            animation: 'sv-bounce-in 0.58s cubic-bezier(0.34, 1.56, 0.64, 1) both, sv-glow-pulse 2s ease-in-out 0.6s infinite',
                            '--sv-glow-start': scheme.glowStart,
                            '--sv-glow-end': scheme.glowEnd,
                            position: 'relative',
                            zIndex: 1,
                        } as React.CSSProperties}
                    >
                        <Icon size={44} color="white" strokeWidth={variant === 'logout' ? 2 : 3} />
                    </div>
                </div>

                {/* Text */}
                <div
                    style={{
                        textAlign: 'center',
                        marginTop: 32,
                        animation: 'sv-fade-up 0.45s ease 0.32s both',
                    }}
                >
                    <p style={{
                        color: '#fff',
                        fontSize: 21,
                        fontWeight: 700,
                        margin: 0,
                        letterSpacing: '-0.015em',
                    }}>
                        {message}
                    </p>
                    <p style={{
                        color: 'rgba(255,255,255,0.42)',
                        fontSize: 13,
                        marginTop: 7,
                        margin: '7px 0 0',
                        letterSpacing: '0.01em',
                    }}>
                        {subMessage}
                    </p>
                </div>

                {/* Loading dots */}
                <div
                    style={{
                        display: 'flex',
                        gap: 7,
                        marginTop: 22,
                        animation: 'sv-fade-up 0.45s ease 0.52s both',
                    }}
                >
                    {[0, 0.22, 0.44].map((delay, i) => (
                        <div
                            key={i}
                            style={{
                                width: 6,
                                height: 6,
                                borderRadius: '50%',
                                background: 'rgba(255,255,255,0.35)',
                                animation: `sv-dot 1.3s ease-in-out ${delay}s infinite`,
                            }}
                        />
                    ))}
                </div>
            </div>
        </>
    )
}
