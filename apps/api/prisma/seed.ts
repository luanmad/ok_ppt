import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { ROLE_DEFS } from '../src/common/permissions';

const prisma = new PrismaClient();

async function main() {
  const bcryptCost = Number(process.env.BCRYPT_COST || 12);

  for (const def of ROLE_DEFS) {
    const role = await prisma.role.upsert({
      where: { code: def.code },
      update: { name: def.name },
      create: { code: def.code, name: def.name },
    });
    await prisma.rolePermission.deleteMany({ where: { roleId: role.id } });
    await prisma.rolePermission.createMany({
      data: def.permissions.map((p) => ({ roleId: role.id, permission: p })),
    });
    console.log(`角色 ${def.code} 权限已同步：${def.permissions.length} 项`);
  }

  const adminEmail = (process.env.ADMIN_EMAIL || 'admin@okppt.local').toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD || 'Admin@123456';
  let admin = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (!admin) {
    admin = await prisma.user.create({
      data: {
        email: adminEmail,
        nickname: '超级管理员',
        passwordHash: await bcrypt.hash(adminPassword, bcryptCost),
        status: 'active',
      },
    });
    console.log(`已创建超级管理员：${adminEmail}`);
  }

  const roles = await prisma.role.findMany();
  const roleMap = new Map(roles.map((r) => [r.code, r.id]));
  await prisma.userRole.deleteMany({ where: { userId: admin.id } });
  await prisma.userRole.createMany({
    data: ['USER', 'SUPER_ADMIN'].map((code) => ({ userId: admin.id, roleId: roleMap.get(code) as number })),
  });

  console.log('seed 完成。管理员账号：', adminEmail);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
