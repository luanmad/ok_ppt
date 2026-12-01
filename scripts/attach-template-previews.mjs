/**
 * 接入 103 份「通用 PPT 模板」的自带预览图（真实封面，无需转码）
 * 用法：node scripts/attach-template-previews.mjs
 */
import fs from 'fs';
import fsp from 'fs/promises';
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

const SOURCE_DIR = path.resolve(env.MATERIALS_ROOT || '');
const TEMPLATE_DIR = path.join(SOURCE_DIR, '通用【PPT】模板(成长&就业赛道均可用)');
const PREVIEW_SRC_DIR = path.join(TEMPLATE_DIR, '预览图-选择模板先看图片，然后找对应序号下载');
const PREVIEW_ROOT = path.join(ROOT, 'data', 'materials', 'preview');

async function main() {
  if (!fs.existsSync(TEMPLATE_DIR)) throw new Error(`模板目录不存在：${TEMPLATE_DIR}`);

  const category = await prisma.category.upsert({
    where: { name: '精选模板' },
    update: { sortOrder: 0 },
    create: { name: '精选模板', sortOrder: 0, sourceFolder: '通用【PPT】模板' },
  });

  const pptxList = fs
    .readdirSync(TEMPLATE_DIR)
    .filter((f) => /\.pptx$/i.test(f))
    .sort((a, b) => {
      const na = Number(a.match(/(\d+)/)?.[1] || 0);
      const nb = Number(b.match(/(\d+)/)?.[1] || 0);
      return na - nb;
    });
  console.log(`模板 PPT ${pptxList.length} 个`);

  const last = await prisma.material.findFirst({
    where: { code: { startsWith: 'PPT' } },
    orderBy: { code: 'desc' },
    select: { code: true },
  });
  let seq = last ? Number(String(last.code).replace(/^PPT/, '')) || 0 : 0;

  let added = 0;
  let covered = 0;
  for (const fileName of pptxList) {
    const base = path.basename(fileName, path.extname(fileName));
    const num = base.match(/(\d+)/)?.[1] || String(seq + 1);
    seq += 1;
    const code = `PPT${String(seq).padStart(5, '0')}`;
    const exists = await prisma.material.findUnique({ where: { code } });
    if (exists) continue;

    const fileKey = path.join(path.basename(TEMPLATE_DIR), fileName).replace(/\\/g, '/');
    const stat = fs.statSync(path.join(TEMPLATE_DIR, fileName));

    const previewCandidates = [
      path.join(PREVIEW_SRC_DIR, `${base}.jpg`),
      path.join(PREVIEW_SRC_DIR, `${base}.JPG`),
      path.join(PREVIEW_SRC_DIR, `${base.replace(/-+/g, '--')}.jpg`),
    ];
    const previewSrc = previewCandidates.find((p) => fs.existsSync(p));

    let pageCount = 0;
    if (previewSrc) {
      const dir = path.join(PREVIEW_ROOT, code);
      await fsp.mkdir(dir, { recursive: true });
      await fsp.copyFile(previewSrc, path.join(dir, 'p1.jpg'));
      pageCount = 1;
      covered += 1;
    }

    const created = await prisma.material.create({
      data: {
        code,
        title: `精选职业规划PPT模板 ${num}`,
        categoryId: category.id,
        fileKey,
        fileSize: stat.size,
        ext: path.extname(fileName).toLowerCase(),
        pageCount,
        status: 'enabled',
        major: '通用模板',
        originalTitle: base,
        sourceRelPath: fileKey,
      },
    });
    if (pageCount > 0) {
      await prisma.materialPage.create({ data: { materialId: created.id, pageNo: 1, imageKey: `${code}/p1.jpg` } });
    }
    added += 1;
  }

  console.log(`新增精选模板 ${added} 个，其中 ${covered} 个带真实预览图`);
  await prisma.$disconnect();
}

main().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
