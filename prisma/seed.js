import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { seedMetadata } from './seedMetadata.js';
import { seedExercises } from './seedExercises.js';

const prisma = new PrismaClient();

export async function seedAdmin() {
  const defaultPassword = process.env.ADMIN_DEFAULT_PASSWORD || 'admin123456';
  const hashedPassword = await bcrypt.hash(defaultPassword, 10);

  const adminUsers = [
    {
      mobile: 'admin',
      name: 'مدیر کل سیستم',
      role: 'ADMIN',
      password: hashedPassword,
    },
    {
      mobile: '09120000000',
      name: 'مدیر سیستم',
      role: 'ADMIN',
      password: hashedPassword,
    },
  ];

  for (const adminData of adminUsers) {
    const existing = await prisma.user.findUnique({
      where: { mobile: adminData.mobile },
    });

    if (!existing) {
      await prisma.user.create({
        data: adminData,
      });
      console.log(`[Seed] Created admin user: ${adminData.mobile}`);
    } else {
      await prisma.user.update({
        where: { id: existing.id },
        data: {
          role: 'ADMIN',
          password: existing.password || hashedPassword,
        },
      });
      console.log(`[Seed] Updated admin user role: ${adminData.mobile}`);
    }
  }
}

async function main() {
  try {
    await seedAdmin();
    await seedMetadata();
    await seedExercises();
  } catch (error) {
    console.error('Seeding error:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

if (process.argv[1]?.endsWith('seed.js')) {
  main();
}
