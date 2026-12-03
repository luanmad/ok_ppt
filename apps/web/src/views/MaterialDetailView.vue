<template>
  <div class="detail container">
    <div class="crumb">
      <RouterLink to="/">资源大厅</RouterLink>
      <span>/</span>
      <RouterLink :to="{ path: '/', query: { cat: detail?.categoryId } }">{{ detail?.categoryName || '资料' }}</RouterLink>
      <span>/</span>
      <em>{{ detail?.code || '—' }}</em>
    </div>

    <div class="layout">
      <div class="stage-col">
        <div class="stage card">
          <div v-if="loading" class="stage-loading">
            <div class="skeleton" style="width: 78%; height: 100%"></div>
          </div>

          <template v-else-if="detail">
            <div v-if="detail.canPreview && pages.length" class="viewer">
              <div class="canvas">
                <img :src="pages[current].url" :alt="`${detail.title} 第 ${pages[current].pageNo} 页`" />
                <div class="wm">
                  <span v-for="n in 3" :key="n">职业规划资料站 · 会员预览</span>
                </div>
              </div>

              <button v-if="current > 0" class="nav prev" @click="current--" aria-label="上一页">
                <svg viewBox="0 0 24 24" width="20" height="20"><path d="M14.5 6L9 12l5.5 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
              </button>
              <button v-if="current < pages.length - 1" class="nav next" @click="current++" aria-label="下一页">
                <svg viewBox="0 0 24 24" width="20" height="20"><path d="M9.5 6L15 12l-5.5 6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" /></svg>
              </button>

              <div class="pageno num">
                {{ pages[current].pageNo }} / {{ detail.previewLimit || detail.pageCount || pages[pages.length - 1].pageNo }}
                <template v-if="detail.previewLimit && detail.pageCount > detail.previewLimit">· 共 {{ detail.pageCount }} 页</template>
              </div>
            </div>

            <div v-else-if="detail.canPreview" class="pending">
              <div class="pending-icon">
                <svg viewBox="0 0 24 24" width="26" height="26">
                  <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.6" />
                  <path d="M12 8v4.5l2.5 1.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
                </svg>
              </div>
              <h3>{{ genError ? '预览生成失败' : generating ? '正在生成预览图' : '预览图正在生成' }}</h3>
              <p v-if="isWord">该 Word 文档的预览图由导入流程生成，请联系站点管理员重新导入。</p>
              <p v-else-if="genError" class="gen-error">{{ genError }}</p>
              <p v-else-if="!allowManualPreview">这份资料还没有导出预览图，管理员会在后台统一生成，完成后刷新即可查看。</p>
              <p v-else>这份资料还没有导出预览图。系统会在后台自动转码，通常 20–60 秒完成；也可以手动触发一次。</p>
              <div v-if="!isWord && (generating || genError)" class="gen-progress">
                <div class="gen-track"><i :style="{ width: genProgress + '%' }"></i></div>
                <div class="gen-meta">
                  <span>{{ genStageText }}</span>
                  <b class="num">{{ Math.round(genProgress) }}%</b>
                </div>
                <div v-if="genTotal" class="gen-meta sub">
                  <span>已渲染 {{ genDone }} / {{ genTotal }} 页</span>
                </div>
              </div>
              <button v-if="!isWord && allowManualPreview" class="pill primary gen-btn" :disabled="requesting || generating" @click="requestGen">
                {{ generating ? '正在生成…' : genError ? '重新生成' : '立即生成预览' }}
              </button>
            </div>

            <div v-else class="locked">
              <div class="mock">
                <img v-if="detail.coverUrl" :src="detail.coverUrl" alt="" class="mock-cover" />
                <div v-else class="mock-slide">
                  <div class="mock-head">
                    <span class="mock-kicker">CAREER PLANNING</span>
                    <span class="mock-year num">2025</span>
                  </div>
                  <h3>{{ detail.title }}</h3>
                  <div class="mock-lines"><i></i><i></i><i class="short"></i></div>
                  <div class="mock-chart"><span v-for="b in 5" :key="b" :style="{ height: 30 + b * 11 + '%' }"></span></div>
                </div>
              </div>
              <div class="lock-panel">
                <span class="lock-ring">
                  <svg viewBox="0 0 24 24" width="26" height="26">
                    <rect x="4.5" y="10.5" width="15" height="9.5" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.7" />
                    <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="1.7" />
                  </svg>
                </span>
                <h3>{{ auth.isLoggedIn ? '当前账号暂无预览权限' : '登录后即可查看分页预览' }}</h3>
                <p v-if="auth.isLoggedIn">当前账号没有预览权限，请联系站点管理员确认会员状态。</p>
                <p v-else>免费注册账号即可预览每一页内容，确认风格与结构后再决定是否下载。</p>
                <RouterLink v-if="!auth.isLoggedIn" to="/login" class="pill primary">免费登录 / 注册</RouterLink>
                <span v-else class="lock-tip">{{ site.settings?.vipContact || '请联系站点管理员开通 VIP' }}</span>
                <div v-if="site.settings?.vipQrUrl" class="vip-qr">
                  <img :src="site.settings.vipQrUrl" alt="VIP 联系方式二维码" loading="lazy" />
                  <span>扫码联系管理员开通 VIP</span>
                </div>
              </div>
            </div>
          </template>
        </div>

        <div v-if="detail && pages.length > 1" class="thumbs">
          <button
            v-for="(p, i) in pages"
            :key="p.pageNo"
            class="thumb"
            :class="{ on: i === current }"
            @click="current = i"
          >
            <img :src="p.url" :alt="`第 ${p.pageNo} 页`" loading="lazy" />
            <span class="num">{{ p.pageNo }}</span>
          </button>
        </div>

        <div v-if="detail && detail.lockedPreviewPages > 0" class="preview-lock">
          <span class="pl-badge">预览范围</span>
          <div class="pl-text">
            <strong>本站统一展示前 {{ detail.previewLimit }} 页</strong>
            <span>本资料共 {{ detail.pageCount }} 页，剩余 {{ detail.lockedPreviewPages }} 页不在线展示</span>
          </div>
        </div>

        <div v-if="detail" class="info card">
          <h2 class="info-title">资料信息</h2>
          <div class="info-grid">
            <div class="info-item"><label>资料编号</label><span class="num">{{ detail.code }}</span></div>
            <div class="info-item"><label>所属分类</label><span>{{ detail.categoryName }}</span></div>
            <div class="info-item"><label>专业方向</label><span>{{ detail.major || '通用' }}</span></div>
            <div class="info-item"><label>文件格式</label><span>{{ (detail.ext || 'ppt').toUpperCase().replace('.', '') }}</span></div>
            <div class="info-item"><label>文件大小</label><span class="num">{{ formatSize(detail.fileSize) }}</span></div>
            <div class="info-item"><label>总页数</label><span class="num">{{ detail.pageCount ? detail.pageCount + ' 页' : '待确认' }}</span></div>
            <div class="info-item"><label>累计下载</label><span class="num">{{ detail.downloadCount }} 次</span></div>
            <div v-if="site.settings?.showUploadTime !== false" class="info-item"><label>上架时间</label><span class="num">{{ formatDate(detail.createdAt) }}</span></div>
          </div>
          <p class="disclaimer">
            本站资料均来源于公开渠道整理，仅供学习与参考，请勿用于商业倒卖或二次分发。下载后请在 24 小时内自行删除。
            <a href="/terms" target="_blank" rel="noopener" class="disclaimer-link">查看《资料使用说明》</a>
          </p>
        </div>
      </div>

      <aside class="side">
        <div class="action card">
          <div v-if="detail" class="action-head">
            <span class="tag">{{ detail.categoryName }}</span>
            <span class="code num">{{ detail.code }}</span>
          </div>
          <h1 v-if="detail" class="title">{{ detail.title }}</h1>

          <div class="perm">
            <div class="perm-icon" :class="permState.tone">
              <svg v-if="permState.icon === 'vip'" viewBox="0 0 24 24" width="20" height="20"><path d="M4 8l4 3 4-6 4 6 4-3-2 10H6L4 8z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" /></svg>
              <svg v-else-if="permState.icon === 'user'" viewBox="0 0 24 24" width="20" height="20"><circle cx="12" cy="8.5" r="3.6" fill="none" stroke="currentColor" stroke-width="1.6" /><path d="M5 19c1.4-3.2 3.9-4.8 7-4.8s5.6 1.6 7 4.8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" /></svg>
              <svg v-else viewBox="0 0 24 24" width="20" height="20"><rect x="4.5" y="10.5" width="15" height="9.5" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.6" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="1.6" /></svg>
            </div>
            <div class="perm-text">
              <strong>{{ permState.title }}</strong>
              <span>{{ permState.desc }}</span>
            </div>
          </div>

          <template v-if="!auth.isLoggedIn">
            <RouterLink :to="{ path: '/login', query: { redirect: route.fullPath } }" class="pill primary wide">
              登录后查看预览
            </RouterLink>
            <p class="hint">注册免费账号即可预览全部分页</p>
          </template>

          <template v-else-if="detail?.canDownload">
            <button class="pill primary wide" :disabled="downloading" @click="download">
              <svg viewBox="0 0 24 24" width="18" height="18">
                <path d="M12 4v10m0 0l-4-4m4 4l4-4M5 19h14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
              </svg>
              {{ downloading ? '正在准备下载…' : downloadButtonText }}
            </button>
            <p v-if="detail.downloadMode === 'points'" class="hint">
              当前积分 <b class="num">{{ detail.pointsBalance ?? auth.user?.points ?? 0 }}</b> · 按文件大小计费，费用向下取整到 0.1 积分
            </p>
            <p v-else class="hint">VIP / 超级管理员下载不扣积分</p>
            <p class="hint">下载链接为一次性令牌，5 分钟内有效</p>
          </template>

          <template v-else>
            <div class="vip-box" id="vip-contact">
              <div class="vip-line">
                <span class="vip-badge">提示</span>
                <strong>当前账号暂无可下载权限</strong>
              </div>
              <p>普通会员可预览并下载原件，下载按文件大小扣积分；VIP 与超管免积分下载。</p>
              <span class="contact">{{ site.settings?.vipContact || '请联系站点管理员开通 VIP' }}</span>
              <div v-if="site.settings?.vipQrUrl" class="vip-qr in-box">
                <img :src="site.settings.vipQrUrl" alt="VIP 联系方式二维码" loading="lazy" />
                <span>扫码联系管理员开通 VIP</span>
              </div>
            </div>
          </template>

          <div class="action-row">
            <button class="fav" :disabled="!auth.isLoggedIn" @click="toggleFav">
              <svg viewBox="0 0 24 24" width="17" height="17" :fill="detail?.isFavorite ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="1.6">
                <path d="M12 4.5l2.3 4.7 5.2.8-3.8 3.6.9 5.1-4.6-2.5-4.6 2.5.9-5.1-3.8-3.6 5.2-.8L12 4.5z" stroke-linejoin="round" />
              </svg>
              {{ detail?.isFavorite ? '已收藏' : '收藏' }}
            </button>
            <span class="dl-count num">{{ detail?.downloadCount || 0 }} 次下载</span>
          </div>

          <div class="meta-list">
            <div><span>页数</span><b class="num">{{ detail?.pageCount || '—' }}</b></div>
            <div><span>大小</span><b class="num">{{ detail ? formatSize(detail.fileSize) : '—' }}</b></div>
            <div><span>格式</span><b>{{ (detail?.ext || 'ppt').toUpperCase().replace('.', '') }}</b></div>
          </div>

          <div v-if="detail?.relatedDocs?.length" class="related">
            <div class="related-head">
              <strong>配套 Word</strong>
              <span class="num">{{ detail.relatedDocs.length }} 份</span>
            </div>
            <RouterLink v-for="doc in detail.relatedDocs" :key="doc.code" :to="doc.url" class="related-item">
              <span class="related-icon">W</span>
              <span class="related-info">
                <b>{{ doc.title }}</b>
                <em class="num">{{ doc.code }} · {{ formatSize(doc.fileSize) }} · {{ doc.pageCount }} 页</em>
              </span>
              <span class="related-state" :class="{ locked: !doc.canDownload }">
                {{ !doc.canDownload ? '登录可下载' : doc.downloadMode === 'points' ? `${doc.downloadCost} 积分` : '可下载' }}
              </span>
            </RouterLink>
            <p class="related-tip">点击进入 Word 详情页；普通会员按积分下载，VIP 与超管免积分。</p>
          </div>

          <div v-else-if="detail && detail.ext !== '.doc' && detail.ext !== '.docx'" class="related empty">
            <div class="related-head"><strong>配套 Word</strong><span>暂无</span></div>
            <p class="related-tip">这份 PPT 暂未收录对应的 Word 文档。</p>
          </div>

          <div v-if="detail?.relatedPpt" class="related">
            <div class="related-head"><strong>配套 PPT</strong><span>1 份</span></div>
            <RouterLink :to="detail.relatedPpt.url" class="related-item">
              <span class="related-icon ppt">P</span>
              <span class="related-info">
                <b>{{ detail.relatedPpt.title }}</b>
                <em class="num">{{ detail.relatedPpt.code }} · {{ detail.relatedPpt.pageCount }} 页</em>
              </span>
              <span class="related-state">查看</span>
            </RouterLink>
          </div>
        </div>

        <div class="tips card">
          <h3>使用说明</h3>
          <ol>
            <li>预览图仅供风格参考，排版细节以原件为准。</li>
            <li>下载后请替换个人信息与图表数据。</li>
            <li>如遇文件缺失，请联系管理员补档。</li>
          </ol>
        </div>
      </aside>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { api, formatDate, formatSize } from '@/api';
import { useAuthStore } from '@/stores/auth';
import { useSiteStore } from '@/stores/site';
import { errorMessage } from '@/api/http';

const route = useRoute();
const router = useRouter();
const auth = useAuthStore();
const site = useSiteStore();

const detail = ref<any>(null);
const pages = ref<any[]>([]);
const current = ref(0);
const loading = ref(true);
const isWord = computed(() => detail.value?.ext === '.doc' || detail.value?.ext === '.docx');
/** 后台可关闭普通会员手动生成预览；超管始终保留入口 */
const allowManualPreview = computed(() => site.settings?.features?.manualPreview !== false || auth.isAdmin);
const downloading = ref(false);
const requesting = ref(false);
const generating = ref(false);
const genProgress = ref(0);
const genDone = ref(0);
const genTotal = ref(0);
const genError = ref('');
const genStage = ref('queued');
let pollTimer: any = null;
let pollCount = 0;

const genStageText = computed(() => {
  const map: Record<string, string> = {
    queued: '任务排队中',
    exporting: '正在转换 PPT 为 PDF',
    rendering: '正在逐页生成预览图',
    saving: '正在保存预览记录',
    done: '生成完成',
  };
  return map[genStage.value] || '正在处理';
});

const previewScope = computed(() =>
  detail.value?.previewLimit ? `前 ${detail.value.previewLimit} 页` : '全部页面',
);

const permState = computed(() => {
  if (!auth.isLoggedIn) {
    return { icon: 'lock', tone: 'gray', title: '当前身份：游客', desc: '登录后可查看分页预览图' };
  }
  if (auth.isVip) {
    return { icon: 'vip', tone: 'gold', title: '当前身份：VIP 会员', desc: `可预览${previewScope.value}，下载原件不扣积分` };
  }
  return { icon: 'user', tone: 'blue', title: '当前身份：普通会员', desc: `可预览${previewScope.value}，下载原件按文件大小消耗积分` };
});

const downloadButtonText = computed(() => {
  const label = detail.value?.ext === '.doc' || detail.value?.ext === '.docx' ? 'Word' : 'PPT';
  if (!detail.value) return `下载 ${label} 原件`;
  if (detail.value.downloadMode === 'points') {
    return detail.value.downloadCost > 0 ? `下载 ${label} 原件（消耗 ${detail.value.downloadCost} 积分）` : `下载 ${label} 原件`;
  }
  return `下载 ${label} 原件`;
});

async function load() {
  const code = String(route.params.code);
  loading.value = true;
  try {
    const data = await api.material(code);
    if (String(route.params.code) !== code) return;
    detail.value = data;
    pages.value = data.pages || [];
    current.value = 0;
  } catch (e: any) {
    if (String(route.params.code) !== code) return;
    ElMessage.error(errorMessage(e, '资料不存在或已下架'));
    router.push('/');
  } finally {
    if (String(route.params.code) === code) loading.value = false;
  }
}

async function requestGen() {
  if (!detail.value) return;
  requesting.value = true;
  generating.value = true;
  genError.value = '';
  genProgress.value = 3;
  genDone.value = 0;
  genTotal.value = detail.value.pageCount || 0;
  genStage.value = 'queued';
  try {
    const r = await api.requestPreview(detail.value.code);
    if (r?.reason === 'ready') {
      await load();
      genProgress.value = 100;
      generating.value = false;
      ElMessage.success('预览图已就绪');
      return;
    }
    ElMessage.success(r?.message || '已提交后台生成，请稍候');
    startPoll();
  } catch (e: any) {
    generating.value = false;
    if (e?.response?.status === 401) {
      router.push({ path: '/login', query: { redirect: route.fullPath } });
    } else {
      ElMessage.error(errorMessage(e, '提交失败，请稍后重试'));
    }
  } finally {
    requesting.value = false;
  }
}

function startPoll() {
  stopPoll();
  pollCount = 0;
  pollTimer = setInterval(async () => {
    pollCount += 1;
    try {
      const s = await api.previewStatus(String(route.params.code));
      if (s?.total) genTotal.value = s.total;
      if (s?.done) genDone.value = s.done;
      if (s?.stage) genStage.value = s.stage;
      if (typeof s?.progress === 'number') {
        genProgress.value = Math.max(genProgress.value, Math.min(99, s.progress));
      }
      if (s?.status === 'done') {
        stopPoll();
        genProgress.value = 100;
        genStage.value = 'done';
        await load();
        ElMessage.success(s.message || '预览图已生成');
        setTimeout(() => {
          generating.value = false;
        }, 800);
        return;
      }
      if (s?.status === 'failed') {
        stopPoll();
        generating.value = false;
        genError.value = s.message || '预览生成失败，请重新生成';
        ElMessage.error(genError.value);
        return;
      }
      if (s?.status === 'running') {
        genProgress.value = Math.max(genProgress.value, 6);
      }
      if (pollCount >= 150) {
        stopPoll();
        generating.value = false;
        ElMessage.info('生成时间较长，可稍后刷新页面查看');
      }
    } catch {
      if (pollCount >= 150) {
        stopPoll();
        generating.value = false;
      }
    }
  }, 1200);
}

function stopPoll() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = null;
}

async function download() {
  if (!detail.value) return;
  downloading.value = true;
  try {
    const t = await api.createTicket(detail.value.code);
    window.location.href = t.url;
    ElMessage.success(t.pointCost > 0 ? `下载已开始，将扣除 ${t.pointCost} 积分` : '下载已开始');
    detail.value.downloadCount += 1;
    if (t.pointCost > 0) {
      detail.value.pointsBalance = Math.max(0, Number(((detail.value.pointsBalance ?? 0) - t.pointCost).toFixed(1)));
    }
  } catch (e: any) {
    if (e?.response?.status === 401) {
      router.push({ path: '/login', query: { redirect: route.fullPath } });
    } else {
      ElMessage.error(errorMessage(e, '下载失败'));
    }
  } finally {
    downloading.value = false;
  }
}

async function toggleFav() {
  if (!auth.isLoggedIn) {
    ElMessageBox.confirm('收藏需要先登录，是否前往登录？', '提示', { confirmButtonText: '去登录', cancelButtonText: '取消' })
      .then(() => router.push({ path: '/login', query: { redirect: route.fullPath } }))
      .catch(() => undefined);
    return;
  }
  try {
    const r = await api.toggleFavorite(detail.value.code);
    detail.value.isFavorite = r.favorited;
    ElMessage.success(r.favorited ? '已加入收藏' : '已取消收藏');
  } catch (e: any) {
    ElMessage.error(errorMessage(e));
  }
}

watch(
  () => route.params.code,
  async (code, prev) => {
    if (!code || code === prev) return;
    stopPoll();
    generating.value = false;
    genError.value = '';
    detail.value = null;
    pages.value = [];
    current.value = 0;
    await load();
  },
);

onMounted(async () => {
  await site.fetch();
  await load();
});

onUnmounted(stopPoll);
</script>

<style scoped>
.detail {
  padding-top: 26px;
}
.crumb {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
  color: var(--ink-3);
  margin-bottom: 18px;
}
.crumb a:hover {
  color: var(--brand);
}
.crumb em {
  font-style: normal;
  color: var(--ink-2);
}
.layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 352px;
  gap: 24px;
  align-items: start;
}
.stage-col,
.side {
  min-width: 0;
}
.stage {
  padding: 18px;
  background: #eef2f8;
  border-radius: var(--radius-lg);
  min-height: 460px;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
}
.stage-loading {
  width: 100%;
  aspect-ratio: 16 / 9;
  display: flex;
  justify-content: center;
  align-items: center;
}
.viewer {
  width: 100%;
  position: relative;
}
.canvas {
  position: relative;
  border-radius: 14px;
  overflow: hidden;
  background: #fff;
  box-shadow: 0 26px 50px -30px rgba(1, 22, 69, 0.5);
  aspect-ratio: 16 / 9;
}
.canvas img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
  background: #fff;
}
.wm {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  justify-content: space-around;
  align-items: center;
  opacity: 0.13;
  transform: rotate(-18deg) scale(1.4);
}
.wm span {
  font-size: 15px;
  color: #0b3f8f;
  letter-spacing: 0.18em;
  white-space: nowrap;
}
.nav {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: 42px;
  height: 42px;
  border-radius: 50%;
  border: 1px solid rgba(230, 235, 242, 0.9);
  background: rgba(255, 255, 255, 0.92);
  color: var(--ink);
  display: grid;
  place-items: center;
  cursor: pointer;
  box-shadow: 0 10px 24px -14px rgba(1, 22, 69, 0.5);
}
.nav:hover {
  background: #fff;
  color: var(--brand);
}
.prev {
  left: 12px;
}
.next {
  right: 12px;
}
.pageno {
  position: absolute;
  right: 16px;
  bottom: 14px;
  height: 28px;
  padding: 0 12px;
  border-radius: 999px;
  background: rgba(0, 22, 69, 0.72);
  color: #fff;
  font-size: 12px;
  display: inline-flex;
  align-items: center;
  letter-spacing: 0.04em;
}
.thumbs {
  margin-top: 14px;
  display: flex;
  gap: 10px;
  overflow-x: auto;
  padding-bottom: 4px;
}
.thumb {
  position: relative;
  width: 118px;
  flex-shrink: 0;
  border-radius: 10px;
  overflow: hidden;
  border: 2px solid transparent;
  background: #fff;
  padding: 0;
  cursor: pointer;
  box-shadow: 0 8px 18px -14px rgba(1, 22, 69, 0.4);
}
.thumb.on {
  border-color: var(--brand);
}
.thumb img {
  width: 100%;
  aspect-ratio: 16 / 9;
  object-fit: cover;
  display: block;
}
.thumb span {
  position: absolute;
  left: 6px;
  bottom: 6px;
  background: rgba(0, 22, 69, 0.75);
  color: #fff;
  font-size: 10px;
  border-radius: 5px;
  padding: 1px 6px;
}
.pending {
  text-align: center;
  padding: 40px 20px;
}
.pending-icon {
  width: 56px;
  height: 56px;
  border-radius: 50%;
  background: #fff;
  color: #7d95b4;
  display: grid;
  place-items: center;
  margin: 0 auto 16px;
}
.pending h3 {
  margin: 0 0 8px;
  font-size: 17px;
}
.pending p {
  margin: 0;
  color: var(--ink-3);
  font-size: 13px;
  line-height: 1.8;
  max-width: 380px;
  margin-inline: auto;
}
.gen-btn {
  margin-top: 18px;
  height: 44px;
  padding: 0 22px;
  font-size: 13.5px;
}
.gen-error {
  color: #b42318 !important;
}
.gen-progress {
  width: min(420px, 100%);
  margin: 18px auto 0;
  text-align: left;
}
.gen-track {
  height: 8px;
  border-radius: 999px;
  background: #e9eef5;
  overflow: hidden;
}
.gen-track i {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #2f6fed, #4da3ff);
  transition: width 0.35s ease;
}
.gen-meta {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-top: 8px;
  color: var(--ink-3);
  font-size: 12px;
}
.gen-meta.sub {
  margin-top: 2px;
  opacity: 0.8;
}
.preview-lock {
  margin-top: 14px;
  padding: 14px 18px;
  border-radius: 16px;
  background: linear-gradient(135deg, #fffdf6, #fbf3dc);
  border: 1px solid #efe1b6;
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.pl-badge {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.08em;
  color: #6b4f00;
  background: linear-gradient(135deg, #f7e6a9, #e2c069);
  border-radius: 6px;
  padding: 3px 8px;
}
.pl-text {
  display: flex;
  flex-direction: column;
  gap: 3px;
  flex: 1;
  min-width: 200px;
}
.pl-text strong {
  font-size: 13px;
  color: #5f4708;
}
.pl-text span {
  font-size: 11.5px;
  color: #8a7222;
}
.pl-link {
  font-size: 12px;
  font-weight: 700;
  color: #6b4f00;
  border-bottom: 1px solid rgba(107, 79, 0, 0.35);
  padding-bottom: 1px;
}
.locked {
  width: 100%;
  position: relative;
  min-height: 420px;
  display: grid;
  place-items: center;
  border-radius: 14px;
  overflow: hidden;
  background: linear-gradient(140deg, var(--brand-softer), var(--brand-soft));
}
.mock {
  position: absolute;
  inset: 0;
  filter: blur(6px) saturate(0.9);
  opacity: 0.75;
}
.mock-cover {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: top center;
  display: block;
}
.mock-slide {
  position: absolute;
  left: 8%;
  right: 8%;
  top: 8%;
  bottom: 8%;
  background: #fff;
  border-radius: 10px;
  padding: 30px 34px;
  overflow: hidden;
}
.mock-head {
  display: flex;
  justify-content: space-between;
  font-size: 10px;
  color: #9aabc2;
  letter-spacing: 0.2em;
}
.mock-slide h3 {
  margin: 22px 0 0;
  font-size: clamp(20px, 2.4vw, 32px);
  color: var(--brand-deep);
  letter-spacing: -0.02em;
  line-height: 1.25;
  max-width: 70%;
}
.mock-lines {
  margin-top: 18px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-width: 52%;
}
.mock-lines i {
  height: 8px;
  border-radius: 4px;
  background: #e3ecf8;
  display: block;
}
.mock-lines i.short {
  width: 62%;
}
.mock-chart {
  position: absolute;
  right: 34px;
  bottom: 26px;
  display: flex;
  align-items: flex-end;
  gap: 10px;
  height: 34%;
  width: 26%;
}
.mock-chart span {
  flex: 1;
  border-radius: 4px;
  background: linear-gradient(180deg, #a9cdf5, #5b93d6);
}
.lock-panel {
  position: relative;
  z-index: 3;
  text-align: center;
  padding: 30px 24px;
  background: rgba(255, 255, 255, 0.72);
  backdrop-filter: blur(10px);
  border-radius: 18px;
  box-shadow: 0 24px 50px -30px rgba(1, 22, 69, 0.55);
  max-width: 360px;
}
.lock-ring {
  width: 54px;
  height: 54px;
  border-radius: 50%;
  background: linear-gradient(140deg, #e9f2ff, #cfe2fb);
  color: var(--brand);
  display: grid;
  place-items: center;
  margin: 0 auto 14px;
}
.lock-panel h3 {
  margin: 0 0 8px;
  font-size: 17px;
  letter-spacing: -0.02em;
}
.lock-panel p {
  margin: 0 0 18px;
  font-size: 12.5px;
  color: var(--ink-2);
  line-height: 1.75;
}
.lock-tip {
  display: block;
  margin-top: 12px;
  font-size: 11px;
  color: var(--ink-3);
}
.side {
  display: flex;
  flex-direction: column;
  gap: 16px;
  position: sticky;
  top: 94px;
}
.action {
  padding: 22px 22px 18px;
  border-radius: var(--radius-lg);
}
.action-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.code {
  font-size: 11.5px;
  color: var(--ink-3);
  letter-spacing: 0.08em;
}
.title {
  margin: 14px 0 18px;
  font-size: 22px;
  line-height: 1.42;
  letter-spacing: -0.025em;
}
.perm {
  display: flex;
  gap: 12px;
  align-items: center;
  padding: 12px 13px;
  border-radius: 14px;
  background: var(--brand-softer);
  border: 1px solid #e3eefb;
}
.perm-icon {
  width: 38px;
  height: 38px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  flex-shrink: 0;
  background: #fff;
  color: var(--brand);
}
.perm-icon.gold {
  color: #8a6d0b;
  background: #fdf7e4;
}
.perm-icon.gray {
  color: var(--ink-3);
}
.perm-text {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.perm-text strong {
  font-size: 13px;
}
.perm-text span {
  font-size: 11.5px;
  color: var(--ink-3);
}
.wide {
  width: 100%;
  margin-top: 16px;
  justify-content: center;
  height: 52px;
  font-size: 15px;
}
.hint {
  margin: 10px 0 0;
  text-align: center;
  font-size: 11px;
  color: var(--ink-3);
}
.vip-box {
  margin-top: 16px;
  padding: 14px 15px;
  border-radius: 14px;
  background: linear-gradient(150deg, #fffdf5, #fbf3d9);
  border: 1px solid #f0e2b3;
}
.vip-line {
  display: flex;
  align-items: center;
  gap: 8px;
}
.vip-line strong {
  font-size: 13px;
}
.vip-badge {
  font-size: 10px;
  font-weight: 800;
  letter-spacing: 0.06em;
  color: #6b4f00;
  background: linear-gradient(135deg, #f7e6a9, #e2c069);
  border-radius: 6px;
  padding: 2px 7px;
}
.vip-box p {
  margin: 8px 0 10px;
  font-size: 11.5px;
  color: #8a7222;
  line-height: 1.7;
}
.contact {
  font-size: 12px;
  font-weight: 600;
  color: #6b4f00;
}
.vip-qr {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 12px;
  padding: 8px;
  width: fit-content;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.72);
  border: 1px solid rgba(218, 193, 121, 0.45);
}
.vip-qr img {
  width: 96px;
  height: 96px;
  object-fit: contain;
  border-radius: 6px;
  display: block;
  background: #fff;
}
.vip-qr span {
  max-width: 110px;
  font-size: 10.5px;
  line-height: 1.6;
  color: #8a7222;
}
.vip-qr.in-box {
  margin-top: 10px;
}
.vip-qr.in-box img {
  width: 104px;
  height: 104px;
}
.action-row {
  margin-top: 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.fav {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 38px;
  padding: 0 16px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: #fff;
  color: var(--ink-2);
  font-size: 13px;
  cursor: pointer;
}
.fav:hover:not(:disabled) {
  color: var(--brand);
  border-color: #c9dcf7;
}
.fav:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.dl-count {
  font-size: 11.5px;
  color: var(--ink-3);
}
.meta-list {
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px dashed var(--line);
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}
.meta-list div {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.meta-list span {
  font-size: 11px;
  color: var(--ink-3);
}
.meta-list b {
  font-size: 13px;
  letter-spacing: -0.01em;
}
.related {
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px dashed var(--line);
}
.related-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  font-size: 12px;
  color: var(--ink-3);
}
.related-head strong {
  color: var(--ink);
  font-size: 13px;
}
.related-item {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 8px;
  margin: 0 -8px;
  border-radius: 10px;
  color: inherit;
  text-decoration: none;
  transition: background 0.2s ease;
}
.related-item:hover {
  background: #f5f8fd;
}
.related-icon {
  width: 28px;
  height: 28px;
  border-radius: 7px;
  display: grid;
  place-items: center;
  background: #eaf2ff;
  color: #2f6fed;
  font-size: 12px;
  font-weight: 700;
  flex: none;
}
.related-icon.ppt {
  background: #fff0e7;
  color: #d8571c;
}
.related-info {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.related-info b {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 12.5px;
  font-weight: 600;
}
.related-info em {
  font-style: normal;
  color: var(--ink-3);
  font-size: 10.5px;
}
.related-state {
  flex: none;
  font-size: 10.5px;
  color: #2f6fed;
}
.related-state.locked {
  color: #a06a12;
}
.related-tip {
  margin: 6px 0 0;
  color: var(--ink-3);
  font-size: 11px;
  line-height: 1.6;
}
.info {
  margin-top: 22px;
  padding: 24px 26px;
}
.info-title {
  margin: 0 0 16px;
  font-size: 16px;
}
.info-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 16px 20px;
}
.info-item {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.info-item label {
  font-size: 11.5px;
  color: var(--ink-3);
}
.info-item span {
  font-size: 13.5px;
  color: var(--ink);
}
.disclaimer {
  margin: 22px 0 0;
  padding-top: 16px;
  border-top: 1px dashed var(--line);
  font-size: 11.5px;
  color: var(--ink-3);
  line-height: 1.8;
}
.disclaimer-link {
  margin-left: 4px;
  color: var(--brand);
  font-weight: 600;
  border-bottom: 1px solid rgba(47, 111, 208, 0.35);
}
.tips {
  padding: 20px 22px;
}
.tips h3 {
  margin: 0 0 10px;
  font-size: 14px;
}
.tips ol {
  margin: 0;
  padding-left: 16px;
  color: var(--ink-2);
  font-size: 12px;
  line-height: 1.9;
}
@media (max-width: 1000px) {
  .layout {
    grid-template-columns: 1fr;
  }
  .side {
    position: static;
  }
  .info-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>
