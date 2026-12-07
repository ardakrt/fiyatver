import { prisma } from '@/lib/prisma';
import { requireAdminPage } from '@/lib/admin-guard';
import ModelsClient from './ModelsClient';

async function getModels() {
    const models = await prisma.model.findMany({
        where: { isActive: true, brand: { isActive: true } },
        orderBy: [
            { brand: { name: 'asc' } },
            { name: 'asc' },
        ],
        include: {
            brand: {
                select: {
                    name: true,
                    slug: true,
                },
            },
            _count: {
                select: {
                    trims: { where: { isActive: true } },
                    options: { where: { isActive: true } },
                },
            },
        },
    });

    const modelIds = models.map(m => m.id);
    const latestPrices = modelIds.length > 0
        ? await prisma.price.findMany({
            where: { trim: { isActive: true, modelId: { in: modelIds } } },
            distinct: ['trimId'],
            orderBy: [{ trimId: 'asc' }, { date: 'desc' }],
            select: {
                amount: true,
                campaignAmount: true,
                trim: { select: { modelId: true } },
            },
        })
        : [];

    const minPriceMap = new Map<string, number>();
    for (const p of latestPrices) {
        const effective = p.campaignAmount ?? p.amount;
        if (effective <= 0) continue;
        const current = minPriceMap.get(p.trim.modelId);
        if (current === undefined || effective < current) {
            minPriceMap.set(p.trim.modelId, effective);
        }
    }

    return models.map(model => ({
        id: model.id,
        name: model.name,
        slug: model.slug,
        createdAt: model.createdAt.toISOString(),
        brand: {
            name: model.brand.name,
            slug: model.brand.slug,
        },
        _count: model._count,
        minPrice: minPriceMap.get(model.id) ?? null,
    }));
}

export default async function AdminModelsPage() {
    await requireAdminPage();
    const models = await getModels();
    return <ModelsClient models={models} />;
}
