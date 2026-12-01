<template>
  <div class="mats">
    <section class="toolbar card">
      <div class="filters">
        <el-input v-model="query.keyword" placeholder="搜索标题 / 编号 / 专业" clearable class="kw" @keyup.enter="reload" />
        <el-select v-model="query.categoryId" placeholder="全部分类" clearable filterable class="sel wide" @change="reload">
          <el-option v-for="c in categories" :key="c.id" :label="`${c.name}（${c.count}）`" :value="c.id" />
        </el-select>
        <el-select v-model="query.status" placeholder="上架状态" clearable class="sel" @change="reload">
          <el-option label="已上架" value="enabled" />
          <el-option label="已下架" value="disabled" />
        </el-select>
        <button class="pill ghost sm" @click="reload">查询</button>
      </div>
      <div class="right">
        <button class="pill ghost sm" @click="openCategory">+ 新建分类</button>
        <button class="pill primary sm" @click="openUpload">↑ 上传资料</button>
      </div>
    </section>

    <section class="card table-card">
      <el-table :data="rows" v-loading="loading" style="width: 100%" row-key="id">
        <el-table-column label="资料" min-width="300">
          <template #default="{ row }">
            <div class="m-cell">
              <div class="thumb">
                <img v-if="row.hasPreview" :src="`/api/materials/${row.code}/pages/1`" :alt="row.title" loading="lazy" />
                <span v-else class="thumb-ph">无图</span>
              </div>
              <div class="m-main">
                <strong :title="row.title">{{ row.title }}</strong>
                <span class="num">{{ row.code }} · {{ row.major || '通用' }}</span>
              </div>
            </div>
          </template>
        </el-table-column>
        <el-table-column label="分类" width="150" prop="categoryName" show-overflow-tooltip />
        <el-table-column label="大小" width="90">
          <template #default="{ row }"><span class="num muted">{{ formatSize(row.fileSize) }}</span></template>
        </el-table-column>
        <el-table-column label="页数" width="70">
          <template #default="{ row }"><span class="num">{{ row.pageCount || '—' }}</span></template>
        </el-table-column>
        <el-table-column label="下载" width="80">
          <template #default="{ row }"><span class="num">{{ row.downloadCount }}</span></template>
        </el-table-column>
        <el-table-column label="上架时间" width="170">
          <template #default="{ row }"><span class="num muted">{{ formatDate(row.createdAt) }}</span></template>
        </el-table-column>
        <el-table-column label="状态" width="100">
          <template #default="{ row }">
            <el-switch
              :model-value="row.status === 'enabled'"
              size="small"
              @change="(v: boolean) => toggleStatus(row, v)"
            />
            <span class="st">{{ row.status === 'enabled' ? '上架' : '下架' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="140" fixed="right">
          <template #default="{ row }">
            <button class="op" @click="openEdit(row)">编辑</button>
            <button v-if="!row.hasPreview" class="op" :disabled="generating === row.code" @click="genPreview(row)">
              {{ generating === row.code ? '生成中' : '生成预览' }}
            </button>
            <RouterLink :to="`/material/${row.code}`" class="op" target="_blank">预览</RouterLink>
          </template>
        </el-table-column>
      </el-table>

      <div class="pager">
        <span class="total muted">共 <b class="num">{{ total }}</b> 份资料</span>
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

    <el-dialog v-model="editVisible" title="编辑资料" width="520px">
      <el-form label-position="top">
        <el-form-item label="标题">
          <el-input v-model="editing.title" maxlength="120" />
        </el-form-item>
        <el-form-item label="分类">
          <el-select v-model="editing.categoryId" filterable style="width: 100%">
            <el-option v-for="c in categories" :key="c.id" :label="c.name" :value="c.id" />
          </el-select>
        </el-form-item>
        <el-form-item label="专业方向">
          <el-input v-model="editing.major" placeholder="如：计算机科学与技术" />
        </el-form-item>
        <el-form-item label="上架状态">
          <el-radio-group v-model="editing.status">
            <el-radio label="enabled">上架</el-radio>
            <el-radio label="disabled">下架</el-radio>
          </el-radio-group>
        </el-form-item>
      </el-form>
      <template #footer>
        <button class="pill ghost sm" @click="editVisible = false">取消</button>
        <button class="pill primary sm" @click="saveEdit">保存</button>
      </template>
    </el-dialog>

    <el-dialog v-model="uploadVisible" title="上传 PPT 资料" width="520px">
      <div class="drop" :class="{ has: file }" @click="pickFile">
        <input ref="fileInput" type="file" accept=".ppt,.pptx" hidden @change="onFile" />
        <span class="drop-ic">↑</span>
        <strong>{{ file ? file.name : '点击选择 .ppt / .pptx 文件' }}</strong>
        <span class="drop-tip">{{ file ? formatSize(file.size) : '单文件不超过 100MB，上传后需另行生成预览图' }}</span>
      </div>
      <el-form label-position="top" style="margin-top: 16px">
        <el-form-item label="资料标题（默认取文件名）">
          <el-input v-model="upload.title" maxlength="120" placeholder="留空则使用文件名" />
        </el-form-item>
        <div class="two">
          <el-form-item label="分类">
            <el-select v-model="upload.categoryId" filterable style="width: 100%">
              <el-option v-for="c in categories" :key="c.id" :label="c.name" :value="c.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="专业方向">
            <el-input v-model="upload.major" placeholder="选填" />
          </el-form-item>
        </div>
      </el-form>
      <p class="upload-tip">上传成功后返回编号，运行 <code>npm run preview:ppt -- --codes 编号</code> 即可生成分页预览。</p>
      <template #footer>
        <button class="pill ghost sm" @click="uploadVisible = false">取消</button>
        <button class="pill primary sm" :disabled="uploading" @click="doUpload">{{ uploading ? '上传中…' : '开始上传' }}</button>
      </template>
    </el-dialog>

    <el-dialog v-model="catVisible" title="新建分类" width="420px">
      <el-form label-position="top">
        <el-form-item label="分类名称">
          <el-input v-model="catForm.name" placeholder="如：通用 PPT 模板" />
        </el-form-item>
        <el-form-item label="排序值（越小越靠前）">
          <el-input-number v-model="catForm.sortOrder" :min="0" :max="999" />
        </el-form-item>
      </el-form>
      <template #footer>
        <button class="pill ghost sm" @click="catVisible = false">取消</button>
        <button class="pill primary sm" @click="createCategory">创建</button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import { api, formatDate, formatSize } from '@/api';
import { errorMessage } from '@/api/http';

const rows = ref<any[]>([]);
const total = ref(0);
const loading = ref(false);
const categories = ref<any[]>([]);

const query = reactive({ page: 1, pageSize: 20, keyword: '', status: '', categoryId: null as number | null });

const editVisible = ref(false);
const editing = reactive<any>({ code: '', title: '', categoryId: null, major: '', status: 'enabled' });

const uploadVisible = ref(false);
const uploading = ref(false);
const file = ref<File | null>(null);
const fileInput = ref<HTMLInputElement>();
const upload = reactive<any>({ title: '', categoryId: null, major: '' });

const catVisible = ref(false);
const catForm = reactive({ name: '', sortOrder: 10 });
const generating = ref('');

async function loadCategories() {
  try {
    categories.value = await api.adminCategories();
  } catch {
    /* ignore */
  }
}

async function load() {
  loading.value = true;
  try {
    const data = await api.adminMaterials({
      page: query.page,
      pageSize: query.pageSize,
      keyword: query.keyword || undefined,
      status: query.status || undefined,
      categoryId: query.categoryId || undefined,
    });
    rows.value = data.items;
    total.value = data.total;
  } catch (e: any) {
    ElMessage.error(errorMessage(e, '资料列表加载失败'));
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

function openEdit(row: any) {
  Object.assign(editing, {
    code: row.code,
    title: row.title,
    categoryId: row.categoryId,
    major: row.major || '',
    status: row.status,
  });
  editVisible.value = true;
}

async function saveEdit() {
  try {
    await api.adminUpdateMaterial(editing.code, {
      title: editing.title,
      categoryId: editing.categoryId,
      major: editing.major,
      status: editing.status,
    });
    ElMessage.success('资料已更新');
    editVisible.value = false;
    load();
  } catch (e: any) {
    ElMessage.error(errorMessage(e, '保存失败'));
  }
}

async function genPreview(row: any) {
  generating.value = row.code;
  try {
    const r = await api.adminGeneratePreviews(row.code);
    ElMessage.success(r?.message || '已提交生成任务');
    setTimeout(() => {
      load();
    }, 20000);
  } catch (e: any) {
    ElMessage.error(errorMessage(e, '提交失败'));
  } finally {
    generating.value = '';
  }
}

async function toggleStatus(row: any, enabled: boolean) {
  const next = enabled ? 'enabled' : 'disabled';
  try {
    await api.adminUpdateMaterial(row.code, { status: next });
    row.status = next;
    ElMessage.success(next === 'enabled' ? '已上架' : '已下架');
  } catch (e: any) {
    ElMessage.error(errorMessage(e));
  }
}

function openUpload() {
  file.value = null;
  upload.title = '';
  upload.categoryId = categories.value[0]?.id || null;
  upload.major = '';
  uploadVisible.value = true;
}

function pickFile() {
  fileInput.value?.click();
}

function onFile(e: Event) {
  const input = e.target as HTMLInputElement;
  const f = input.files?.[0];
  if (!f) return;
  if (!/\.(ppt|pptx)$/i.test(f.name)) return ElMessage.warning('仅支持 .ppt / .pptx 文件');
  if (f.size > 100 * 1024 * 1024) return ElMessage.warning('单文件不能超过 100MB');
  file.value = f;
  if (!upload.title) upload.title = f.name.replace(/\.(ppt|pptx)$/i, '').slice(0, 120);
}

async function doUpload() {
  if (!file.value) return ElMessage.warning('请先选择 PPT 文件');
  uploading.value = true;
  try {
    const fd = new FormData();
    fd.append('file', file.value);
    if (upload.title) fd.append('title', upload.title);
    if (upload.categoryId) fd.append('categoryId', String(upload.categoryId));
    if (upload.major) fd.append('major', upload.major);
    const r = await api.adminUploadMaterial(fd);
    ElMessage.success(`上传成功：${r.code}`);
    ElMessageBox.alert(r.hint, '下一步：生成预览图', { confirmButtonText: '知道了' }).catch(() => undefined);
    uploadVisible.value = false;
    reload();
  } catch (e: any) {
    ElMessage.error(errorMessage(e, '上传失败'));
  } finally {
    uploading.value = false;
  }
}

function openCategory() {
  catForm.name = '';
  catForm.sortOrder = 10;
  catVisible.value = true;
}

async function createCategory() {
  if (!catForm.name.trim()) return ElMessage.warning('请填写分类名称');
  try {
    await api.adminCreateCategory({ name: catForm.name.trim(), sortOrder: catForm.sortOrder });
    ElMessage.success('分类已创建');
    catVisible.value = false;
    await loadCategories();
    reload();
  } catch (e: any) {
    ElMessage.error(errorMessage(e, '创建失败'));
  }
}

onMounted(async () => {
  await loadCategories();
  load();
});
</script>

<style scoped>
.toolbar {
  padding: 14px 18px;
  border-radius: 16px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  flex-wrap: wrap;
}
.filters {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  align-items: center;
}
.kw {
  width: 230px;
}
.sel {
  width: 130px;
}
.sel.wide {
  width: 210px;
}
.sm {
  height: 38px;
  padding: 0 16px;
  font-size: 13px;
}
.right {
  display: flex;
  gap: 10px;
}
.table-card {
  margin-top: 16px;
  border-radius: 16px;
  padding: 8px 6px 14px;
  overflow: hidden;
}
.m-cell {
  display: flex;
  align-items: center;
  gap: 11px;
}
.thumb {
  width: 64px;
  height: 38px;
  border-radius: 7px;
  overflow: hidden;
  background: #eef3fb;
  flex-shrink: 0;
  display: grid;
  place-items: center;
}
.thumb img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: top center;
}
.thumb-ph {
  font-size: 9px;
  color: #93a7c0;
}
.m-main {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.m-main strong {
  font-size: 13px;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.m-main span {
  font-size: 10.5px;
  color: var(--ink-3);
}
.st {
  margin-left: 6px;
  font-size: 11px;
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
.pager {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px 2px;
}
.total {
  font-size: 12px;
}
.two {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.drop {
  border: 1.5px dashed #c5d8f2;
  border-radius: 14px;
  background: #fbfdff;
  padding: 22px;
  text-align: center;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  transition: border-color 0.18s ease, background 0.18s ease;
}
.drop:hover,
.drop.has {
  border-color: var(--brand);
  background: var(--brand-softer);
}
.drop-ic {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: #fff;
  color: var(--brand);
  display: grid;
  place-items: center;
  font-size: 17px;
  box-shadow: 0 8px 18px -12px rgba(1, 77, 178, 0.5);
}
.drop strong {
  font-size: 13px;
}
.drop-tip {
  font-size: 11px;
  color: var(--ink-3);
}
.upload-tip {
  font-size: 11.5px;
  color: var(--ink-3);
  line-height: 1.7;
}
.upload-tip code {
  background: #f2f4f8;
  padding: 1px 5px;
  border-radius: 4px;
  font-size: 11px;
}
</style>
