/**
 * 把 PowerPoint 导出的预览图回写数据库
 * 用法：node scripts/apply-previews.mjs
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { PrismaClient } from '@prisma/client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function loadEnv() {
  const envPath = path.join(ROOT, 'apps', 'api', '.env');
  const out = {};
  if (!fs.existsSync(envPath)) return out;
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return out;
}
loadEnv();
process.env.DATABASE_URL = `file:${path.join(ROOT, 'data', 'db', 'app.db').replace(/\\/g, '/')}`;
const prisma = new PrismaClient();

const PREVIEW_ROOT = path.join(ROOT, 'data', 'materials', 'preview');
const manifestPath = path.join(ROOT, 'data', 'preview-manifest.json');

async function main() {
  if (!fs.existsSync(manifestPath)) throw new Error('未找到 data/preview-manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8').replace(/^\uFEFF/, ''));
  let applied = 0;
  let skipped = 0;

  for (const item of manifest) {
    if (!item.code) continue;
    const material = await prisma.material.findUnique({ where: { code: item.code } });
    if (!material) {
      skipped += 1;
      continue;
    }
    const pages = (item.pages || []).filter((p) => fs.existsSync(path.join(PREVIEW_ROOT, p.file)));
    if (!pages.length) {
      skipped += 1;
      continue;
    }

    await prisma.$transaction([
      prisma.materialPage.deleteMany({ where: { materialId: material.id } }),
      prisma.materialPage.createMany({
        data: pages.map((p) => ({
          materialId: material.id,
          pageNo: Number(p.pageNo),
          imageKey: p.file,
          width: Number(item.width) || null,
          height: Number(item.height) || null,
        })),
      }),
      prisma.material.update({ where: { id: material.id }, data: { pageCount: pages.length } }),
    ]);
    applied += 1;
  }

  const withPreview = await prisma.material.count({ where: { pageCount: { gt: 0 } } });
  console.log(`回写完成：${applied} 条资料已更新，${skipped} 条跳过；当前有预览图的资料 ${withPreview} 条`);
  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
