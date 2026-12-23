import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import { AppShell } from '@/components/layout/AppShell';

export default async function AppLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const session = await auth();
  if (!session?.user?.id) {
    redirect('/login');
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { isPro: true },
  });
  const isPro = dbUser?.isPro ?? false;

  return (
    <AppShell
      userName={session.user.name || 'ผู้ใช้งาน'}
      userEmail={session.user.email || ''}
      isPro={isPro}
    >
      {children}
    </AppShell>
  );
}
