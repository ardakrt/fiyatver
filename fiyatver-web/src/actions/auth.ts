'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import {
  createSessionForUser,
  getCurrentUser,
  hashPassword,
  revokeCurrentSession,
  revokeOtherSessions,
  verifyPassword,
} from '@/lib/auth';
import { sanitizeNextPath } from '@/lib/auth-shared';
import { rateLimit } from '@/lib/rate-limit';
import { getServerActionClientIp } from '@/lib/request-ip';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export interface AuthActionResult {
  error?: string;
  message?: string;
  success?: boolean;
  redirectTo?: string;
}

export async function login(_prevState: unknown, formData: FormData): Promise<AuthActionResult> {
  void _prevState;

  const ip = await getServerActionClientIp();
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  const password = String(formData.get('password') ?? '');
  const remember = formData.get('remember') === 'true';
  const nextPath = sanitizeNextPath(formData.get('next'));

  if (!rateLimit.check(ip, 15, 'auth:login:ip') || (email && !rateLimit.check(email, 10, 'auth:login:email'))) {
    return { error: 'Çok fazla giriş denemesi yapıldı. Lütfen bir dakika bekleyip tekrar deneyin.' };
  }

  if (!EMAIL_PATTERN.test(email) || !password) {
    return { error: 'Lütfen geçerli bir e-posta adresi ve şifre girin.' };
  }

  try {
    const profile = await prisma.profile.findUnique({
      where: { email },
      select: { id: true, passwordHash: true },
    });

    if (!profile || !verifyPassword(password, profile.passwordHash)) {
      return { error: 'E-posta adresi veya şifre hatalı. Lütfen tekrar deneyin.' };
    }

    await createSessionForUser(profile.id, { remember });
  } catch (err) {
    console.error('[auth/login] database error:', err);
    return { error: 'Kimlik doğrulama sunucusuna şu an ulaşılamıyor. Lütfen tekrar deneyin.' };
  }

  revalidatePath('/profil');
  revalidatePath('/favorilerim');
  return { success: true, redirectTo: nextPath };
}

export async function signup(_prevState: unknown, formData: FormData): Promise<AuthActionResult> {
  void _prevState;

  const ip = await getServerActionClientIp();
  if (!rateLimit.check(ip, 8, 'auth:signup:ip', 10 * 60 * 1000)) {
    return { error: 'Çok fazla kayıt denemesi yapıldı. Lütfen biraz bekleyip tekrar deneyin.' };
  }

  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  const password = String(formData.get('password') ?? '');
  const fullName = String(formData.get('fullName') ?? '').trim().slice(0, 100);

  if (!EMAIL_PATTERN.test(email)) {
    return { error: 'Lütfen geçerli bir e-posta adresi girin.' };
  }
  if (password.length < 8) {
    return { error: 'Şifreniz en az 8 karakter olmalıdır.' };
  }

  const avatarLabel = fullName || email.split('@')[0] || 'U';
  const defaultAvatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(avatarLabel)}&background=random`;

  try {
    const existing = await prisma.profile.findUnique({
      where: { email },
      select: { id: true },
    });
    if (existing) {
      return {
        error: 'Kayıt işlemi tamamlanamadı. E-posta adresinizi kontrol edin veya giriş yapmayı deneyin.',
      };
    }

    const passwordHash = hashPassword(password);
    const created = await prisma.profile.create({
      data: {
        email,
        passwordHash,
        fullName: fullName || null,
        avatarUrl: defaultAvatar,
        role: 'user',
      },
      select: { id: true },
    });

    await createSessionForUser(created.id, { remember: true });
  } catch (err) {
    console.error('[auth/signup] database error:', err);
    return { error: 'Kayıt işlemi sırasında bir hata oluştu. Lütfen tekrar deneyin.' };
  }

  revalidatePath('/profil');
  revalidatePath('/favorilerim');
  return { success: true, redirectTo: '/' };
}

export async function logout() {
  await revokeCurrentSession();
  revalidatePath('/profil');
  revalidatePath('/favorilerim');
  redirect('/login?message=logged_out');
}

export async function signInWithGoogle(formData?: FormData) {
  const next = sanitizeNextPath(formData?.get('next'));
  redirect(`/api/auth/google/start?next=${encodeURIComponent(next)}`);
}

export async function forgotPassword(_prevState: unknown, formData: FormData): Promise<AuthActionResult> {
  void _prevState;

  const ip = await getServerActionClientIp();
  const email = String(formData.get('email') ?? '').trim().toLowerCase();

  if (
    !rateLimit.check(ip, 5, 'auth:forgot:ip', 10 * 60 * 1000) ||
    (email && !rateLimit.check(email, 3, 'auth:forgot:email', 10 * 60 * 1000))
  ) {
    return { error: 'Çok fazla şifre sıfırlama isteği gönderildi. Lütfen biraz bekleyin.' };
  }

  if (!EMAIL_PATTERN.test(email)) {
    return { error: 'Lütfen geçerli bir e-posta adresi girin.' };
  }

  return {
    error: 'Sunucuda e-posta gönderim servisi (SMTP) yapılandırılmadığı için sıfırlama bağlantısı gönderilemiyor.',
  };
}

export async function resetPassword(_prevState: unknown, formData: FormData): Promise<AuthActionResult> {
  void _prevState;

  const ip = await getServerActionClientIp();
  if (!rateLimit.check(ip, 5, 'auth:reset:ip', 10 * 60 * 1000)) {
    return { error: 'Çok fazla deneme yapıldı. Lütfen biraz bekleyin.' };
  }

  const user = await getCurrentUser();
  if (!user) {
    return { error: 'Şifre güncellemek için oturum açmanız gerekiyor.' };
  }

  const password = String(formData.get('password') ?? '');
  if (password.length < 8) {
    return { error: 'Şifreniz en az 8 karakter olmalıdır.' };
  }

  try {
    await prisma.profile.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword(password) },
    });
    await revokeOtherSessions(user.id);
  } catch {
    return { error: 'Şifre güncellenirken bir hata oluştu. Lütfen tekrar deneyin.' };
  }

  redirect('/login?message=password_updated');
}
