'use client'

import { useState, useEffect, useActionState, Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { signup, signInWithGoogle } from '@/actions/auth'
import { resolveAuthErrorMessage, sanitizeNextPath } from '@/lib/auth-shared'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { AnimatedCharacters } from '@/components/ui/animated-characters'
import { useToast } from '@/components/Toast'
import { Eye, EyeOff, Tag, CheckCircle2, Check, Loader2 } from 'lucide-react'

type AuthActionState = {
    error?: string
    success?: boolean
    message?: string
    redirectTo?: string
} | null

const GOOGLE_AUTH_ENABLED = process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === 'true'

function RegisterForm() {
    const searchParams = useSearchParams()
    const errorParam = resolveAuthErrorMessage(searchParams.get('error'))
    const [state, formAction, isPending] = useActionState<AuthActionState, FormData>(signup, null)
    const { showToast } = useToast()

    const [uiState, setUiState] = useState({
        showPassword: false,
        showConfirm: false,
        password: '',
        confirm: '',
        isTypingEmail: false,
        clientError: null as string | null
    })

    useEffect(() => {
        if (state?.success) {
            showToast('Kayıt başarılı! Yönlendiriliyorsunuz...', 'success')
            sessionStorage.setItem('fv_just_logged_in', '1')
            window.location.href = sanitizeNextPath(state.redirectTo)
        }
    }, [state, showToast])

    useEffect(() => {
        if (state?.error) {
            showToast(state.error, 'error')
        }
    }, [state?.error, showToast])

    useEffect(() => {
        if (errorParam) {
            showToast(errorParam, 'error')
        }
    }, [errorParam, showToast])

    const onSubmit = (e: React.FormEvent<HTMLFormElement>) => {
        const formData = new FormData(e.currentTarget)
        const pw = formData.get('password') as string
        const pwConfirm = formData.get('passwordConfirm') as string

        if (pw !== pwConfirm) {
            e.preventDefault()
            setUiState(s => ({ ...s, clientError: 'Şifreler eşleşmiyor.' }))
            showToast('Şifreler eşleşmiyor.', 'error')
        } else if (pw.length < 8) {
            e.preventDefault()
            setUiState(s => ({ ...s, clientError: 'Şifreniz en az 8 karakter olmalıdır.' }))
            showToast('Şifreniz en az 8 karakter olmalıdır.', 'error')
        } else {
            setUiState(s => ({ ...s, clientError: null }))
            showToast('Kayıt olunuyor...', 'loading')
        }
    }
    const displayError = uiState.clientError || state?.error || errorParam

    return (
        <>
            <div className="min-h-screen grid lg:grid-cols-2">
                {/* Sol - Animasyonlu Panel */}
                <div className="relative hidden lg:flex flex-col justify-between bg-gradient-to-br from-[#09090b] via-[#18181b] to-[#27272a] p-12 text-white overflow-hidden">
                    {/* Logo */}
                    <div className="relative z-20">
                        <Link href="/" className="flex items-center gap-2 text-xl font-bold tracking-tight">
                            <div className="size-9 rounded-xl bg-white/10 backdrop-blur-sm flex items-center justify-center">
                                <Tag className="size-4 rotate-[-45deg]" />
                            </div>
                            <span>FiyatVer.</span>
                        </Link>
                    </div>

                    {/* Karakterler */}
                    <div className="relative z-20 flex items-end justify-center h-[500px]">
                        <AnimatedCharacters
                            isTyping={uiState.isTypingEmail}
                            isPasswordVisible={uiState.showPassword}
                            hasPassword={uiState.password.length > 0}
                        />
                    </div>

                    {/* Özellikler */}
                    <div className="relative z-20 space-y-3">
                        {[
                            'Araç fiyatlarını karşılaştır',
                            'Favori araçlarını kaydet',
                            'Fiyat değişimlerini takip et',
                        ].map((item) => (
                            <div key={item} className="flex items-center gap-3 text-sm text-white/80">
                                <CheckCircle2 className="size-4 text-white/60 shrink-0" />
                                <span>{item}</span>
                            </div>
                        ))}
                    </div>

                    {/* Dekoratif elementler */}
                    <div className="absolute top-1/4 right-1/4 size-64 bg-white/10 rounded-full blur-3xl" />
                    <div className="absolute bottom-1/4 left-1/4 size-96 bg-white/5 rounded-full blur-3xl" />
                    <div className="absolute inset-0 opacity-5"
                        style={{ backgroundImage: 'radial-gradient(circle, white 1px, transparent 1px)', backgroundSize: '24px 24px' }}
                    />
                </div>

                {/* Sağ - Kayıt Formu */}
                <div className="flex items-center justify-center p-8 bg-background overflow-y-auto">
                    <div className="w-full max-w-[420px] py-8">
                        {/* Mobil Logo */}
                        <div className="lg:hidden flex items-center justify-center gap-2 text-lg font-semibold mb-12">
                            <div className="size-8 rounded-lg bg-white/10 flex items-center justify-center">
                                <Tag className="size-4 text-white rotate-[-45deg]" />
                            </div>
                            <span>FiyatVer.</span>
                        </div>

                        {/* Başlık */}
                        <div className="text-center mb-10">
                            <h1 className="text-3xl font-bold tracking-tight mb-2 text-foreground">Hesap Oluştur</h1>
                            <p className="text-muted-foreground text-sm">Ücretsiz hesap oluşturmak için bilgilerini gir</p>
                        </div>

                        {/* Başarılı kayıt mesajı (email doğrulama gerekli) */}
                        {state?.message ? (
                            <>
                                <style>{`
                                @keyframes reg-success-in {
                                    0%   { opacity: 0; transform: scale(0.9) translateY(10px); }
                                    60%  { transform: scale(1.02) translateY(-2px); }
                                    100% { opacity: 1; transform: scale(1) translateY(0); }
                                }
                                @keyframes reg-icon-in {
                                    0%   { opacity: 0; transform: scale(0.3) rotate(-15deg); }
                                    60%  { transform: scale(1.15) rotate(5deg); }
                                    100% { opacity: 1; transform: scale(1) rotate(0deg); }
                                }
                                @keyframes reg-text-in {
                                    0%   { opacity: 0; transform: translateY(8px); }
                                    100% { opacity: 1; transform: translateY(0); }
                                }
                            `}</style>
                                <div
                                    className="p-6 text-sm text-emerald-400 bg-emerald-950/20 border border-emerald-900/30 rounded-xl text-center"
                                    style={{ animation: 'reg-success-in 0.5s cubic-bezier(0.34, 1.56, 0.64, 1) both' }}
                                >
                                    <div style={{ animation: 'reg-icon-in 0.55s cubic-bezier(0.34, 1.56, 0.64, 1) 0.1s both' }}>
                                        <CheckCircle2 className="size-12 mx-auto mb-3 text-emerald-400" />
                                    </div>
                                    <p className="font-bold text-base mb-2" style={{ animation: 'reg-text-in 0.4s ease 0.3s both', opacity: 0 }}>
                                        Kayıt Başarılı!
                                    </p>
                                    <p className="text-emerald-400/80 leading-relaxed" style={{ animation: 'reg-text-in 0.4s ease 0.45s both', opacity: 0 }}>
                                        {state.message}
                                    </p>
                                    <Link
                                        href="/login"
                                        className="mt-4 inline-flex items-center gap-1.5 text-white/60 hover:text-white transition-colors font-medium text-sm"
                                        style={{ animation: 'reg-text-in 0.4s ease 0.6s both', opacity: 0 }}
                                    >
                                        Giriş sayfasına dön →
                                    </Link>
                                </div>
                            </>
                        ) : (
                            <>
                                {/* Hata Mesajı */}
                                {displayError && (
                                    <div className="p-3 text-sm text-red-400 bg-red-950/20 border border-red-900/30 rounded-lg mb-6">
                                        {displayError}
                                    </div>
                                )}

                                {/* Form */}
                                <form action={formAction} onSubmit={onSubmit} className="space-y-5">
                                    <div className="space-y-2">
                                        <Label htmlFor="fullName" className="text-sm font-medium text-foreground">Ad Soyad</Label>
                                        <Input
                                            id="fullName"
                                            name="fullName"
                                            type="text"
                                            placeholder="Adınız Soyadınız"
                                            required
                                            disabled={isPending}
                                            className="h-12 bg-background border-border/60 focus:border-white/50 focus-visible:ring-white/20"
                                        />
                                    </div>

                                    <div className="space-y-2">
                                        <Label htmlFor="email" className="text-sm font-medium text-foreground">E-posta Adresi</Label>
                                        <Input
                                            id="email"
                                            name="email"
                                            type="email"
                                            placeholder="ornek@mail.com"
                                            required
                                            disabled={isPending}
                                            onFocus={() => setUiState(s => ({ ...s, isTypingEmail: true }))}
                                            onBlur={() => setUiState(s => ({ ...s, isTypingEmail: false }))}
                                            className="h-12 bg-background border-border/60 focus:border-white/50 focus-visible:ring-white/20"
                                        />
                                    </div>

                                    <div className="space-y-2">
                                        <Label htmlFor="password" className="text-sm font-medium text-foreground">Şifre</Label>
                                        <div className="relative">
                                            <Input
                                                id="password"
                                                name="password"
                                                type={uiState.showPassword ? 'text' : 'password'}
                                                placeholder="En az 8 karakter"
                                                value={uiState.password}
                                                onChange={(e) => setUiState(s => ({ ...s, password: e.target.value }))}
                                                required
                                                minLength={8}
                                                disabled={isPending}
                                                className="h-12 pr-10 bg-background border-border/60 focus:border-white/50 focus-visible:ring-white/20"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setUiState(s => ({ ...s, showPassword: !s.showPassword }))}
                                                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                                            >
                                                {uiState.showPassword ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
                                            </button>
                                        </div>
                                    </div>

                                    <div className="space-y-2">
                                        <Label htmlFor="passwordConfirm" className="text-sm font-medium text-foreground">Şifreyi Onayla</Label>
                                        <div className="relative">
                                            <Input
                                                id="passwordConfirm"
                                                name="passwordConfirm"
                                                type={uiState.showConfirm ? 'text' : 'password'}
                                                placeholder="Şifrenizi tekrar girin"
                                                value={uiState.confirm}
                                                onChange={(e) => setUiState(s => ({ ...s, confirm: e.target.value }))}
                                                required
                                                minLength={8}
                                                disabled={isPending}
                                                className="h-12 pr-10 bg-background border-border/60 focus:border-white/50 focus-visible:ring-white/20"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setUiState(s => ({ ...s, showConfirm: !s.showConfirm }))}
                                                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
                                            >
                                                {uiState.showConfirm ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
                                            </button>
                                        </div>
                                        {uiState.confirm.length > 0 && uiState.password !== uiState.confirm && (
                                            <p className="text-xs text-red-400 mt-1">Şifreler eşleşmiyor</p>
                                        )}
                                    </div>

                                    <Button
                                        type="submit"
                                        className="w-full h-12 text-base font-semibold bg-white text-zinc-900 hover:bg-white/90 transition-all"
                                        size="lg"
                                        disabled={isPending}
                                    >
                                        {isPending ? (
                                            <span className="flex items-center gap-2">
                                                <Loader2 className="size-4 animate-spin text-zinc-400" />
                                                <span>Kayıt Olunuyor</span>
                                                <Check className="size-4 text-emerald-500" />
                                            </span>
                                        ) : 'Kayıt Ol'}
                                    </Button>
                                </form>

                                {GOOGLE_AUTH_ENABLED && (
                                    <>
                                        {/* Ayırıcı */}
                                        <div className="relative my-6">
                                            <div className="absolute inset-0 flex items-center">
                                                <span className="w-full border-t border-border/40" />
                                            </div>
                                            <div className="relative flex justify-center text-xs uppercase">
                                                <span className="bg-background px-2 text-muted-foreground">veya</span>
                                            </div>
                                        </div>

                                        {/* Google Kayıt */}
                                        <form action={signInWithGoogle}>
                                            <Button
                                                variant="outline"
                                                className="w-full h-12 bg-background border-border/60 hover:bg-accent text-foreground"
                                                type="submit"
                                            >
                                                <svg className="mr-2 size-5" viewBox="0 0 24 24">
                                                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                                                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                                                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                                                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                                                </svg>
                                                Google ile Kayıt Ol
                                            </Button>
                                        </form>
                                    </>
                                )}
                            </>
                        )}

                        {/* Giriş Linki */}
                        {!state?.message && (
                            <div className="text-center text-sm text-muted-foreground mt-8">
                                Zaten hesabın var mı?{' '}
                                <Link href="/login" className="text-foreground font-medium hover:underline">
                                    Giriş Yap
                                </Link>
                            </div>
                        )}

                        {/* Gizlilik notu */}
                        <p className="text-center text-xs text-muted-foreground mt-6 px-4">
                            Kayıt olarak{' '}
                            <Link href="#" className="underline hover:text-foreground">Kullanım Koşulları</Link>
                            {' '}ve{' '}
                            <Link href="#" className="underline hover:text-foreground">Gizlilik Politikası</Link>
                            &apos;nı kabul etmiş olursun.
                        </p>
                    </div>
                </div>
            </div>
        </>
    )
}

export default function RegisterPage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen flex items-center justify-center bg-background">
                <div className="text-muted-foreground">Yükleniyor...</div>
            </div>
        }>
            <RegisterForm />
        </Suspense>
    )
}
