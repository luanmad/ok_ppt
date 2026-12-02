<template>
  <div class="home">
    <section class="hero">
      <div class="container hero-inner">
        <div class="hero-copy">
          <span class="badge">
            <span class="dotpulse"></span>
             {{ site.settings?.heroBadge || '2025 职业生涯规划 · 资料库' }}
          </span>
          <h1>
            把一份<span class="accent">好的职业规划</span><br />
            讲成一个好故事
          </h1>
          <p class="lede">
            {{ site.settings?.heroDesc || '2,000+ 份专业方向 PPT 范本，从结构、配色到数据图表全部可参考。在线预览每一页，满意再下载。' }}
          </p>

          <form class="search" @submit.prevent="onSearch">
            <svg class="sicon" viewBox="0 0 24 24" width="19" height="19">
              <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="1.7" />
              <path d="M16.5 16.5L21 21" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
            </svg>
            <input v-model="keyword" maxlength="50" placeholder="搜索专业、关键词或编号" />
            <button class="pill primary sbtn" type="submit">搜索资料</button>
          </form>

          <div class="hots">
            <span class="hots-label">热门：</span>
            <button v-for="h in hotWords" :key="h" class="hot" @click="quickSearch(h)">{{ h }}</button>
          </div>

          <div class="stats">
            <div class="stat">
              <strong class="num">{{ site.stats.materialCount }}</strong>
              <span>份资料范本</span>
            </div>
            <i class="vline"></i>
            <div class="stat">
              <strong class="num">{{ site.stats.categoryCount }}</strong>
              <span>个专业 / 分类</span>
            </div>
            <i class="vline"></i>
            <div class="stat">
              <strong class="num">{{ site.stats.downloadCount }}</strong>
              <span>次累计下载</span>
            </div>
          </div>
        </div>

        <div class="hero-art" aria-hidden="true">
          <div class="slide s3">
            <div class="slide-top">
              <span class="bar w40"></span>
              <span class="bar w20 light"></span>
            </div>
            <div class="chart">
              <span style="height: 34%"></span>
              <span style="height: 58%"></span>
              <span style="height: 46%"></span>
              <span style="height: 78%"></span>
              <span style="height: 62%"></span>
            </div>
            <div class="line w70"></div>
            <div class="line w50"></div>
          </div>
          <div class="slide s2">
            <div class="cover-mini">
              <span class="kicker">CAREER PLAN</span>
              <strong>职业生涯<br />规划书</strong>
              <span class="who">2025 · 成长赛道</span>
            </div>
          </div>
          <div class="slide s1">
            <div class="slide-top">
              <span class="bar w30"></span>
              <span class="pill-mini">目录</span>
            </div>
            <div class="toc" v-for="i in 4" :key="i">
              <span class="idx num">0{{ i }}</span>
              <span class="bar" :style="{ width: 40 + i * 9 + '%' }"></span>
            </div>
            <div class="footer-mini">
              <span class="bar w20 light"></span>
              <span class="num">01</span>
            </div>
          </div>
          <div class="glow"></div>
        </div>
      </div>
    </section>

    <div v-if="site.settings?.notice" class="container">
      <div class="notice">
        <span class="tag">公告</span>
        <span class="notice-text">{{ site.settings.notice }}</span>
      </div>
    </div>

    <section class="container filters">
      <div class="filter-head">
        <div>
          <h2 class="section-title">资源大厅</h2>
          <p class="section-sub">按板块与专业快速定位，共 {{ total }} 份资料，登录后可逐页预览</p>
        </div>
        <RouterLink v-if="!auth.isLoggedIn" to="/login" class="login-hint">
          <svg viewBox="0 0 24 24" width="15" height="15">
            <rect x="4.5" y="10.5" width="15" height="9.5" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.7" />
            <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="1.7" />
          </svg>
          登录后可查看预览图
        </RouterLink>
      </div>

      <div class="cat-row">
        <button class="chip" :class="{ active: !catId }" @click="selectCat(null)">全部资料</button>
        <button
          v-for="c in site.rootCategories"
          :key="c.id"
          class="chip"
          :class="{ active: catId === c.id }"
          @click="selectCat(c.id)"
        >
          {{ c.name }}
          <span class="count num">{{ c.count }}</span>
        </button>
      </div>

      <div v-if="childCats.length" class="sub-row">
        <button class="chip small" :class="{ active: !majorId }" @click="selectMajor(null)">全部专业</button>
        <button
          v-for="c in visibleChildren"
          :key="c.id"
          class="chip small"
          :class="{ active: majorId === c.id }"
          @click="selectMajor(c.id)"
        >
          {{ c.name }}
        </button>
        <button
          v-if="childCats.length > visibleCount"
          class="chip small more"
          :aria-expanded="showAllChildren"
          @click="showAllChildren = !showAllChildren"
        >
          {{ showAllChildren ? '收起专业列表' : `展开全部 ${childCats.length} 个专业` }}
        </button>
      </div>

      <div class="toolbar">
        <div class="result">
          <span v-if="keyword" class="kw">
            “{{ keyword }}”
            <button class="kw-clear" title="清空搜索关键词" @click="clearKeyword">×</button>
          </span>
          共 <b class="num">{{ total }}</b> 份资料
        </div>
        <div class="sorts">
          <button class="sort" :class="{ on: sort === 'latest' }" @click="setSort('latest')">最新上架</button>
          <button class="sort" :class="{ on: sort === 'popular' }" @click="setSort('popular')">下载最多</button>
        </div>
      </div>

      <div v-if="loading" class="grid">
        <div v-for="i in 8" :key="i" class="sk">
          <div class="skeleton sk-cover"></div>
          <div class="skeleton sk-line"></div>
          <div class="skeleton sk-line short"></div>
        </div>
      </div>

      <div v-else-if="items.length" class="grid fade-up">
        <MaterialCard v-for="m in items" :key="m.code" :item="m" />
      </div>

      <div v-else class="empty card">
        <div class="empty-icon">
          <svg viewBox="0 0 24 24" width="26" height="26">
            <circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="1.6" />
            <path d="M16.5 16.5L21 21" stroke="currentColor" stroke-width="1.6" />
          </svg>
        </div>
        <p>没有找到匹配的资料</p>
        <button class="pill ghost" @click="resetAll">查看全部资料</button>
      </div>

      <div v-if="totalPages > 1" class="pager">
        <button class="pg" :disabled="page === 1" @click="go(page - 1)">上一页</button>
        <button
          v-for="(p, idx) in pageList"
          :key="idx"
          class="pg"
          :class="{ on: p === page, dots: p === 0 }"
          :disabled="p === 0"
          @click="p && go(p)"
        >
          {{ p === 0 ? '…' : p }}
        </button>
        <button class="pg" :disabled="page === totalPages" @click="go(page + 1)">下一页</button>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { api, type Category, type MaterialItem } from '@/api';
import MaterialCard from '@/components/MaterialCard.vue';
import { useSiteStore } from '@/stores/site';
import { useAuthStore } from '@/stores/auth';

const route = useRoute();
const router = useRouter();
const site = useSiteStore();
const auth = useAuthStore();

const items = ref<MaterialItem[]>([]);
const total = ref(0);
const totalPages = ref(1);
const page = ref(1);
const pageSize = 24;
const loading = ref(true);
const keyword = ref('');
const sort = ref<'latest' | 'popular'>('latest');
const catId = ref<number | null>(null);
const majorId = ref<number | null>(null);
const showAllChildren = ref(false);
const visibleCount = 18;

const fallbackHotWords = ['环境工程', '学前教育', '计算机', '护理学', '会计学', '土木工程', '临床医学', '汉语言', '市场营销', '英语'];
const hotWords = computed(() => {
  const dynamic = site.info?.hotKeywords;
  return Array.isArray(dynamic) && dynamic.length ? dynamic.slice(0, 10) : fallbackHotWords;
});

const childCats = computed<Category[]>(() => {
  if (!catId.value) return [];
  return site.categories.filter((c) => c.parentId === catId.value);
});
const visibleChildren = computed(() => {
  const list = [...childCats.value].sort((a, b) => b.count - a.count);
  return showAllChildren.value ? list : list.slice(0, visibleCount);
});

const pageList = computed(() => {
  const tp = totalPages.value;
  const cur = page.value;
  if (tp <= 7) return Array.from({ length: tp }, (_, i) => i + 1);
  const list: number[] = [1];
  if (cur > 3) list.push(0);
  for (let p = Math.max(2, cur - 1); p <= Math.min(tp - 1, cur + 1); p++) list.push(p);
  if (cur < tp - 2) list.push(0);
  list.push(tp);
  return list;
});

async function load() {
  loading.value = true;
  try {
    const data = await api.materials({
      page: page.value,
      pageSize,
      keyword: keyword.value || undefined,
      categoryId: majorId.value || catId.value || undefined,
      sort: sort.value,
    });
    items.value = data.items;
    total.value = data.total;
    totalPages.value = data.totalPages;
  } catch {
    items.value = [];
  } finally {
    loading.value = false;
  }
}

function syncQuery() {
  router.replace({
    path: '/',
    query: {
      ...(catId.value ? { cat: catId.value } : {}),
      ...(majorId.value ? { major: majorId.value } : {}),
      ...(keyword.value ? { q: keyword.value } : {}),
    },
  });
}

function selectCat(id: number | null) {
  catId.value = id;
  majorId.value = null;
  showAllChildren.value = false;
  page.value = 1;
  syncQuery();
  load();
}

function selectMajor(id: number | null) {
  majorId.value = id;
  page.value = 1;
  syncQuery();
  load();
}

function setSort(s: 'latest' | 'popular') {
  sort.value = s;
  page.value = 1;
  load();
}

function onSearch() {
  page.value = 1;
  keyword.value = keyword.value.trim();
  catId.value = null;
  majorId.value = null;
  showAllChildren.value = false;
  if (keyword.value) api.logSearch(keyword.value).catch(() => {});
  syncQuery();
  load();
}

function clearKeyword() {
  keyword.value = '';
  page.value = 1;
  syncQuery();
  load();
}

function quickSearch(w: string) {
  keyword.value = w;
  onSearch();
}

function resetAll() {
  keyword.value = '';
  catId.value = null;
  majorId.value = null;
  page.value = 1;
  syncQuery();
  load();
}

function go(p: number) {
  if (p < 1 || p > totalPages.value) return;
  page.value = p;
  load();
  window.scrollTo({ top: 560, behavior: 'smooth' });
}

watch(
  () => site.info,
  () => {
    if (!site.settings?.notice) return;
  },
);

function applyRouteQuery() {
  const qCat = route.query.cat ? Number(route.query.cat) : null;
  const qMajor = route.query.major ? Number(route.query.major) : null;
  const q = route.query.q ? String(route.query.q) : '';
  if (qCat === catId.value && qMajor === majorId.value && q === keyword.value) return;
  catId.value = qCat !== null && Number.isFinite(qCat) ? qCat : null;
  majorId.value = qMajor !== null && Number.isFinite(qMajor) ? qMajor : null;
  keyword.value = q;
  page.value = 1;
  showAllChildren.value = false;
  load();
}

watch(
  () => route.fullPath,
  () => {
    if (route.path === '/') applyRouteQuery();
  },
);

onMounted(async () => {
  await site.fetch();
  const qCat = route.query.cat;
  const qMajor = route.query.major;
  const q = route.query.q;
  if (qCat) catId.value = Number(qCat);
  if (qMajor) majorId.value = Number(qMajor);
  if (q) keyword.value = String(q);
  load();
});
</script>

<style scoped>
.home {
  padding-bottom: 20px;
}
.hero {
  padding: 34px 0 12px;
}
.hero-inner {
  display: grid;
  grid-template-columns: 1.08fr 0.92fr;
  gap: 46px;
  align-items: center;
  background: var(--hero-grad);
  border-radius: var(--radius-lg);
  padding: 54px 56px 46px;
  position: relative;
  overflow: hidden;
  color: #fff;
  box-shadow: 0 40px 80px -50px rgba(1, 22, 69, 0.8);
}
.hero-inner::before {
  content: '';
  position: absolute;
  width: 520px;
  height: 520px;
  right: -160px;
  top: -260px;
  background: radial-gradient(circle, rgba(120, 180, 255, 0.4), transparent 65%);
}
.hero-inner::after {
  content: '';
  position: absolute;
  inset: 0;
  background-image: radial-gradient(rgba(255, 255, 255, 0.09) 1px, transparent 1px);
  background-size: 22px 22px;
  opacity: 0.6;
  pointer-events: none;
}
.hero-copy {
  position: relative;
  z-index: 2;
}
.badge {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  height: 30px;
  padding: 0 14px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.14);
  border: 1px solid rgba(255, 255, 255, 0.22);
  font-size: 12px;
  letter-spacing: 0.04em;
  backdrop-filter: blur(6px);
}
.dotpulse {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #7fd3ff;
  box-shadow: 0 0 0 0 rgba(127, 211, 255, 0.8);
  animation: pulse 2s infinite;
}
@keyframes pulse {
  70% {
    box-shadow: 0 0 0 7px rgba(127, 211, 255, 0);
  }
  100% {
    box-shadow: 0 0 0 0 rgba(127, 211, 255, 0);
  }
}
h1 {
  margin: 22px 0 0;
  font-size: clamp(30px, 3.4vw, 46px);
  line-height: 1.22;
  letter-spacing: -0.03em;
  font-weight: 700;
}
.accent {
  background: linear-gradient(100deg, #a8d1ff, #ffffff 70%);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}
.lede {
  margin: 18px 0 0;
  font-size: 14.5px;
  line-height: 1.85;
  color: rgba(233, 242, 255, 0.8);
  max-width: 520px;
}
.search {
  margin-top: 26px;
  display: flex;
  align-items: center;
  gap: 10px;
  background: #fff;
  border-radius: 999px;
  padding: 7px 7px 7px 20px;
  max-width: 600px;
  box-shadow: 0 18px 40px -22px rgba(0, 10, 40, 0.7);
}
.sicon {
  color: #8fa3bd;
  flex-shrink: 0;
}
.search input {
  flex: 1;
  border: 0;
  outline: none;
  height: 44px;
  font-size: 14px;
  color: var(--ink);
  background: transparent;
  min-width: 0;
}
.search input::placeholder {
  color: #9aa8ba;
}
.sbtn {
  height: 44px;
  padding: 0 22px;
  font-size: 14px;
  flex-shrink: 0;
}
.hots {
  margin-top: 16px;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
  font-size: 12px;
}
.hots-label {
  color: rgba(233, 242, 255, 0.6);
}
.hot {
  background: transparent;
  border: 0;
  padding: 0;
  color: rgba(233, 242, 255, 0.82);
  font-size: 12px;
  cursor: pointer;
  border-bottom: 1px solid rgba(255, 255, 255, 0.25);
  line-height: 1.6;
}
.hot:hover {
  color: #fff;
  border-color: #fff;
}
.stats {
  margin-top: 32px;
  display: flex;
  align-items: center;
  gap: 22px;
}
.stat {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.stat strong {
  font-size: 26px;
  letter-spacing: -0.03em;
  font-weight: 700;
}
.stat span {
  font-size: 11.5px;
  color: rgba(233, 242, 255, 0.62);
}
.vline {
  width: 1px;
  height: 26px;
  background: rgba(255, 255, 255, 0.18);
}
.hero-art {
  position: relative;
  height: 400px;
  z-index: 2;
}
.slide {
  position: absolute;
  background: #fff;
  border-radius: 16px;
  box-shadow: 0 30px 60px -30px rgba(0, 10, 40, 0.75);
  overflow: hidden;
}
.s3 {
  width: 250px;
  height: 156px;
  right: 0;
  top: 6px;
  transform: rotate(7deg);
  padding: 18px 20px;
  opacity: 0.95;
  background: linear-gradient(160deg, #ffffff, #eef4fd);
}
.s2 {
  width: 246px;
  height: 174px;
  right: 66px;
  top: 118px;
  transform: rotate(-3deg);
  background: linear-gradient(150deg, #ffffff 0%, #e8f1fe 55%, #cfe2fb 100%);
  padding: 20px 22px;
  z-index: 3;
}
.s1 {
  width: 262px;
  height: 186px;
  right: 18px;
  bottom: 6px;
  transform: rotate(3deg);
  padding: 18px 22px;
  z-index: 4;
}
.slide-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.bar {
  display: block;
  height: 6px;
  border-radius: 3px;
  background: #cfdaea;
}
.bar.light {
  background: #e7edf6;
}
.w20 {
  width: 20%;
}
.w30 {
  width: 34%;
}
.w40 {
  width: 44%;
}
.w50 {
  width: 50%;
  margin-top: 10px;
}
.w70 {
  width: 70%;
  margin-top: 12px;
}
.pill-mini {
  font-size: 9px;
  color: #7d93ad;
  border: 1px solid #e2e9f3;
  padding: 3px 8px;
  border-radius: 999px;
}
.chart {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  height: 84px;
  margin: 18px 0 4px;
}
.chart span {
  flex: 1;
  border-radius: 4px 4px 2px 2px;
  background: linear-gradient(180deg, var(--brand-mid), var(--brand));
  opacity: 0.85;
}
.toc {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-top: 14px;
}
.idx {
  font-size: 11px;
  color: var(--brand);
  font-weight: 700;
}
.toc .bar {
  height: 7px;
  background: #dbe4ef;
}
.footer-mini {
  position: absolute;
  left: 22px;
  right: 22px;
  bottom: 14px;
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 9px;
  color: #9fb0c6;
}
.cover-mini {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.kicker {
  font-size: 9px;
  letter-spacing: 0.22em;
  color: #7d95b4;
}
.cover-mini strong {
  font-size: 26px;
  line-height: 1.18;
  letter-spacing: -0.03em;
  color: #06254e;
}
.who {
  margin-top: auto;
  font-size: 10px;
  color: #8aa0bd;
}
.glow {
  position: absolute;
  width: 300px;
  height: 300px;
  right: 20px;
  top: 100px;
  background: radial-gradient(circle, rgba(150, 200, 255, 0.45), transparent 68%);
  filter: blur(10px);
}
.notice {
  margin-top: 22px;
  display: flex;
  align-items: center;
  gap: 12px;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 14px;
  padding: 12px 18px;
}
.notice-text {
  font-size: 13px;
  color: var(--ink-2);
}
.filters {
  margin-top: 44px;
}
.filter-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 20px;
}
.login-hint {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 38px;
  padding: 0 16px;
  border-radius: 999px;
  background: var(--brand-soft);
  color: var(--brand);
  font-size: 12.5px;
  font-weight: 600;
}
.cat-row {
  margin-top: 22px;
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}
.count {
  font-size: 11px;
  opacity: 0.65;
  margin-left: 2px;
}
.sub-row {
  margin-top: 12px;
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  padding: 14px 16px;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 16px;
}
.chip.small {
  height: 32px;
  padding: 0 13px;
  font-size: 12.5px;
}
.chip.small.active {
  background: var(--brand-softer);
  color: var(--brand);
  border-color: #b9d5f7;
  box-shadow: none;
  font-weight: 600;
}
.chip.more {
  border-style: dashed;
  color: var(--ink-3);
}
.toolbar {
  margin: 28px 0 18px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.result {
  font-size: 13px;
  color: var(--ink-3);
}
.result b {
  color: var(--ink);
  font-size: 15px;
  margin: 0 2px;
}
.kw {
  color: var(--brand);
  margin-right: 4px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.kw-clear {
  width: 20px;
  height: 20px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: rgba(37, 99, 235, 0.08);
  color: var(--brand);
  font-size: 16px;
  line-height: 20px;
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;
}
.kw-clear:hover {
  background: var(--brand);
  color: #fff;
}
.sorts {
  display: flex;
  gap: 4px;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: 999px;
  padding: 4px;
}
.sort {
  border: 0;
  background: transparent;
  height: 30px;
  padding: 0 14px;
  border-radius: 999px;
  font-size: 12.5px;
  color: var(--ink-2);
  cursor: pointer;
}
.sort.on {
  background: var(--brand);
  color: #fff;
  font-weight: 600;
}
.grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 18px;
}
.sk {
  background: #fff;
  border-radius: var(--radius);
  padding: 0 0 18px;
  overflow: hidden;
  border: 1px solid var(--line);
}
.sk-cover {
  aspect-ratio: 16 / 9;
  border-radius: 0;
}
.sk-line {
  height: 12px;
  margin: 16px 18px 0;
  width: 70%;
}
.sk-line.short {
  width: 42%;
  margin-top: 10px;
}
.empty {
  padding: 70px 0;
  text-align: center;
}
.empty-icon {
  width: 52px;
  height: 52px;
  border-radius: 50%;
  background: var(--brand-softer);
  color: var(--brand);
  display: grid;
  place-items: center;
  margin: 0 auto 14px;
}
.empty p {
  color: var(--ink-3);
  font-size: 14px;
  margin: 0 0 18px;
}
.pager {
  margin-top: 34px;
  display: flex;
  justify-content: center;
  gap: 8px;
}
.pg {
  min-width: 38px;
  height: 38px;
  padding: 0 13px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: #fff;
  color: var(--ink-2);
  font-size: 13px;
  cursor: pointer;
  font-feature-settings: 'tnum';
}
.pg:hover:not(:disabled) {
  border-color: #c5daf7;
  color: var(--brand);
}
.pg.on {
  background: var(--brand);
  border-color: var(--brand);
  color: #fff;
  font-weight: 600;
}
.pg.dots {
  border-color: transparent;
  background: transparent;
  cursor: default;
}
.pg:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
@media (max-width: 1100px) {
  .hero-inner {
    grid-template-columns: 1fr;
    padding: 38px 34px;
  }
  .hero-art {
    display: none;
  }
  .grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@media (max-width: 720px) {
  .grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  .hero-inner {
    padding: 26px 20px;
    border-radius: 20px;
  }
  .stats {
    gap: 14px;
  }
  .stat strong {
    font-size: 21px;
  }
}
</style>
