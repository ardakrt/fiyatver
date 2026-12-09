import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { prisma } from '@/lib/prisma';
import { getCurrentUser, getUserSessions } from '@/lib/auth';
import ProfileClient, {
  type ProfileAlertItem,
  type ProfileFavoriteItem,
  type ProfileNotificationItem,
  type ProfileSectionId,
} from './_components/ProfileClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Hesabım - FiyatVer',
  description: 'FiyatVer hesap bilgileri, kayıtlı garaj, fiyat alarmları ve güvenlik ayarları.',
  robots: { index: false, follow: false },
};

const VALID_TABS = new Set<ProfileSectionId>(['overview', 'alerts', 'account', 'security']);

function computeMinPrice(
  trims: Array<{ prices: Array<{ amount: number; campaignAmount: number | null }> }>
): { minPrice: number; hasCampaign: boolean } {
  let minPrice = Infinity;
  let hasCampaign = false;
  for (const t of trims) {
    const latest = t.prices[0];
    if (!latest) continue;
    const isCamp = Boolean(
      latest.campaignAmount && latest.campaignAmount > 0 && latest.campaignAmount < latest.amount
    );
    if (isCamp) hasCampaign = true;
    const eff = isCamp && latest.campaignAmount ? latest.campaignAmount : latest.amount;
    if (eff > 0 && eff < minPrice) minPrice = eff;
  }
  return {
    minPrice: Number.isFinite(minPrice) ? minPrice : 0,
    hasCampaign,
  };
}

interface ProfilePageProps {
  searchParams: Promise<{ tab?: string }>;
}

export default async function ProfilePage({ searchParams }: ProfilePageProps) {
  const user = await getCurrentUser();
  if (!user) {
    redirect('/login?next=%2Fprofil');
  }

  const sp = await searchParams;
  const rawTab = typeof sp.tab === 'string' ? sp.tab.toLowerCase() : '';
  const initialSection: ProfileSectionId = VALID_TABS.has(rawTab as ProfileSectionId)
    ? (rawTab as ProfileSectionId)
    : 'overview';

  const [authMeta, sessions, rawAlerts, rawNotifications, rawFavorites] = await Promise.all([
    prisma.profile.findUnique({
      where: { id: user.id },
      select: { passwordHash: true, googleId: true },
    }),
    getUserSessions(user.id),
    prisma.priceAlert.findMany({
      where: { userId: user.id, isActive: true, model: { isActive: true, brand: { isActive: true } } },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        modelId: true,
        targetPrice: true,
        baselinePrice: true,
        triggeredAt: true,
        createdAt: true,
        model: {
          select: {
            name: true,
            slug: true,
            imageUrl: true,
            vehicleCategory: true,
            brand: { select: { name: true, slug: true } },
            trims: {
              where: { isActive: true },
              select: {
                prices: {
                  orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
                  take: 1,
                  select: { amount: true, campaignAmount: true },
                },
              },
            },
          },
        },
      },
    }),
    prisma.notification.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 25,
      select: {
        id: true,
        type: true,
        title: true,
        message: true,
        href: true,
        isRead: true,
        createdAt: true,
      },
    }),
    prisma.favorite.findMany({
      where: { userId: user.id, model: { isActive: true, brand: { isActive: true } } },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        modelId: true,
        createdAt: true,
        model: {
          select: {
            id: true,
            name: true,
            slug: true,
            imageUrl: true,
            vehicleCategory: true,
            bodyType: true,
            brand: { select: { name: true, slug: true } },
            _count: { select: { trims: { where: { isActive: true } } } },
            trims: {
              where: { isActive: true },
              select: {
                prices: {
                  orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
                  take: 1,
                  select: { amount: true, campaignAmount: true },
                },
              },
            },
          },
        },
      },
    }),
  ]);

  const alerts: ProfileAlertItem[] = rawAlerts.map((a) => {
    const { minPrice } = computeMinPrice(a.model.trims);
    const isMoto = a.model.vehicleCategory === 'Motosiklet';
    return {
      id: a.id,
      modelId: a.modelId,
      targetPrice: a.targetPrice,
      baselinePrice: a.baselinePrice,
      currentPrice: minPrice || a.baselinePrice,
      triggeredAt: a.triggeredAt ? a.triggeredAt.toISOString() : null,
      createdAt: a.createdAt.toISOString(),
      brandName: a.model.brand.name,
      brandSlug: a.model.brand.slug,
      modelName: a.model.name,
      modelSlug: a.model.slug,
      imageUrl: a.model.imageUrl,
      vehicleCategory: a.model.vehicleCategory,
      href: isMoto
        ? `/motosiklet/${a.model.brand.slug}/${a.model.slug}`
        : `/fiyatlar/${a.model.brand.slug}/${a.model.slug}`,
    };
  });

  const notifications: ProfileNotificationItem[] = rawNotifications.map((n) => ({
    id: n.id,
    type: n.type,
    title: n.title,
    message: n.message,
    href: n.href,
    isRead: n.isRead,
    createdAt: n.createdAt.toISOString(),
  }));

  const favorites: ProfileFavoriteItem[] = rawFavorites.map((f) => {
    const { minPrice, hasCampaign } = computeMinPrice(f.model.trims);
    const isMoto = f.model.vehicleCategory === 'Motosiklet';
    return {
      id: f.id,
      modelId: f.modelId,
      createdAt: f.createdAt.toISOString(),
      brandName: f.model.brand.name,
      brandSlug: f.model.brand.slug,
      modelName: f.model.name,
      modelSlug: f.model.slug,
      imageUrl: f.model.imageUrl,
      vehicleCategory: f.model.vehicleCategory,
      bodyType: f.model.bodyType,
      trimCount: f.model._count.trims,
      minPrice,
      hasCampaign,
      href: isMoto
        ? `/motosiklet/${f.model.brand.slug}/${f.model.slug}`
        : `/fiyatlar/${f.model.brand.slug}/${f.model.slug}`,
    };
  });

  return (
    <ProfileClient
      initialUser={user}
      initialHasPassword={Boolean(authMeta?.passwordHash)}
      initialHasGoogle={Boolean(authMeta?.googleId)}
      initialSessions={sessions}
      initialAlerts={alerts}
      initialNotifications={notifications}
      initialFavorites={favorites}
      initialSection={initialSection}
    />
  );
}
