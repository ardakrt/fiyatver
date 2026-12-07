import Link from 'next/link';
import type { Prisma } from '@prisma/client';
import { History } from 'lucide-react';
import { prisma } from '@/lib/prisma';
import { Topbar } from '../_components/AdminShell';
import { ClearFilters, SearchBox, SegFilter } from '../_components/QueryControls';
import { Badge, Empty, Pager, Section, makeHrefBuilder } from '../_components/ui';
import { fmtDateTime, fmtNum } from '../_lib/format';
import { ServerLogs } from './ServerLogs';

export const dynamic = 'force-dynamic';

const PAGE_SIZE = 50;

const ENTITY_LABEL: Record<string, string> = {
  brand: 'Marka',
  model: 'Model',
  trim: 'Paket',
  price: 'Fiyat',
  user: 'Üye',
  cache: 'Önbellek',
  scraper: 'Tarama',
};

const ACTION_META: Record<string, { label: string; tone: 'ok' | 'outline' | 'err' }> = {
  create: { label: 'Eklendi', tone: 'ok' },
  update: { label: 'Güncellendi', tone: 'outline' },
  delete: { label: 'Silindi', tone: 'err' },
};

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

export default async function LogsPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const tab = one(sp.tab) === 'server' ? 'server' : 'activity';

  return (
    <>
      <Topbar title="İşlem geçmişi" meta={tab === 'server' ? 'Sunucunun yazdığı uyarı ve hata kayıtları' : 'Panelden yapılan tüm değişiklikler'} />
      <div className="fa-canvas">
        <div className="fa-tabs" role="tablist" aria-label="İşlem geçmişi">
          <Link href="/admin/logs" role="tab" className="fa-tab" aria-selected={tab === 'activity'}>
            Yönetim işlemleri
          </Link>
          <Link href="/admin/logs?tab=server" role="tab" className="fa-tab" aria-selected={tab === 'server'}>
            Sunucu kayıtları
          </Link>
        </div>
        {tab === 'server' ? <ServerLogs /> : <ActivityTab sp={sp} />}
      </div>
    </>
  );
}

async function ActivityTab({ sp }: { sp: SP }) {
  const q = one(sp.q).trim().slice(0, 100);
  const entity = ENTITY_LABEL[one(sp.entity)] ? one(sp.entity) : '';
  const action = ACTION_META[one(sp.action)] ? one(sp.action) : '';
  const page = Math.max(1, Math.trunc(Number(one(sp.page))) || 1);

  const where: Prisma.ActivityLogWhereInput = {
    ...(entity ? { entity } : {}),
    ...(action ? { action } : {}),
    ...(q
      ? {
          OR: [
            { entityName: { contains: q, mode: 'insensitive' } },
            { details: { contains: q, mode: 'insensitive' } },
            { userName: { contains: q, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const [total, logs] = await Promise.all([
    prisma.activityLog.count({ where }),
    prisma.activityLog.findMany({ where, orderBy: { createdAt: 'desc' }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
  ]);

  const filtered = Boolean(q || entity || action);
  const href = makeHrefBuilder('/admin/logs', { q: q || undefined, entity: entity || undefined, action: action || undefined });

  return (
    <Section
      title="Yönetim işlemleri"
      meta={`${fmtNum(total)} kayıt`}
      tools={
        <>
          <SearchBox placeholder="Kayıt, açıklama veya kişi ara…" />
          <ClearFilters params={['q', 'entity', 'action']} />
        </>
      }
    >
      <div className="fa-toolbar">
        <SegFilter
          param="entity"
          label="Alana göre filtrele"
          options={[{ value: '', label: 'Tümü' }, ...Object.entries(ENTITY_LABEL).map(([value, label]) => ({ value, label }))]}
        />
        <SegFilter
          param="action"
          label="İşlem türüne göre filtrele"
          options={[
            { value: '', label: 'Tümü' },
            { value: 'create', label: 'Ekleme' },
            { value: 'update', label: 'Güncelleme' },
            { value: 'delete', label: 'Silme' },
          ]}
        />
      </div>

      {logs.length === 0 ? (
        filtered ? (
          <Empty icon={<History aria-hidden="true" />} title="Bu filtreye uyan işlem yok" text="Aramayı değiştirin veya filtreleri temizleyin." />
        ) : (
          <Empty
            icon={<History aria-hidden="true" />}
            title="Henüz işlem yok"
            text="Panelden yapılan ekleme, düzenleme ve silme işlemleri kimin yaptığıyla birlikte burada listelenir."
          />
        )
      ) : (
        <>
          <div className="fa-table-wrap">
            <table className="fa-table">
              <thead>
                <tr>
                  <th>İşlem</th>
                  <th>Alan</th>
                  <th>Kayıt</th>
                  <th>Yapan</th>
                  <th className="num">Tarih</th>
                </tr>
              </thead>
              <tbody>
                {logs.map((l) => {
                  const meta = ACTION_META[l.action];
                  return (
                    <tr key={l.id}>
                      <td>{meta ? <Badge tone={meta.tone}>{meta.label}</Badge> : <Badge tone="outline">{l.action}</Badge>}</td>
                      <td className="nowrap">{ENTITY_LABEL[l.entity] ?? l.entity}</td>
                      <td style={{ maxWidth: 520 }}>
                        <span className="fa-cell-copy">
                          <span className="fa-cell-title" style={{ maxWidth: 520 }} title={l.entityName}>
                            {l.entityName || '—'}
                          </span>
                          {l.details ? (
                            <span className="fa-cell-sub" style={{ maxWidth: 520 }} title={l.details}>
                              {l.details}
                            </span>
                          ) : null}
                        </span>
                      </td>
                      <td className="nowrap">{l.userName ?? <span className="muted">Sistem</span>}</td>
                      <td className="num muted" title={l.createdAt.toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul', dateStyle: 'full', timeStyle: 'medium' })}>
                        {fmtDateTime(l.createdAt)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pager page={page} pageSize={PAGE_SIZE} total={total} buildHref={(p) => href({ page: p })} noun="işlem" />
        </>
      )}
    </Section>
  );
}
