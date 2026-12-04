<template>
  <div class="notify-admin">
    <section class="card form-card">
      <div class="head">
        <div>
          <h2>发送站内信</h2>
          <p>消息会出现在用户顶栏铃铛与「消息中心」，当前只发站内信，不额外发邮件。</p>
        </div>
      </div>

      <div class="grid">
        <label class="field">
          <span>发送对象</span>
          <el-radio-group v-model="form.target">
            <el-radio-button label="all">全体用户</el-radio-button>
            <el-radio-button label="role">按角色</el-radio-button>
            <el-radio-button label="user">指定用户</el-radio-button>
          </el-radio-group>
        </label>

        <label v-if="form.target === 'role'" class="field">
          <span>角色</span>
          <el-select v-model="form.role" class="full">
            <el-option label="普通会员" value="USER" />
            <el-option label="VIP 会员" value="VIP" />
          </el-select>
        </label>

        <label v-if="form.target === 'user'" class="field">
          <span>选择用户 <em>可搜索昵称 / 邮箱</em></span>
          <el-select
            v-model="form.userIds"
            multiple
            filterable
            remote
            reserve-keyword
            :remote-method="searchUsers"
            :loading="searching"
            class="full"
            placeholder="输入昵称或邮箱搜索，最多 100 人"
          >
            <el-option v-for="u in userOptions" :key="u.id" :label="`${u.nickname || '未设置昵称'}（${u.email}）`" :value="u.id" />
          </el-select>
        </label>

        <label class="field">
          <span>标题 <em>2–60 字</em></span>
          <el-input v-model="form.title" maxlength="60" show-word-limit placeholder="例如：本站新增 200 份 2026 届秋招模板" />
        </label>

        <label class="field full-row">
          <span>正文 <em>2–1000 字</em></span>
          <el-input v-model="form.body" type="textarea" :rows="5" maxlength="1000" show-word-limit placeholder="支持换行，用户看到的就是这段文字" />
        </label>

        <label class="field full-row">
          <span>跳转链接 <em>选填，站内路径</em></span>
          <el-input v-model="form.link" maxlength="200" placeholder="例如 / 或 /material/PPT00915 或 /me" />
        </label>
      </div>

      <div class="preview">
        <span class="preview-label">用户端预览</span>
        <div class="preview-card">
          <strong>{{ form.title || '消息标题' }}</strong>
          <p>{{ form.body || '消息正文会显示在这里。' }}</p>
          <span v-if="form.link" class="preview-link">查看详情 →</span>
        </div>
        <span class="preview-count">预计发送给 {{ estimateCount }}</span>
      </div>

      <div class="actions">
        <button class="pill ghost sm" @click="reset">清空</button>
        <button class="pill primary sm" :disabled="sending" @click="send">{{ sending ? '发送中…' : '确认发送' }}</button>
      </div>
    </section>

    <section class="card table-card">
      <div class="table-head">
        <h2>发送记录</h2>
        <span class="muted">共 {{ total }} 次</span>
      </div>
      <el-table :data="rows" v-loading="loading" style="width: 100%" row-key="id">
        <el-table-column label="标题" min-width="220">
          <template #default="{ row }">
            <div class="title-cell">
              <strong>{{ row.title }}</strong>
              <span>{{ row.body }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="对象" width="150">
          <template #default="{ row }">{{ targetLabel(row) }}</template>
        </el-table-column>
        <el-table-column label="人数" width="80">
          <template #default="{ row }"><span class="num">{{ row.recipientCount }}</span></template>
        </el-table-column>
        <el-table-column label="链接" width="150">
          <template #default="{ row }"><span class="num muted">{{ row.link || '—' }}</span></template>
        </el-table-column>
        <el-table-column label="发送时间" width="160">
          <template #default="{ row }"><span class="num muted">{{ formatDate(row.createdAt) }}</span></template>
        </el-table-column>
      </el-table>
      <div class="pager">
        <span class="muted">第 {{ query.page }} / {{ totalPages }} 页</span>
        <el-pagination
          background
          layout="prev, pager, next"
          :total="total"
          :page-size="query.pageSize"
          :current-page="query.page"
          @current-change="onPage"
        />
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { api, formatDate } from '@/api';
import { errorMessage } from '@/api/http';

const form = reactive({
  target: 'all' as 'all' | 'role' | 'user',
  role: 'USER',
  userIds: [] as number[],
  title: '',
  body: '',
  link: '',
});
const sending = ref(false);

const userOptions = ref<any[]>([]);
const searching = ref(false);

const rows = ref<any[]>([]);
const total = ref(0);
const totalPages = ref(1);
const loading = ref(false);
const query = reactive({ page: 1, pageSize: 20 });

const estimateCount = computed(() => {
  if (form.target === 'all') return '全部正常账号';
  if (form.target === 'role') return form.role === 'VIP' ? '全部 VIP 会员' : '全部普通会员';
  return `${form.userIds.length} 位用户`;
});

async function searchUsers(kw: string) {
  searching.value = true;
  try {
    const data = await api.adminUsers({ keyword: kw || '', page: 1, pageSize: 20, status: 'active' });
    userOptions.value = data.items;
  } catch {
    userOptions.value = [];
  } finally {
    searching.value = false;
  }
}

function reset() {
  form.target = 'all';
  form.role = 'USER';
  form.userIds = [];
  form.title = '';
  form.body = '';
  form.link = '';
}

function targetLabel(row: any) {
  if (row.target === 'all') return '全体用户';
  if (row.target === 'role') return row.targetValue === 'VIP' ? 'VIP 会员' : '普通会员';
  return '指定用户';
}

async function send() {
  if (form.title.trim().length < 2) return ElMessage.warning('请填写标题（至少 2 个字）');
  if (form.body.trim().length < 2) return ElMessage.warning('请填写正文');
  if (form.target === 'user' && !form.userIds.length) return ElMessage.warning('请选择接收用户');
  if (form.link && !form.link.startsWith('/')) return ElMessage.warning('跳转链接必须以 / 开头');

  try {
    await ElMessageBox.confirm(
      `确认发送给：${estimateCount.value}？发送后用户会立即在消息中心看到。`,
      '发送站内信',
      { confirmButtonText: '发送', cancelButtonText: '取消', type: 'warning' },
    );
  } catch {
    return;
  }

  sending.value = true;
  try {
    const r = await api.adminSendNotification({
      target: form.target,
      role: form.target === 'role' ? form.role : undefined,
      userIds: form.target === 'user' ? form.userIds : undefined,
      title: form.title.trim(),
      body: form.body.trim(),
      link: form.link.trim() || undefined,
    });
    ElMessage.success(`已发送给 ${r.recipientCount} 位用户`);
    reset();
    query.page = 1;
    load();
  } catch (e) {
    ElMessage.error(errorMessage(e, '发送失败'));
  } finally {
    sending.value = false;
  }
}

async function load() {
  loading.value = true;
  try {
    const data = await api.adminNotifications({ ...query });
    rows.value = data.items;
    total.value = data.total;
    totalPages.value = data.totalPages;
  } catch (e) {
    ElMessage.error(errorMessage(e, '发送记录加载失败'));
  } finally {
    loading.value = false;
  }
}

function onPage(p: number) {
  query.page = p;
  load();
}

onMounted(async () => {
  load();
  await searchUsers('');
});
</script>

<style scoped>
.notify-admin {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.form-card {
  padding: 20px 22px;
}
.head h2 {
  margin: 0 0 5px;
  font-size: 16px;
}
.head p {
  margin: 0 0 18px;
  font-size: 12.5px;
  color: var(--ink-3);
}
.grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px 18px;
}
.field {
  display: flex;
  flex-direction: column;
  gap: 7px;
}
.field > span {
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ink-2);
}
.field em {
  font-style: normal;
  font-weight: 400;
  font-size: 11px;
  color: var(--ink-3);
  margin-left: 5px;
}
.full-row {
  grid-column: 1 / -1;
}
.full {
  width: 100%;
}
.preview {
  margin-top: 18px;
  padding: 14px 16px;
  border-radius: 11px;
  background: #f7f9fc;
  border: 1px dashed #d8e1ee;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.preview-label {
  font-size: 11px;
  color: var(--ink-3);
  letter-spacing: 0.04em;
}
.preview-card {
  background: #fff;
  border-radius: 10px;
  border: 1px solid var(--line);
  padding: 12px 14px;
  max-width: 520px;
}
.preview-card strong {
  font-size: 13.5px;
}
.preview-card p {
  margin: 5px 0 0;
  font-size: 12.5px;
  line-height: 1.65;
  color: var(--ink-2);
  white-space: pre-wrap;
}
.preview-link {
  display: inline-block;
  margin-top: 7px;
  font-size: 11.5px;
  color: var(--brand);
}
.preview-count {
  font-size: 11.5px;
  color: var(--ink-3);
}
.actions {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 16px;
}
.table-card {
  padding: 16px 4px 12px;
  overflow: hidden;
}
.table-head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  padding: 0 18px 10px;
}
.table-head h2 {
  margin: 0;
  font-size: 15px;
}
.title-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.title-cell strong {
  font-size: 13px;
}
.title-cell span {
  font-size: 11.5px;
  color: var(--ink-3);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.pager {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px 4px;
}
@media (max-width: 760px) {
  .grid {
    grid-template-columns: 1fr;
  }
}
</style>
