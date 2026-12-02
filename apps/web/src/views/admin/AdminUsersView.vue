<template>
  <div class="users">
    <section class="toolbar card">
      <div class="filters">
        <el-input v-model="query.keyword" placeholder="搜索邮箱 / 手机号 / 昵称" clearable class="kw" @keyup.enter="reload" />
        <el-select v-model="query.status" placeholder="账号状态" clearable class="sel" @change="reload">
          <el-option label="正常" value="active" />
          <el-option label="已禁用" value="disabled" />
        </el-select>
        <el-select v-model="query.role" placeholder="角色" clearable class="sel" @change="reload">
          <el-option label="普通会员" value="USER" />
          <el-option label="VIP 会员" value="VIP" />
          <el-option label="超级管理员" value="SUPER_ADMIN" />
        </el-select>
        <button class="pill ghost sm" @click="reload">查询</button>
      </div>
      <button class="pill primary sm" @click="openCreate">+ 新建用户</button>
    </section>

    <section v-if="riskAlerts.length" class="card risk-panel">
      <div class="risk-head">
        <div>
          <h2>风险提醒</h2>
          <p>连续多月下载满额，仅提示超管核实；不会自动封号</p>
        </div>
        <button class="pill ghost sm" @click="loadRiskAlerts">刷新</button>
      </div>
      <div class="risk-list">
        <div v-for="a in riskAlerts" :key="a.id" class="risk-row">
          <div class="risk-main">
            <div class="risk-title">
              <strong>{{ a.user?.nickname || a.user?.email }}</strong>
              <span class="risk-badge">连续满额</span>
            </div>
            <span class="risk-email">{{ a.user?.email }}</span>
            <div v-if="a.detail?.months?.length" class="risk-months">
              <span v-for="m in a.detail.months" :key="m.month" class="risk-month">
                {{ m.month }} {{ m.count }}/{{ m.limit }}
              </span>
            </div>
            <span class="risk-time">{{ formatDate(a.detectedAt) }} 检测</span>
          </div>
          <div class="risk-actions">
            <button class="pill primary sm" :disabled="handlingRisk" @click="handleRisk(a, 'confirmed', true)">
              冻结下载
            </button>
            <button class="pill ghost sm" :disabled="handlingRisk" @click="handleRisk(a, 'dismissed', false)">
              忽略
            </button>
            <button class="pill soft sm" @click="openUser(a.user.id)">查看用户</button>
          </div>
        </div>
      </div>
    </section>

    <section class="card table-card">
      <el-table :data="rows" v-loading="loading" style="width: 100%" row-key="id">
        <el-table-column label="用户" min-width="220">
          <template #default="{ row }">
            <div class="u-cell">
              <span class="u-avatar">{{ (row.nickname || row.email)[0].toUpperCase() }}</span>
              <div>
                <strong>{{ row.nickname }}</strong>
                <span>{{ row.email }}</span>
              </div>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="手机号" width="130">
          <template #default="{ row }"><span class="num">{{ row.phone || '—' }}</span></template>
        </el-table-column>
        <el-table-column label="角色" min-width="180">
          <template #default="{ row }">
            <span v-for="r in row.roles" :key="r" class="role-tag" :class="r.toLowerCase()">{{ roleLabel(r) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="积分 / 邀请" width="110">
          <template #default="{ row }"><span class="num muted">{{ row.points ?? 0 }} / {{ row.inviteCount ?? 0 }}</span></template>
        </el-table-column>
        <el-table-column label="账号状态" width="150">
          <template #default="{ row }">
            <div class="status-cell">
              <span class="status" :class="row.status"><i></i>{{ row.status === 'active' ? '正常' : '已禁用' }}</span>
              <span v-if="row.downloadDisabled" class="freeze-tag">下载冻结</span>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="风险" width="100">
          <template #default="{ row }">
            <span v-if="row.riskAlert" class="risk-badge">连续满额</span>
            <span v-else class="muted">—</span>
          </template>
        </el-table-column>
        <el-table-column label="VIP 到期" width="120">
          <template #default="{ row }">
            <span v-if="row.vipExpireAt" class="num">{{ formatDate(row.vipExpireAt) }}</span>
            <span v-else class="muted">未开通</span>
          </template>
        </el-table-column>
        <el-table-column label="下载 / 收藏" width="110">
          <template #default="{ row }"><span class="num muted">{{ row.downloads }} / {{ row.favorites }}</span></template>
        </el-table-column>
        <el-table-column label="最后登录" width="120">
          <template #default="{ row }"><span class="num muted">{{ row.lastLoginAt ? formatDate(row.lastLoginAt) : '—' }}</span></template>
        </el-table-column>
        <el-table-column label="操作" width="210" fixed="right">
          <template #default="{ row }">
            <button class="op" @click="openEdit(row)">编辑</button>
            <button class="op" @click="openPoints(row)">积分</button>
            <button class="op" @click="openPassword(row)">改密</button>
            <button class="op" :class="{ danger: row.status === 'active' }" @click="toggleStatus(row)">
              {{ row.status === 'active' ? '禁用' : '启用' }}
            </button>
          </template>
        </el-table-column>
      </el-table>

      <div class="pager">
        <span class="total muted">共 <b class="num">{{ total }}</b> 个账号</span>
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

    <el-dialog v-model="editVisible" :title="editing.id ? '编辑用户' : '新建用户'" width="520px" class="dlg">
      <el-form label-position="top" class="dlg-form">
        <el-form-item label="邮箱">
          <el-input v-model="editing.email" :disabled="!!editing.id" placeholder="登录邮箱" />
        </el-form-item>
        <el-form-item v-if="!editing.id" label="初始密码">
          <el-input v-model="editing.password" type="password" show-password placeholder="至少 8 位，含三类字符" />
        </el-form-item>
        <div class="two">
          <el-form-item label="昵称">
            <el-input v-model="editing.nickname" maxlength="20" placeholder="展示名称，不能与现有用户重复" />
          </el-form-item>
          <el-form-item label="手机号">
            <el-input v-model="editing.phone" placeholder="11 位手机号" />
          </el-form-item>
        </div>
        <el-form-item label="角色">
          <el-checkbox-group v-model="editing.roles">
            <el-checkbox label="USER">普通会员</el-checkbox>
            <el-checkbox label="VIP">VIP 会员</el-checkbox>
            <el-checkbox label="SUPER_ADMIN">超级管理员</el-checkbox>
          </el-checkbox-group>
        </el-form-item>
        <el-form-item label="VIP 到期时间（留空表示不发放 / 取消 VIP）">
          <el-date-picker
            v-model="editing.vipExpireAt"
            type="datetime"
            placeholder="选择到期时间"
            value-format="YYYY-MM-DD HH:mm:ss"
            style="width: 100%"
          />
        </el-form-item>
        <el-form-item label="账号状态">
          <el-radio-group v-model="editing.status">
            <el-radio label="active">正常</el-radio>
            <el-radio label="disabled">禁用</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="下载权限">
          <div class="freeze-switch">
            <el-switch v-model="editing.downloadDisabled" />
            <span>{{ editing.downloadDisabled ? '已冻结下载，用户仍可登录和预览' : '正常下载' }}</span>
          </div>
        </el-form-item>
        <el-form-item label="备注（写入审计日志）">
          <el-input v-model="editing.note" type="textarea" :rows="2" placeholder="例如：赛事备赛用户，开通 30 天" />
        </el-form-item>
      </el-form>
      <template #footer>
        <button class="pill ghost sm" @click="editVisible = false">取消</button>
        <button class="pill primary sm" :disabled="saving" @click="saveUser">{{ saving ? '保存中…' : '保存' }}</button>
      </template>
    </el-dialog>

    <el-dialog v-model="pwdVisible" title="重置密码" width="420px">
      <p class="dlg-tip">将为 <b>{{ pwdTarget?.email }}</b> 设置新密码，用户下次登录即生效。</p>
      <el-input v-model="pwdValue" type="password" show-password placeholder="新密码，至少 8 位且含三类字符" />
      <template #footer>
        <button class="pill ghost sm" @click="pwdVisible = false">取消</button>
        <button class="pill primary sm" @click="savePassword">确认重置</button>
      </template>
    </el-dialog>

    <el-dialog v-model="pointsVisible" title="调整积分" width="430px">
      <p class="dlg-tip">
        用户 <b>{{ pointsTarget?.email }}</b> 当前积分 <b class="num">{{ pointsTarget?.points ?? 0 }}</b>。
      </p>
      <div class="two">
        <el-input-number v-model="pointsDelta" :min="-1000000" :max="1000000" :step="1" :precision="1" style="width: 100%" />
        <el-input v-model="pointsNote" maxlength="200" placeholder="调整原因（写入审计日志）" />
      </div>
      <p class="dlg-tip" style="margin-top: 10px">正数为增加，负数为扣减，支持 1 位小数；扣减后余额不能为负数。</p>
      <template #footer>
        <button class="pill ghost sm" @click="pointsVisible = false">取消</button>
        <button class="pill primary sm" :disabled="adjusting" @click="savePoints">{{ adjusting ? '调整中…' : '确认调整' }}</button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { api, formatDate } from '@/api';
import { errorMessage } from '@/api/http';

const rows = ref<any[]>([]);
const total = ref(0);
const loading = ref(false);
const saving = ref(false);
const riskAlerts = ref<any[]>([]);
const handlingRisk = ref(false);

const query = reactive({ page: 1, pageSize: 20, keyword: '', status: '', role: '' });

const editVisible = ref(false);
const editing = reactive<any>({
  id: 0,
  email: '',
  phone: '',
  nickname: '',
  password: '',
  roles: ['USER'],
  status: 'active',
  downloadDisabled: false,
  vipExpireAt: null,
  note: '',
});

const pwdVisible = ref(false);
const pwdTarget = ref<any>(null);
const pwdValue = ref('');

const pointsVisible = ref(false);
const pointsTarget = ref<any>(null);
const pointsDelta = ref(30);
const pointsNote = ref('');
const adjusting = ref(false);

const roleMap: Record<string, string> = { USER: '普通会员', VIP: 'VIP', SUPER_ADMIN: '超管' };
function roleLabel(r: string) {
  return roleMap[r] || r;
}

async function load() {
  loading.value = true;
  try {
    const data = await api.adminUsers({
      page: query.page,
      pageSize: query.pageSize,
      keyword: query.keyword || undefined,
      status: query.status || undefined,
      role: query.role || undefined,
    });
    rows.value = data.items;
    total.value = data.total;
  } catch (e: any) {
    ElMessage.error(errorMessage(e, '用户列表加载失败'));
  } finally {
    loading.value = false;
  }
}

function reload() {
  query.page = 1;
  load();
}

async function loadRiskAlerts() {
  try {
    const data = await api.adminRiskAlerts({ status: 'pending', page: 1, pageSize: 20 });
    riskAlerts.value = data.items || [];
  } catch {
    /* 风险提醒加载失败不阻塞用户列表 */
  }
}

async function handleRisk(alert: any, status: 'confirmed' | 'dismissed', downloadDisabled: boolean) {
  handlingRisk.value = true;
  try {
    await api.adminHandleRiskAlert(alert.id, {
      status,
      ...(status === 'confirmed' ? { downloadDisabled } : {}),
      note: status === 'confirmed' ? '连续满额风险核实，冻结下载' : '管理员忽略风险提醒',
    });
    ElMessage.success(status === 'confirmed' ? '已核实并冻结下载' : '已忽略');
    await Promise.all([loadRiskAlerts(), load()]);
  } catch (e: any) {
    ElMessage.error(errorMessage(e, '风险处理失败'));
  } finally {
    handlingRisk.value = false;
  }
}

function onPage(p: number) {
  query.page = p;
  load();
}

function openCreate() {
  Object.assign(editing, {
    id: 0,
    email: '',
    phone: '',
    nickname: '',
    password: '',
    roles: ['USER'],
    status: 'active',
    downloadDisabled: false,
    vipExpireAt: null,
    note: '',
  });
  editVisible.value = true;
}

function openEdit(row: any) {
  Object.assign(editing, {
    id: row.id,
    email: row.email,
    phone: row.phone || '',
    nickname: row.nickname || '',
    password: '',
    roles: row.roles?.length ? [...row.roles] : ['USER'],
    status: row.status,
    downloadDisabled: !!row.downloadDisabled,
    vipExpireAt: row.vipExpireAt ? formatDateTime(row.vipExpireAt) : null,
    note: '',
  });
  editVisible.value = true;
}

async function openUser(id: number) {
  try {
    const data = await api.adminUser(id);
    openEdit(data);
  } catch (e: any) {
    ElMessage.error(errorMessage(e, '用户详情加载失败'));
  }
}

function formatDateTime(v: string) {
  const d = new Date(v);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

async function saveUser() {
  saving.value = true;
  try {
    if (editing.id) {
      await api.adminUpdateUser(editing.id, {
        nickname: editing.nickname,
        status: editing.status,
        downloadDisabled: editing.downloadDisabled,
        roles: editing.roles,
        vipExpireAt: editing.vipExpireAt || null,
        note: editing.note || undefined,
      });
      ElMessage.success('用户信息已更新');
    } else {
      await api.adminCreateUser({
        email: editing.email,
        phone: editing.phone || undefined,
        nickname: editing.nickname || undefined,
        password: editing.password,
        roles: editing.roles,
        vipExpireAt: editing.vipExpireAt || undefined,
        note: editing.note || undefined,
      });
      ElMessage.success('用户已创建');
    }
    editVisible.value = false;
    load();
  } catch (e: any) {
    ElMessage.error(errorMessage(e, '保存失败'));
  } finally {
    saving.value = false;
  }
}

async function toggleStatus(row: any) {
  const next = row.status === 'active' ? 'disabled' : 'active';
  try {
    await ElMessageBox.confirm(
      next === 'disabled' ? `禁用后该用户将无法登录，确认禁用 ${row.email}？` : `确认恢复 ${row.email} 的登录权限？`,
      '账号状态',
      { confirmButtonText: '确认', cancelButtonText: '取消', type: 'warning' },
    );
  } catch {
    return;
  }
  try {
    await api.adminUpdateUser(row.id, { status: next, roles: row.roles });
    ElMessage.success(next === 'disabled' ? '已禁用' : '已启用');
    load();
  } catch (e: any) {
    ElMessage.error(errorMessage(e));
  }
}

function openPassword(row: any) {
  pwdTarget.value = row;
  pwdValue.value = '';
  pwdVisible.value = true;
}

function openPoints(row: any) {
  pointsTarget.value = row;
  pointsDelta.value = 30;
  pointsNote.value = '';
  pointsVisible.value = true;
}

async function savePoints() {
  if (!pointsDelta.value) return ElMessage.warning('积分变动不能为 0');
  adjusting.value = true;
  try {
    const account = await api.adminAdjustPoints(pointsTarget.value.id, pointsDelta.value, pointsNote.value || undefined);
    ElMessage.success(`积分已调整为 ${account.points}`);
    pointsVisible.value = false;
    load();
  } catch (e: any) {
    ElMessage.error(errorMessage(e, '积分调整失败'));
  } finally {
    adjusting.value = false;
  }
}

async function savePassword() {
  if (pwdValue.value.length < 8) return ElMessage.warning('密码至少 8 位');
  try {
    await api.adminSetPassword(pwdTarget.value.id, pwdValue.value);
    ElMessage.success('密码已重置');
    pwdVisible.value = false;
  } catch (e: any) {
    ElMessage.error(errorMessage(e));
  }
}

onMounted(() => {
  load();
  loadRiskAlerts();
});
</script>

<style scoped>
.toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 14px 18px;
  border-radius: 16px;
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
  width: 136px;
}
.sm {
  height: 38px;
  padding: 0 16px;
  font-size: 13px;
}
.table-card {
  margin-top: 16px;
  padding: 8px 6px 14px;
  border-radius: 16px;
  overflow: hidden;
}
.u-cell {
  display: flex;
  align-items: center;
  gap: 10px;
}
.u-avatar {
  width: 32px;
  height: 32px;
  border-radius: 9px;
  background: var(--brand-softer);
  color: var(--brand);
  font-size: 12px;
  font-weight: 700;
  display: grid;
  place-items: center;
  flex-shrink: 0;
}
.u-cell div {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}
.u-cell strong {
  font-size: 13px;
  font-weight: 600;
}
.u-cell span {
  font-size: 11px;
  color: var(--ink-3);
}
.role-tag {
  display: inline-block;
  margin: 2px 4px 2px 0;
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 6px;
  background: #f0f3f8;
  color: var(--ink-2);
}
.role-tag.vip {
  background: #fbf3d7;
  color: #8a6d0b;
  font-weight: 600;
}
.role-tag.super_admin {
  background: var(--brand-soft);
  color: var(--brand);
  font-weight: 600;
}
.status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: #1f8a5f;
}
.status i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #2f9e6b;
}
.status.disabled {
  color: var(--ink-3);
}
.status.disabled i {
  background: #b6bfcc;
}
.status-cell {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 5px;
}
.freeze-tag {
  display: inline-block;
  font-size: 10px;
  padding: 2px 7px;
  border-radius: 5px;
  background: #fdeeee;
  color: #c0392b;
}
.risk-panel {
  margin-top: 16px;
  padding: 18px 20px;
  border-radius: 16px;
  border-color: #f3d6a4;
  background: linear-gradient(180deg, #fffaf0, #fff);
}
.risk-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 14px;
}
.risk-head h2 {
  margin: 0;
  font-size: 15px;
}
.risk-head p {
  margin: 4px 0 0;
  font-size: 11px;
  color: var(--ink-3);
}
.risk-list {
  margin-top: 12px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.risk-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding: 12px 14px;
  border: 1px solid #f4e3c8;
  border-radius: 12px;
  background: #fff;
}
.risk-main {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.risk-title {
  display: flex;
  align-items: center;
  gap: 8px;
}
.risk-title strong {
  font-size: 13px;
}
.risk-badge {
  display: inline-block;
  font-size: 10px;
  padding: 2px 7px;
  border-radius: 5px;
  background: #fdf0d6;
  color: #9a6a10;
  font-weight: 600;
}
.risk-email {
  font-size: 11px;
  color: var(--ink-3);
}
.risk-months {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}
.risk-month {
  font-size: 10.5px;
  padding: 2px 6px;
  border-radius: 4px;
  background: #f6f8fb;
  color: var(--ink-2);
}
.risk-time {
  font-size: 10.5px;
  color: var(--ink-3);
}
.risk-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.freeze-switch {
  display: flex;
  align-items: center;
  gap: 10px;
}
.freeze-switch span {
  font-size: 12px;
  color: var(--ink-3);
}
.op {
  border: 0;
  background: transparent;
  color: var(--brand);
  font-size: 12px;
  padding: 4px 5px;
  cursor: pointer;
}
.op:hover {
  text-decoration: underline;
}
.op.danger {
  color: var(--danger);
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
.dlg-form :deep(.el-form-item) {
  margin-bottom: 14px;
}
.two {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.dlg-tip {
  margin: 0 0 14px;
  font-size: 12.5px;
  color: var(--ink-2);
}
</style>
