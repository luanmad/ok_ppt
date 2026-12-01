#!/usr/bin/env node
/**
 * 标题清洗：去掉来源后缀（--精选素材 / --小轩素材）、扩展名、页码前缀等噪音。
 * 用法：
 *   node scripts/fix-titles.mjs           # 预览将修改的标题（dry-run）
 *   node scripts/fix-titles.mjs --apply   # 实际写库
 */
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const apply = process.argv.includes('--apply');

function cleanTitle(raw) {
  let t = String(raw || '').trim();
  t = t.replace(/\.(pptx?|docx?|pdf|zip)$/i, '');
  t = t.replace(/^[【\[]\s*\d+\s*页\s*[】\]]\s*/g, '');
  t = t.replace(/[\s\-—_]*[（(]\s*PPT\d{3,}\s*[）)]\s*$/gi, '');
  t = t.replace(/^(成长赛道|就业赛道|成长组|就业组)\s*/g, '');
  t = t.replace(/^最新\s*/g, '');
  t = t.replace(/^\d{1,2}\s*页\s*/, '');
  t = t.replace(/\s*\(\d+\)\s*$/, '');
  t = t.replace(/(\d{3,5})\s*字$/g, '');
  // 兼容“小轩素材”“小.轩.素.材”“小 轩 素 材”和“xx素材”
  t = t.replace(/[\s\-—_]*小[\s.·•]*轩[\s.·•]*素[\s.·•]*材/gi, '');
  t = t.replace(/[\s\-—_]*(?:xx|x)[\s.·•]*素材/gi, '');
  t = t.replace(/[\s\-—_]*(精选素材|精选模板|小编推荐)\s*$/g, '');
  t = t.replace(/\s{2,}/g, ' ').trim();
  t = t.replace(/[\s\-—_]+$/g, '');
  if (!t) t = String(raw || '').trim();
  return t.slice(0, 120);
}

async function main() {
  const rows = await prisma.material.findMany({ select: { id: true, code: true, title: true, originalTitle: true }, orderBy: { id: 'asc' } });
  const changes = [];
  for (const r of rows) {
    const next = cleanTitle(r.title);
    if (next !== r.title) changes.push({ id: r.id, code: r.code, before: r.title, after: next });
  }

  console.log(`共 ${rows.length} 条资料，需要清洗 ${changes.length} 条`);
  for (const c of changes.slice(0, 15)) console.log(`  ${c.code}: ${c.before}\n        → ${c.after}`);
  if (changes.length > 15) console.log(`  …… 其余 ${changes.length - 15} 条省略`);

  if (!apply) {
    console.log('\n（dry-run）加 --apply 才会写库');
    return;
  }

  let done = 0;
  for (const c of changes) {
    await prisma.material.update({ where: { id: c.id }, data: { title: c.after } });
    done += 1;
    if (done % 200 === 0) console.log(`  已更新 ${done}/${changes.length}`);
  }
  console.log(`清洗完成：${done} 条`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
