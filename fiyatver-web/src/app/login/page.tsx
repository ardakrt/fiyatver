'use client'

import { useState, useEffect, useRef, Suspense, useActionState } from 'react'
import { useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { login, forgotPassword } from '@/actions/auth'
import { resolveAuthErrorMessage, resolveAuthInfoMessage, sanitizeNextPath } from '@/lib/auth-shared'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { AnimatedCharacters } from '@/components/ui/animated-characters'
import { Eye, EyeOff, Tag, Check, Loader2 } from 'lucide-react'
import { useToast } from '@/components/Toast'

type AuthActionState = {
    error?: string
    success?: boolean
    message?: string
    redirectTo?: string
} | null

const GOOGLE_AUTH_ENABLED = process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === 'true'

function LoginForm() {
    const searchParams = useSearchParams()
    const message = resolveAuthInfoMessage(searchParams.get('message'))
    const errorParam = resolveAuthErrorMessage(searchParams.get('error'))
    const nextParam = sanitizeNextPath(searchParams.get('next'))
    const [state, formAction, isPending] = useActionState<AuthActionState, FormData>(login, null)
    const { showToast } = useToast()
    const wasPending = useRef(false)

    const [showPassword, setShowPassword] = useState(false)
    const [password, setPassword] = useState('')
    const [isTypingEmail, setIsTypingEmail] = useState(false)
    const [email, setEmail] = useState('')
    const [resetMessage, setResetMessage] = useState('')
    const [resetError, setResetError] = useState('')
    const [isResetting, setIsResetting] = useState(false)

    /* loading notification while form is submitting */
    useEffect(() => {
        if (isPending && !wasPending.current) {
            showToast('Giriş yapılıyor...', 'loading')
        }
        if (!isPending && wasPending.current && state?.error) {
            showToast(state.error, 'error')
        }
        wasPending.current = isPending
    }, [isPending, state, showToast])

    /* redirect after success */
    useEffect(() => {
        if (state?.success) {
            sessionStorage.setItem('fv_just_logged_in', '1')
            window.location.href = sanitizeNextPath(state.redirectTo)
        }
    }, [state])

    const handleForgotPassword = async (e: React.MouseEvent) => {
        if (email) {
            e.preventDefault();
            setIsResetting(true);
            setResetMessage('');
            setResetError('');

            const formData = new FormData();
            formData.append('email', email);

            try {
                const result = await forgotPassword(null, formData);
                if (result?.error) {
                    setResetError(result.error);
                } else if (result?.message) {
                    setResetMessage(result.message);
                }
            } catch {
                setResetError('Bir hata oluştu.');
            } finally {
                setIsResetting(false);
            }
        }
    }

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
                            isTyping={isTypingEmail}
                            isPasswordVisible={showPassword}
                            hasPassword={password.length > 0}
                        />
                    </div>

                    {/* Alt linkler */}
                    <div className="relative z-20 flex items-center gap-8 text-sm text-white/60">
                        <Link href="/gizlilik" className="hover:text-white transition-colors">Gizlilik Politikası</Link>
                        <Link href="/kullanim-kosullari" className="hover:text-white transition-colors">Kullanım Koşulları</Link>
                        <a href="mailto:ardakarataskisisel@gmail.com" className="hover:text-white transition-colors">İletişim</a>
                    </div>

                    {/* Dekoratif elementler */}
                    <div className="absolute top-1/4 right-1/4 size-64 bg-white/10 rounded-full blur-3xl" />
                    <div className="absolute bottom-1/4 left-1/4 size-96 bg-white/5 rounded-full blur-3xl" />
                    <div className="absolute inset-0 opacity-5"
                        style={{ backgroundImage: 'radial-gradient(circle, white 1px, transparent 1px)', backgroundSize: '24px 24px' }}
                    />
                </div>

                {/* Sağ - Giriş Formu */}
                <div className="flex items-center justify-center p-8 bg-background">
                    <div className="w-full max-w-[420px]">
                        {/* Mobil Logo */}
                        <div className="lg:hidden flex items-center justify-center gap-2 text-lg font-semibold mb-12">
                            <div className="size-8 rounded-lg bg-white/10 flex items-center justify-center">
                                <Tag className="size-4 text-white rotate-[-45deg]" />
                            </div>
                            <span>FiyatVer.</span>
                        </div>

                        {/* Başlık */}
                        <div className="text-center mb-10">
                            <h1 className="text-3xl font-bold tracking-tight mb-2 text-foreground">Tekrar Hoş Geldin!</h1>
                            <p className="text-muted-foreground text-sm">Hesabına giriş yapmak için bilgilerini gir</p>
                        </div>

                        {/* Hata Mesajı */}
                        {(state?.error || resetError || errorParam) && (
                            <div className="p-3 text-sm text-red-400 bg-red-950/20 border border-red-900/30 rounded-lg mb-6">
                                {state?.error || resetError || errorParam}
                            </div>
                        )}

                        {/* Bilgi Mesajı (register'dan gelince veya şifre sıfırlama) */}
                        {(message || resetMessage) && (
                            <div className="p-3 text-sm text-emerald-400 bg-emerald-950/20 border border-emerald-900/30 rounded-lg mb-6">
                                {resetMessage || message || ''}
                            </div>
                        )}

                        {/* Form */}
                        <form action={formAction} className="space-y-5">
                            <input type="hidden" name="next" value={nextParam} />
                            <div className="space-y-2">
                                <Label htmlFor="email" className="text-sm font-medium text-foreground">E-posta Adresi</Label>
                                <Input
                                    id="email"
                                    name="email"
                                    type="email"
                                    placeholder="ornek@mail.com"
                                    autoComplete="off"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    required
                                    disabled={isPending}
                                    onFocus={() => setIsTypingEmail(true)}
                                    onBlur={() => setIsTypingEmail(false)}
                                    className="h-12 bg-background border-border/60 focus:border-white/50 focus-visible:ring-white/20"
                                />
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="password" className="text-sm font-medium text-foreground">Şifre</Label>
                                <div className="relative">
                                    <Input
                                        id="password"
                                        name="password"
                                        type={showPassword ? 'text' : 'password'}
                                        placeholder="••••••••"
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        required
                                        disabled={isPending}
                                        className="h-12 pr-10 bg-background border-border/60 focus:border-white/50 focus-visible:ring-white/20"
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

                            <div className="flex items-center justify-between">
                                <div className="flex items-center space-x-2">
                                    <Checkbox
                                        id="remember"
                                        name="remember"
                                        value="true"
                                        className="border-white/30 data-[state=checked]:bg-white data-[state=checked]:text-zinc-900"
                                    />
                                    <Label htmlFor="remember" className="text-sm font-normal cursor-pointer text-muted-foreground">
                                        Beni hatırla
                                    </Label>
                                </div>
                                <Link
                                    href="/forgot-password"
                                    onClick={handleForgotPassword}
                                    className="text-sm text-foreground/60 hover:text-foreground transition-colors font-medium flex items-center gap-2"
                                >
                                    {isResetting && <Loader2 className="size-3 animate-spin" />}
                                    Şifremi Unuttum
                                </Link>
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
                                        <span>Giriş Yapılıyor</span>
                                        <Check className="size-4 text-emerald-500" />
                                    </span>
                                ) : 'Giriş Yap'}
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

                                {/* Google Giriş */}
                                <Button
                                    asChild
                                    variant="outline"
                                    className="w-full h-12 bg-background border-border/60 hover:bg-accent text-foreground"
                                >
                                    <a href={`/api/auth/google/start?next=${encodeURIComponent(nextParam)}`}>
                                        <svg className="mr-2 size-5" viewBox="0 0 24 24">
                                            <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                                            <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                                            <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                                            <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                                        </svg>
                                        Google ile Giriş Yap
                                    </a>
                                </Button>
                            </>
                        )}

                        {/* Kayıt Ol Linki */}
                        <div className="text-center text-sm text-muted-foreground mt-8">
                            Hesabın yok mu?{' '}
                            <Link href="/register" className="text-foreground font-medium hover:underline">
                                Kayıt Ol
                            </Link>
                        </div>
                    </div>
                </div>
            </div>
        </>
    )
}

export default function LoginPage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen flex items-center justify-center bg-background">
                <div className="text-muted-foreground">Yükleniyor...</div>
            </div>
        }>
            <LoginForm />
        </Suspense>
    )
}
