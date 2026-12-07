import { prisma } from '@/lib/prisma';
import { requireAdminPage } from '@/lib/admin-guard';
import ModelEditForm from './ModelEditForm';
import { notFound } from 'next/navigation';

export default async function ModelEditPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const { id } = await params;
  const model = await prisma.model.findUnique({
    where: { id },
    include: { brand: true },
  });

  if (!model) {
    notFound();
  }

  return <ModelEditForm model={model} />;
}
