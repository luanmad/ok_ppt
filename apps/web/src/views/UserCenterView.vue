<template>
  <div class="uc container">
    <section class="head-card card">
      <div class="who">
        <span class="big-avatar">{{ auth.nickname.slice(0, 1).toUpperCase() }}</span>
        <div class="who-text">
          <div class="row">
            <h1>{{ auth.nickname }}</h1>
            <span v-if="auth.isVip" class="vip-chip">{{ auth.isAdmin ? '超管' : 'VIP' }}</span>
            <span v-else class="tag gray">普通会员</span>
            <span v-if="auth.isAdmin" class="tag">管理员</span>
          </div>
          <p>{{ auth.user?.email }}<template v-if="auth.user?.phone"> · {{ auth.user.phone }}</template></p>
        </div>
      </div>

      <div class="membership" :class="{ vip: auth.isVip }">
        <div class="ms-left">
          <span class="ms-label">会员状态</span>
          <strong>{{ auth.isAdmin ? '超级管理员' : auth.isVip ? 'VIP 有效期剩余 ' + (auth.user?.vipDaysLeft ?? 0) + ' 天' : '尚未开通 VIP' }}</strong>
          <span class="ms-sub">{{ auth.isAdmin ? '免积分、免每日/每月/连续满额限制' : auth.isVip ? '可下载全部 PPT 原件，不扣积分，按日/月配额计数' : '可下载 PPT 原件，按文件大小消耗积分' }}</span>
          <span v-if="quota && !quota.exempt" class="ms-quota">
            今日 {{ quota.daily.used }}/{{ quota.daily.limit || '不限' }} · 本月 {{ quota.monthly.used }}/{{ quota.monthly.limit || '不限' }}
          </span>
          <span v-else-if="quota?.exempt" class="ms-quota">超级管理员不受每日/每月额度限制</span>
        </div>
        <div v-if="!auth.isVip" class="ms-contact">
          <span>积分余额</span>
          <b class="num">{{ points?.points ?? auth.user?.points ?? 0 }} 积分</b>
        </div>
      </div>

      <div class="quick">
        <RouterLink to="/" class="pill ghost">继续逛资料</RouterLink>
        <RouterLink to="/messages" class="pill ghost">我的消息</RouterLink>
        <RouterLink to="/feedback" class="pill ghost">意见反馈</RouterLink>
        <button v-if="auth.isAdmin" class="pill primary" @click="router.push('/admin')">进入后台</button>
      </div>
    </section>

    <section v-if="points" class="account card">
      <div class="acc-item">
        <span class="acc-label">积分余额</span>
        <strong class="num">{{ points.points }}</strong>
        <small>{{ auth.isAdmin ? '超级管理员下载不扣积分' : auth.isVip ? 'VIP 下载不扣积分' : '按文件大小计费，费用向下取整到 0.1 积分' }}</small>
      </div>
      <div class="acc-item">
        <span class="acc-label">每日签到</span>
        <strong class="num">{{ points.checkIn.points }} 积分</strong>
        <button class="pill soft sm" :disabled="checking || points.checkIn.checkedIn || !points.checkIn.enabled" @click="doCheckIn">
          {{ points.checkIn.checkedIn ? '今日已签到' : checking ? '签到中…' : '立即签到' }}
        </button>
      </div>
      <div v-if="points.config?.inviteEnabled !== false" class="acc-item invite-item">
        <span class="acc-label">{{ points.config?.inviteTitle || '邀请好友' }}</span>
        <strong class="num">{{ points.inviteCount }} 人</strong>
        <small>{{ points.config?.inviteDesc || '好友通过你的邀请链接注册成功后，双方都能获得积分奖励' }}</small>
        <small>邀请码 <b class="num">{{ points.referralCode }}</b>，好友注册后你得 {{ points.config?.inviterBonus ?? 30 }} 积分、对方额外得 {{ points.config?.inviteeBonus ?? 15 }} 积分</small>
        <button class="pill ghost sm" @click="copyInvite">复制邀请链接</button>
      </div>
      <div v-else class="acc-item invite-item invite-off">
        <span class="acc-label">{{ points.config?.inviteTitle || '邀请好友' }}</span>
        <strong class="num">暂未开放</strong>
        <small>邀请奖励当前已关闭，已邀请的用户关系仍保留；重新开启后新注册用户才可继续获得奖励。</small>
      </div>
    </section>

    <section v-if="points?.transactions?.length" class="tx card">
      <div class="tx-head">
        <h3>积分明细</h3>
        <span>最近 {{ points.transactions.length }} 条</span>
      </div>
      <div class="tx-list">
        <div v-for="t in points.transactions" :key="t.id" class="tx-row">
          <span class="tx-type">{{ txLabel(t.type) }}</span>
          <span class="tx-note">{{ t.note || '—' }}</span>
          <span class="tx-amount num" :class="{ plus: t.amount > 0 }">{{ t.amount > 0 ? '+' : '' }}{{ t.amount }}</span>
          <span class="tx-balance num">余额 {{ t.balanceAfter }}</span>
          <span class="tx-time num">{{ formatDate(t.createdAt) }}</span>
        </div>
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
              <span class="dl-meta num">{{ d.code }} · {{ formatSize(d.fileSize) }} · {{ (d.ext || 'ppt').toUpperCase() }}<template v-if="d.pointCost > 0"> · 消耗 {{ d.pointCost }} 积分</template></span>
            </div>
            <span class="dl-time num">{{ formatDate(d.createdAt) }}</span>
          </div>
        </div>
        <div v-else class="empty card">
          <p>暂无下载记录{{ auth.isVip ? '，去下载第一份资料吧' : '，下载原件会按文件大小消耗积分' }}</p>
          <RouterLink to="/" class="pill primary">浏览资料</RouterLink>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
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
const points = ref<any>(null);
const checking = ref(false);
const loading = ref(true);

const txLabels: Record<string, string> = {
  REGISTER_BONUS: '注册赠送',
  INVITE_INVITER: '邀请奖励',
  INVITE_INVITEE: '受邀奖励',
  DAILY_CHECKIN: '每日签到',
  DOWNLOAD: '下载消耗',
  ADMIN_ADJUST: '后台调整',
};

function txLabel(type: string) {
  return txLabels[type] || type;
}

async function doCheckIn() {
  checking.value = true;
  try {
    points.value = await api.checkIn();
    await auth.fetchMe();
    ElMessage.success(`签到成功，获得 ${points.value.checkIn.points} 积分`);
  } catch (e: any) {
    ElMessage.error(e?.response?.data?.message || '签到失败');
  } finally {
    checking.value = false;
  }
}

async function copyInvite() {
  const code = points.value?.referralCode;
  if (!code) return;
  const link = `${window.location.origin}/login?invite=${encodeURIComponent(code)}`;
  try {
    await navigator.clipboard.writeText(link);
    ElMessage.success('邀请链接已复制');
  } catch {
    ElMessage.info(link);
  }
}

onMounted(async () => {
  await site.fetch();
  if (!auth.loaded) await auth.fetchMe();
  loading.value = true;
  try {
    const [f, d, q, p] = await Promise.all([
      api.favorites().catch(() => []),
      api.downloads().catch(() => []),
      api.downloadQuota().catch(() => null),
      api.pointsAccount().catch(() => null),
    ]);
    favorites.value = f as MaterialItem[];
    downloads.value = d;
    quota.value = q;
    points.value = p;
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
.account {
  margin-top: 18px;
  padding: 18px 22px;
  display: grid;
  grid-template-columns: 0.8fr 0.9fr 1.5fr;
  gap: 16px;
  border-radius: 18px;
}
.acc-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px 16px;
  border-radius: 14px;
  background: var(--brand-softer);
  border: 1px solid #e3eefb;
}
.acc-label {
  font-size: 11px;
  letter-spacing: 0.08em;
  color: var(--ink-3);
}
.acc-item strong {
  font-size: 24px;
  letter-spacing: -0.03em;
  color: var(--brand-deep);
}
.acc-item small {
  font-size: 11.5px;
  color: var(--ink-3);
  line-height: 1.6;
}
.acc-item .pill {
  align-self: flex-start;
  height: 34px;
  padding: 0 14px;
  font-size: 12px;
  margin-top: 2px;
}
.invite-item {
  background: linear-gradient(140deg, #f7fbff, #eef6ff);
}
.invite-item b {
  color: var(--brand);
  letter-spacing: 0.06em;
}
.invite-off {
  opacity: 0.72;
}
.invite-off strong {
  color: var(--ink-3);
}
.tx {
  margin-top: 14px;
  padding: 18px 22px;
  border-radius: 18px;
}
.tx-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
}
.tx-head h3 {
  margin: 0;
  font-size: 14.5px;
}
.tx-head span {
  font-size: 11px;
  color: var(--ink-3);
}
.tx-list {
  margin-top: 10px;
}
.tx-row {
  display: grid;
  grid-template-columns: 88px minmax(0, 1fr) 62px 86px 132px;
  gap: 10px;
  align-items: center;
  padding: 9px 0;
  border-bottom: 1px dashed var(--line);
  font-size: 12px;
}
.tx-row:last-child {
  border-bottom: 0;
}
.tx-type {
  color: var(--brand-deep);
  font-weight: 600;
}
.tx-note {
  color: var(--ink-2);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.tx-amount {
  text-align: right;
  color: #b44437;
  font-weight: 600;
}
.tx-amount.plus {
  color: #21835d;
}
.tx-balance,
.tx-time {
  color: var(--ink-3);
  text-align: right;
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
  .account {
    grid-template-columns: 1fr;
  }
  .tx-row {
    grid-template-columns: 80px minmax(0, 1fr) 56px;
  }
  .tx-balance,
  .tx-time {
    display: none;
  }
  .grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>
