import fs from 'fs';
import path from 'path';
import { PrismaClient } from '@prisma/client';
import jwt from 'jsonwebtoken';

const root = path.resolve(import.meta.dirname, '..');
const envFile = path.join(root, 'apps', 'api', '.env');
const env = {};
for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
  const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m) env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}
process.env.DATABASE_URL = `file:${path.join(root, 'data', 'db', 'app.db').replace(/\\/g, '/')}`;
const prisma = new PrismaClient();

const users = await prisma.user.findMany({
  include: { roles: { include: { role: true } } },
  take: 20,
});
let normal = users.find(
  (u) => u.roles.length > 0 && u.roles.every((r) => r.role.code === 'USER') && !u.roles.some((r) => r.role.code === 'SUPER_ADMIN'),
);
let created = null;
if (!normal) {
  const role = await prisma.role.findUnique({ where: { code: 'USER' } });
  created = await prisma.user.create({
    data: {
      email: `gating-${Date.now()}@okppt.local`,
      passwordHash: 'x',
      nickname: 'gating-test',
      roles: { create: [{ roleId: role.id }] },
    },
    include: { roles: { include: { role: true } } },
  });
  normal = created;
}
const admin = users.find((u) => u.roles.some((r) => r.role.code === 'SUPER_ADMIN'));
console.log('normal:', normal?.id, normal?.email, 'admin:', admin?.id, admin?.email);

function token(user) {
  return jwt.sign({ sub: String(user.id), typ: 'access' }, env.JWT_SECRET, { expiresIn: '10m' });
}

async function detail(user) {
  const r = await fetch('http://localhost:3000/api/materials/PPT00010', {
    headers: { Authorization: `Bearer ${token(user)}` },
  });
  const j = await r.json();
  return { status: r.status, pages: j.data?.pages?.length, limit: j.data?.previewLimit, total: j.data?.pageCount, locked: j.data?.lockedPreviewPages, vip: j.data?.isVip };
}

async function page(user, n) {
  const r = await fetch(`http://localhost:3000/api/materials/PPT00010/pages/${n}`, {
    headers: { Authorization: `Bearer ${token(user)}` },
  });
  return { status: r.status, type: r.headers.get('content-type'), bytes: (await r.arrayBuffer()).byteLength };
}

if (normal) {
  const d = await detail(normal);
  console.log('normal detail:', d);
  console.log('normal page11:', await page(normal, 11));
}
if (admin) {
  const d = await detail(admin);
  console.log('admin detail:', d);
  console.log('admin page11:', await page(admin, 11));
}
if (created) await prisma.user.delete({ where: { id: created.id } });
await prisma.$disconnect();
