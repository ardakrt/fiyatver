import { PrismaClient, FuelType, GearType, CurrencyType, VehicleCategory, BodyType } from '@prisma/client';
import * as fs from 'node:fs';
import * as path from 'node:path';
import {
    sendAdminAnomalyAlert,
    sendPriceAlertEmail,
    sendTelegramPriceDrop,
} from '../src/lib/notifications';
import {
    estimateRichModelSpecs,
    estimateRichTrimSpecs,
} from '../src/lib/auto-rich-specs';
import {
    estimateTrimEngineeringSpecs,
    inferBodyTypeAndTrunk,
    inferOptionCategory,
    inferVehicleCategory,
} from '../src/lib/vehicle-specs';

const prisma = new PrismaClient();

interface ScrapedItem {
    brand?: string;
    model?: string;
    vehicle_category?: string;
    body_type?: string;
    category?: string;
    type?: string;
    model_year?: string | number;
    raw_name?: string;
    trim_name?: string;
    name?: string;
    engine?: string | null;
    gear?: string | null;
    fuel?: string | null;
    price?: number;
    campaign_price?: number | null;
}

type CacheEntity = {
    id: string;
    name?: string;
    imageUrl?: string | null;
    vehicleCategory?: VehicleCategory;
    bodyType?: BodyType | null;
    trunkVolumeL?: number | null;
};
type TrimCacheEntity = CacheEntity & {
    rawName?: string | null;
    engine?: string | null;
    gear?: GearType | null;
    fuel?: FuelType | null;
    powerHp?: number | null;
    drivetrain?: string | null;
    highlights?: string[];
    isActive?: boolean;
};

const TR_CHAR_MAP: Record<string, string> = {
    ç: 'c', Ç: 'c',
    ğ: 'g', Ğ: 'g',
    ı: 'i', İ: 'i', I: 'i',
    ö: 'o', Ö: 'o',
    ş: 's', Ş: 's',
    ü: 'u', Ü: 'u',
    ë: 'e', Ë: 'e',
    š: 's', Š: 's',
    é: 'e', É: 'e',
};

// Map cleaned canonical slugs -> legacy studio_images manifest slugs so every renamed model keeps its studio WebP
const SLUG_IMAGE_ALIASES: Record<string, string[]> = {
    'mercedes-benz/amg-gt-4-kapi-coupe': ['mercedes-benz/amg-gt-4-kapi'],
    'mercedes-benz/c-serisi-eq': ['mercedes-benz/c-w520'],
    'mercedes-benz/cla-shooting-brake': ['mercedes-benz/cla-sb'],
    'mercedes-benz/eqs': ['mercedes-benz/eqs-fl'],
    'mercedes-benz/glc-eq': ['mercedes-benz/glc-x540'],
    'mercedes-benz/gla': ['mercedes-benz/h244'],
    'mercedes-benz/glb': ['mercedes-benz/x244'],
    'mercedes-benz/maybach-gls': ['mercedes-benz/mercedes-maybach-gls'],
    'mercedes-benz/maybach-s-serisi': ['mercedes-benz/mercedes-maybach-s-fl'],
    'mercedes-benz/s-serisi': ['mercedes-benz/s-serisi-fl'],
    'kia/picanto': ['kia/picanto-1-0l'],
    'kia/seltos': ['kia/seltos-1-6l'],
    'kia/sorento': ['kia/sorento-1-6l'],
    'kia/sportage': ['kia/sportage-1-6l'],
    'kia/stonic': ['kia/stonic-1-0l'],
    'kia/xceed': ['kia/xceed-1-0l'],
    'audi/a3-sedan': ['audi/3a-sedan'],
    'audi/a3-sportback': ['audi/3a-sportback'],
    'audi/a3-allstreet': ['audi/3a-allstreet'],
    'audi/q7': ['audi/g8'],
};

function normalizeTurkishAscii(input: string): string {
    return input
        .replace(/İ/g, 'I')
        .replace(/ı/g, 'i')
        .replace(/Ğ/g, 'G')
        .replace(/ğ/g, 'g')
        .replace(/Ü/g, 'U')
        .replace(/ü/g, 'u')
        .replace(/Ş/g, 'S')
        .replace(/ş/g, 's')
        .replace(/Ö/g, 'O')
        .replace(/ö/g, 'o')
        .replace(/Ç/g, 'C')
        .replace(/ç/g, 'c')
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '');
}

function slugify(input: string): string {
    const transliterated = input
        .replace(/[çÇğĞıİöÖşŞüÜëËšŠéÉ]/g, (ch) => TR_CHAR_MAP[ch] ?? ch)
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '');

    return transliterated
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
}

function sanitizeEngineString(engine: string | null, fuel: FuelType | null): string | null {
    if (!engine) return null;
    let cleaned = engine.replace(/\s+/g, ' ').trim();
    cleaned = cleaned.replace(/\bbgbg\b/gi, 'bg');
    cleaned = cleaned.replace(/(\d\.\d{3})\s*cm(?:[³3]+)?(?=\s|$)/gi, '$1 cm³');
    if (fuel === FuelType.Elektrik) {
        cleaned = cleaned.replace(/^(\d+(?:[.,]\d+)?)\s*cc\b/i, '$1 kW');
        if (cleaned === '2') cleaned = 'Elektrik Motor';
    }
    cleaned = cleaned.replace(/\bPlinum\b/gi, 'Platinum');
    if (cleaned === '- cm' || cleaned === '- cm³' || cleaned === '-') {
        return null;
    }
    return cleaned || null;
}

const ICE_ENGINE_MARKERS =
    /\b(TFSI|TSI|TDI|FSI|BLUEHDI|HDI|CRDI|ECOBOOST|ECOBLUE|PURETECH|TCe|DCI|CDTI|MULTIJET|DIG-T|SKYACTIV|GDI|TGDI|T-GDI|BENZIN|DIZEL|DIESEL)\b/i;

function detectFuel(item: ScrapedItem, rawNormalizedUpper: string): FuelType {
    const rawFuel = normalizeTurkishAscii(item.fuel ?? '').trim().toLowerCase();

    // 1. Trust explicit structured fuel from scraper first (guards against Audi TFSI "110 kW" false positives)
    if (rawFuel) {
        if (rawFuel.includes('hybrid') || rawFuel.includes('hibrit') || rawFuel === 'mhev' || rawFuel === 'phev' || rawFuel === 'hev') {
            return FuelType.Hybrid;
        }
        if (rawFuel.includes('elektrik') || rawFuel === 'electric' || rawFuel === 'ev' || rawFuel === 'bev') {
            return FuelType.Elektrik;
        }
        if (rawFuel.includes('dizel') || rawFuel.includes('diesel')) {
            return FuelType.Dizel;
        }
        if (rawFuel === 'benzin' || rawFuel === 'gasoline' || rawFuel === 'petrol') {
            // Double check hybrid markers in trim text if scraper returned generic Benzin for MHEV/PHEV
            if (/\b(MHEV|HEV|PHEV)\b|HYBRID|HIBRIT|DM-I|EDCS6/i.test(rawNormalizedUpper)) {
                return FuelType.Hybrid;
            }
            return FuelType.Benzin;
        }
    }

    // 2. Fallback text heuristics when scraper omitted structured fuel
    if (/\b(MHEV|HEV|PHEV)\b|HYBRID|HIBRIT|DM-I|EDCS6/i.test(rawNormalizedUpper)) {
        return FuelType.Hybrid;
    }

    const hasIceMarker = ICE_ENGINE_MARKERS.test(rawNormalizedUpper);
    if (
        /\b(EV|BEV)\b|ELEKTRIK|ELECTRIC/i.test(rawNormalizedUpper) ||
        (/\bKW\b/i.test(rawNormalizedUpper) && !hasIceMarker)
    ) {
        return FuelType.Elektrik;
    }

    if (/\b(DIZEL|DIESEL|BLUEHDI|CRDI|TDI|DCI|CDTI|MULTIJET|ECOBLUE|D-4D)\b/i.test(rawNormalizedUpper)) {
        return FuelType.Dizel;
    }

    return FuelType.Benzin;
}

function detectGear(item: ScrapedItem, rawNormalizedUpper: string, fuel: FuelType): GearType | null {
    const rawGear = normalizeTurkishAscii(item.gear ?? '').trim().toLowerCase();
    if (rawGear.includes('otomatik') || rawGear.includes('auto') || rawGear.includes('dct') || rawGear.includes('dsg') || rawGear.includes('amt') || rawGear.includes('cvt') || rawGear.includes('tronic')) {
        return GearType.Otomatik;
    }
    if (rawGear.includes('manuel') || rawGear.includes('manual') || rawGear === 'mt') {
        return GearType.Manuel;
    }

    if (
        /\b(OTOMATIK|AT|AMT|DCT|DSG|EDC|EDCS6|CVT|E-CVT|EAT8|EAT6|XTRONIC|STEPTRONIC|TIPTRONIC|TIPTRONIK|MULTIDRIVE|AUTO)\b|S[\s-]TRONIC|9G-TRONIC|7G-TRONIC|8G-EDCT|A\/T/i.test(
            rawNormalizedUpper
        )
    ) {
        return GearType.Otomatik;
    }
    if (/\b(MT|MT5|MT6|MANUEL|MANUAL)\b|M\/T/i.test(rawNormalizedUpper)) {
        return GearType.Manuel;
    }
    if (fuel === FuelType.Elektrik || fuel === FuelType.Hybrid) {
        return GearType.Otomatik;
    }
    return null;
}

function buildTrimKey(modelId: string, trimName: string, rawName: string | null, engine: string | null): string {
    return `${modelId}|${trimName.toLowerCase()}|${(rawName ?? '').toLowerCase()}|${(engine ?? '').toLowerCase()}`;
}

function resolvePreservedImage(preservedImages: Map<string, string>, brandSlug: string, modelSlug: string): string | null {
    const directKey = `${brandSlug}/${modelSlug}`;
    const direct = preservedImages.get(directKey);
    if (direct) return direct;

    const yeniKey = `${brandSlug}/yeni-${modelSlug}`;
    const yeniMatch = preservedImages.get(yeniKey);
    if (yeniMatch) return yeniMatch;

    const aliases = SLUG_IMAGE_ALIASES[directKey];
    if (aliases) {
        for (const aliasKey of aliases) {
            const match = preservedImages.get(aliasKey);
            if (match) return match;
        }
    }
    return null;
}

async function importScrapingData() {
    const shouldReset = process.argv.includes('--reset');
    const forceImport = process.argv.includes('--force') || shouldReset;
    const reconcileStale = process.argv.includes('--reconcile-stale');
    console.log('=== Akıllı DB İçe Aktarım Başlıyor (Önbellekli & Anomali Korumalı) ===');

    const freshDirIndex = process.argv.indexOf('--fresh-dir');
    const freshDir = freshDirIndex === -1 ? undefined : process.argv[freshDirIndex + 1];
    if (freshDirIndex !== -1 && (!freshDir || freshDir.startsWith('--') || shouldReset)) {
        throw new Error('--fresh-dir geçerli bir dizin gerektirir ve --reset ile birlikte kullanılamaz.');
    }
    const dataDir = freshDir ?? path.join(process.cwd(), '../python_scrapers/data');
    if (!fs.existsSync(dataDir)) {
        console.error(`Veri klasörü bulunamadı: ${dataDir}. Lütfen önce Python scraper'larını çalıştırın.`);
        process.exit(1);
    }

    const files = fs.readdirSync(dataDir).filter((f) => f.endsWith('.json')).sort();
    if (freshDir && files.length === 0) {
        throw new Error('Bu çalışmada aktarılabilecek yeni fiyat dosyası yok.');
    }

    const preservedImages = new Map<string, string>();
    const existingWithImages = await prisma.model.findMany({
        where: { imageUrl: { not: null } },
        select: { slug: true, imageUrl: true, brand: { select: { slug: true } } },
    });
    for (const m of existingWithImages) {
        if (m.imageUrl) {
            preservedImages.set(`${m.brand.slug}/${m.slug}`, m.imageUrl);
        }
    }

    const studioManifestPath = path.join(process.cwd(), '../python_scrapers/studio_images/manifest.json');
    if (fs.existsSync(studioManifestPath)) {
        try {
            const manifest = JSON.parse(fs.readFileSync(studioManifestPath, 'utf-8'));
            for (const item of manifest?.items ?? []) {
                const key = `${item.brand_slug}/${item.model_slug}`;
                const url = String(item.image_url || '');
                if (
                    item.brand_slug &&
                    item.model_slug &&
                    url &&
                    item.uploaded &&
                    !url.includes('/supabase/') &&
                    !preservedImages.has(key)
                ) {
                    preservedImages.set(key, url);
                }
            }
        } catch {
            // ignore malformed manifest
        }
    }
    if (preservedImages.size > 0) {
        console.log(`🖼️  ${preservedImages.size} model görsel eşleşmesi önbelleğe alındı.`);
    }

    if (shouldReset) {
        console.log('🧹 --reset algılandı: mevcut otomobil/ticari katalog tabloları temizleniyor (motosikletler korunur)...');
        const nonMotoWhere = { vehicleCategory: { not: VehicleCategory.Motosiklet } };
        await prisma.$transaction([
            prisma.optionPrice.deleteMany({ where: { option: { model: nonMotoWhere } } }),
            prisma.option.deleteMany({ where: { model: nonMotoWhere } }),
            prisma.price.deleteMany({ where: { trim: { model: nonMotoWhere } } }),
            prisma.trim.deleteMany({ where: { model: nonMotoWhere } }),
            prisma.favorite.deleteMany({ where: { model: nonMotoWhere } }),
            prisma.model.deleteMany({ where: nonMotoWhere }),
        ]);
    }

    console.log(`Toplam ${files.length} markanın fiyat dosyası işlenecek...`);

    let totalTrims = 0;
    let totalOptions = 0;
    let newPricesAdded = 0;
    let newOptionPricesAdded = 0;
    let failedFiles = 0;
    let quarantinedBrands = 0;
    let quarantinedPrices = 0;
    let staleTrimsDeactivated = 0;

    console.log('🚀 Veritabanı önbelleğe alınıyor...');

    const brandCache = new Map<string, CacheEntity>();
    const modelCache = new Map<string, CacheEntity>();
    const trimCache = new Map<string, TrimCacheEntity>();
    const optionCache = new Map<string, CacheEntity & { price?: number | null }>();
    const lastPriceCache = new Map<string, { amount: number; campaignAmount: number | null }>();
    const lastOptionPriceCache = new Map<string, { amount: number }>();

    const [allBrands, allModels, allTrims, allOptions, latestPrices, latestOptionPrices] = await Promise.all([
        prisma.brand.findMany(),
        prisma.model.findMany(),
        prisma.trim.findMany(),
        prisma.option.findMany(),
        prisma.price.findMany({
            distinct: ['trimId'],
            orderBy: [{ trimId: 'asc' }, { date: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
            select: { trimId: true, amount: true, campaignAmount: true },
        }),
        prisma.optionPrice.findMany({
            distinct: ['optionId'],
            orderBy: [{ optionId: 'asc' }, { date: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
            select: { optionId: true, amount: true },
        }),
    ]);

    const modelToBrandId = new Map<string, string>();
    const existingActiveTrimIdsByBrand = new Map<string, Set<string>>();
    for (const b of allBrands) brandCache.set(b.slug, b);
    for (const m of allModels) {
        // Car/LCV import must never collide with or overwrite motorcycle models
        if (m.vehicleCategory !== VehicleCategory.Motosiklet) {
            modelCache.set(`${m.brandId}-${m.slug}`, m);
            modelToBrandId.set(m.id, m.brandId);
        }
    }
    for (const t of allTrims) {
        const cleanEng = t.engine ? t.engine.replace(/cm[³3]{2,}/gi, 'cm³') : null;
        trimCache.set(buildTrimKey(t.modelId, t.name, t.rawName, cleanEng), t);
        if (cleanEng !== t.engine) {
            trimCache.set(buildTrimKey(t.modelId, t.name, t.rawName, t.engine), t);
        }
        if (t.isActive) {
            const bId = modelToBrandId.get(t.modelId);
            if (bId) {
                let set = existingActiveTrimIdsByBrand.get(bId);
                if (!set) {
                    set = new Set<string>();
                    existingActiveTrimIdsByBrand.set(bId, set);
                }
                set.add(t.id);
            }
        }
    }
    for (const o of allOptions) optionCache.set(`${o.modelId}-${o.name}`, o);
    for (const p of latestPrices) lastPriceCache.set(p.trimId, p);
    for (const p of latestOptionPrices) lastOptionPriceCache.set(p.optionId, p);

    console.log(
        `✅ Önbellek Hazır: ${brandCache.size} Marka, ${modelCache.size} Model, ${trimCache.size} Donanım, ${lastPriceCache.size} Fiyat`
    );

    const pendingPrices: Array<{
        trimId: string;
        amount: number;
        campaignAmount: number | null;
        currency: CurrencyType;
        date: Date;
    }> = [];

    const pendingOptionPrices: Array<{
        optionId: string;
        amount: number;
        currency: CurrencyType;
        date: Date;
    }> = [];

    const seenRunTrimKeys = new Set<string>();
    const seenBrandTrimIds = new Map<string, Set<string>>();
    const quarantinedBrandIds = new Set<string>();
    const quarantinedBrandList: Array<{ file: string; reason: string }> = [];
    const dropWarningBrands: Array<{ brand: string; prev: number; next: number }> = [];
    const runTimestamp = new Date();
    const suppressPerBrandTelegram = process.env.FIYATVER_SUPPRESS_PER_BRAND_TELEGRAM === '1';

    for (const file of files) {
        const filePath = path.join(dataDir, file);
        let parsed: unknown;
        try {
            parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
        } catch (err) {
            failedFiles++;
            quarantinedBrandList.push({ file, reason: 'JSON okuma / parse hatası' });
            console.error(`⚠️  JSON okuma hatası (${file}), atlanıyor:`, err);
            if (!suppressPerBrandTelegram) {
                await sendAdminAnomalyAlert({
                    brandFile: file,
                    reason: 'JSON okuma / parse hatası',
                    details: err instanceof Error ? err.message : String(err),
                });
            }
            continue;
        }
        const data: ScrapedItem[] = Array.isArray(parsed) ? parsed : [];

        if (data.length === 0) {
            failedFiles++;
            quarantinedBrandList.push({ file, reason: '0 kayıt döndürdü' });
            console.warn(`🛑 [KARANTİNA] ${file} boş döndü (0 kayıt). Mevcut veritabanı kayıtları korundu.`);
            if (!suppressPerBrandTelegram) {
                await sendAdminAnomalyAlert({
                    brandFile: file,
                    reason: 'Scraper 0 kayıt döndürdü; mevcut veriler korundu.',
                });
            }
            continue;
        }

        // Brand-level circuit breaker: detect sudden >65% drop in trim count
        const sampleBrandName = data.find((d) => d.brand)?.brand?.trim() ?? '';
        const sampleBrandSlug = sampleBrandName ? slugify(sampleBrandName) : '';
        const existingBrand = sampleBrandSlug ? brandCache.get(sampleBrandSlug) : undefined;
        const prevActiveCount = existingBrand
            ? existingActiveTrimIdsByBrand.get(existingBrand.id)?.size ?? 0
            : 0;
        const validTrimRows = data.filter(
            (d) => (d.type || 'trim') === 'trim' && d.brand && d.model &&
                Number(d.price) >= 150_000 && Number(d.price) <= 180_000_000
        ).length;
        if (freshDir && validTrimRows === 0) {
            failedFiles++;
            console.warn(`[HATA] ${file}: Geçerli araç fiyatı yok, dosya atlandı.`);
            continue;
        }

        if (!forceImport && existingBrand && prevActiveCount >= 5 && validTrimRows < Math.ceil(prevActiveCount * 0.35)) {
            quarantinedBrands++;
            quarantinedBrandIds.add(existingBrand.id);
            const msg = `Önceki aktif paket: ${prevActiveCount}, yeni gelen geçerli paket: ${validTrimRows} (>%65 düşüş)`;
            quarantinedBrandList.push({ file: sampleBrandName || file, reason: msg });
            console.warn(`🛑 [ANOMALİ KARANTİNASI] ${file} atlandı — ${msg}`);
            if (!suppressPerBrandTelegram) {
                await sendAdminAnomalyAlert({
                    brandFile: file,
                    reason: 'Marka paket sayısında ani çöküş tespit edildi (>%65 azalma)',
                    details: msg,
                });
            }
            continue;
        }

        if (!forceImport && existingBrand && prevActiveCount >= 5 && validTrimRows < Math.ceil(prevActiveCount * 0.7)) {
            dropWarningBrands.push({
                brand: sampleBrandName || file,
                prev: prevActiveCount,
                next: validTrimRows,
            });
            console.warn(
                `🛡️ [DROP KALKANI] ${sampleBrandName || file}: ${prevActiveCount} -> ${validTrimRows} paket; eski aktif paketler korunacak.`
            );
        }

        console.log(`📦 Okunuyor: ${file} (${data.length} satır)`);

        let acceptedTrims = 0;
        for (const item of data) {
            if (!item.brand || !item.model) continue;

            const itemType = item.type || 'trim';
            const priceVal = typeof item.price === 'number' ? item.price : Number(item.price);
            const minAllowedPrice = itemType === 'option' ? 2_000 : 150_000;
            const maxAllowedPrice = itemType === 'option' ? 5_000_000 : 180_000_000;
            if (!Number.isFinite(priceVal) || priceVal < minAllowedPrice || priceVal > maxAllowedPrice) continue;

            const campaignVal =
                item.campaign_price !== undefined && item.campaign_price !== null
                    ? Number(item.campaign_price)
                    : null;
            const normalizedCampaign =
                campaignVal !== null &&
                Number.isFinite(campaignVal) &&
                campaignVal > 0 &&
                campaignVal < priceVal
                    ? campaignVal
                    : null;

            // 1. Brand
            const brandDisplayName = item.brand.trim();
            const brandSlug = slugify(brandDisplayName);
            if (!brandSlug) continue;

            let brand = brandCache.get(brandSlug);
            if (!brand) {
                brand = await prisma.brand.upsert({
                    where: { slug: brandSlug },
                    create: { name: brandDisplayName, slug: brandSlug, isActive: true },
                    update: { name: brandDisplayName, isActive: true },
                });
                brandCache.set(brandSlug, brand);
            } else if (brand.name && brand.name !== brandDisplayName) {
                brand = await prisma.brand.update({
                    where: { id: brand.id },
                    data: { name: brandDisplayName, isActive: true },
                });
                brandCache.set(brandSlug, brand);
            }

            // 2. Model
            let rawModelName = item.model.replace(/\s+/g, ' ').trim();
            const brandNameCaps = normalizeTurkishAscii(brandDisplayName).toUpperCase();
            let uppercaseModelName = normalizeTurkishAscii(rawModelName).toUpperCase();

            if (uppercaseModelName.startsWith('YENI ')) {
                uppercaseModelName = uppercaseModelName.substring(5).trim();
                rawModelName = rawModelName.substring(5).trim();
            }

            if (uppercaseModelName.startsWith(brandNameCaps + ' ') || uppercaseModelName === brandNameCaps) {
                rawModelName = rawModelName.substring(brandDisplayName.length).trim();
            }

            rawModelName = rawModelName.replace(/[\s,-]+$/, '').trim();
            if (!rawModelName) {
                rawModelName = brandDisplayName;
            }

            const upModel = normalizeTurkishAscii(rawModelName).toUpperCase();
            if (
                upModel.includes('BILINMEYEN') ||
                upModel.includes('YILI') ||
                upModel.includes('FIYAT') ||
                upModel.includes('LISTESI') ||
                upModel === ''
            ) {
                continue;
            }

            const modelSlug = slugify(rawModelName);
            if (!modelSlug) continue;

            const modelCacheKey = `${brand.id}-${modelSlug}`;
            let model = modelCache.get(modelCacheKey);
            const preservedImg = resolvePreservedImage(preservedImages, brandSlug, modelSlug);
            const inferredCategory = inferVehicleCategory(
                brandSlug,
                modelSlug,
                rawModelName,
                item.vehicle_category
            );
            const { bodyType: inferredBodyType, trunkVolumeL: inferredTrunkL } = inferBodyTypeAndTrunk(
                brandSlug,
                modelSlug,
                rawModelName,
                inferredCategory
            );

            if (!model) {
                const richModel = estimateRichModelSpecs({
                    brandSlug,
                    modelSlug,
                    bodyType: inferredBodyType,
                    vehicleCategory: inferredCategory,
                    fuels: [item.fuel],
                });
                model = await prisma.model.upsert({
                    where: { brandId_slug: { brandId: brand.id, slug: modelSlug } },
                    create: {
                        name: rawModelName,
                        slug: modelSlug,
                        brandId: brand.id,
                        vehicleCategory: inferredCategory,
                        bodyType: inferredBodyType,
                        trunkVolumeL: inferredTrunkL,
                        segment: richModel.segment,
                        seats: richModel.seats,
                        warrantyYears: richModel.warrantyYears,
                        warrantyKm: richModel.warrantyKm,
                        batteryWarrantyYears: richModel.batteryWarrantyYears,
                        batteryWarrantyKm: richModel.batteryWarrantyKm,
                        euroNcapStars: richModel.euroNcapStars,
                        lengthMm: richModel.lengthMm,
                        widthMm: richModel.widthMm,
                        wheelbaseMm: richModel.wheelbaseMm,
                        groundClearanceMm: richModel.groundClearanceMm,
                        isActive: true,
                        ...(preservedImg ? { imageUrl: preservedImg } : {}),
                    },
                    update: {
                        name: rawModelName,
                        vehicleCategory: inferredCategory,
                        ...(inferredBodyType ? { bodyType: inferredBodyType } : {}),
                        ...(inferredTrunkL ? { trunkVolumeL: inferredTrunkL } : {}),
                        isActive: true,
                        ...(preservedImg ? { imageUrl: preservedImg } : {}),
                    },
                });
                modelCache.set(modelCacheKey, model);
            } else if (
                model.name !== rawModelName ||
                (!model.imageUrl && preservedImg) ||
                model.vehicleCategory !== inferredCategory ||
                !model.bodyType
            ) {
                model = await prisma.model.update({
                    where: { id: model.id },
                    data: {
                        name: rawModelName,
                        vehicleCategory: inferredCategory,
                        ...(!model.bodyType ? { bodyType: inferredBodyType } : {}),
                        ...(!model.trunkVolumeL ? { trunkVolumeL: inferredTrunkL } : {}),
                        isActive: true,
                        ...(!model.imageUrl && preservedImg ? { imageUrl: preservedImg } : {}),
                    },
                });
                modelCache.set(modelCacheKey, model);
            }

            if (itemType === 'trim') {
                const rawTrimName = (item.trim_name || item.name || '').replace(/\s+/g, ' ').replace(/\*+$/, '').trim();
                const normTrimUpper = normalizeTurkishAscii(rawTrimName).toUpperCase();
                if (
                    !rawTrimName ||
                    normTrimUpper.includes(' TL') ||
                    rawTrimName.includes('₺') ||
                    normTrimUpper.includes('TAVSIYE EDILEN')
                ) {
                    continue;
                }

                const combinedText = normalizeTurkishAscii(
                    `${rawTrimName} ${item.raw_name ?? ''} ${item.engine ?? ''}`
                ).toUpperCase();
                const fuel = detectFuel(item, combinedText);
                const gear = detectGear(item, combinedText, fuel);
                const engine = sanitizeEngineString(item.engine ?? null, fuel);
                const yearSuffix = item.model_year ? ` (${item.model_year})` : '';
                const rawName =
                    (item.raw_name || rawTrimName)
                        .replace(/\s+/g, ' ')
                        .replace(/\bbgbg\b/gi, 'bg')
                        .trim() + yearSuffix;

                const trimCacheKey = buildTrimKey(model.id, rawTrimName, rawName, engine);
                if (seenRunTrimKeys.has(trimCacheKey)) {
                    continue;
                }
                seenRunTrimKeys.add(trimCacheKey);

                totalTrims++;

                const engSpecs = estimateTrimEngineeringSpecs({
                    brandSlug,
                    modelSlug,
                    trimName: rawTrimName,
                    rawName,
                    engine,
                    fuel,
                    bodyType: model.bodyType ?? inferredBodyType,
                    vehicleCategory: model.vehicleCategory ?? inferredCategory,
                });
                const richTrim = estimateRichTrimSpecs({
                    brandSlug,
                    modelSlug,
                    trimName: rawTrimName,
                    rawName,
                    engine,
                    fuel,
                    gear,
                    powerHp: engSpecs.powerHp,
                    dcChargeKw: engSpecs.dcChargeKw,
                    vehicleCategory: model.vehicleCategory ?? inferredCategory,
                });

                let trim = trimCache.get(trimCacheKey);

                if (!trim) {
                    trim = await prisma.trim.create({
                        data: {
                            modelId: model.id,
                            name: rawTrimName,
                            rawName,
                            engine,
                            gear,
                            fuel,
                            powerHp: engSpecs.powerHp,
                            torqueNm: richTrim.torqueNm,
                            topSpeedKmh: richTrim.topSpeedKmh,
                            drivetrain: richTrim.drivetrain,
                            gearboxLabel: richTrim.gearboxLabel,
                            wltpRangeKm: engSpecs.wltpRangeKm,
                            batteryKwh: engSpecs.batteryKwh,
                            dcChargeKw: engSpecs.dcChargeKw,
                            dcChargeTimeMin: richTrim.dcChargeTimeMin,
                            acChargeKw: richTrim.acChargeKw,
                            fuelConsumption: engSpecs.fuelConsumption,
                            acceleration0to100: engSpecs.acceleration0to100,
                            highlights: richTrim.highlights,
                            isActive: true,
                        },
                    });
                    trimCache.set(trimCacheKey, trim);
                } else if (
                    trim.rawName !== rawName ||
                    trim.engine !== engine ||
                    trim.gear !== gear ||
                    trim.fuel !== fuel ||
                    !trim.powerHp ||
                    !trim.drivetrain ||
                    !trim.highlights?.length ||
                    trim.isActive === false
                ) {
                    trim = await prisma.trim.update({
                        where: { id: trim.id },
                        data: {
                            rawName,
                            engine,
                            gear,
                            fuel,
                            ...(!trim.powerHp
                                ? {
                                      powerHp: engSpecs.powerHp,
                                      wltpRangeKm: engSpecs.wltpRangeKm,
                                      batteryKwh: engSpecs.batteryKwh,
                                      dcChargeKw: engSpecs.dcChargeKw,
                                      fuelConsumption: engSpecs.fuelConsumption,
                                      acceleration0to100: engSpecs.acceleration0to100,
                                  }
                                : {}),
                            ...(!trim.drivetrain
                                ? {
                                      torqueNm: richTrim.torqueNm,
                                      topSpeedKmh: richTrim.topSpeedKmh,
                                      drivetrain: richTrim.drivetrain,
                                      gearboxLabel: richTrim.gearboxLabel,
                                      dcChargeTimeMin: richTrim.dcChargeTimeMin,
                                      acChargeKw: richTrim.acChargeKw,
                                  }
                                : {}),
                            ...(!trim.highlights?.length ? { highlights: richTrim.highlights } : {}),
                            isActive: true,
                        },
                    });
                    trimCache.set(trimCacheKey, trim);
                }

                let brandSeen = seenBrandTrimIds.get(brand.id);
                if (!brandSeen) {
                    brandSeen = new Set<string>();
                    seenBrandTrimIds.set(brand.id, brandSeen);
                }
                brandSeen.add(trim.id);

                const lastPrice = lastPriceCache.get(trim.id);
                const lastCampaign = lastPrice?.campaignAmount ?? null;

                // Row-level price & campaign spike/drop circuit breaker (>45% sudden crash or >85% single-run jump)
                if (!forceImport && lastPrice && lastPrice.amount > 0) {
                    const prevEffective =
                        lastCampaign && lastCampaign > 0 && lastCampaign < lastPrice.amount
                            ? lastCampaign
                            : lastPrice.amount;
                    const nextEffective =
                        normalizedCampaign && normalizedCampaign > 0 && normalizedCampaign < priceVal
                            ? normalizedCampaign
                            : priceVal;
                    const listRatio = priceVal / lastPrice.amount;
                    const effRatio = nextEffective / prevEffective;
                    if (listRatio < 0.55 || listRatio > 1.85 || effRatio < 0.55 || effRatio > 1.85) {
                        quarantinedPrices++;
                        console.warn(
                            `🛑 [ANOMALİ FİYAT ENGELİ] ${brandDisplayName} ${rawModelName} ${rawTrimName}: ${prevEffective} -> ${nextEffective}`
                        );
                        if (!suppressPerBrandTelegram) {
                            await sendAdminAnomalyAlert({
                                brandFile: file,
                                reason: `${brandDisplayName} ${rawModelName} (${rawTrimName}) için anormal fiyat sıçraması engellendi`,
                                details: `Önceki: ${prevEffective} TL -> Gelen: ${nextEffective} TL`,
                            });
                        }
                        continue;
                    }
                }

                acceptedTrims++;
                if (!lastPrice || lastPrice.amount !== priceVal || lastCampaign !== normalizedCampaign) {
                    pendingPrices.push({
                        trimId: trim.id,
                        amount: priceVal,
                        campaignAmount: normalizedCampaign,
                        currency: CurrencyType.TRY,
                        date: runTimestamp,
                    });
                    lastPriceCache.set(trim.id, { amount: priceVal, campaignAmount: normalizedCampaign });
                    newPricesAdded++;
                }
            } else if (itemType === 'option' && item.name) {
                const optName = item.name.replace(/\s+/g, ' ').trim();
                if (!optName || optName.length < 2) continue;
                totalOptions++;
                const optCategory = item.category?.trim() || inferOptionCategory(optName);
                const optionCacheKey = `${model.id}-${optName}`;
                let option = optionCache.get(optionCacheKey);

                if (!option) {
                    option = await prisma.option.upsert({
                        where: { modelId_name: { modelId: model.id, name: optName } },
                        create: {
                            modelId: model.id,
                            name: optName,
                            category: optCategory,
                            price: priceVal,
                            currency: CurrencyType.TRY,
                            date: runTimestamp,
                            isActive: true,
                        },
                        update: {
                            category: optCategory,
                            price: priceVal,
                            date: runTimestamp,
                            isActive: true,
                        },
                    });
                    optionCache.set(optionCacheKey, option);
                } else if (option.price !== priceVal) {
                    option = await prisma.option.update({
                        where: { id: option.id },
                        data: { category: optCategory, price: priceVal, date: runTimestamp, isActive: true },
                    });
                    optionCache.set(optionCacheKey, option);
                }

                const lastOptPrice = lastOptionPriceCache.get(option.id);
                if (!lastOptPrice || lastOptPrice.amount !== priceVal) {
                    pendingOptionPrices.push({
                        optionId: option.id,
                        amount: priceVal,
                        currency: CurrencyType.TRY,
                        date: runTimestamp,
                    });
                    lastOptionPriceCache.set(option.id, { amount: priceVal });
                    newOptionPricesAdded++;
                }
            }
        }
        if (freshDir && acceptedTrims === 0) {
            failedFiles++;
            if (existingBrand) quarantinedBrandIds.add(existingBrand.id);
            console.warn(`[HATA] ${file}: Hiçbir araç fiyatı kabul edilmedi.`);
        }
    }

    const CHUNK_SIZE = 250;
    for (let i = 0; i < pendingPrices.length; i += CHUNK_SIZE) {
        await prisma.price.createMany({
            data: pendingPrices.slice(i, i + CHUNK_SIZE),
        });
    }
    for (let i = 0; i < pendingOptionPrices.length; i += CHUNK_SIZE) {
        await prisma.optionPrice.createMany({
            data: pendingOptionPrices.slice(i, i + CHUNK_SIZE),
        });
    }

    // Reconcile stale trims that disappeared from healthy (>=70% coverage) brand scrapes
    if (reconcileStale && !shouldReset) {
        for (const [brandId, seenIds] of seenBrandTrimIds.entries()) {
            if (quarantinedBrandIds.has(brandId)) continue;
            const prevIds = existingActiveTrimIdsByBrand.get(brandId);
            if (!prevIds || prevIds.size === 0) continue;
            if (!forceImport && seenIds.size < Math.ceil(prevIds.size * 0.7)) continue;

            const staleIds = Array.from(prevIds).filter((id) => !seenIds.has(id));
            if (staleIds.length > 0) {
                await prisma.trim.updateMany({
                    where: { id: { in: staleIds } },
                    data: { isActive: false },
                });
                staleTrimsDeactivated += staleIds.length;
            }
        }
    }

    // Evaluate active user PriceAlerts (anti-spam: one-shot target hit, track rising baselines, proper moto/car href)
    let alertsTriggered = 0;
    const telegramBroadcastedModels = new Set<string>();
    const activeAlerts = await prisma.priceAlert.findMany({
        where: { isActive: true, model: { isActive: true, brand: { isActive: true } } },
        select: {
            id: true,
            userId: true,
            modelId: true,
            targetPrice: true,
            baselinePrice: true,
            triggeredAt: true,
            profile: { select: { email: true } },
            model: {
                select: {
                    name: true,
                    slug: true,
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
    });

    for (const alert of activeAlerts) {
        const prices = alert.model.trims
            .map((t) => {
                const p = t.prices[0];
                if (!p) return 0;
                return p.campaignAmount && p.campaignAmount < p.amount ? p.campaignAmount : p.amount;
            })
            .filter((v) => v > 0);
        if (prices.length === 0) continue;

        const currentMin = Math.min(...prices);
        const alreadyTriggeredAtPrice =
            alert.triggeredAt !== null && alert.baselinePrice > 0 && currentMin >= alert.baselinePrice;
        const hitTarget =
            alert.targetPrice !== null && currentMin <= alert.targetPrice && !alreadyTriggeredAtPrice;
        const droppedBelowBaseline = alert.baselinePrice > 0 && currentMin < alert.baselinePrice;

        if (hitTarget || droppedBelowBaseline) {
            const fmt = new Intl.NumberFormat('tr-TR', {
                style: 'currency',
                currency: 'TRY',
                maximumFractionDigits: 0,
            });
            const carName = `${alert.model.brand.name} ${alert.model.name}`;
            const isMoto = alert.model.vehicleCategory === VehicleCategory.Motosiklet;
            const detailHref = isMoto
                ? `/motosiklet/${alert.model.brand.slug}/${alert.model.slug}`
                : `/fiyatlar/${alert.model.brand.slug}/${alert.model.slug}`;
            const title = hitTarget
                ? `${carName} hedef fiyatına ulaştı!`
                : `${carName} fiyatı düştü!`;
            const diff = Math.max(0, alert.baselinePrice - currentMin);
            const message = hitTarget
                ? `Yeni başlangıç fiyatı ${fmt.format(currentMin)} (hedef: ${fmt.format(alert.targetPrice!)}).`
                : `Başlangıç fiyatı ${fmt.format(diff)} düşerek ${fmt.format(currentMin)} oldu.`;

            const prevBaseline = alert.baselinePrice;
            await prisma.$transaction([
                prisma.notification.create({
                    data: {
                        userId: alert.userId,
                        type: hitTarget ? 'target_hit' : 'price_drop',
                        title,
                        message,
                        href: detailHref,
                    },
                }),
                prisma.priceAlert.update({
                    where: { id: alert.id },
                    data: {
                        baselinePrice: currentMin,
                        triggeredAt: runTimestamp,
                        ...(hitTarget ? { isActive: false } : {}),
                    },
                }),
            ]);

            const alertPayload = {
                toEmail: alert.profile?.email ?? null,
                carName,
                brandSlug: alert.model.brand.slug,
                modelSlug: alert.model.slug,
                previousPrice: prevBaseline,
                currentPrice: currentMin,
                targetPrice: alert.targetPrice,
                hitTarget,
            };
            await sendPriceAlertEmail(alertPayload);
            if (!telegramBroadcastedModels.has(alert.modelId)) {
                telegramBroadcastedModels.add(alert.modelId);
                await sendTelegramPriceDrop(alertPayload);
            }
            alertsTriggered++;
        } else if (alert.baselinePrice > 0 && currentMin > alert.baselinePrice) {
            // Track upward moves so a future drop from the higher price triggers properly
            await prisma.priceAlert.update({
                where: { id: alert.id },
                data: { baselinePrice: currentMin },
            });
        }
    }

    // Daily DB hygiene: prune expired sessions and read notifications older than 90 days
    try {
        const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
        const [prunedSessions, prunedNotifs] = await Promise.all([
            prisma.session.deleteMany({ where: { expiresAt: { lt: runTimestamp } } }),
            prisma.notification.deleteMany({ where: { isRead: true, createdAt: { lt: ninetyDaysAgo } } }),
        ]);
        if (prunedSessions.count > 0 || prunedNotifs.count > 0) {
            console.log(`🧹 DB hijyen: ${prunedSessions.count} süresi dolmuş oturum, ${prunedNotifs.count} eski bildirim temizlendi.`);
        }
    } catch {
        // non-fatal hygiene cleanup
    }

    const skippedBrands = failedFiles + quarantinedBrands;
    try {
        const statusDir = path.join(process.cwd(), '../python_scrapers/_status');
        fs.mkdirSync(statusDir, { recursive: true });
        const summaryPath = path.join(statusDir, 'last_import_summary.json');
        const tmpPath = `${summaryPath}.tmp`;
        fs.writeFileSync(
            tmpPath,
            JSON.stringify(
                {
                    finishedAt: new Date().toISOString(),
                    totalFiles: files.length,
                    totalTrims,
                    totalOptions,
                    newPricesAdded,
                    newOptionPricesAdded,
                    failedFiles,
                    quarantinedBrands,
                    quarantinedBrandList,
                    dropWarningBrands,
                    quarantinedPrices,
                    staleTrimsDeactivated,
                    alertsTriggered,
                },
                null,
                2
            ),
            'utf-8'
        );
        fs.renameSync(tmpPath, summaryPath);
    } catch {
        // non-fatal
    }

    if (freshDir && skippedBrands > 0) {
        process.exitCode = skippedBrands === files.length ? 1 : 2;
        console.warn(`[AKTARIM] ${skippedBrands}/${files.length} marka dosyasındaki araç fiyatları güncellenemedi.`);
    } else {
        console.log('\n✅ AKTARIM TAMAMLANDI!');
    }
    console.log(
        `📊 İşlenen Trim: ${totalTrims} | Opsiyon: ${totalOptions} | Hatalı Dosya: ${failedFiles} | Karantina Marka: ${quarantinedBrands} | Karantina Fiyat: ${quarantinedPrices} | Pasife Alınan Eski Paket: ${staleTrimsDeactivated}`
    );
    console.log(`📈 Yeni Eklenen Fiyat Geçmişi Satırı: ${newPricesAdded} (Opsiyon: ${newOptionPricesAdded}) | Tetiklenen Alarm: ${alertsTriggered}`);
}

importScrapingData()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
