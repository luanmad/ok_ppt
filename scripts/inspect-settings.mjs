import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
const rows = await prisma.siteSetting.findMany();
console.log('stored keys:', rows.map((r) => r.key).join(', ') || '(none)');
const hero = rows.find((r) => r.key === 'heroDesc');
console.log('heroDesc:', hero ? hero.value : '(default)');
await prisma.$disconnect();
