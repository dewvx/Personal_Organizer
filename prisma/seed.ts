import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { DEFAULT_CATEGORIES, DEFAULT_WALLETS } from '../src/lib/defaults';

const prisma = new PrismaClient();

async function main() {
  const demoEmail = 'demo@personalorganizer.local';
  const passwordHash = await bcrypt.hash('demo1234', 10);

  const user = await prisma.user.upsert({
    where: { email: demoEmail },
    update: {
      name: 'Demo User',
    },
    create: {
      email: demoEmail,
      name: 'Demo User',
      passwordHash,
      dormModeEnabled: true,
    },
  });

  for (const cat of DEFAULT_CATEGORIES) {
    await prisma.category.upsert({
      where: {
        userId_name: {
          userId: user.id,
          name: cat.name,
        },
      },
      update: {},
      create: {
        userId: user.id,
        ...cat,
      },
    });
  }

  for (const wallet of DEFAULT_WALLETS) {
    await prisma.wallet.upsert({
      where: {
        userId_name: {
          userId: user.id,
          name: wallet.name,
        },
      },
      update: {},
      create: {
        userId: user.id,
        ...wallet,
      },
    });
  }

  console.log(
    `Seeded user ${demoEmail} with ${DEFAULT_CATEGORIES.length} categories and ${DEFAULT_WALLETS.length} wallets.`
  );
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
