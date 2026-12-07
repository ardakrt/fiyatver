import { prisma } from '@/lib/prisma';
import { requireAdminPage } from '@/lib/admin-guard';
import BrandEditForm from './BrandEditForm';
import { notFound } from 'next/navigation';

export default async function BrandEditPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const { id } = await params;
  const brand = await prisma.brand.findUnique({
    where: { id },
  });

  if (!brand) {
    notFound();
  }

  return <BrandEditForm brand={brand} />;
}
