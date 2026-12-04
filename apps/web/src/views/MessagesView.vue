<template>
  <div class="wrap">
    <section class="head card">
      <div>
        <h1>消息中心</h1>
        <p>VIP 到账、积分变动、反馈回复等通知都会出现在这里</p>
      </div>
      <button v-if="unread > 0" class="pill ghost sm" @click="readAll">全部标为已读</button>
    </section>

    <div class="tabs">
      <button class="tab" :class="{ on: tab === 'all' }" @click="switchTab('all')">全部</button>
      <button class="tab" :class="{ on: tab === 'unread' }" @click="switchTab('unread')">
        未读 <span v-if="unread" class="dot-num">{{ unread }}</span>
      </button>
    </div>

    <section v-loading="loading" class="list">
      <article
        v-for="m in items"
        :key="m.id"
        class="msg card"
        :class="{ unread: !m.readAt }"
        @click="openMessage(m)"
      >
        <span class="type" :class="typeClass(m.type)">{{ typeLabel(m.type) }}</span>
        <div class="body">
          <div class="title-row">
            <strong>{{ m.title }}</strong>
            <span class="time">{{ formatDate(m.createdAt) }}</span>
          </div>
          <p>{{ m.body }}</p>
          <div class="foot">
            <span v-if="m.link" class="link-hint">查看详情 →</span>
            <button class="del" @click.stop="remove(m)">删除</button>
          </div>
        </div>
      </article>
      <div v-if="!loading && !items.length" class="empty">
        <p>{{ tab === 'unread' ? '没有未读消息' : '还没有收到消息' }}</p>
        <span>管理员发放 VIP、调整积分或回复反馈后会在这里提醒你</span>
      </div>
    </section>

    <div v-if="hasMore" class="more">
      <button class="pill ghost sm" :disabled="loading" @click="loadMore">加载更多</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import { api, formatDate } from '@/api';
import { errorMessage } from '@/api/http';

const router = useRouter();
const tab = ref<'all' | 'unread'>('all');
const items = ref<any[]>([]);
const total = ref(0);
const unread = ref(0);
const page = ref(1);
const loading = ref(false);

const hasMore = computed(() => items.value.length < total.value);

const LABELS: Record<string, string> = { SYSTEM: '系统', VIP: 'VIP', POINTS: '积分', FEEDBACK: '反馈' };
const typeLabel = (t: string) => LABELS[t] || '通知';
const typeClass = (t: string) => `t-${(t || 'SYSTEM').toLowerCase()}`;

async function load(reset = false) {
  loading.value = true;
  try {
    const data = await api.notifications({
      page: reset ? 1 : page.value,
      pageSize: 20,
      unread: tab.value === 'unread' ? '1' : '0',
    });
    items.value = reset ? data.items : [...items.value, ...data.items];
    total.value = data.total;
    unread.value = data.unread;
    page.value = data.page;
  } catch (e) {
    ElMessage.error(errorMessage(e, '消息加载失败'));
  } finally {
    loading.value = false;
  }
}

function switchTab(next: 'all' | 'unread') {
  if (tab.value === next) return;
  tab.value = next;
  load(true);
}

function loadMore() {
  page.value += 1;
  load(false);
}

async function openMessage(m: any) {
  if (!m.readAt) {
    try {
      const r = await api.readNotification(m.id);
      m.readAt = new Date().toISOString();
      unread.value = r.unread;
      window.dispatchEvent(new Event('notifications:changed'));
    } catch {
      /* 已读失败不阻断查看 */
    }
  }
  if (m.link) router.push(m.link);
}

async function readAll() {
  try {
    await api.readAllNotifications();
    items.value.forEach((m) => (m.readAt = m.readAt || new Date().toISOString()));
    unread.value = 0;
    window.dispatchEvent(new Event('notifications:changed'));
    if (tab.value === 'unread') load(true);
  } catch (e) {
    ElMessage.error(errorMessage(e, '操作失败'));
  }
}

async function remove(m: any) {
  try {
    await ElMessageBox.confirm('删除后无法恢复，确定删除这条消息？', '删除消息', {
      confirmButtonText: '删除',
      cancelButtonText: '取消',
      type: 'warning',
    });
  } catch {
    return;
  }
  try {
    await api.deleteNotification(m.id);
    items.value = items.value.filter((x) => x.id !== m.id);
    total.value = Math.max(0, total.value - 1);
    if (!m.readAt) unread.value = Math.max(0, unread.value - 1);
    window.dispatchEvent(new Event('notifications:changed'));
  } catch (e) {
    ElMessage.error(errorMessage(e, '删除失败'));
  }
}

onMounted(() => load(true));
</script>

<style scoped>
.wrap {
  width: min(960px, calc(100% - 32px));
  margin: 26px auto 60px;
}
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 22px 24px;
}
.head h1 {
  margin: 0 0 6px;
  font-size: 22px;
  letter-spacing: -0.02em;
}
.head p {
  margin: 0;
  font-size: 13px;
  color: var(--ink-3);
}
.tabs {
  display: flex;
  gap: 8px;
  margin: 18px 0 12px;
}
.tab {
  height: 34px;
  padding: 0 16px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: #fff;
  color: var(--ink-2);
  font-size: 13px;
  cursor: pointer;
}
.tab.on {
  border-color: var(--brand);
  color: var(--brand);
  background: var(--brand-softer);
  font-weight: 600;
}
.dot-num {
  display: inline-block;
  min-width: 17px;
  height: 17px;
  padding: 0 5px;
  margin-left: 3px;
  border-radius: 999px;
  background: #e8453c;
  color: #fff;
  font-size: 10px;
  line-height: 17px;
}
.list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 160px;
}
.msg {
  display: flex;
  gap: 14px;
  padding: 16px 18px;
  cursor: pointer;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}
.msg:hover {
  border-color: #cbdcf5;
  box-shadow: 0 8px 22px rgba(31, 74, 140, 0.06);
}
.msg.unread {
  background: linear-gradient(180deg, #f7fbff, #fff);
  border-color: #d8e7fb;
}
.type {
  flex-shrink: 0;
  height: 22px;
  padding: 0 8px;
  border-radius: 6px;
  font-size: 11px;
  line-height: 22px;
  font-weight: 600;
  color: var(--brand);
  background: var(--brand-softer);
}
.type.t-vip {
  color: #8a6414;
  background: #fbf3d8;
}
.type.t-points {
  color: #1f7a5a;
  background: #e6f6ef;
}
.type.t-feedback {
  color: #7a4bb5;
  background: #f2eafc;
}
.body {
  flex: 1;
  min-width: 0;
}
.title-row {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
}
.title-row strong {
  font-size: 14.5px;
}
.time {
  flex-shrink: 0;
  font-size: 11.5px;
  color: var(--ink-3);
}
.body p {
  margin: 6px 0 0;
  font-size: 13px;
  line-height: 1.65;
  color: var(--ink-2);
  white-space: pre-wrap;
  word-break: break-word;
}
.foot {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-top: 8px;
}
.link-hint {
  font-size: 12px;
  color: var(--brand);
}
.del {
  margin-left: auto;
  border: 0;
  background: transparent;
  color: var(--ink-3);
  font-size: 12px;
  cursor: pointer;
}
.del:hover {
  color: #d64545;
}
.empty {
  padding: 56px 20px;
  text-align: center;
  border: 1px dashed var(--line);
  border-radius: 14px;
  background: #fff;
}
.empty p {
  margin: 0 0 6px;
  font-size: 15px;
  font-weight: 600;
}
.empty span {
  font-size: 12.5px;
  color: var(--ink-3);
}
.more {
  display: flex;
  justify-content: center;
  margin-top: 18px;
}
@media (max-width: 640px) {
  .head {
    flex-direction: column;
    align-items: flex-start;
  }
  .title-row {
    flex-direction: column;
    gap: 4px;
  }
}
</style>
