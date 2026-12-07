export type NavIcon =
  | 'overview'
  | 'sync'
  | 'quality'
  | 'brands'
  | 'models'
  | 'trims'
  | 'users'
  | 'logs'
  | 'system';

export interface NavItem {
  href: string;
  label: string;
  icon: NavIcon;
  /** Short helper text shown in the command palette */
  hint: string;
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'İzleme',
    items: [
      { href: '/admin', label: 'Genel bakış', icon: 'overview', hint: 'Katalog durumu ve son hareketler' },
      { href: '/admin/sync', label: 'Fiyat senkronizasyonu', icon: 'sync', hint: 'Otomatik tarama, marka bazlı güncelleme' },
      { href: '/admin/quality', label: 'Veri kalitesi', icon: 'quality', hint: 'Eksik görsel, fiyatsız paket, şüpheli değişim' },
    ],
  },
  {
    label: 'Katalog',
    items: [
      { href: '/admin/brands', label: 'Markalar', icon: 'brands', hint: 'Distribütör markaları' },
      { href: '/admin/models', label: 'Modeller', icon: 'models', hint: 'Model, gövde ve görseller' },
      { href: '/admin/trims', label: 'Paketler ve fiyatlar', icon: 'trims', hint: 'Donanım paketleri, liste ve kampanya fiyatı' },
    ],
  },
  {
    label: 'Topluluk',
    items: [{ href: '/admin/users', label: 'Üyeler ve alarmlar', icon: 'users', hint: 'Üyeler, yetkiler, fiyat alarmları' }],
  },
  {
    label: 'Sistem',
    items: [
      { href: '/admin/logs', label: 'İşlem geçmişi', icon: 'logs', hint: 'Yönetim işlemleri ve sunucu kayıtları' },
      { href: '/admin/system', label: 'Sistem ve ayarlar', icon: 'system', hint: 'Sunucu, veritabanı, önbellek, tema' },
    ],
  },
];

export const NAV_ITEMS: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);

export function matchNav(pathname: string): NavItem | undefined {
  if (pathname === '/admin' || pathname === '/admin/') return NAV_ITEMS[0];
  return NAV_ITEMS.filter((i) => i.href !== '/admin').find((i) => pathname === i.href || pathname.startsWith(`${i.href}/`));
}
