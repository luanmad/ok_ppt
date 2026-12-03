import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';

/**
 * 超管密码救援：生成一次性临时密码、bcrypt 入库、强制下次登录改密。
 * 用法：npm run admin:reset-password -- --email admin@okppt.local
 * 输出只打印一次，不写入 .env 或日志文件。
 */
const prisma = new PrismaClient();

function generateTempPassword() {
  const raw = crypto.randomBytes(18).toString('base64').replace(/[^A-Za-z0-9]/g, '');
  return `${raw.slice(0, 4).toUpperCase()}${raw.slice(4, 9).toLowerCase()}@${crypto.randomInt(1000, 9999)}`;
}

async function main() {
  const idx = process.argv.indexOf('--email');
  const email = (idx > -1 ? process.argv[idx + 1] : process.env.ADMIN_EMAIL || 'admin@okppt.local')
    .trim()
    .toLowerCase();

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    console.error(`未找到账号：${email}`);
    process.exit(1);
  }

  const password = generateTempPassword();
  const passwordHash = await bcrypt.hash(password, Number(process.env.BCRYPT_COST || 12));
  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash, mustChangePassword: true },
  });

  console.log('已重置为一次性临时密码（仅显示一次，请立即登录并修改）：');
  console.log(`  账号：${email}`);
  console.log(`  临时密码：${password}`);
  console.log('该密码已 bcrypt 加密入库，未写入 .env 或日志。');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
