import { prisma } from '@/lib/prisma';
import { unstable_cache } from 'next/cache';

const ELECTRIC_MODEL_KEYWORDS = [
    'ioniq', 'kona electric', 'e-', 'ev6', 'ev9', 'id.', 'id ', 'e-tron',
    'enyaq', 'born', 'mach-e', 'mustang mach', 'i3', 'i4', 'i5', 'i7', 'ix',
    'ix1', 'ix3', 'atto', 'seal', 'dolphin', 'han', 'tang', 'song',
    'model s', 'model 3', 'model x', 'model y', 'cybertruck',
    'zoe', 'megane e-tech', 'scenic e-tech',
    'e-208', 'e-2008', 'e-308', 'e-3008', 'e-408', 'e-5008',
    'e-c4', 'ë-c4', 'ë-berlingo', 'e-berlingo',
    'mokka-e', 'corsa-e', 'astra-e', 'combo-e', 'vivaro-e', 'zafira-e',
    'spring', 'elroq', 'epiq', 'togg', 't10x', 't10f', 'atto 3', 'sealion',
    'ocean', 'mg4', 'mg zs ev', 'marvel r', 'eqe', 'eqa', 'eqb', 'eqc', 'eqs',
    'q4 e-tron', 'q6 e-tron', 'q8 e-tron', 'taycan', 'macan electric',
    'leaf', 'ariya', 'solterra', 'bz4x', 'volvo ex30', 'volvo ex40',
    'volvo ex90', 'ex30', 'ex40', 'ex90', 'ec40', 'xc40 recharge',
    'fortwo eq', 'forfour eq', '#1', '#3', 'captur e-tech', 'clio e-tech',
    'austral e-tech', 'tonale', 'junior', 'eletre', 'emeya', 'air',
    'gravity', 'ff 91', 'polestar', 'ora', 'wey',
] as const;

const HYBRID_MODEL_KEYWORDS = [
    'hybrid', 'hibrit', 'phev', 'plug-in', 'e-tech',
    'prius', 'yaris cross', 'corolla cross', 'c-hr', 'rav4',
    'niro', 'sportage', 'sorento', 'tucson', 'santa fe', 'kona hybrid',
    'outlander phev',
] as const;

function detectFuelCategory(modelName: string, trims: { fuel: string | null; prices: { amount: number; campaignAmount: number | null }[] }[]): string {
    const name = modelName.toLocaleLowerCase('tr-TR');

    const fuelCounts: Record<string, number> = {};
    for (const t of trims) {
        if (!t.fuel) continue;
        const f = t.fuel.toLocaleLowerCase('tr-TR');
        if (f.includes('elektrik') || f === 'ev' || f === 'electric') {
            fuelCounts['elektrikli'] = (fuelCounts['elektrikli'] || 0) + 1;
        } else if (f.includes('hibrit') || f.includes('hybrid') || f.includes('phev') || f.includes('plug-in')) {
            fuelCounts['hibrit'] = (fuelCounts['hibrit'] || 0) + 1;
        } else if (f.includes('dizel') || f.includes('diesel')) {
            fuelCounts['dizel'] = (fuelCounts['dizel'] || 0) + 1;
        } else if (f.includes('benzin') || f.includes('petrol') || f.includes('gasoline')) {
            fuelCounts['benzinli'] = (fuelCounts['benzinli'] || 0) + 1;
        } else if (f.includes('lpg')) {
            fuelCounts['lpg'] = (fuelCounts['lpg'] || 0) + 1;
        }
    }

    if (Object.keys(fuelCounts).length > 0) {
        const sorted = Object.entries(fuelCounts).sort((a, b) => b[1] - a[1]);
        return sorted[0][0];
    }

    if (ELECTRIC_MODEL_KEYWORDS.some(k => name.includes(k))) return 'elektrikli';
    if (HYBRID_MODEL_KEYWORDS.some(k => name.includes(k))) return 'hibrit';

    return 'benzinli';
}

const VALID_SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const getModelsForBrand = async (slug: string) => {
    const cleanSlug = typeof slug === 'string' ? slug.trim().toLowerCase() : '';
    if (!cleanSlug || cleanSlug.length > 80 || !VALID_SLUG_RE.test(cleanSlug)) {
        return [];
    }
    return unstable_cache(
        async () => {
            const brand = await prisma.brand.findUnique({
                where: { slug: cleanSlug },
                select: { id: true },
            });

            if (!brand) return [];

            const models = await prisma.model.findMany({
                where: { brandId: brand.id, isActive: true, vehicleCategory: { not: 'Motosiklet' } },
                select: {
                    id: true,
                    name: true,
                    slug: true,
                    imageUrl: true,
                    vehicleCategory: true,
                    bodyType: true,
                    trunkVolumeL: true,
                    trims: {
                        where: { isActive: true },
                        select: {
                            fuel: true,
                            powerHp: true,
                            wltpRangeKm: true,
                            prices: {
                                orderBy: { date: 'desc' },
                                take: 1,
                                select: { amount: true, campaignAmount: true },
                            },
                        },
                    },
                },
                orderBy: { name: 'asc' },
            });

            return models.map(({ trims, imageUrl, ...model }) => {
                const prices = trims
                    .flatMap(t => t.prices)
                    .map(p => p.campaignAmount ?? p.amount)
                    .filter(p => p > 0);
                const minPrice = prices.length > 0 ? Math.min(...prices) : null;
                const hps = trims.map(t => t.powerHp).filter((v): v is number => typeof v === 'number' && v > 0);
                const ranges = trims.map(t => t.wltpRangeKm).filter((v): v is number => typeof v === 'number' && v > 0);

                return {
                    ...model,
                    imageUrl,
                    fuelCategory: detectFuelCategory(model.name, trims),
                    minPrice,
                    maxPowerHp: hps.length > 0 ? Math.max(...hps) : null,
                    maxRangeKm: ranges.length > 0 ? Math.max(...ranges) : null,
                };
            });
        },
        ['brand-models-v4', cleanSlug],
        {
            revalidate: 3600,
            tags: ['models', `brand:${cleanSlug}:models`],
        }
    )();
};
