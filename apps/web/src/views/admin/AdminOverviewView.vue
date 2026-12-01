<template>
  <div class="ov">
    <div class="stats">
      <div v-for="s in cards" :key="s.label" class="stat-card card">
        <div class="stat-top">
          <span class="stat-label">{{ s.label }}</span>
          <span class="stat-ic" :class="s.tone" v-html="s.icon"></span>
        </div>
        <strong class="num">{{ s.value }}</strong>
        <span class="stat-foot">{{ s.foot }}</span>
      </div>
    </div>

    <section v-if="data?.pendingRisks" class="card risk-banner">
      <div>
        <strong>有 {{ data.pendingRisks }} 条下载风险待处理</strong>
        <span>系统检测到账号连续多月下载满额，仅提示超管核实，不会自动封号。</span>
      </div>
      <RouterLink to="/admin/users" class="pill primary sm">去处理 →</RouterLink>
    </section>

    <div class="cols">
      <section class="card block">
        <div class="block-head">
          <h2>下载排行 TOP 5</h2>
          <RouterLink to="/admin/materials" class="link">资料管理 →</RouterLink>
        </div>
        <div v-if="data?.topMaterials?.length" class="rank-list">
          <div v-for="(m, i) in data.topMaterials" :key="m.code" class="rank-row">
            <span class="rank num" :class="{ top: i < 3 }">{{ i + 1 }}</span>
            <div class="rank-main">
              <RouterLink :to="`/material/${m.code}`" class="rank-title">{{ m.title }}</RouterLink>
              <span class="rank-code num">{{ m.code }}</span>
            </div>
            <span class="rank-count num">{{ m.downloadCount }} 次</span>
          </div>
        </div>
        <div v-else class="block-empty">暂无下载数据</div>
      </section>

      <section class="card block">
        <div class="block-head">
          <h2>最新注册</h2>
          <RouterLink to="/admin/users" class="link">用户管理 →</RouterLink>
        </div>
        <div v-if="data?.recentUsers?.length" class="user-list">
          <div v-for="u in data.recentUsers" :key="u.id" class="user-row">
            <span class="u-avatar">{{ (u.nickname || u.email)[0].toUpperCase() }}</span>
            <div class="u-main">
              <strong>{{ u.nickname }}</strong>
              <span>{{ u.email }}</span>
            </div>
            <span class="u-time num">{{ formatDate(u.createdAt) }}</span>
          </div>
        </div>
        <div v-else class="block-empty">暂无注册用户</div>
      </section>
    </div>

    <section class="card tips">
      <h2>一期运营提示</h2>
      <div class="tip-grid">
        <div class="tip">
          <span class="tip-k">预览覆盖</span>
          <p>已生成预览 {{ data ? data.materials - data.pendingPreview : 0 }} / {{ data?.materials || 0 }} 份，剩余 {{ data?.pendingPreview || 0 }} 份需在服务器运行预览脚本。</p>
        </div>
        <div class="tip">
          <span class="tip-k">VIP 发放</span>
          <p>一期不接支付，VIP 由管理员在「用户管理」里按到期时间人工发放，发放记录写入审计日志。</p>
        </div>
        <div class="tip">
          <span class="tip-k">安全策略</span>
          <p>登录连续失败 5 次锁定 15 分钟；写接口校验时间戳与随机数防重放；下载令牌 5 分钟一次性。</p>
        </div>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { api, formatDate } from '@/api';

const data = ref<any>(null);

const cards = computed(() => [
  {
    label: '注册用户',
    value: data.value?.users ?? 0,
    foot: `活跃 ${data.value?.activeUsers ?? 0} · VIP ${data.value?.vipUsers ?? 0}`,
    tone: 'blue',
    icon: '<svg viewBox="0 0 24 24" width="18" height="18"><circle cx="9.5" cy="8.5" r="3.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M3.5 19c1.2-3 3.4-4.5 6-4.5s4.8 1.5 6 4.5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
  },
  {
    label: '资料总数',
    value: data.value?.materials ?? 0,
    foot: `已上架 ${data.value?.enabledMaterials ?? 0} · 下架 ${data.value?.disabledMaterials ?? 0}`,
    tone: 'violet',
    icon: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M4 7.5A2.5 2.5 0 0 1 6.5 5h3l2 2.5h6A2.5 2.5 0 0 1 20 10v6.5A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5v-9z" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>',
  },
  {
    label: '累计下载',
    value: data.value?.downloads ?? 0,
    foot: `近 7 天 ${data.value?.weekDownloads ?? 0} 次`,
    tone: 'green',
    icon: '<svg viewBox="0 0 24 24" width="18" height="18"><path d="M12 4v10m0 0l-4-4m4 4l4-4M5 19h14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>',
  },
  {
    label: '待生成预览',
    value: data.value?.pendingPreview ?? 0,
    foot: '运行 preview 脚本可批量补齐',
    tone: 'amber',
    icon: '<svg viewBox="0 0 24 24" width="18" height="18"><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 8v4.2l2.6 1.6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  },
]);

onMounted(async () => {
  try {
    data.value = await api.adminOverview();
  } catch {
    /* ignore */
  }
});
</script>

<style scoped>
.stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
}
.risk-banner {
  margin-top: 16px;
  padding: 16px 20px;
  border-radius: 16px;
  border-color: #f3d6a4;
  background: linear-gradient(90deg, #fffaf0, #fff);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.risk-banner div {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.risk-banner strong {
  font-size: 14px;
}
.risk-banner span {
  font-size: 11.5px;
  color: var(--ink-3);
}
.risk-banner .pill {
  flex-shrink: 0;
  text-decoration: none;
}
.stat-card {
  padding: 18px 20px 16px;
  border-radius: 18px;
}
.stat-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.stat-label {
  font-size: 12.5px;
  color: var(--ink-2);
}
.stat-ic {
  width: 32px;
  height: 32px;
  border-radius: 10px;
  display: grid;
  place-items: center;
  background: var(--brand-softer);
  color: var(--brand);
}
.stat-ic.violet {
  background: #f1edfd;
  color: #6b4fd0;
}
.stat-ic.green {
  background: #e8f7f0;
  color: #1f8a5f;
}
.stat-ic.amber {
  background: #fdf6e6;
  color: #a87a12;
}
.stat-card strong {
  display: block;
  margin-top: 12px;
  font-size: 30px;
  letter-spacing: -0.04em;
  line-height: 1.1;
}
.stat-foot {
  display: block;
  margin-top: 6px;
  font-size: 11.5px;
  color: var(--ink-3);
}
.cols {
  margin-top: 18px;
  display: grid;
  grid-template-columns: 1.15fr 1fr;
  gap: 16px;
}
.block {
  padding: 20px 22px;
  border-radius: 18px;
}
.block-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
}
.block-head h2 {
  margin: 0;
  font-size: 14.5px;
}
.link {
  font-size: 11.5px;
  color: var(--brand);
}
.rank-list {
  display: flex;
  flex-direction: column;
}
.rank-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 0;
  border-bottom: 1px dashed var(--line);
}
.rank-row:last-child {
  border-bottom: 0;
}
.rank {
  width: 22px;
  height: 22px;
  border-radius: 7px;
  background: #f1f4f9;
  color: var(--ink-3);
  font-size: 11px;
  display: grid;
  place-items: center;
}
.rank.top {
  background: var(--brand-soft);
  color: var(--brand);
  font-weight: 700;
}
.rank-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.rank-title {
  font-size: 12.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.rank-title:hover {
  color: var(--brand);
}
.rank-code {
  font-size: 10.5px;
  color: var(--ink-3);
}
.rank-count {
  font-size: 11.5px;
  color: var(--ink-2);
}
.user-list {
  display: flex;
  flex-direction: column;
}
.user-row {
  display: flex;
  align-items: center;
  gap: 11px;
  padding: 12px 0;
  border-bottom: 1px dashed var(--line);
}
.user-row:last-child {
  border-bottom: 0;
}
.u-avatar {
  width: 32px;
  height: 32px;
  border-radius: 10px;
  background: var(--brand-softer);
  color: var(--brand);
  font-size: 12px;
  font-weight: 700;
  display: grid;
  place-items: center;
}
.u-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.u-main strong {
  font-size: 12.5px;
}
.u-main span {
  font-size: 10.5px;
  color: var(--ink-3);
  overflow: hidden;
  text-overflow: ellipsis;
}
.u-time {
  font-size: 10.5px;
  color: var(--ink-3);
}
.block-empty {
  padding: 34px 0;
  text-align: center;
  color: var(--ink-3);
  font-size: 12px;
}
.tips {
  margin-top: 16px;
  padding: 20px 22px;
  border-radius: 18px;
}
.tips h2 {
  margin: 0 0 14px;
  font-size: 14.5px;
}
.tip-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 14px;
}
.tip {
  background: #fafbfe;
  border: 1px solid var(--line);
  border-radius: 12px;
  padding: 14px 16px;
}
.tip-k {
  font-size: 11px;
  font-weight: 600;
  color: var(--brand);
}
.tip p {
  margin: 6px 0 0;
  font-size: 11.5px;
  line-height: 1.8;
  color: var(--ink-3);
}
@media (max-width: 1080px) {
  .stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .cols,
  .tip-grid {
    grid-template-columns: 1fr;
  }
}
</style>
