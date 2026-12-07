import { prisma } from '@/lib/prisma';
import { requireAdminPage } from '@/lib/admin-guard';
import NewModelClient from './NewModelClient';

async function getBrands() {
    return prisma.brand.findMany({
        orderBy: { name: 'asc' },
        select: { id: true, name: true },
    });
}

export default async function NewModelPage() {
    await requireAdminPage();
    const brands = await getBrands();
    return <NewModelClient brands={brands} />;
}
