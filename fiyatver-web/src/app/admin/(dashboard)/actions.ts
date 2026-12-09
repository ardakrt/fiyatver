'use server';

import { BodyType, FuelType, GearType, VehicleCategory } from '@prisma/client';
import { revalidatePath, revalidateTag } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { logActivity } from '@/lib/activity-log';
import { verifyAdminAction } from '@/lib/admin-guard';
import { revokeAllUserSessions } from '@/lib/auth';

export interface ActionResult {
  ok?: boolean;
  error?: string;
  id?: string;
}

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const TR_MAP: Record<string, string> = { ç: 'c', ğ: 'g', ı: 'i', ö: 'o', ş: 's', ü: 'u', â: 'a', î: 'i', û: 'u' };

function slugify(input: string): string {
  return input
    .toLocaleLowerCase('tr-TR')
    .replace(/[çğıöşüâîû]/g, (c) => TR_MAP[c] ?? c)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function str(fd: FormData, key: string): string {
  return String(fd.get(key) ?? '').trim();
}
function optStr(fd: FormData, key: string, max = 300): string | null {
  const v = str(fd, key).slice(0, max);
  return v ? v : null;
}
function optInt(fd: FormData, key: string): number | null | 'invalid' {
  const raw = str(fd, key).replace(/\./g, '').replace(',', '.');
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : 'invalid';
}
function optFloat(fd: FormData, key: string): number | null | 'invalid' {
  const raw = str(fd, key).replace(',', '.');
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : 'invalid';
}
/** Accepts "1.234.567", "1234567", "1 234 567" */
function parseMoney(value: unknown): number | null {
  const raw = String(value ?? '').replace(/[^\d,]/g, '').replace(',', '.');
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.round(n) : null;
}
function bool(fd: FormData, key: string): boolean {
  const v = fd.get(key);
  return v === 'on' || v === 'true' || v === '1';
}
function enumOrNull<T extends string>(value: string, allowed: readonly T[]): T | null {
  return (allowed as readonly string[]).includes(value) ? (value as T) : null;
}

const FUELS = Object.values(FuelType);
const GEARS = Object.values(GearType);
const CATEGORIES = Object.values(VehicleCategory);
const BODIES = Object.values(BodyType);

function isUniqueError(e: unknown): boolean {
  return (e as { code?: string })?.code === 'P2002';
}

/** Storefront caches that depend on catalog data. */
function invalidateCatalog(brandSlug?: string) {
  for (const tag of ['search', 'models', 'brands', 'stats', 'deals', 'recommend', 'seo-categories', 'price-changes']) {
    revalidateTag(tag, 'max');
  }
  if (brandSlug) revalidateTag(`brand:${brandSlug}:models`, 'max');
  revalidatePath('/');
  revalidatePath('/markalar');
  revalidatePath('/firsatlar');
  revalidatePath('/piyasa');
  revalidatePath('/fiyat-degisimleri');
  revalidatePath('/arac-oner');
  revalidatePath('/maliyet');
  revalidatePath('/motosiklet', 'layout');
  revalidatePath('/fiyatlar', 'layout');
  revalidatePath('/kategori', 'layout');
  revalidatePath('/sitemap.xml');
  revalidatePath('/admin', 'layout');
}

async function guard() {
  const admin = await verifyAdminAction();
  return admin;
}

const UNAUTHORIZED: ActionResult = { error: 'Bu işlem için yönetici oturumu gerekiyor.' };

/* ─────────────── Brands ─────────────── */

export async function createBrand(fd: FormData): Promise<ActionResult> {
  const admin = await guard();
  if (!admin) return UNAUTHORIZED;
  const name = str(fd, 'name').slice(0, 80);
  const slug = (str(fd, 'slug') || slugify(name)).toLowerCase();
  if (!name) return { error: 'Marka adını yazın.' };
  if (!SLUG_PATTERN.test(slug)) return { error: 'Web adresi yalnızca küçük harf, rakam ve tire içerebilir.' };
  try {
    const brand = await prisma.brand.create({ data: { name, slug, isActive: fd.has('isActive') ? bool(fd, 'isActive') : true } });
    await logActivity({ action: 'create', entity: 'brand', entityId: brand.id, entityName: name, userId: admin.id, userName: admin.name });
    invalidateCatalog(slug);
    return { ok: true, id: brand.id };
  } catch (e) {
    if (isUniqueError(e)) return { error: 'Bu ada veya web adresine sahip bir marka zaten var.' };
    return { error: 'Marka kaydedilemedi. Lütfen tekrar deneyin.' };
  }
}

export async function updateBrand(id: string, fd: FormData): Promise<ActionResult> {
  const admin = await guard();
  if (!admin) return UNAUTHORIZED;
  const name = str(fd, 'name').slice(0, 80);
  const slug = (str(fd, 'slug') || slugify(name)).toLowerCase();
  if (!name) return { error: 'Marka adını yazın.' };
  if (!SLUG_PATTERN.test(slug)) return { error: 'Web adresi yalnızca küçük harf, rakam ve tire içerebilir.' };
  try {
    const before = await prisma.brand.findUnique({ where: { id }, select: { slug: true } });
    await prisma.brand.update({ where: { id }, data: { name, slug, isActive: bool(fd, 'isActive') } });
    await logActivity({ action: 'update', entity: 'brand', entityId: id, entityName: name, userId: admin.id, userName: admin.name });
    invalidateCatalog(slug);
    if (before?.slug && before.slug !== slug) invalidateCatalog(before.slug);
    return { ok: true, id };
  } catch (e) {
    if (isUniqueError(e)) return { error: 'Bu ada veya web adresine sahip başka bir marka var.' };
    return { error: 'Marka güncellenemedi. Lütfen tekrar deneyin.' };
  }
}

export async function setBrandActive(id: string, active: boolean): Promise<ActionResult> {
  const admin = await guard();
  if (!admin) return UNAUTHORIZED;
  try {
    const b = await prisma.brand.update({ where: { id }, data: { isActive: active }, select: { name: true, slug: true } });
    await logActivity({
      action: 'update',
      entity: 'brand',
      entityId: id,
      entityName: b.name,
      details: active ? 'Yayına alındı' : 'Yayından kaldırıldı',
      userId: admin.id,
      userName: admin.name,
    });
    invalidateCatalog(b.slug);
    return { ok: true };
  } catch {
    return { error: 'Marka durumu değiştirilemedi.' };
  }
}

export async function deleteBrand(id: string): Promise<ActionResult> {
  const admin = await guard();
  if (!admin) return UNAUTHORIZED;
  try {
    const b = await prisma.brand.delete({ where: { id }, select: { name: true, slug: true } });
    await logActivity({ action: 'delete', entity: 'brand', entityId: id, entityName: b.name, userId: admin.id, userName: admin.name });
    invalidateCatalog(b.slug);
    return { ok: true };
  } catch {
    return { error: 'Marka silinemedi.' };
  }
}

/* ─────────────── Models ─────────────── */

function readModelFields(fd: FormData) {
  const name = str(fd, 'name').slice(0, 120);
  const slug = (str(fd, 'slug') || slugify(name)).toLowerCase();
  const vehicleCategory = enumOrNull(str(fd, 'vehicleCategory'), CATEGORIES) ?? VehicleCategory.Binek;
  const bodyType = enumOrNull(str(fd, 'bodyType'), BODIES);
  const trunk = optInt(fd, 'trunkVolumeL');
  const imageUrl = optStr(fd, 'imageUrl', 500);
  return { name, slug, vehicleCategory, bodyType, trunk, imageUrl };
}

function validateImageUrl(url: string | null): string | null {
  if (!url) return null;
  if (url.startsWith('//') || url.includes('..') || url.includes('\\')) {
    return 'Geçersiz görsel adresi.';
  }
  if (url.startsWith('/')) return null;
  try {
    const u = new URL(url);
    return u.protocol === 'https:' || u.protocol === 'http:' ? null : 'Görsel adresi http(s) ile başlamalı.';
  } catch {
    return 'Görsel adresi geçerli bir bağlantı olmalı.';
  }
}

export async function createModel(fd: FormData): Promise<ActionResult> {
  const admin = await guard();
  if (!admin) return UNAUTHORIZED;
  const brandId = str(fd, 'brandId');
  const f = readModelFields(fd);
  if (!brandId) return { error: 'Bir marka seçin.' };
  if (!f.name) return { error: 'Model adını yazın.' };
  if (!SLUG_PATTERN.test(f.slug)) return { error: 'Web adresi yalnızca küçük harf, rakam ve tire içerebilir.' };
  if (f.trunk === 'invalid') return { error: 'Bagaj hacmi pozitif bir sayı olmalı.' };
  const imgErr = validateImageUrl(f.imageUrl);
  if (imgErr) return { error: imgErr };
  try {
    const m = await prisma.model.create({
      data: {
        brandId,
        name: f.name,
        slug: f.slug,
        vehicleCategory: f.vehicleCategory,
        bodyType: f.bodyType,
        trunkVolumeL: f.trunk,
        imageUrl: f.imageUrl,
      },
      select: { id: true, brand: { select: { name: true, slug: true } } },
    });
    await logActivity({ action: 'create', entity: 'model', entityId: m.id, entityName: f.name, details: `Marka: ${m.brand.name}`, userId: admin.id, userName: admin.name });
    invalidateCatalog(m.brand.slug);
    return { ok: true, id: m.id };
  } catch (e) {
    if (isUniqueError(e)) return { error: 'Bu markada aynı web adresine sahip bir model var.' };
    return { error: 'Model kaydedilemedi. Lütfen tekrar deneyin.' };
  }
}

export async function updateModel(id: string, fd: FormData): Promise<ActionResult> {
  const admin = await guard();
  if (!admin) return UNAUTHORIZED;
  const f = readModelFields(fd);
  if (!f.name) return { error: 'Model adını yazın.' };
  if (!SLUG_PATTERN.test(f.slug)) return { error: 'Web adresi yalnızca küçük harf, rakam ve tire içerebilir.' };
  if (f.trunk === 'invalid') return { error: 'Bagaj hacmi pozitif bir sayı olmalı.' };
  const imgErr = validateImageUrl(f.imageUrl);
  if (imgErr) return { error: imgErr };
  try {
    const m = await prisma.model.update({
      where: { id },
      data: {
        name: f.name,
        slug: f.slug,
        vehicleCategory: f.vehicleCategory,
        bodyType: f.bodyType,
        trunkVolumeL: f.trunk,
        imageUrl: f.imageUrl,
        isActive: bool(fd, 'isActive'),
      },
      select: { brand: { select: { slug: true } } },
    });
    await logActivity({ action: 'update', entity: 'model', entityId: id, entityName: f.name, userId: admin.id, userName: admin.name });
    invalidateCatalog(m.brand.slug);
    return { ok: true, id };
  } catch (e) {
    if (isUniqueError(e)) return { error: 'Bu markada aynı web adresine sahip başka bir model var.' };
    return { error: 'Model güncellenemedi. Lütfen tekrar deneyin.' };
  }
}

export async function setModelActive(id: string, active: boolean): Promise<ActionResult> {
  const admin = await guard();
  if (!admin) return UNAUTHORIZED;
  try {
    const m = await prisma.model.update({
      where: { id },
      data: { isActive: active },
      select: { name: true, brand: { select: { name: true, slug: true } } },
    });
    await logActivity({
      action: 'update',
      entity: 'model',
      entityId: id,
      entityName: `${m.brand.name} ${m.name}`,
      details: active ? 'Yayına alındı' : 'Yayından kaldırıldı',
      userId: admin.id,
      userName: admin.name,
    });
    invalidateCatalog(m.brand.slug);
    return { ok: true };
  } catch {
    return { error: 'Model durumu değiştirilemedi.' };
  }
}

export async function deleteModel(id: string): Promise<ActionResult> {
  const admin = await guard();
  if (!admin) return UNAUTHORIZED;
  try {
    const m = await prisma.model.delete({ where: { id }, select: { name: true, brand: { select: { name: true, slug: true } } } });
    await logActivity({ action: 'delete', entity: 'model', entityId: id, entityName: m.name, details: `Marka: ${m.brand.name}`, userId: admin.id, userName: admin.name });
    invalidateCatalog(m.brand.slug);
    return { ok: true };
  } catch {
    return { error: 'Model silinemedi.' };
  }
}

/* ─────────────── Trims ─────────────── */

function readTrimFields(fd: FormData) {
  const nums = {
    powerHp: optInt(fd, 'powerHp'),
    engineCc: optInt(fd, 'engineCc'),
    wltpRangeKm: optInt(fd, 'wltpRangeKm'),
    dcChargeKw: optInt(fd, 'dcChargeKw'),
    batteryKwh: optFloat(fd, 'batteryKwh'),
    fuelConsumption: optFloat(fd, 'fuelConsumption'),
    acceleration0to100: optFloat(fd, 'acceleration0to100'),
  };
  const invalid = Object.entries(nums).find(([, v]) => v === 'invalid');
  return {
    name: str(fd, 'name').slice(0, 160),
    engine: optStr(fd, 'engine', 160),
    fuel: enumOrNull(str(fd, 'fuel'), FUELS),
    gear: enumOrNull(str(fd, 'gear'), GEARS),
    nums: nums as Record<keyof typeof nums, number | null>,
    invalidField: invalid?.[0] ?? null,
  };
}

const NUM_LABEL: Record<string, string> = {
  powerHp: 'Motor gücü',
  engineCc: 'Motor hacmi',
  wltpRangeKm: 'Menzil',
  dcChargeKw: 'DC şarj gücü',
  batteryKwh: 'Batarya kapasitesi',
  fuelConsumption: 'Tüketim',
  acceleration0to100: '0-100 hızlanma',
};

export async function createTrim(fd: FormData): Promise<ActionResult> {
  const admin = await guard();
  if (!admin) return UNAUTHORIZED;
  const modelId = str(fd, 'modelId');
  const f = readTrimFields(fd);
  if (!modelId) return { error: 'Bir model seçin.' };
  if (!f.name) return { error: 'Paket adını yazın.' };
  if (f.invalidField) return { error: `${NUM_LABEL[f.invalidField]} pozitif bir sayı olmalı.` };
  const amount = parseMoney(fd.get('amount'));
  const campaign = parseMoney(fd.get('campaignAmount'));
  if (str(fd, 'amount') && !amount) return { error: 'Liste fiyatı pozitif bir tutar olmalı.' };
  if (campaign && amount && campaign >= amount) return { error: 'Kampanyalı fiyat liste fiyatından düşük olmalı.' };
  try {
    const t = await prisma.trim.create({
      data: { modelId, name: f.name, engine: f.engine, fuel: f.fuel, gear: f.gear, ...f.nums },
      select: { id: true, model: { select: { name: true, brand: { select: { name: true, slug: true } } } } },
    });
    if (amount) await prisma.price.create({ data: { trimId: t.id, amount, campaignAmount: campaign } });
    await logActivity({
      action: 'create',
      entity: 'trim',
      entityId: t.id,
      entityName: f.name,
      details: `${t.model.brand.name} ${t.model.name}${amount ? ` · ${amount.toLocaleString('tr-TR')} ₺` : ''}`,
      userId: admin.id,
      userName: admin.name,
    });
    invalidateCatalog(t.model.brand.slug);
    return { ok: true, id: t.id };
  } catch {
    return { error: 'Paket kaydedilemedi. Lütfen tekrar deneyin.' };
  }
}

export async function updateTrim(id: string, fd: FormData): Promise<ActionResult> {
  const admin = await guard();
  if (!admin) return UNAUTHORIZED;
  const f = readTrimFields(fd);
  if (!f.name) return { error: 'Paket adını yazın.' };
  if (f.invalidField) return { error: `${NUM_LABEL[f.invalidField]} pozitif bir sayı olmalı.` };
  try {
    const t = await prisma.trim.update({
      where: { id },
      data: { name: f.name, engine: f.engine, fuel: f.fuel, gear: f.gear, ...f.nums, isActive: bool(fd, 'isActive') },
      select: { model: { select: { name: true, brand: { select: { name: true, slug: true } } } } },
    });
    await logActivity({
      action: 'update',
      entity: 'trim',
      entityId: id,
      entityName: f.name,
      details: `${t.model.brand.name} ${t.model.name}`,
      userId: admin.id,
      userName: admin.name,
    });
    invalidateCatalog(t.model.brand.slug);
    return { ok: true, id };
  } catch {
    return { error: 'Paket güncellenemedi. Lütfen tekrar deneyin.' };
  }
}

export async function setTrimActive(id: string, active: boolean): Promise<ActionResult> {
  const admin = await guard();
  if (!admin) return UNAUTHORIZED;
  try {
    const t = await prisma.trim.update({
      where: { id },
      data: { isActive: active },
      select: { name: true, model: { select: { name: true, brand: { select: { name: true, slug: true } } } } },
    });
    await logActivity({
      action: 'update',
      entity: 'trim',
      entityId: id,
      entityName: t.name,
      details: `${t.model.brand.name} ${t.model.name} · ${active ? 'Satışa alındı' : 'Satıştan kaldırıldı'}`,
      userId: admin.id,
      userName: admin.name,
    });
    invalidateCatalog(t.model.brand.slug);
    return { ok: true };
  } catch {
    return { error: 'Paket durumu değiştirilemedi.' };
  }
}

export async function deleteTrim(id: string): Promise<ActionResult> {
  const admin = await guard();
  if (!admin) return UNAUTHORIZED;
  try {
    const t = await prisma.trim.delete({
      where: { id },
      select: { name: true, model: { select: { name: true, brand: { select: { name: true, slug: true } } } } },
    });
    await logActivity({
      action: 'delete',
      entity: 'trim',
      entityId: id,
      entityName: t.name,
      details: `${t.model.brand.name} ${t.model.name}`,
      userId: admin.id,
      userName: admin.name,
    });
    invalidateCatalog(t.model.brand.slug);
    return { ok: true };
  } catch {
    return { error: 'Paket silinemedi.' };
  }
}

/** Records a new price row (keeps history). Campaign price is optional. */
export async function addPrice(trimId: string, amountRaw: string, campaignRaw: string): Promise<ActionResult> {
  const admin = await guard();
  if (!admin) return UNAUTHORIZED;
  const amount = parseMoney(amountRaw);
  const campaign = parseMoney(campaignRaw);
  if (!amount) return { error: 'Liste fiyatı pozitif bir tutar olmalı.' };
  if (campaign && campaign >= amount) return { error: 'Kampanyalı fiyat liste fiyatından düşük olmalı.' };
  try {
    const last = await prisma.price.findFirst({
      where: { trimId },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      select: { amount: true, campaignAmount: true },
    });
    if (last && last.amount === amount && (last.campaignAmount ?? null) === (campaign ?? null)) {
      return { error: 'Fiyat zaten bu tutarda; yeni kayıt eklenmedi.' };
    }
    const p = await prisma.price.create({
      data: { trimId, amount, campaignAmount: campaign },
      select: { id: true, trim: { select: { name: true, model: { select: { name: true, brand: { select: { name: true, slug: true } } } } } } },
    });
    await logActivity({
      action: 'create',
      entity: 'price',
      entityId: p.id,
      entityName: `${p.trim.model.brand.name} ${p.trim.model.name} ${p.trim.name}`,
      details: `${amount.toLocaleString('tr-TR')} ₺${campaign ? ` (kampanya ${campaign.toLocaleString('tr-TR')} ₺)` : ''}`,
      userId: admin.id,
      userName: admin.name,
    });
    invalidateCatalog(p.trim.model.brand.slug);
    return { ok: true, id: p.id };
  } catch {
    return { error: 'Fiyat kaydedilemedi. Lütfen tekrar deneyin.' };
  }
}

/* ─────────────── Users & alerts ─────────────── */

export async function setUserRole(userId: string, role: 'admin' | 'user'): Promise<ActionResult> {
  const admin = await guard();
  if (!admin) return UNAUTHORIZED;
  if (userId === admin.id && role !== 'admin') return { error: 'Kendi yönetici yetkinizi kaldıramazsınız.' };
  if (role !== 'admin' && role !== 'user') return { error: 'Geçersiz yetki.' };
  try {
    const u = await prisma.profile.update({ where: { id: userId }, data: { role }, select: { email: true } });
    await logActivity({
      action: 'update',
      entity: 'user',
      entityId: userId,
      entityName: u.email,
      details: role === 'admin' ? 'Yönetici yapıldı' : 'Standart üyeye çevrildi',
      userId: admin.id,
      userName: admin.name,
    });
    revalidatePath('/admin/users');
    return { ok: true };
  } catch {
    return { error: 'Yetki güncellenemedi.' };
  }
}

export async function revokeUserSessions(userId: string): Promise<ActionResult> {
  const admin = await guard();
  if (!admin) return UNAUTHORIZED;
  if (userId === admin.id) return { error: 'Kendi oturumlarınızı profil sayfasından yönetin.' };
  try {
    const u = await prisma.profile.findUnique({ where: { id: userId }, select: { email: true } });
    await revokeAllUserSessions(userId);
    await logActivity({ action: 'update', entity: 'user', entityId: userId, entityName: u?.email ?? userId, details: 'Tüm oturumları kapatıldı', userId: admin.id, userName: admin.name });
    revalidatePath('/admin/users');
    return { ok: true };
  } catch {
    return { error: 'Oturumlar kapatılamadı.' };
  }
}

export async function setAlertActive(alertId: string, active: boolean): Promise<ActionResult> {
  const admin = await guard();
  if (!admin) return UNAUTHORIZED;
  try {
    await prisma.priceAlert.update({ where: { id: alertId }, data: { isActive: active } });
    revalidatePath('/admin/users');
    return { ok: true };
  } catch {
    return { error: 'Alarm güncellenemedi.' };
  }
}

/* ─────────────── System ─────────────── */

export async function refreshStorefront(): Promise<ActionResult> {
  const admin = await guard();
  if (!admin) return UNAUTHORIZED;
  invalidateCatalog();
  await logActivity({ action: 'update', entity: 'cache', entityName: 'Vitrin önbelleği', details: 'Tüm sayfalar yenilendi', userId: admin.id, userName: admin.name });
  return { ok: true };
}
