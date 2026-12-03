import { PrismaClient } from '@prisma/client';

/**
 * 绑定/解绑「找回密码备用邮箱」。
 * 用法：
 *   npm run admin:set-recovery-email -- --email admin@okppt.local --recovery 277093375@qq.com
 *   npm run admin:set-recovery-email -- --email admin@okppt.local --clear
 */
const prisma = new PrismaClient();
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function arg(name: string) {
  const idx = process.argv.indexOf(name);
  return idx > -1 ? (process.argv[idx + 1] || '').trim() : '';
}

async function main() {
  const email = (arg('--email') || process.env.ADMIN_EMAIL || 'admin@okppt.local').toLowerCase();
  const clear = process.argv.includes('--clear');
  const recovery = arg('--recovery').toLowerCase();

  if (!clear && !EMAIL_RE.test(recovery)) {
    console.error('请用 --recovery 传入合法的邮箱地址，或用 --clear 解绑。');
    process.exit(1);
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    console.error(`未找到账号：${email}`);
    process.exit(1);
  }

  if (!clear) {
    const conflict = await prisma.user.findFirst({
      where: {
        OR: [{ email: recovery }, { recoveryEmail: recovery }],
        NOT: { id: user.id },
      },
      select: { email: true },
    });
    if (conflict) {
      console.error(`该邮箱已被其他账号使用：${conflict.email}`);
      process.exit(1);
    }
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { recoveryEmail: clear ? null : recovery },
  });

  console.log(clear ? `已解绑 ${email} 的备用邮箱。` : `已为 ${email} 绑定备用邮箱：${recovery}`);
  console.log('找回密码时验证码将发送到该邮箱；账号登录邮箱保持不变。');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
