'use client'

import { useActionState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { forgotPassword } from '@/actions/auth'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tag, Loader2, ArrowLeft } from 'lucide-react'
import { useToast } from '@/components/Toast'

export default function ForgotPasswordPage() {
    const [state, formAction, isPending] = useActionState(forgotPassword, null)
    const { showToast } = useToast()
    const prevState = useRef(state)

    /* ── toast bildirimleri ── */
    useEffect(() => {
        if (state === prevState.current) return
        prevState.current = state
        if (state?.error) showToast(state.error, 'error')
        if (state?.message) showToast(state.message, 'success')
    }, [state, showToast])

    useEffect(() => {
        if (isPending) showToast('Gönderiliyor...', 'loading')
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
                    <h1 className="text-3xl font-bold tracking-tight mb-2 text-foreground">Şifremi Unuttum</h1>
                    <p className="text-muted-foreground text-sm">
                        E-posta adresinizi girin, size şifre sıfırlama bağlantısı gönderelim.
                    </p>
                </div>

                {/* Hata Mesajı */}
                {state?.error && (
                    <div className="p-3 text-sm text-[var(--accent-danger)] bg-[var(--accent-danger-soft)] border border-[var(--accent-danger)]/30 rounded-lg mb-6">
                        {state.error}
                    </div>
                )}

                {/* Bilgi Mesajı */}
                {state?.message && (
                    <div className="p-3 text-sm text-[var(--accent-success)] bg-[var(--accent-success-soft)] border border-[var(--accent-success)]/30 rounded-lg mb-6">
                        {state.message}
                    </div>
                )}

                {/* Form */}
                <form action={formAction} className="space-y-5">
                    <div className="space-y-2">
                        <Label htmlFor="email" className="text-sm font-medium text-foreground">E-posta Adresi</Label>
                        <Input
                            id="email"
                            name="email"
                            type="email"
                            placeholder="ornek@mail.com"
                            autoComplete="email"
                            required
                            disabled={isPending}
                            className="h-12 bg-background border-border/60 focus:border-foreground/50 focus-visible:ring-foreground/20"
                        />
                    </div>

                    <Button
                        type="submit"
                        className="w-full h-12 text-base font-semibold bg-foreground text-background hover:bg-foreground/90 transition-all"
                        size="lg"
                        disabled={isPending}
                    >
                        {isPending ? (
                            <span className="flex items-center gap-2">
                                <Loader2 className="size-4 animate-spin" />
                                <span>Gönderiliyor</span>
                            </span>
                        ) : 'Gönder'}
                    </Button>
                </form>

                {/* Geri Dön Linki */}
                <div className="text-center mt-8">
                    <Link href="/login" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground font-medium transition-colors">
                        <ArrowLeft className="size-4" />
                        Giriş ekranına dön
                    </Link>
                </div>
            </div>
        </div>
    )
}
