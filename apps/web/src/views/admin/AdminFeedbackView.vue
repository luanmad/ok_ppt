<template>
  <div class="fb-admin">
    <section class="stats">
      <div class="stat card">
        <span>待处理</span>
        <strong class="num">{{ summary.pending }}</strong>
        <em>需要尽快响应</em>
      </div>
      <div class="stat card">
        <span>处理中</span>
        <strong class="num">{{ summary.processing }}</strong>
        <em>已查看未结案</em>
      </div>
      <div class="stat card">
        <span>今日新增</span>
        <strong class="num">{{ summary.today }}</strong>
        <em>按北京时间自然日</em>
      </div>
    </section>

    <section class="toolbar card">
      <div class="filters">
        <el-input v-model="query.keyword" placeholder="搜索内容 / 联系方式 / 用户" clearable class="kw" @keyup.enter="reload" />
        <el-select v-model="query.status" placeholder="处理状态" clearable class="sel" @change="reload">
          <el-option v-for="(label, key) in STATUS_LABEL" :key="key" :label="label" :value="key" />
        </el-select>
        <el-select v-model="query.type" placeholder="反馈类型" clearable class="sel" @change="reload">
          <el-option v-for="(label, key) in TYPE_LABEL" :key="key" :label="label" :value="key" />
        </el-select>
        <button class="pill ghost sm" @click="reload">查询</button>
      </div>
      <span class="muted">共 {{ total }} 条</span>
    </section>

    <section class="card table-card">
      <el-table :data="rows" v-loading="loading" style="width: 100%" row-key="id">
        <el-table-column label="ID" width="64">
          <template #default="{ row }"><span class="num muted">#{{ row.id }}</span></template>
        </el-table-column>
        <el-table-column label="用户" min-width="170">
          <template #default="{ row }">
            <div class="u-cell">
              <strong>{{ row.user?.nickname || '未设置昵称' }}</strong>
              <span>{{ row.user?.email }}</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="类型" width="128">
          <template #default="{ row }"><span class="type-tag">{{ row.typeLabel }}</span></template>
        </el-table-column>
        <el-table-column label="反馈内容" min-width="300">
          <template #default="{ row }">
            <div class="content-cell">
              {{ row.content }}
              <span v-if="row.imageUrl" class="shot-tag">含截图</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <span class="status" :class="row.status">{{ STATUS_LABEL[row.status] || row.status }}</span>
          </template>
        </el-table-column>
        <el-table-column label="提交时间" width="150">
          <template #default="{ row }"><span class="num muted">{{ formatDate(row.createdAt) }}</span></template>
        </el-table-column>
        <el-table-column label="操作" width="110" fixed="right">
          <template #default="{ row }">
            <button class="op" @click="open(row)">{{ row.status === 'pending' ? '处理' : '查看 / 回复' }}</button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pager">
        <span class="total muted">共 <b class="num">{{ total }}</b> 条反馈</span>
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

    <el-drawer v-model="drawer" title="处理反馈" size="520px" class="fb-drawer">
      <div v-if="editing.id" class="drawer-body">
        <div class="meta">
          <div><span>用户</span><strong>{{ editing.user?.nickname || '未设置昵称' }}</strong></div>
          <div><span>邮箱</span><strong>{{ editing.user?.email }}</strong></div>
          <div><span>联系方式</span><strong>{{ editing.contact || '未填写' }}</strong></div>
          <div><span>提交时间</span><strong class="num">{{ formatDate(editing.createdAt) }}</strong></div>
        </div>

        <div class="block">
          <label>反馈内容</label>
          <p class="content">{{ editing.content }}</p>
          <a v-if="editing.imageUrl" :href="editing.imageUrl" target="_blank" rel="noopener" class="shot">
            <img :src="editing.imageUrl" alt="反馈截图" />
          </a>
        </div>

        <div class="block">
          <label>处理状态</label>
          <el-select v-model="editing.status" class="full">
            <el-option v-for="(label, key) in STATUS_LABEL" :key="key" :label="label" :value="key" />
          </el-select>
        </div>

        <div class="block">
          <label>内部备注 <em>仅后台可见</em></label>
          <el-input v-model="editing.adminNote" type="textarea" :rows="2" maxlength="500" placeholder="例如：已核实，第 3 页姓名需重新脱敏" />
        </div>

        <div class="block">
          <label>回复用户 <em>会以站内信发送</em></label>
          <el-input
            v-model="editing.reply"
            type="textarea"
            :rows="4"
            maxlength="1000"
            show-word-limit
            placeholder="填写后用户会在站内消息收到这条回复；只改状态可不填"
          />
        </div>

        <div class="drawer-foot">
          <button class="pill ghost sm" @click="drawer = false">取消</button>
          <button class="pill primary sm" :disabled="saving" @click="save">{{ saving ? '保存中…' : '保存处理结果' }}</button>
        </div>
      </div>
    </el-drawer>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { api, formatDate } from '@/api';
import { errorMessage } from '@/api/http';

const STATUS_LABEL: Record<string, string> = {
  pending: '待处理',
  processing: '处理中',
  done: '已处理',
  rejected: '已驳回',
};
const TYPE_LABEL: Record<string, string> = {
  bug: '资料/页面报错',
  request: '求资料',
  copyright: '版权投诉',
  other: '其他',
};

const query = reactive({ keyword: '', status: '', type: '', page: 1, pageSize: 20 });
const rows = ref<any[]>([]);
const total = ref(0);
const loading = ref(false);
const summary = reactive({ pending: 0, processing: 0, today: 0 });

const drawer = ref(false);
const editing = ref<any>({});
const saving = ref(false);

async function load() {
  loading.value = true;
  try {
    const data = await api.adminFeedback({ ...query });
    rows.value = data.items;
    total.value = data.total;
    summary.pending = data.pending;
  } catch (e) {
    ElMessage.error(errorMessage(e, '反馈加载失败'));
  } finally {
    loading.value = false;
  }
}

async function loadSummary() {
  try {
    Object.assign(summary, await api.adminFeedbackSummary());
  } catch {
    /* 统计失败不阻断列表 */
  }
}

function reload() {
  query.page = 1;
  load();
  loadSummary();
}

function onPage(p: number) {
  query.page = p;
  load();
}

function open(row: any) {
  editing.value = {
    ...row,
    status: row.status,
    adminNote: row.adminNote || '',
    reply: row.reply || '',
  };
  drawer.value = true;
  if (row.status === 'pending') {
    editing.value.status = 'processing';
  }
}

async function save() {
  if (saving.value) return;
  saving.value = true;
  try {
    await api.adminHandleFeedback(editing.value.id, {
      status: editing.value.status,
      adminNote: editing.value.adminNote || '',
      reply: editing.value.reply || '',
    });
    ElMessage.success(editing.value.reply ? '已保存并通知用户' : '处理状态已更新');
    drawer.value = false;
    await Promise.all([load(), loadSummary()]);
    window.dispatchEvent(new Event('admin:feedback:changed'));
  } catch (e) {
    ElMessage.error(errorMessage(e, '保存失败'));
  } finally {
    saving.value = false;
  }
}

onMounted(() => {
  load();
  loadSummary();
});
</script>

<style scoped>
.fb-admin {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 14px;
}
.stat {
  padding: 16px 18px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.stat span {
  font-size: 12px;
  color: var(--ink-3);
}
.stat strong {
  font-size: 26px;
  letter-spacing: -0.02em;
}
.stat em {
  font-style: normal;
  font-size: 11px;
  color: var(--ink-3);
}
.toolbar {
  padding: 14px 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
}
.filters {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.kw {
  width: 240px;
}
.sel {
  width: 140px;
}
.table-card {
  padding: 6px 4px 12px;
  overflow: hidden;
}
.u-cell {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.u-cell strong {
  font-size: 13px;
}
.u-cell span {
  font-size: 11.5px;
  color: var(--ink-3);
}
.type-tag {
  display: inline-block;
  white-space: nowrap;
  font-size: 11.5px;
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--brand-softer);
  color: var(--brand);
}
.content-cell {
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--ink-2);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
}
.shot-tag {
  margin-left: 6px;
  font-size: 10.5px;
  color: #7a4bb5;
}
.status {
  font-size: 11px;
  padding: 2px 9px;
  border-radius: 999px;
  background: #f1f3f6;
  color: var(--ink-2);
}
.status.pending {
  background: #fff4e0;
  color: #a46712;
}
.status.processing {
  background: #e8f2ff;
  color: #2563a8;
}
.status.done {
  background: #e6f6ef;
  color: #1f7a5a;
}
.status.rejected {
  background: #f1f3f6;
  color: #7a828e;
}
.pager {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px 4px;
}
.op {
  border: 0;
  background: transparent;
  color: var(--brand);
  font-size: 12.5px;
  cursor: pointer;
  padding: 0;
}
.op:hover {
  text-decoration: underline;
}
.drawer-body {
  display: flex;
  flex-direction: column;
  gap: 18px;
}
.meta {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px 16px;
  padding: 12px 14px;
  border-radius: 10px;
  background: #f7f9fc;
}
.meta div {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.meta span {
  font-size: 11px;
  color: var(--ink-3);
}
.meta strong {
  font-size: 12.5px;
  word-break: break-all;
}
.block label {
  display: block;
  margin-bottom: 7px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ink-2);
}
.block em {
  font-style: normal;
  font-weight: 400;
  font-size: 11px;
  color: var(--ink-3);
  margin-left: 5px;
}
.content {
  margin: 0;
  padding: 12px 14px;
  border-radius: 10px;
  background: #fbfcfe;
  border: 1px solid var(--line);
  font-size: 13px;
  line-height: 1.7;
  white-space: pre-wrap;
  word-break: break-word;
}
.shot {
  display: inline-block;
  margin-top: 10px;
}
.shot img {
  max-width: 100%;
  max-height: 280px;
  border-radius: 9px;
  border: 1px solid var(--line);
}
.full {
  width: 100%;
}
.drawer-foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding-top: 4px;
}
@media (max-width: 720px) {
  .stats {
    grid-template-columns: 1fr;
  }
  .kw {
    width: 100%;
  }
}
</style>
