'use client'

import { useActionState, useState, useEffect, useRef } from 'react'
import { resetPassword } from '@/actions/auth'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Eye, EyeOff, Tag, Loader2, Check } from 'lucide-react'
import { useToast } from '@/components/Toast'

export default function ResetPasswordPage() {
    const [state, formAction, isPending] = useActionState(resetPassword, null)
    const [showPassword, setShowPassword] = useState(false)
    const [currentPassword, setCurrentPassword] = useState('')
    const [password, setPassword] = useState('')
    const { showToast } = useToast()
    const prevState = useRef(state)

    /* ── toast bildirimleri ── */
    useEffect(() => {
        if (state === prevState.current) return
        prevState.current = state
        if (state?.error) showToast(state.error, 'error')
    }, [state, showToast])

    useEffect(() => {
        if (isPending) showToast('Şifre güncelleniyor...', 'loading')
    }, [isPending, showToast])

    return (
        <div className="min-h-screen flex items-center justify-center p-8 bg-background">
            <div className="w-full max-w-[420px]">
                {/* Logo */}
                <div className="flex items-center justify-center gap-2 text-lg font-semibold mb-12 text-foreground">
                    <div className="size-8 rounded-lg bg-foreground text-background flex items-center justify-center">
                        <Tag className="size-4 rotate-[-45deg]" />
                    </div>
                    <span>FiyatVer.</span>
                </div>

                {/* Başlık */}
                <div className="text-center mb-10">
                    <h1 className="text-3xl font-bold tracking-tight mb-2 text-foreground">Yeni Şifre Belirle</h1>
                    <p className="text-muted-foreground text-sm">
                        Lütfen yeni şifrenizi girin.
                    </p>
                </div>

                {/* Hata Mesajı */}
                {state?.error && (
                    <div className="p-3 text-sm text-[var(--accent-danger)] bg-[var(--accent-danger-soft)] border border-[var(--accent-danger)]/30 rounded-lg mb-6">
                        {state.error}
                    </div>
                )}

                {/* Form */}
                <form action={formAction} className="space-y-5">
                    <div className="space-y-2">
                        <Label htmlFor="currentPassword" className="text-sm font-medium text-foreground">Mevcut Şifre</Label>
                        <Input
                            id="currentPassword"
                            name="currentPassword"
                            type="password"
                            placeholder="Mevcut şifrenizi girin"
                            value={currentPassword}
                            onChange={(e) => setCurrentPassword(e.target.value)}
                            disabled={isPending}
                            maxLength={128}
                            autoComplete="current-password"
                            className="h-12 bg-background border-border/60 focus:border-zinc-500 focus-visible:ring-zinc-500/20"
                        />
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="password" className="text-sm font-medium text-foreground">Yeni Şifre</Label>
                        <div className="relative">
                            <Input
                                id="password"
                                name="password"
                                type={showPassword ? 'text' : 'password'}
                                placeholder="En az 8 karakter"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                                disabled={isPending}
                                minLength={8}
                                maxLength={128}
                                autoComplete="new-password"
                                className="h-12 pr-10 bg-background border-border/60 focus:border-zinc-500 focus-visible:ring-zinc-500/20"
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                            >
                                {showPassword ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
                            </button>
                        </div>
                    </div>

                    <Button
                        type="submit"
                        className="w-full h-12 text-base font-semibold bg-foreground text-background hover:bg-foreground/90 transition-all"
                        size="lg"
                        disabled={isPending}
                    >
                        {isPending ? (
                            <span className="flex items-center gap-2">
                                <Loader2 className="size-4 animate-spin opacity-70" />
                                <span>Güncelleniyor</span>
                                <Check className="size-4 text-emerald-500" />
                            </span>
                        ) : 'Şifreyi Güncelle'}
                    </Button>
                </form>
            </div>
        </div>
    )
}
