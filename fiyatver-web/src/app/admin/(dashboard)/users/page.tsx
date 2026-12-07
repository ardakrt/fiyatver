import Link from 'next/link';
import type { Prisma } from '@prisma/client';
import { BellRing, UserRound } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { getVerifiedAdmin } from '@/lib/admin-guard';
import { Topbar } from '../_components/AdminShell';
import { BrandMark } from '../_components/BrandMark';
import { ClearFilters, SearchBox, SegFilter } from '../_components/QueryControls';
import { Badge, Empty, Pager, Section, makeHrefBuilder } from '../_components/ui';
import { effectivePrice, getLatestPrices } from '../_lib/queries';
import { fmtAgo, fmtDate, fmtDateTime, fmtNum, fmtTRY, initials } from '../_lib/format';
import { AlertActiveSwitch, MemberActions } from './UsersClient';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 50;

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

export default async function UsersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const tab = one(sp.tab) === 'alerts' ? 'alerts' : 'members';
  const q = one(sp.q).trim().slice(0, 100);
  const role = one(sp.role);
  const state = one(sp.state);
  const page = Math.max(1, Math.trunc(Number(one(sp.page))) || 1);

  const [memberTotal, alertTotal, activeAlertTotal] = await Promise.all([
    prisma.profile.count(),
    prisma.priceAlert.count(),
    prisma.priceAlert.count({ where: { isActive: true } }),
  ]);

  const tabHref = (t: 'members' | 'alerts') => (t === 'members' ? '/admin/users' : '/admin/users?tab=alerts');

  return (
    <>
      <Topbar title="Üyeler ve alarmlar" meta={`${fmtNum(memberTotal)} üye · ${fmtNum(activeAlertTotal)} aktif alarm`} />
      <div className="fa-canvas">
        <div className="fa-tabs" role="tablist" aria-label="Üyeler ve alarmlar">
          <Link href={tabHref('members')} role="tab" className="fa-tab" aria-selected={tab === 'members'}>
            Üyeler
            <span className="fa-nav__count">{fmtNum(memberTotal)}</span>
          </Link>
          <Link href={tabHref('alerts')} role="tab" className="fa-tab" aria-selected={tab === 'alerts'}>
            Fiyat alarmları
            <span className="fa-nav__count">{fmtNum(alertTotal)}</span>
          </Link>
        </div>

        {tab === 'members' ? (
          <MembersTab q={q} role={role} page={page} />
        ) : (
          <AlertsTab state={state} page={page} />
        )}
      </div>
    </>
  );
}

/* ─────────────── Members ─────────────── */

const ADMIN_ROLE: Prisma.ProfileWhereInput = { role: { equals: 'admin', mode: 'insensitive' } };

async function MembersTab({ q, role, page }: { q: string; role: string; page: number }) {
  const now = new Date();
  const { admin } = await getVerifiedAdmin();

  const search: Prisma.ProfileWhereInput = q
    ? { OR: [{ email: { contains: q, mode: 'insensitive' } }, { fullName: { contains: q, mode: 'insensitive' } }] }
    : {};
  const roleWhere: Prisma.ProfileWhereInput = role === 'admin' ? ADMIN_ROLE : role === 'user' ? { NOT: ADMIN_ROLE } : {};
  const where: Prisma.ProfileWhereInput = { AND: [search, roleWhere] };

  const [total, adminCount, allCount, users] = await Promise.all([
    prisma.profile.count({ where }),
    prisma.profile.count({ where: { AND: [search, ADMIN_ROLE] } }),
    prisma.profile.count({ where: search }),
    prisma.profile.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        googleId: true,
        passwordHash: true,
        createdAt: true,
        sessions: { orderBy: { createdAt: 'desc' }, take: 1, select: { createdAt: true } },
        _count: {
          select: {
            favorites: true,
            priceAlerts: true,
            sessions: { where: { expiresAt: { gt: now } } },
          },
        },
      },
    }),
  ]);

  const activeAlerts = users.length
    ? await prisma.priceAlert.groupBy({
        by: ['userId'],
        where: { userId: { in: users.map((u) => u.id) }, isActive: true },
        _count: { _all: true },
      })
    : [];
  const activeAlertsBy = new Map(activeAlerts.map((a) => [a.userId, a._count._all]));

  const rows = users.map((u) => ({
    id: u.id,
    email: u.email,
    name: u.fullName?.trim() || null,
    isAdmin: u.role.trim().toLowerCase() === 'admin',
    viaGoogle: Boolean(u.googleId),
    viaPassword: Boolean(u.passwordHash),
    createdAt: u.createdAt,
    lastSession: u.sessions[0]?.createdAt ?? null,
    favorites: u._count.favorites,
    alerts: u._count.priceAlerts,
    activeAlerts: activeAlertsBy.get(u.id) ?? 0,
    activeSessions: u._count.sessions,
  }));

  const href = makeHrefBuilder('/admin/users', { q: q || undefined, role: role || undefined });
  const filtered = Boolean(q || role);

  return (
    <Section
      title="Üyeler"
      meta={filtered ? `${fmtNum(total)} sonuç` : undefined}
      tools={
        <>
          <SearchBox placeholder="E-posta veya ad ara…" />
          <SegFilter
            param="role"
            label="Yetkiye göre filtrele"
            options={[
              { value: '', label: 'Tümü', count: allCount },
              { value: 'admin', label: 'Yöneticiler', count: adminCount },
              { value: 'user', label: 'Üyeler', count: allCount - adminCount },
            ]}
          />
          <ClearFilters params={['q', 'role']} />
        </>
      }
    >
      {rows.length === 0 ? (
        filtered ? (
          <Empty icon={<UserRound aria-hidden="true" />} title="Bu filtreye uyan üye yok" text="Aramayı değiştirin veya filtreleri temizleyin." />
        ) : (
          <Empty icon={<UserRound aria-hidden="true" />} title="Henüz üye yok" text="Siteye e-posta veya Google ile kayıt olan üyeler burada listelenir." />
        )
      ) : (
        <>
          <div className="fa-table-wrap">
            <table className="fa-table">
              <thead>
                <tr>
                  <th>Üye</th>
                  <th>Giriş yöntemi</th>
                  <th>Yetki</th>
                  <th className="num">Favori</th>
                  <th className="num">Alarm</th>
                  <th className="num">Aktif oturum</th>
                  <th>Kayıt</th>
                  <th>Son oturum</th>
                  <th className="actions">
                    <span className="fa-sr">İşlemler</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((u) => {
                  const isSelf = admin?.id === u.id;
                  return (
                    <tr key={u.id}>
                      <td>
                        <span className="fa-cell-main">
                          <span className="fa-account__avatar" aria-hidden="true">
                            {initials(u.name ?? u.email, '?')}
                          </span>
                          <span className="fa-cell-copy">
                            <span className="fa-cell-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{u.name ?? u.email.split('@')[0]}</span>
                              {isSelf ? <Badge tone="info">Siz</Badge> : null}
                            </span>
                            <span className="fa-cell-sub">{u.email}</span>
                          </span>
                        </span>
                      </td>
                      <td className="nowrap">
                        <span style={{ display: 'inline-flex', gap: 4 }}>
                          {u.viaGoogle ? <Badge tone="outline">Google</Badge> : null}
                          {u.viaPassword ? <Badge tone="outline">E-posta</Badge> : null}
                          {!u.viaGoogle && !u.viaPassword ? <span className="muted">—</span> : null}
                        </span>
                      </td>
                      <td>{u.isAdmin ? <Badge tone="info">Yönetici</Badge> : <Badge tone="outline">Üye</Badge>}</td>
                      <td className="num">{u.favorites > 0 ? fmtNum(u.favorites) : <span className="muted">0</span>}</td>
                      <td className="num" title={`${u.activeAlerts} aktif, toplam ${u.alerts} alarm`}>
                        {u.alerts > 0 ? (
                          <>
                            {fmtNum(u.activeAlerts)} <span className="muted">/ {fmtNum(u.alerts)}</span>
                          </>
                        ) : (
                          <span className="muted">0</span>
                        )}
                      </td>
                      <td className="num">{u.activeSessions > 0 ? fmtNum(u.activeSessions) : <span className="muted">0</span>}</td>
                      <td className="nowrap muted">{fmtDate(u.createdAt)}</td>
                      <td className="nowrap" title={u.lastSession ? fmtDateTime(u.lastSession) : undefined}>
                        {u.lastSession ? fmtAgo(u.lastSession) : <span className="muted">—</span>}
                      </td>
                      <td className="actions">
                        <MemberActions
                          id={u.id}
                          label={u.name ?? u.email}
                          isAdmin={u.isAdmin}
                          isSelf={isSelf}
                          activeSessions={u.activeSessions}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pager page={page} pageSize={PAGE_SIZE} total={total} buildHref={(p) => href({ page: p })} noun="üye" />
        </>
      )}
    </Section>
  );
}

/* ─────────────── Alerts ─────────────── */

const STATE_WHERE: Record<string, Prisma.PriceAlertWhereInput> = {
  active: { isActive: true, triggeredAt: null },
  triggered: { triggeredAt: { not: null } },
  inactive: { isActive: false, triggeredAt: null },
};

async function AlertsTab({ state, page }: { state: string; page: number }) {
  const where = STATE_WHERE[state] ?? {};

  const [total, counts, alerts] = await Promise.all([
    prisma.priceAlert.count({ where }),
    Promise.all([
      prisma.priceAlert.count(),
      prisma.priceAlert.count({ where: STATE_WHERE.active }),
      prisma.priceAlert.count({ where: STATE_WHERE.triggered }),
      prisma.priceAlert.count({ where: STATE_WHERE.inactive }),
    ]),
    prisma.priceAlert.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        targetPrice: true,
        baselinePrice: true,
        isActive: true,
        triggeredAt: true,
        createdAt: true,
        profile: { select: { email: true, fullName: true } },
        model: {
          select: {
            id: true,
            name: true,
            brand: { select: { name: true, slug: true } },
            trims: { where: { isActive: true }, select: { id: true } },
          },
        },
      },
    }),
  ]);
  const [allCount, activeCount, triggeredCount, inactiveCount] = counts;

  const latest = await getLatestPrices([...new Set(alerts.flatMap((a) => a.model.trims.map((t) => t.id)))]);
  const rows = alerts.map((a) => {
    const prices = a.model.trims
      .map((t) => {
        const p = latest.get(t.id);
        return p ? effectivePrice(Number(p.amount), p.campaignAmount === null ? null : Number(p.campaignAmount)) : null;
      })
      .filter((v): v is number => v !== null);
    return { ...a, current: prices.length ? Math.min(...prices) : null };
  });

  const href = makeHrefBuilder('/admin/users', { tab: 'alerts', state: state || undefined });

  return (
    <Section
      title="Fiyat alarmları"
      meta={state ? `${fmtNum(total)} sonuç` : undefined}
      tools={
        <SegFilter
          param="state"
          label="Duruma göre filtrele"
          options={[
            { value: '', label: 'Tümü', count: allCount },
            { value: 'active', label: 'Aktif', count: activeCount },
            { value: 'triggered', label: 'Tetiklenen', count: triggeredCount },
            { value: 'inactive', label: 'Pasif', count: inactiveCount },
          ]}
        />
      }
    >
      {rows.length === 0 ? (
        allCount === 0 ? (
          <Empty
            icon={<BellRing aria-hidden="true" />}
            title="Henüz fiyat alarmı yok"
            text="Henüz fiyat alarmı kuran üye yok. Üyeler model sayfasındaki 'Fiyat alarmı kur' düğmesiyle alarm oluşturur."
          />
        ) : (
          <Empty icon={<BellRing aria-hidden="true" />} title="Bu durumda alarm yok" text="Başka bir durum seçin veya tüm alarmları görüntüleyin." />
        )
      ) : (
        <>
          <div className="fa-table-wrap">
            <table className="fa-table">
              <thead>
                <tr>
                  <th>Üye</th>
                  <th>Model</th>
                  <th className="num">Hedef fiyat</th>
                  <th className="num">Başlangıç fiyatı</th>
                  <th className="num">Güncel en düşük fiyat</th>
                  <th>Durum</th>
                  <th>Oluşturma</th>
                  <th className="actions">Aktif</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((a) => {
                  const modelLabel = `${a.model.brand.name} ${a.model.name}`;
                  const below = a.current !== null && a.baselinePrice > 0 && a.current < a.baselinePrice;
                  return (
                    <tr key={a.id} data-inactive={!a.isActive && !a.triggeredAt ? 'true' : undefined}>
                      <td>
                        <span className="fa-cell-copy">
                          <span className="fa-cell-title" style={{ fontWeight: 500 }}>
                            {a.profile.email}
                          </span>
                          {a.profile.fullName ? <span className="fa-cell-sub">{a.profile.fullName}</span> : null}
                        </span>
                      </td>
                      <td>
                        <Link href={`/admin/models/${a.model.id}`} className="fa-cell-main">
                          <BrandMark name={a.model.brand.name} slug={a.model.brand.slug} size={26} />
                          <span className="fa-cell-copy">
                            <span className="fa-cell-title">{a.model.name}</span>
                            <span className="fa-cell-sub">{a.model.brand.name}</span>
                          </span>
                        </Link>
                      </td>
                      <td className="num">{a.targetPrice ? <span className="fa-price">{fmtTRY(a.targetPrice)}</span> : <span className="muted">Her indirim</span>}</td>
                      <td className="num muted">{a.baselinePrice > 0 ? fmtTRY(a.baselinePrice) : '—'}</td>
                      <td className="num">
                        {a.current !== null ? (
                          <span className="fa-price" style={below ? { color: 'var(--fa-down)' } : undefined} title={below ? 'Başlangıç fiyatının altında' : undefined}>
                            {fmtTRY(a.current)}
                          </span>
                        ) : (
                          <span className="muted">Fiyat yok</span>
                        )}
                      </td>
                      <td className="nowrap">
                        {a.triggeredAt ? (
                          <Badge tone="info" title={fmtDateTime(a.triggeredAt)}>
                            Tetiklendi {fmtDate(a.triggeredAt)}
                          </Badge>
                        ) : a.isActive ? (
                          <Badge tone="ok">Aktif</Badge>
                        ) : (
                          <Badge tone="outline">Pasif</Badge>
                        )}
                      </td>
                      <td className="nowrap muted">{fmtDate(a.createdAt)}</td>
                      <td className="actions">
                        <AlertActiveSwitch id={a.id} active={a.isActive} label={`${a.profile.email} · ${modelLabel}`} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pager page={page} pageSize={PAGE_SIZE} total={total} buildHref={(p) => href({ page: p })} noun="alarm" />
        </>
      )}
    </Section>
  );
}
