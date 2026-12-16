import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { toIsoDateString } from '@/lib/format';
import { prisma } from '@/lib/prisma';
import {
  EntriesClient,
  type EntryCategoryOption,
  type SerializedEntry,
} from '@/components/entries/EntriesClient';

export const dynamic = 'force-dynamic';

export default async function EntriesPage() {
  const session = await auth();
  if (!session?.user?.id) {
    redirect('/login');
  }

  const userId = session.user.id;

  const [entries, categories] = await Promise.all([
    prisma.entry.findMany({
      where: { userId, isArchived: false },
      include: {
        items: { orderBy: { sortOrder: 'asc' } },
        category: { select: { id: true, name: true, color: true } },
      },
      orderBy: [{ createdAt: 'desc' }],
    }),
    prisma.category.findMany({
      where: { userId },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      select: { id: true, name: true, color: true },
    }),
  ]);

  const serializedEntries: SerializedEntry[] = entries.map((entry) => ({
    id: entry.id,
    title: entry.title,
    description: entry.description,
    entryDate: toIsoDateString(entry.entryDate),
    dueDate: entry.dueDate ? toIsoDateString(entry.dueDate) : null,
    status: entry.status,
    priority: entry.priority,
    amount: entry.amount !== null ? Number(entry.amount) : null,
    tags: entry.tags,
    createdAt: toIsoDateString(entry.createdAt),
    category: entry.category,
    items: entry.items.map((item) => ({
      id: item.id,
      title: item.title,
      amount: Number(item.amount),
      quantity: item.quantity,
      isCompleted: item.isCompleted,
      sortOrder: item.sortOrder,
    })),
  }));

  const serializedCategories: EntryCategoryOption[] = categories.map((cat) => ({
    id: cat.id,
    name: cat.name,
    color: cat.color,
  }));

  return (
    <EntriesClient
      entries={serializedEntries}
      categories={serializedCategories}
    />
  );
}
