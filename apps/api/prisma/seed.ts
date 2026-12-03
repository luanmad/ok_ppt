import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { ROLE_DEFS } from '../src/common/permissions';

const prisma = new PrismaClient();

/** 生成满足强度要求的随机初始密码（大小写 + 数字 + 符号） */
function generateInitPassword() {
  const raw = crypto.randomBytes(18).toString('base64').replace(/[^A-Za-z0-9]/g, '');
  const letters = raw.slice(0, 6).toLowerCase();
  const upper = raw.slice(6, 9).toUpperCase();
  const digits = String(crypto.randomInt(1000, 9999));
  return `${upper}${letters}@${digits}`;
}

/**
 * seed 只在“首次初始化”使用 .env 里的初始密码，成功后立刻把它从 .env 清空，
 * 后续改密只能通过登录后的强制改密页或后台重置。
 */
function scrubAdminPasswordFromEnv() {
  const envPath = path.resolve(__dirname, '../.env');
  if (!fs.existsSync(envPath)) return false;
  const raw = fs.readFileSync(envPath, 'utf8');
  let changed = false;
  const out = raw.split(/\r?\n/).map((line) => {
    if (/^\s*ADMIN_PASSWORD\s*=/.test(line)) {
      changed = true;
      return '# ADMIN_PASSWORD 已废弃，请改用 ADMIN_INIT_PASSWORD（仅首次 seed 使用，seed 后自动清空）';
    }
    if (/^\s*ADMIN_INIT_PASSWORD\s*=/.test(line)) {
      const value = line.replace(/^\s*ADMIN_INIT_PASSWORD\s*=\s*/, '').trim();
      if (value !== '') changed = true;
      return 'ADMIN_INIT_PASSWORD=';
    }
    return line;
  });
  if (changed) fs.writeFileSync(envPath, out.join('\n'), 'utf8');
  return changed;
}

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
  let admin = await prisma.user.findUnique({ where: { email: adminEmail } });
  let tempPassword = '';

  if (!admin) {
    // 兼容旧版 ADMIN_PASSWORD；新配置统一用 ADMIN_INIT_PASSWORD
    const fromEnv = (process.env.ADMIN_INIT_PASSWORD || process.env.ADMIN_PASSWORD || '').trim();
    tempPassword = fromEnv || generateInitPassword();
    admin = await prisma.user.create({
      data: {
        email: adminEmail,
        nickname: '超级管理员',
        passwordHash: await bcrypt.hash(tempPassword, bcryptCost),
        mustChangePassword: true,
        status: 'active',
      },
    });
    console.log(`已创建超级管理员：${adminEmail}`);
    if (!fromEnv) {
      console.log('未在 .env 配置初始密码，已随机生成一次性初始密码：');
      console.log(`  ${tempPassword}`);
    } else {
      console.log('已使用 .env 中的初始密码（bcrypt 加密入库，明文即将从 .env 清除）');
    }
    console.log('首次登录后必须先修改密码，未改密前无法访问其他功能。');
  } else {
    console.log(`超级管理员已存在：${adminEmail}（不会重置密码，如需重置请执行 npm run admin:reset-password）`);
  }

  // 备用邮箱：登录邮箱为本地占位地址时，找回密码的验证码发到这里
  const adminRecovery = (process.env.ADMIN_RECOVERY_EMAIL || '').trim().toLowerCase();
  if (adminRecovery && adminRecovery !== admin.recoveryEmail) {
    admin = await prisma.user.update({
      where: { id: admin.id },
      data: { recoveryEmail: adminRecovery },
    });
    console.log(`已为超级管理员绑定找回密码备用邮箱：${adminRecovery}`);
  }

  const roles = await prisma.role.findMany();
  const roleMap = new Map(roles.map((r) => [r.code, r.id]));
  await prisma.userRole.deleteMany({ where: { userId: admin.id } });
  await prisma.userRole.createMany({
    data: ['USER', 'SUPER_ADMIN'].map((code) => ({ userId: admin.id, roleId: roleMap.get(code) as number })),
  });

  if (scrubAdminPasswordFromEnv()) {
    console.log('已清除 apps/api/.env 中的管理员初始密码，明文不再落盘。');
  }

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
