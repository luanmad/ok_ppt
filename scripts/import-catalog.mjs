/**
 * 批量导入 ppt_catalog.json → SQLite
 *
 * 用法：
 *   node scripts/import-catalog.mjs                      # 读取 env 里的 STORAGE_MODE
 *   node scripts/import-catalog.mjs --mode reference     # 只登记路径，不复制（本地开发，推荐）
 *   node scripts/import-catalog.mjs --mode copy          # 复制到私有目录并按编号重命名（生产）
 *   node scripts/import-catalog.mjs --limit 20           # 试点导入前 20 条
 *
 * 原始资料目录保持只读：copy 模式是“复制”而非“移动”。
 */
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { PrismaClient } from '@prisma/client';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CATALOG =
  process.argv.find((a) => a.startsWith('--catalog='))?.split('=')[1] ||
  path.join(
    'D:',
    'BaiduNetdiskDownload',
    'music',
    '高清',
    '2025职业生涯规划书',
    '2025职业生涯规划书 - 副本',
    '网站设计方案',
    'ppt_catalog.json',
  );

// ---- 读取 apps/api/.env（不引入额外依赖）----
function loadEnv() {
  const envPath = path.join(ROOT, 'apps', 'api', '.env');
  if (!fs.existsSync(envPath)) return {};
  const raw = fs.readFileSync(envPath, 'utf8');
  const out = {};
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (!m) continue;
    out[m[1]] = m[2].replace(/^["']|["']$/g, '');
    if (!process.env[m[1]]) process.env[m[1]] = out[m[1]];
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
  const idx = args.indexOf(`--${name}`);
  if (idx >= 0 && args[idx + 1] && !args[idx + 1].startsWith('--')) return args[idx + 1];
  return fallback;
};
const MODE = getArg('mode', env.STORAGE_MODE || 'reference');
const LIMIT = Number(getArg('limit', '0')) || 0;

const SOURCE_DIR = path.resolve(env.MATERIALS_ROOT || '');
// 资料库通常位于“9000份专业职业生涯规划书【word➕ppt】成品”子目录；自动识别
const CATALOG_SUBDIR = '9000份专业职业生涯规划书【word➕ppt】成品';
const CATALOG_ROOT = fs.existsSync(path.join(SOURCE_DIR, CATALOG_SUBDIR))
  ? path.join(SOURCE_DIR, CATALOG_SUBDIR)
  : SOURCE_DIR;
const FILE_KEY_PREFIX = path.relative(SOURCE_DIR, CATALOG_ROOT).replace(/\\/g, '/');
const COPY_ROOT = path.join(ROOT, 'data', 'materials', 'ppt');
const PREVIEW_ROOT = path.join(ROOT, 'data', 'materials', 'preview');

const ROOT_CATEGORIES = [
  { name: '精选模板', sourceFolder: '通用【PPT】模板', sortOrder: 0 },
  { name: '按专业分类', sourceFolder: '按专业分类', sortOrder: 1 },
  { name: '通用PPT模板', sourceFolder: '通用PPT模板', sortOrder: 2 },
  { name: '赛事与访谈', sourceFolder: '赛事与访谈', sortOrder: 3 },
  { name: '其他资料', sourceFolder: '其他资料', sortOrder: 4 },
  { name: '其他模板', sourceFolder: '其他模板', sortOrder: 5 },
];

const CATEGORY_TO_ROOT = {
  按专业分类: '按专业分类',
  通用PPT模板: '通用PPT模板',
  其他资料: '其他资料',
  赛事与访谈: '赛事与访谈',
  其他模板: '其他模板',
};

/** 清洗目录/专业名：去掉编号前缀、括号说明、多余符号 */
function cleanMajor(raw) {
  if (!raw) return '其他';
  const s = String(raw)
    .replace(/（[^）]*）/g, '')
    .replace(/\([^)]*\)/g, '')
    .replace(/^[\s\-_.、]+/, '')
    .replace(/^\d{1,3}\s*[\-\.、_)]*\s*/, '')
    .replace(/^[\s\-_.、]+/, '')
    .replace(/\s+/g, ' ')
    .replace(/[\\/:*?"<>|]/g, '')
    .trim();
  return s.slice(0, 40) || '其他';
}

/** 标题清洗规则（见《资料梳理报告》第 3 节） */
function buildTitle(rawTitle, major, code, seen) {
  let t = String(rawTitle || '')
    .replace(/\.(ppt|pptx)$/i, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*[\(（]\d+[\)）]\s*$/g, '')
    .trim();

  const junk = /^[\d\s\-_().（）]+$/.test(t) || t.length <= 2 || /^(副本|copy|新建|未命名)/i.test(t);
  let base = junk ? `${major.replace(/专业$/, '')}职业规划PPT` : t;
  base = base.replace(/^\d{1,3}\s*[\.\-、_]+\s*/, '').trim();
  base = base.replace(/（\s*副本\s*）/g, '').trim();
  if (!base) base = `${major.replace(/专业$/, '')}职业规划PPT`;

  let title = base;
  if (seen.has(title)) title = `${base}（${code}）`;
  seen.add(title);
  return title.slice(0, 120);
}

async function ensureCategories() {
  const map = new Map();
  for (const def of ROOT_CATEGORIES) {
    const row = await prisma.category.upsert({
      where: { name: def.name },
      update: { sortOrder: def.sortOrder, sourceFolder: def.sourceFolder },
      create: { name: def.name, sortOrder: def.sortOrder, sourceFolder: def.sourceFolder },
    });
    map.set(def.name, row);
  }
  return map;
}

async function main() {
  const catalog = JSON.parse(await fsp.readFile(CATALOG, 'utf8'));
  const items = LIMIT > 0 ? catalog.items.slice(0, LIMIT) : catalog.items;
  console.log(`目录：${CATALOG}`);
  console.log(`总数 ${catalog.total}，本次导入 ${items.length} 条，模式 ${MODE}`);

  const cats = await ensureCategories();
  const professionalRoot = cats.get('按专业分类');

  // 1) 专业子分类（按专业分类下的 major）
  const majors = new Map();
  for (const it of items) {
    if (CATEGORY_TO_ROOT[it.category] !== '按专业分类') continue;
    const major = cleanMajor(it.major || it.group);
    if (!majors.has(major)) majors.set(major, 0);
    majors.set(major, majors.get(major) + 1);
  }
  const majorRows = [...majors.entries()].sort((a, b) => b[1] - a[1]);
  for (let i = 0; i < majorRows.length; i += 1) {
    const [name, count] = majorRows[i];
    const existing = await prisma.category.findFirst({ where: { name, parentId: professionalRoot.id } });
    const row = existing
      ? await prisma.category.update({ where: { id: existing.id }, data: { sortOrder: i + 1, sourceFolder: name } })
      : await prisma.category.create({
          data: { name, parentId: professionalRoot.id, sortOrder: i + 1, sourceFolder: name },
        });
    majors.set(name, row);
  }
  console.log(`专业子分类 ${majorRows.length} 个：${majorRows.slice(0, 8).map((m) => m[0]).join('、')}…`);

  // 2) 资料行
  const seenTitles = new Set();
  const existingCodes = new Set(
    (await prisma.material.findMany({ select: { code: true } })).map((m) => m.code),
  );

  const rows = [];
  let needCopy = [];
  for (const it of items) {
    if (!it.id) continue;
    if (existingCodes.has(it.id)) continue;

    const rootName = CATEGORY_TO_ROOT[it.category] || '其他资料';
    const majorName = cleanMajor(it.major || it.group);
    let category = cats.get(rootName);
    if (rootName === '按专业分类') category = majors.get(majorName) || professionalRoot;

    const title = buildTitle(it.title, majorName, it.id, seenTitles);
    const sourceAbs = path.join(CATALOG_ROOT, it.path);
    if (MODE === 'reference' && !fs.existsSync(sourceAbs)) {
      console.warn(`跳过缺失文件：${it.path}`);
      continue;
    }

    let fileKey;
    if (MODE === 'copy') {
      const targetDir = COPY_ROOT;
      const target = path.join(targetDir, `${it.id}${it.ext}`);
      needCopy.push({ src: sourceAbs, dest: target, code: it.id, ext: it.ext });
      fileKey = `ppt/${it.id}${it.ext}`;
    } else {
      fileKey = FILE_KEY_PREFIX ? `${FILE_KEY_PREFIX}/${it.path}`.replace(/\\/g, '/') : it.path.replace(/\\/g, '/');
    }

    let pageCount = 0;
    let coverKey = null;
    if (it.cover_ready && it.cover && MODE === 'reference') {
      const coverAbs = path.join(CATALOG_ROOT, it.cover);
      if (fs.existsSync(coverAbs)) {
        const targetDir = path.join(PREVIEW_ROOT, it.id);
        await fsp.mkdir(targetDir, { recursive: true });
        await fsp.copyFile(coverAbs, path.join(targetDir, 'p1.jpg'));
        pageCount = 1;
        coverKey = `${it.id}/p1.jpg`;
      }
    }

    rows.push({
      code: it.id,
      title,
      categoryId: category.id,
      fileKey,
      fileSize: Number(it.size) || 0,
      ext: it.ext,
      pageCount,
      status: 'enabled',
      major: majorName,
      originalTitle: it.title,
      sourceRelPath: it.path,
    });
  }

  if (MODE === 'copy') {
    await fsp.mkdir(COPY_ROOT, { recursive: true });
    console.log(`复制 ${needCopy.length} 个文件到 ${COPY_ROOT}（原始目录保持只读）…`);
    let done = 0;
    for (const c of needCopy) {
      if (!fs.existsSync(c.dest)) await fsp.copyFile(c.src, c.dest);
      done += 1;
      if (done % 200 === 0) console.log(`  已复制 ${done}/${needCopy.length}`);
    }
  }

  for (let i = 0; i < rows.length; i += 200) {
    await prisma.material.createMany({ data: rows.slice(i, i + 200) });
  }

  // 3) 已有封面图（catalog.cover_ready）的写入 material_pages
  const covered = rows.filter((r) => r.pageCount === 1).map((r) => r.code);
  if (covered.length) {
    const created = await prisma.material.findMany({ where: { code: { in: covered } }, select: { id: true, code: true } });
    const idMap = new Map(created.map((m) => [m.code, m.id]));
    await prisma.materialPage.createMany({
      data: covered
        .filter((code) => idMap.has(code))
        .map((code) => ({ materialId: idMap.get(code), pageNo: 1, imageKey: `${code}/p1.jpg` })),
    });
  }

  console.log(`导入完成：新增 ${rows.length} 条资料，跳过 ${items.length - rows.length} 条（已存在/缺文件）`);
  const [total, catsCount] = await Promise.all([prisma.material.count(), prisma.category.count()]);
  console.log(`当前库中资料 ${total} 条，分类 ${catsCount} 个`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
