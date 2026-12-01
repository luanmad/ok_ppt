/**
 * 生成预览图任务清单：挑出「还没有预览图」的资料 → data/preview-plan.json
 * 用法：
 *   node scripts/plan-previews.mjs --limit=40
 *   node scripts/plan-previews.mjs --category=7 --limit=30
 *   node scripts/plan-previews.mjs --codes=PPT00042,PPT00043 --pages=6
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
    if (m) {
      out[m[1]] = m[2].replace(/^["']|["']$/g, '');
      if (!process.env[m[1]]) process.env[m[1]] = out[m[1]];
    }
  }
  return out;
}

const env = loadEnv();
process.env.DATABASE_URL = `file:${path.join(ROOT, 'data', 'db', 'app.db').replace(/\\/g, '/')}`;
const prisma = new PrismaClient();

const args = process.argv.slice(2);
const getArg = (name, fallback) => {
  const eq = args.find((a) => a.startsWith(`--${name}=`));
  if (eq) return eq.slice(name.length + 3);
  const i = args.indexOf(`--${name}`);
  if (i >= 0 && args[i + 1] && !args[i + 1].startsWith('--')) return args[i + 1];
  return fallback;
};

const LIMIT = Number(getArg('limit', '40'));
const PAGES = Number(getArg('pages', '6'));
const CATEGORY = Number(getArg('category', '0'));
const CODES = String(getArg('codes', ''))
  .split(',')
  .map((s) => s.trim().toUpperCase())
  .filter(Boolean);

const MATERIALS_ROOT = path.resolve(env.MATERIALS_ROOT || '');
const UPLOAD_ROOT = path.resolve(ROOT, 'data', 'materials', 'uploads');

function resolveMaterialPath(fileKey) {
  if (fileKey.startsWith('uploads/')) return path.join(UPLOAD_ROOT, fileKey.slice('uploads/'.length));
  return path.join(MATERIALS_ROOT, fileKey);
}

async function main() {
  const where = { status: 'enabled' };
  if (CODES.length) where.code = { in: CODES };
  else where.pageCount = 0;
  if (CATEGORY) where.categoryId = CATEGORY;

  const rows = await prisma.material.findMany({
    where,
    orderBy: { id: 'asc' },
    take: CODES.length ? CODES.length : LIMIT,
    select: { code: true, title: true, fileKey: true, ext: true, categoryId: true, pageCount: true },
  });

  const plan = [];
  for (const r of rows) {
    const filePath = resolveMaterialPath(r.fileKey);
    if (!fs.existsSync(filePath)) {
      console.warn(`跳过（文件缺失）：${r.code} ${r.fileKey}`);
      continue;
    }
    plan.push({ code: r.code, title: r.title, path: filePath, pages: PAGES });
  }

  const outPath = path.join(ROOT, 'data', 'preview-plan.json');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(plan, null, 2), 'utf8');
  console.log(`已生成 ${plan.length} 条预览任务 → ${outPath}（每条导出前 ${PAGES} 页）`);
  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
