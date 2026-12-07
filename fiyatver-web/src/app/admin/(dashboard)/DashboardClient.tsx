'use client';

import { useRouter } from 'next/navigation';
import {
  Building2,
  Car,
  Combine,
  TrendingUp,
  Activity,
  Plus,
  RefreshCw,
  Tag,
  DollarSign,
  Trash2,
  Edit3,
  UserCog,
  ArrowRight,
  type LucideIcon,
} from 'lucide-react';

interface Stats {
  brandCount: number;
  modelCount: number;
  trimCount: number;
  priceCount: number;
}

interface ActivityItem {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  entityName: string;
  details: string | null;
  userId: string | null;
  userName: string | null;
  createdAt: string;
}

const ACTION_LABELS: Record<string, string> = {
  create: 'eklendi',
  update: 'güncellendi',
  delete: 'silindi',
};

const ENTITY_LABELS: Record<string, string> = {
  brand: 'Marka',
  model: 'Model',
  trim: 'Paket',
  price: 'Fiyat',
  user: 'Kullanıcı',
};

function getActivityIcon(entity: string, action: string): { icon: LucideIcon; color: string } {
  if (action === 'delete') return { icon: Trash2, color: '#ef4444' };
  if (action === 'update') return { icon: Edit3, color: '#f97316' };
  switch (entity) {
    case 'brand': return { icon: Tag, color: '#3b82f6' };
    case 'model': return { icon: Car, color: '#10b981' };
    case 'trim': return { icon: Combine, color: '#06b6d4' };
    case 'price': return { icon: DollarSign, color: '#f59e0b' };
    case 'user': return { icon: UserCog, color: '#8b5cf6' };
    default: return { icon: Tag, color: '#6b7280' };
  }
}

function formatTimeAgo(dateStr: string): string {
  const now = new Date();
  const date = new Date(dateStr);
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'az önce';
  if (diffMin < 60) return `${diffMin} dk önce`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour} saat önce`;
  const diffDay = Math.floor(diffHour / 24);
  if (diffDay === 1) return 'dün';
  return `${diffDay} gün önce`;
}

function formatActivityText(a: ActivityItem): string {
  const entityLabel = ENTITY_LABELS[a.entity] || a.entity;
  const actionLabel = ACTION_LABELS[a.action] || a.action;
  let text = `${entityLabel} ${actionLabel}: ${a.entityName}`;
  if (a.details) text += ` (${a.details})`;
  return text;
}

export default function DashboardClient({ stats, activities = [] }: { stats: Stats; activities?: ActivityItem[] }) {
  const router = useRouter();

  return (
    <div className="dash">
      {/* Header */}
      <header className="dash-header">
        <div>
          <h1 className="page-title">Genel Bakış</h1>
          <p className="dash-sub">Sistem durumunu ve istatistikleri yönetin.</p>
        </div>
      </header>

      {/* Stat Cards */}
      <div className="dash-stats">
        <StatCard
          title="Markalar"
          count={stats.brandCount}
          icon={<Building2 size={22} />}
          accent="#3b82f6"
          onClick={() => router.push('/admin/brands')}
        />
        <StatCard
          title="Modeller"
          count={stats.modelCount}
          icon={<Car size={22} />}
          accent="#10b981"
          onClick={() => router.push('/admin/models')}
        />
        <StatCard
          title="Paketler"
          count={stats.trimCount}
          icon={<Combine size={22} />}
          accent="#06b6d4"
          onClick={() => router.push('/admin/trims')}
        />
        <StatCard
          title="Fiyat Kayıtları"
          count={stats.priceCount}
          icon={<TrendingUp size={22} />}
          accent="#f59e0b"
        />
      </div>

      {/* Content Grid */}
      <div className="dash-grid">
        {/* Activity */}
        <div className="glass-panel dash-panel">
          <div className="dash-panel__head">
            <Activity size={18} className="dash-panel__ico" />
            <h2 className="dash-panel__title">Son İşlemler</h2>
          </div>
          <div className="dash-acts">
            {activities.length === 0 ? (
              <div className="dash-acts__empty">Henüz işlem kaydı yok.</div>
            ) : activities.map((activity) => {
              const { icon: Icon, color } = getActivityIcon(activity.entity, activity.action);
              return (
                <div key={activity.id} className="act-item">
                  <div className="act-item__ico" style={{ background: `${color}1a`, color }}>
                    <Icon size={15} />
                  </div>
                  <div className="act-item__body">
                    <div className="act-item__text">{formatActivityText(activity)}</div>
                    <div className="act-item__meta">
                      {activity.userName && <span>{activity.userName}</span>}
                      <span>{formatTimeAgo(activity.createdAt)}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Quick Actions */}
        <div className="glass-panel dash-panel">
          <div className="dash-panel__head">
            <h2 className="dash-panel__title">Hızlı İşlemler</h2>
          </div>
          <div className="dash-actions">
            {[
              { label: 'Yeni Marka', icon: <Plus size={18} />, href: '/admin/brands/new' },
              { label: 'Yeni Model', icon: <Plus size={18} />, href: '/admin/models/new' },
              { label: 'Yeni Paket', icon: <Plus size={18} />, href: '/admin/trims/new' },
              { label: 'Ayarlar', icon: <RefreshCw size={18} />, href: '/admin/settings' },
            ].map((btn, idx) => (
              <button key={idx} className="action-btn" onClick={() => router.push(btn.href)}>
                <span className="action-btn__ico">{btn.icon}</span>
                <span className="action-btn__label">{btn.label}</span>
                <ArrowRight size={15} className="action-btn__arrow" />
              </button>
            ))}
          </div>
        </div>
      </div>

    </div>
  );
}

function StatCard({
  title, count, icon, accent, onClick,
}: {
  title: string;
  count: number;
  icon: React.ReactNode;
  accent: string;
  onClick?: () => void;
}) {
  return (
    <div
      className={`dash-stat ${!onClick ? 'dash-stat--no-click' : ''}`}
      onClick={onClick}
    >
      <div
        className="dash-stat__icon"
        style={{
          background: `${accent}18`,
          border: `1px solid ${accent}30`,
          color: accent,
        }}
      >
        {icon}
      </div>
      <div>
        <div className="dash-stat__count">{count.toLocaleString('tr-TR')}</div>
        <div className="dash-stat__label">{title}</div>
      </div>
    </div>
  );
}
