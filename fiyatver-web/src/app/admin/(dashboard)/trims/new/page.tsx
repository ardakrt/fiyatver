import { prisma } from '@/lib/prisma';
import { requireAdminPage } from '@/lib/admin-guard';
import NewTrimClient from './NewTrimClient';

async function getModelsWithBrands() {
    return prisma.model.findMany({
        orderBy: [{ brand: { name: 'asc' } }, { name: 'asc' }],
        select: {
            id: true,
            name: true,
            brand: { select: { name: true } },
        },
    });
}

export default async function NewTrimPage() {
    await requireAdminPage();
    const models = await getModelsWithBrands();
    return <NewTrimClient models={models} />;
}
