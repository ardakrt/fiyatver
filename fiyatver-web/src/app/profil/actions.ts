'use server';

import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import {
  clearSessionCookie,
  getCurrentUser,
  getUserSessions,
  hashPassword,
  revokeOtherSessions,
  revokeSessionById,
  verifyPassword,
  type SessionDeviceInfo,
} from '@/lib/auth';
import { deleteOracleMedia } from '@/lib/media';
import { isAllowedAvatarUrl, isUuid, sanitizeAvatarUrl } from '@/lib/auth-shared';
import { rateLimit } from '@/lib/rate-limit';
import { getServerActionClientIp } from '@/lib/request-ip';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function updateProfile(formData: FormData) {
  const ip = await getServerActionClientIp();
  if (!rateLimit.check(ip, 20, 'profil:update')) {
    return { error: 'Çok fazla istek yapıldı. Lütfen biraz bekleyin.' };
  }

  const user = await getCurrentUser();
  if (!user) return { error: 'Oturum açmanız gerekiyor.' };

  const rawName = formData.get('fullName');
  const fullName = typeof rawName === 'string' ? rawName.trim() : '';

  if (fullName.length > 100) {
    return { error: 'Ad soyad en fazla 100 karakter olabilir.' };
  }

  try {
    await prisma.profile.update({
      where: { id: user.id },
      data: { fullName: fullName || null },
    });

    revalidatePath('/profil');
    return { success: 'Profil başarıyla güncellendi.' };
  } catch {
    return { error: 'Güncelleme sırasında bir hata oluştu.' };
  }
}

export async function updateAvatarUrl(url: string) {
  const ip = await getServerActionClientIp();
  if (!rateLimit.check(ip, 15, 'profil:avatar')) {
    return { error: 'Çok fazla istek yapıldı. Lütfen biraz bekleyin.' };
  }

  const user = await getCurrentUser();
  if (!user) return { error: 'Oturum açmanız gerekiyor.' };

  if (typeof url !== 'string' || !isAllowedAvatarUrl(url, user.id)) {
    return { error: 'Geçersiz profil resmi bağlantısı.' };
  }

  const storedUrl = sanitizeAvatarUrl(url, user.id);
  if (!storedUrl) {
    return { error: 'Geçersiz profil resmi bağlantısı.' };
  }

  try {
    await prisma.profile.update({
      where: { id: user.id },
      data: { avatarUrl: storedUrl },
    });

    revalidatePath('/profil');
    return { success: 'Profil resmi başarıyla güncellendi.' };
  } catch {
    return { error: 'Profil resmi veritabanına kaydedilemedi.' };
  }
}

export async function updateEmail(email: string) {
  const ip = await getServerActionClientIp();
  if (!rateLimit.check(ip, 5, 'profil:email', 10 * 60 * 1000)) {
    return { error: 'Çok fazla e-posta değişikliği denemesi yapıldı. Lütfen biraz bekleyin.' };
  }

  const cleaned = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!EMAIL_PATTERN.test(cleaned)) {
    return { error: 'Lütfen geçerli bir e-posta adresi girin.' };
  }

  const user = await getCurrentUser();
  if (!user) return { error: 'Oturum açmanız gerekiyor.' };

  if (cleaned === user.email.toLowerCase()) {
    return { success: 'E-posta adresiniz zaten güncel.' };
  }

  try {
    const taken = await prisma.profile.findUnique({
      where: { email: cleaned },
      select: { id: true },
    });
    if (taken && taken.id !== user.id) {
      return { error: 'Bu e-posta adresi başka bir hesapta kullanılıyor.' };
    }

    await prisma.profile.update({
      where: { id: user.id },
      data: { email: cleaned },
    });

    revalidatePath('/profil');
    return { success: 'E-posta adresiniz başarıyla güncellendi.' };
  } catch {
    return { error: 'E-posta güncellenirken bir hata oluştu.' };
  }
}

export async function updatePassword(password: string, currentPassword?: string) {
  const ip = await getServerActionClientIp();
  if (!rateLimit.check(ip, 5, 'profil:password', 10 * 60 * 1000)) {
    return { error: 'Çok fazla şifre değişikliği denemesi yapıldı. Lütfen biraz bekleyin.' };
  }

  if (typeof password !== 'string' || password.length < 8) {
    return { error: 'Şifreniz en az 8 karakter olmalıdır.' };
  }

  const user = await getCurrentUser();
  if (!user) return { error: 'Oturum açmanız gerekiyor.' };

  if (!currentPassword || typeof currentPassword !== 'string') {
    return { error: 'Güvenlik için mevcut şifrenizi girmeniz gerekiyor.' };
  }

  const profile = await prisma.profile.findUnique({
    where: { id: user.id },
    select: { passwordHash: true },
  });

  if (!profile || !verifyPassword(currentPassword, profile.passwordHash)) {
    return { error: 'Mevcut şifreniz hatalı.' };
  }

  try {
    await prisma.profile.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword(password) },
    });

    await revokeOtherSessions(user.id);
    return { success: 'Şifreniz başarıyla güncellendi ve diğer oturumlar sonlandırıldı.' };
  } catch {
    return { error: 'Şifre güncellenirken bir hata oluştu.' };
  }
}

export async function listMySessions(): Promise<{
  sessions?: SessionDeviceInfo[];
  error?: string;
}> {
  const user = await getCurrentUser();
  if (!user) return { error: 'Oturum açmanız gerekiyor.' };

  try {
    const sessions = await getUserSessions(user.id);
    return { sessions };
  } catch {
    return { error: 'Aktif oturumlar yüklenemedi.' };
  }
}

export async function revokeMySession(sessionId: string) {
  const ip = await getServerActionClientIp();
  if (!rateLimit.check(ip, 20, 'profil:revoke-session')) {
    return { error: 'Çok fazla istek yapıldı.' };
  }

  if (!isUuid(sessionId)) {
    return { error: 'Geçersiz oturum kimliği.' };
  }

  const user = await getCurrentUser();
  if (!user) return { error: 'Oturum açmanız gerekiyor.' };

  try {
    const ok = await revokeSessionById(user.id, sessionId);
    if (!ok) return { error: 'Oturum bulunamadı veya zaten kapatılmış.' };
    return { success: 'Seçilen oturum sonlandırıldı.' };
  } catch {
    return { error: 'Oturum kapatılırken bir hata oluştu.' };
  }
}

export async function revokeAllOtherSessions() {
  const ip = await getServerActionClientIp();
  if (!rateLimit.check(ip, 10, 'profil:revoke-others')) {
    return { error: 'Çok fazla istek yapıldı.' };
  }

  const user = await getCurrentUser();
  if (!user) return { error: 'Oturum açmanız gerekiyor.' };

  try {
    const count = await revokeOtherSessions(user.id);
    return {
      success:
        count > 0
          ? `Diğer ${count} cihazdaki oturum sonlandırıldı.`
          : 'Bu cihaz dışında açık oturum bulunmuyor.',
    };
  } catch {
    return { error: 'Oturumlar kapatılırken bir hata oluştu.' };
  }
}

export async function deleteAccount() {
  const ip = await getServerActionClientIp();
  if (!rateLimit.check(ip, 3, 'profil:delete', 10 * 60 * 1000)) {
    return { error: 'Çok fazla istek yapıldı. Lütfen biraz bekleyin.' };
  }

  const user = await getCurrentUser();
  if (!user) return { error: 'Oturum açmanız gerekiyor.' };

  try {
    await deleteOracleMedia(`avatars/${user.id}/avatar.webp`);

    await prisma.profile.delete({
      where: { id: user.id },
    });

    await clearSessionCookie();
  } catch (err) {
    console.error('Account deletion error:', err);
    return { error: 'Hesap silinirken bir hata oluştu.' };
  }

  revalidatePath('/profil');
  revalidatePath('/favorilerim');
  return { success: true };
}
