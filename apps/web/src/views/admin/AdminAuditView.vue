<template>
  <div class="audit">
    <section class="toolbar card">
      <div class="left-t">
        <h2>操作留痕</h2>
        <p>记录后台对用户、资料、分类与站点设置的每一次变更</p>
      </div>
      <div class="filters">
        <el-input v-model="query.keyword" placeholder="搜索动作或对象，如 user / settings" clearable class="kw" @keyup.enter="reload" />
        <button class="pill ghost sm" @click="reload">查询</button>
      </div>
    </section>

    <section class="card table-card">
      <el-table :data="rows" v-loading="loading" style="width: 100%" row-key="id">
        <el-table-column label="时间" width="160">
          <template #default="{ row }"><span class="num muted">{{ formatDateTime(row.createdAt) }}</span></template>
        </el-table-column>
        <el-table-column label="动作" width="170">
          <template #default="{ row }"><span class="act">{{ row.action }}</span></template>
        </el-table-column>
        <el-table-column label="对象" width="180">
          <template #default="{ row }"><span class="num">{{ row.target || '—' }}</span></template>
        </el-table-column>
        <el-table-column label="管理员" width="100">
          <template #default="{ row }"><span class="num muted">#{{ row.adminId }}</span></template>
        </el-table-column>
        <el-table-column label="IP" width="130">
          <template #default="{ row }"><span class="num muted">{{ row.ip || '—' }}</span></template>
        </el-table-column>
        <el-table-column label="详情" min-width="260">
          <template #default="{ row }">
            <span class="detail">{{ brief(row.detail) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="" width="80">
          <template #default="{ row }">
            <button class="op" @click="showDetail(row)">查看</button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pager">
        <span class="total muted">共 <b class="num">{{ total }}</b> 条记录</span>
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

    <el-dialog v-model="detailVisible" title="日志详情" width="560px">
      <pre class="json">{{ detailText }}</pre>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { api } from '@/api';
import { errorMessage } from '@/api/http';

const rows = ref<any[]>([]);
const total = ref(0);
const loading = ref(false);
const query = reactive({ page: 1, pageSize: 30, keyword: '' });
const detailVisible = ref(false);
const detailText = ref('');

function formatDateTime(v: string) {
  const d = new Date(v);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function brief(detail: any) {
  if (!detail) return '—';
  const s = typeof detail === 'string' ? detail : JSON.stringify(detail);
  return s.length > 90 ? `${s.slice(0, 90)}…` : s;
}

async function load() {
  loading.value = true;
  try {
    const data = await api.adminAuditLogs({
      page: query.page,
      pageSize: query.pageSize,
      keyword: query.keyword || undefined,
    });
    rows.value = data.items;
    total.value = data.total;
  } catch (e: any) {
    ElMessage.error(errorMessage(e, '日志加载失败'));
  } finally {
    loading.value = false;
  }
}

function reload() {
  query.page = 1;
  load();
}
function onPage(p: number) {
  query.page = p;
  load();
}
function showDetail(row: any) {
  detailText.value = JSON.stringify(row, null, 2);
  detailVisible.value = true;
}

onMounted(load);
</script>

<style scoped>
.toolbar {
  padding: 18px 22px;
  border-radius: 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.left-t h2 {
  margin: 0;
  font-size: 15px;
}
.left-t p {
  margin: 6px 0 0;
  font-size: 11.5px;
  color: var(--ink-3);
}
.filters {
  display: flex;
  gap: 10px;
  align-items: center;
}
.kw {
  width: 260px;
}
.sm {
  height: 38px;
  padding: 0 16px;
  font-size: 13px;
}
.table-card {
  margin-top: 16px;
  border-radius: 16px;
  padding: 8px 6px 14px;
  overflow: hidden;
}
.act {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--brand);
  background: var(--brand-softer);
  border-radius: 6px;
  padding: 2px 7px;
  white-space: nowrap;
}
.detail {
  font-size: 11px;
  color: var(--ink-3);
  font-family: 'JetBrains Mono', 'Cascadia Mono', Consolas, monospace;
}
.op {
  border: 0;
  background: transparent;
  color: var(--brand);
  font-size: 12px;
  cursor: pointer;
}
.pager {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px 2px;
}
.total {
  font-size: 12px;
}
.json {
  margin: 0;
  max-height: 420px;
  overflow: auto;
  background: #f7f9fc;
  border: 1px solid var(--line);
  border-radius: 10px;
  padding: 14px;
  font-size: 11.5px;
  line-height: 1.7;
  font-family: 'JetBrains Mono', 'Cascadia Mono', Consolas, monospace;
  white-space: pre-wrap;
  word-break: break-all;
}
</style>
