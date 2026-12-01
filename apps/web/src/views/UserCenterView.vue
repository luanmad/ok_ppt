<template>
  <div class="uc container">
    <section class="head-card card">
      <div class="who">
        <span class="big-avatar">{{ auth.nickname.slice(0, 1).toUpperCase() }}</span>
        <div class="who-text">
          <div class="row">
            <h1>{{ auth.nickname }}</h1>
            <span v-if="auth.isVip" class="vip-chip">VIP</span>
            <span v-else class="tag gray">普通会员</span>
            <span v-if="auth.isAdmin" class="tag">管理员</span>
          </div>
          <p>{{ auth.user?.email }}<template v-if="auth.user?.phone"> · {{ auth.user.phone }}</template></p>
        </div>
      </div>

      <div class="membership" :class="{ vip: auth.isVip }">
        <div class="ms-left">
          <span class="ms-label">会员状态</span>
          <strong>{{ auth.isVip ? 'VIP 有效期剩余 ' + (auth.user?.vipDaysLeft ?? 0) + ' 天' : '尚未开通 VIP' }}</strong>
          <span class="ms-sub">{{ auth.isVip ? '可下载全部 PPT 原件，按日/月配额计数' : '可预览全部资料，下载需开通 VIP' }}</span>
          <span v-if="quota?.enabled" class="ms-quota">
            今日 {{ quota.daily.used }}/{{ quota.daily.limit || '不限' }} · 本月 {{ quota.monthly.used }}/{{ quota.monthly.limit || '不限' }}
          </span>
        </div>
        <div v-if="!auth.isVip" class="ms-contact">
          <span>联系管理员开通</span>
          <b>{{ site.settings?.vipContact || '站点管理员' }}</b>
        </div>
      </div>

      <div class="quick">
        <RouterLink to="/" class="pill ghost">继续逛资料</RouterLink>
        <button v-if="auth.isAdmin" class="pill primary" @click="router.push('/admin')">进入后台</button>
      </div>
    </section>

    <div class="tabs">
      <button :class="{ on: tab === 'fav' }" @click="tab = 'fav'">我的收藏 <span class="num">{{ favorites.length }}</span></button>
      <button :class="{ on: tab === 'dl' }" @click="tab = 'dl'">下载记录 <span class="num">{{ downloads.length }}</span></button>
    </div>

    <div v-if="loading" class="grid">
      <div v-for="i in 4" :key="i" class="skeleton" style="height: 280px"></div>
    </div>

    <template v-else>
      <div v-if="tab === 'fav'">
        <div v-if="favorites.length" class="grid">
          <MaterialCard v-for="m in favorites" :key="m.code" :item="m" />
        </div>
        <div v-else class="empty card">
          <p>还没有收藏的资料，去资源大厅挑几份喜欢的吧</p>
          <RouterLink to="/" class="pill primary">去逛逛</RouterLink>
        </div>
      </div>

      <div v-else>
        <div v-if="downloads.length" class="dl-list card">
          <div v-for="d in downloads" :key="d.id" class="dl-row">
            <span class="dl-ic">
              <svg viewBox="0 0 24 24" width="16" height="16"><path d="M12 4v10m0 0l-4-4m4 4l4-4M5 19h14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" /></svg>
            </span>
            <div class="dl-main">
              <RouterLink :to="`/material/${d.code}`" class="dl-title">{{ d.title }}</RouterLink>
              <span class="dl-meta num">{{ d.code }} · {{ formatSize(d.fileSize) }} · {{ (d.ext || 'ppt').toUpperCase() }}</span>
            </div>
            <span class="dl-time num">{{ formatDate(d.createdAt) }}</span>
          </div>
        </div>
        <div v-else class="empty card">
          <p>暂无下载记录{{ auth.isVip ? '，去下载第一份资料吧' : '，开通 VIP 后可下载原件' }}</p>
          <RouterLink to="/" class="pill primary">浏览资料</RouterLink>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { api, formatDate, formatSize, type MaterialItem } from '@/api';
import MaterialCard from '@/components/MaterialCard.vue';
import { useAuthStore } from '@/stores/auth';
import { useSiteStore } from '@/stores/site';

const router = useRouter();
const auth = useAuthStore();
const site = useSiteStore();

const tab = ref<'fav' | 'dl'>('fav');
const favorites = ref<MaterialItem[]>([]);
const downloads = ref<any[]>([]);
const quota = ref<any>(null);
const loading = ref(true);

onMounted(async () => {
  await site.fetch();
  if (!auth.loaded) await auth.fetchMe();
  loading.value = true;
  try {
    const [f, d] = await Promise.all([api.favorites().catch(() => []), api.downloads().catch(() => [])]);
    favorites.value = f as MaterialItem[];
    downloads.value = d;
    if (auth.isVip) quota.value = await api.downloadQuota().catch(() => null);
  } finally {
    loading.value = false;
  }
});
</script>

<style scoped>
.uc {
  padding-top: 30px;
}
.head-card {
  padding: 26px 28px;
  border-radius: var(--radius-lg);
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) auto;
  gap: 24px;
  align-items: center;
}
.who {
  display: flex;
  align-items: center;
  gap: 16px;
}
.big-avatar {
  width: 58px;
  height: 58px;
  border-radius: 18px;
  background: linear-gradient(140deg, #dceafd, #b7d3f7);
  color: var(--brand-deep);
  display: grid;
  place-items: center;
  font-size: 24px;
  font-weight: 700;
  flex-shrink: 0;
}
.row {
  display: flex;
  align-items: center;
  gap: 9px;
  flex-wrap: wrap;
}
.row h1 {
  margin: 0;
  font-size: 21px;
  letter-spacing: -0.02em;
}
.vip-chip {
  height: 22px;
  padding: 0 8px;
  border-radius: 6px;
  background: linear-gradient(135deg, #f7e6a9, #e2c069);
  color: #6b4f00;
  font-size: 10.5px;
  font-weight: 800;
  display: inline-flex;
  align-items: center;
}
.who-text p {
  margin: 7px 0 0;
  font-size: 12.5px;
  color: var(--ink-3);
}
.membership {
  border-radius: 16px;
  padding: 15px 18px;
  background: var(--brand-softer);
  border: 1px solid #e3eefb;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
}
.membership.vip {
  background: linear-gradient(140deg, #fffdf5, #fbf2d6);
  border-color: #f0e2b3;
}
.ms-left {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.ms-label {
  font-size: 10.5px;
  letter-spacing: 0.1em;
  color: var(--ink-3);
  text-transform: uppercase;
}
.ms-left strong {
  font-size: 14px;
  letter-spacing: -0.01em;
}
.ms-sub {
  font-size: 11.5px;
  color: var(--ink-3);
}
.ms-quota {
  font-size: 11px;
  color: var(--ink-2);
  background: rgba(255, 255, 255, 0.16);
  border-radius: 6px;
  padding: 4px 8px;
  margin-top: 6px;
  width: fit-content;
}
.ms-contact {
  text-align: right;
  font-size: 11px;
  color: var(--ink-3);
  line-height: 1.7;
}
.ms-contact b {
  display: block;
  color: var(--brand-deep);
  font-size: 12.5px;
}
.quick {
  display: flex;
  gap: 10px;
}
.quick .pill {
  height: 42px;
  font-size: 13px;
  padding: 0 18px;
}
.tabs {
  margin: 30px 0 18px;
  display: flex;
  gap: 26px;
  border-bottom: 1px solid var(--line);
}
.tabs button {
  position: relative;
  border: 0;
  background: transparent;
  padding: 0 2px 13px;
  font-size: 14px;
  color: var(--ink-3);
  cursor: pointer;
}
.tabs button.on {
  color: var(--ink);
  font-weight: 600;
}
.tabs button.on::after {
  content: '';
  position: absolute;
  left: 0;
  right: 0;
  bottom: -1px;
  height: 2px;
  background: var(--brand);
}
.tabs .num {
  font-size: 11px;
  color: var(--ink-3);
  margin-left: 3px;
}
.grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 18px;
}
.dl-list {
  overflow: hidden;
}
.dl-row {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px 20px;
  border-bottom: 1px solid var(--line);
}
.dl-row:last-child {
  border-bottom: 0;
}
.dl-ic {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: var(--brand-softer);
  color: var(--brand);
  display: grid;
  place-items: center;
  flex-shrink: 0;
}
.dl-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.dl-title {
  font-size: 13.5px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dl-title:hover {
  color: var(--brand);
}
.dl-meta {
  font-size: 11px;
  color: var(--ink-3);
}
.dl-time {
  font-size: 12px;
  color: var(--ink-3);
}
.empty {
  text-align: center;
  padding: 56px 20px;
}
.empty p {
  margin: 0 0 18px;
  color: var(--ink-3);
  font-size: 13.5px;
}
@media (max-width: 1000px) {
  .head-card {
    grid-template-columns: 1fr;
  }
  .grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
