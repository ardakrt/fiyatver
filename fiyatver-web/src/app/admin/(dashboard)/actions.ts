'use server';

import { FuelType, GearType } from '@prisma/client';
import { prisma } from '@/lib/prisma';
import { revalidatePath, revalidateTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { logActivity } from '@/lib/activity-log';
import { verifyAdminAction } from '@/lib/admin-guard';

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

async function verifyAdmin() {
    return verifyAdminAction();
}

function invalidateCatalogCaches(brandSlug?: string) {
    revalidateTag('search', 'max');
    revalidateTag('models', 'max');
    revalidateTag('brands', 'max');
    revalidateTag('stats', 'max');
    revalidateTag('deals', 'max');
    revalidateTag('recommend', 'max');
    revalidateTag('seo-categories', 'max');
    if (brandSlug) {
        revalidateTag(`brand:${brandSlug}:models`, 'max');
    }
    revalidatePath('/');
    revalidatePath('/markalar');
    revalidatePath('/firsatlar');
    revalidatePath('/piyasa');
    revalidatePath('/arac-oner');
    revalidatePath('/maliyet');
    revalidatePath('/fiyatlar', 'layout');
    revalidatePath('/kategori', 'layout');
    revalidatePath('/sitemap.xml');
}

function normalizeFuelType(value: FormDataEntryValue | null): FuelType | null {
    switch (value) {
        case 'Benzin': return FuelType.Benzin;
        case 'Dizel': return FuelType.Dizel;
        case 'Hibrit':
        case 'Hybrid': return FuelType.Hybrid;
        case 'Elektrik': return FuelType.Elektrik;
        default: return null;
    }
}

function normalizeGearType(value: FormDataEntryValue | null): GearType | null {
    switch (value) {
        case 'Manuel': return GearType.Manuel;
        case 'Otomatik': return GearType.Otomatik;
        default: return null;
    }
}

// ── Brand Actions ──

export async function createBrand(formData: FormData) {
    const user = await verifyAdmin();
    if (!user) return { error: 'Yetkisiz erişim.' };
    const name = String(formData.get('name') ?? '').trim();
    const slug = String(formData.get('slug') ?? '').trim().toLowerCase();
    if (!name || !slug) return { error: 'Marka adı ve slug gereklidir.' };
    if (!SLUG_PATTERN.test(slug)) return { error: 'Slug yalnızca küçük harf, rakam ve tire (-) içerebilir.' };
    try {
        const brand = await prisma.brand.create({ data: { name, slug } });
        await logActivity({ action: 'create', entity: 'brand', entityId: brand.id, entityName: name, userId: user.id, userName: user.name });
    } catch (e: unknown) {
        if ((e as { code?: string })?.code === 'P2002') return { error: 'Bu marka adı veya slug zaten mevcut.' };
        return { error: 'Marka oluşturulurken bir hata oluştu.' };
    }
    revalidatePath('/admin/brands');
    revalidatePath('/admin');
    invalidateCatalogCaches(slug);
    redirect('/admin/brands');
}

export async function updateBrand(id: string, formData: FormData) {
    const user = await verifyAdmin();
    if (!user) return { error: 'Yetkisiz erişim.' };
    const name = String(formData.get('name') ?? '').trim();
    const slug = String(formData.get('slug') ?? '').trim().toLowerCase();
    if (!name || !slug) return { error: 'Marka adı ve slug gereklidir.' };
    if (!SLUG_PATTERN.test(slug)) return { error: 'Slug yalnızca küçük harf, rakam ve tire (-) içerebilir.' };
    try {
        await prisma.brand.update({ where: { id }, data: { name, slug } });
        await logActivity({ action: 'update', entity: 'brand', entityId: id, entityName: name, userId: user.id, userName: user.name });
    } catch (e: unknown) {
        if ((e as { code?: string })?.code === 'P2002') return { error: 'Bu marka adı veya slug zaten mevcut.' };
        return { error: 'Marka güncellenirken bir hata oluştu.' };
    }
    revalidatePath('/admin/brands');
    revalidatePath('/admin');
    invalidateCatalogCaches(slug);
}

export async function deleteBrand(id: string) {
    const user = await verifyAdmin();
    if (!user) return { error: 'Yetkisiz erişim.' };
    let brandSlug: string | undefined;
    try {
        const brand = await prisma.brand.findUnique({ where: { id }, select: { name: true, slug: true } });
        brandSlug = brand?.slug;
        await prisma.brand.delete({ where: { id } });
        await logActivity({ action: 'delete', entity: 'brand', entityId: id, entityName: brand?.name || '', userId: user.id, userName: user.name });
    } catch {
        return { error: 'Marka silinirken hata oluştu.' };
    }
    revalidatePath('/admin/brands');
    revalidatePath('/admin/models');
    revalidatePath('/admin/trims');
    revalidatePath('/admin');
    invalidateCatalogCaches(brandSlug);
}

// ── Model Actions ──

export async function createModel(formData: FormData) {
    const user = await verifyAdmin();
    if (!user) return { error: 'Yetkisiz erişim.' };
    const name = String(formData.get('name') ?? '').trim();
    const slug = String(formData.get('slug') ?? '').trim().toLowerCase();
    const brandId = String(formData.get('brandId') ?? '').trim();
    if (!name || !slug || !brandId) return { error: 'Model adı, slug ve marka gereklidir.' };
    if (!SLUG_PATTERN.test(slug)) return { error: 'Slug yalnızca küçük harf, rakam ve tire (-) içerebilir.' };
    let brandSlug: string | undefined;
    try {
        const model = await prisma.model.create({
            data: { name, slug, brandId },
            include: { brand: { select: { name: true, slug: true } } },
        });
        brandSlug = model.brand.slug;
        await logActivity({ action: 'create', entity: 'model', entityId: model.id, entityName: name, details: `Marka: ${model.brand.name}`, userId: user.id, userName: user.name });
    } catch (e: unknown) {
        if ((e as { code?: string })?.code === 'P2002') return { error: 'Bu marka için aynı slug zaten mevcut.' };
        return { error: 'Model oluşturulurken bir hata oluştu.' };
    }
    revalidatePath('/admin/models');
    revalidatePath('/admin');
    invalidateCatalogCaches(brandSlug);
    redirect('/admin/models');
}

export async function updateModel(id: string, formData: FormData) {
    const user = await verifyAdmin();
    if (!user) return { error: 'Yetkisiz erişim.' };
    const name = String(formData.get('name') ?? '').trim();
    const slug = String(formData.get('slug') ?? '').trim().toLowerCase();
    if (!name || !slug) return { error: 'Model adı ve slug gereklidir.' };
    if (!SLUG_PATTERN.test(slug)) return { error: 'Slug yalnızca küçük harf, rakam ve tire (-) içerebilir.' };
    let brandSlug: string | undefined;
    try {
        const updated = await prisma.model.update({
            where: { id },
            data: { name, slug },
            include: { brand: { select: { slug: true } } },
        });
        brandSlug = updated.brand.slug;
        await logActivity({ action: 'update', entity: 'model', entityId: id, entityName: name, userId: user.id, userName: user.name });
    } catch (e: unknown) {
        if ((e as { code?: string })?.code === 'P2002') return { error: 'Bu slug zaten mevcut.' };
        return { error: 'Model güncellenirken bir hata oluştu.' };
    }
    revalidatePath('/admin/models');
    revalidatePath('/admin');
    invalidateCatalogCaches(brandSlug);
}

export async function deleteModel(id: string) {
    const user = await verifyAdmin();
    if (!user) return { error: 'Yetkisiz erişim.' };
    let brandSlug: string | undefined;
    try {
        const model = await prisma.model.findUnique({ where: { id }, select: { name: true, brand: { select: { name: true, slug: true } } } });
        brandSlug = model?.brand?.slug;
        await prisma.model.delete({ where: { id } });
        await logActivity({ action: 'delete', entity: 'model', entityId: id, entityName: model?.name || '', details: model?.brand?.name ? `Marka: ${model.brand.name}` : undefined, userId: user.id, userName: user.name });
    } catch {
        return { error: 'Model silinirken hata oluştu.' };
    }
    revalidatePath('/admin/models');
    revalidatePath('/admin/trims');
    revalidatePath('/admin');
    invalidateCatalogCaches(brandSlug);
}

// ── Trim Actions ──

export async function createTrim(formData: FormData) {
    const user = await verifyAdmin();
    if (!user) return { error: 'Yetkisiz erişim.' };
    const name = String(formData.get('name') ?? '').trim();
    const modelId = String(formData.get('modelId') ?? '').trim();
    const engine = String(formData.get('engine') ?? '').trim() || null;
    const fuel = normalizeFuelType(formData.get('fuel'));
    const gear = normalizeGearType(formData.get('gear'));
    if (!name || !modelId) return { error: 'Paket adı ve model gereklidir.' };
    let brandSlug: string | undefined;
    try {
        const trim = await prisma.trim.create({
            data: { name, modelId, engine, fuel, gear },
            include: { model: { select: { name: true, brand: { select: { name: true, slug: true } } } } },
        });
        brandSlug = trim.model.brand.slug;
        await logActivity({ action: 'create', entity: 'trim', entityId: trim.id, entityName: name, details: `${trim.model.brand.name} ${trim.model.name}`, userId: user.id, userName: user.name });
    } catch {
        return { error: 'Paket oluşturulurken bir hata oluştu.' };
    }
    revalidatePath('/admin/trims');
    revalidatePath('/admin');
    invalidateCatalogCaches(brandSlug);
    redirect('/admin/trims');
}

export async function updateTrim(id: string, formData: FormData) {
    const user = await verifyAdmin();
    if (!user) return { error: 'Yetkisiz erişim.' };
    const name = String(formData.get('name') ?? '').trim();
    const engine = String(formData.get('engine') ?? '').trim() || null;
    const fuel = normalizeFuelType(formData.get('fuel'));
    const gear = normalizeGearType(formData.get('gear'));
    if (!name) return { error: 'Paket adı gereklidir.' };
    let brandSlug: string | undefined;
    try {
        const updated = await prisma.trim.update({
            where: { id },
            data: { name, engine, fuel, gear },
            include: { model: { select: { brand: { select: { slug: true } } } } },
        });
        brandSlug = updated.model.brand.slug;
        await logActivity({ action: 'update', entity: 'trim', entityId: id, entityName: name, userId: user.id, userName: user.name });
    } catch {
        return { error: 'Paket güncellenirken bir hata oluştu.' };
    }
    revalidatePath('/admin/trims');
    revalidatePath('/admin');
    invalidateCatalogCaches(brandSlug);
}

export async function deleteTrim(id: string) {
    const user = await verifyAdmin();
    if (!user) return { error: 'Yetkisiz erişim.' };
    let brandSlug: string | undefined;
    try {
        const trim = await prisma.trim.findUnique({ where: { id }, select: { name: true, model: { select: { name: true, brand: { select: { name: true, slug: true } } } } } });
        brandSlug = trim?.model?.brand?.slug;
        await prisma.trim.delete({ where: { id } });
        await logActivity({ action: 'delete', entity: 'trim', entityId: id, entityName: trim?.name || '', details: trim?.model ? `${trim.model.brand.name} ${trim.model.name}` : undefined, userId: user.id, userName: user.name });
    } catch {
        return { error: 'Paket silinirken hata oluştu.' };
    }
    revalidatePath('/admin/trims');
    revalidatePath('/admin');
    invalidateCatalogCaches(brandSlug);
}

// ── Price Actions ──

export async function createPrice(formData: FormData) {
    const user = await verifyAdmin();
    if (!user) return { error: 'Yetkisiz erişim.' };
    const trimId = String(formData.get('trimId') ?? '').trim();
    const amount = Number.parseFloat(String(formData.get('amount') ?? ''));
    const campaignAmountStr = String(formData.get('campaignAmount') ?? '').trim();
    const campaignAmount = campaignAmountStr ? Number.parseFloat(campaignAmountStr) : null;

    if (!trimId || !Number.isFinite(amount) || amount <= 0) {
        return { error: 'Geçerli bir paket ve pozitif fiyat gereklidir.' };
    }
    if (campaignAmount !== null && (!Number.isFinite(campaignAmount) || campaignAmount <= 0)) {
        return { error: 'Kampanyalı fiyat geçerli ve pozitif bir sayı olmalıdır.' };
    }

    let brandSlug: string | undefined;
    try {
        const price = await prisma.price.create({
            data: { trimId, amount, campaignAmount },
            include: { trim: { select: { name: true, model: { select: { name: true, brand: { select: { name: true, slug: true } } } } } } },
        });
        brandSlug = price.trim.model.brand.slug;
        const formattedAmount = amount.toLocaleString('tr-TR');
        await logActivity({ action: 'create', entity: 'price', entityId: price.id, entityName: `${price.trim.model.brand.name} ${price.trim.model.name} ${price.trim.name}`, details: `${formattedAmount} ₺`, userId: user.id, userName: user.name });
    } catch {
        return { error: 'Fiyat eklenirken bir hata oluştu.' };
    }
    revalidatePath('/admin/trims');
    revalidatePath('/admin/models');
    revalidatePath('/admin');
    invalidateCatalogCaches(brandSlug);
}

// ── Utility ──

export async function getAdminStats() {
    const user = await verifyAdmin();
    if (!user) throw new Error('Unauthorized');
    const [brandCount, modelCount, trimCount, priceCount] = await Promise.all([
        prisma.brand.count({ where: { isActive: true } }),
        prisma.model.count({ where: { isActive: true, brand: { isActive: true } } }),
        prisma.trim.count({ where: { isActive: true, model: { isActive: true } } }),
        prisma.price.count({ where: { trim: { isActive: true } } }),
    ]);
    return { brandCount, modelCount, trimCount, priceCount };
}

export async function getAllBrandsForSelect() {
    const user = await verifyAdmin();
    if (!user) throw new Error('Unauthorized');
    return prisma.brand.findMany({
        where: { isActive: true },
        orderBy: { name: 'asc' },
        select: { id: true, name: true, slug: true },
    });
}

export async function getAllModelsForSelect() {
    const user = await verifyAdmin();
    if (!user) throw new Error('Unauthorized');
    return prisma.model.findMany({
        where: { isActive: true, brand: { isActive: true } },
        orderBy: [{ brand: { name: 'asc' } }, { name: 'asc' }],
        select: {
            id: true,
            name: true,
            slug: true,
            brand: { select: { name: true } },
        },
    });
}
