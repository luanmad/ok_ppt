<template>
  <div class="wrap">
    <section class="intro card">
      <div>
        <h1>意见反馈</h1>
        <p>资料报错、找不到想要的模板、版权投诉都可以在这里提交，超管处理后会通过站内消息回复你。</p>
      </div>
      <RouterLink to="/messages" class="pill ghost sm">我的消息</RouterLink>
    </section>

    <section class="form-card card">
      <h2>提交反馈</h2>
      <div class="types">
        <button
          v-for="t in TYPES"
          :key="t.value"
          class="type-btn"
          :class="{ on: form.type === t.value }"
          @click="form.type = t.value"
        >
          {{ t.label }}
        </button>
      </div>

      <label class="field">
        <span>问题描述 <em>必填，5–2000 字</em></span>
        <el-input
          v-model="form.content"
          type="textarea"
          :rows="5"
          maxlength="2000"
          show-word-limit
          placeholder="请尽量写清楚资料编号、页面位置或具体诉求，方便快速处理。例如：PPT00915 第 3 页封面姓名未脱敏"
        />
      </label>

      <div class="two">
        <label class="field">
          <span>联系方式 <em>选填</em></span>
          <el-input v-model="form.contact" maxlength="100" placeholder="邮箱 / 微信 / QQ，便于进一步沟通" />
        </label>
        <label class="field">
          <span>截图 <em>选填，≤5MB</em></span>
          <el-upload
            :auto-upload="false"
            :limit="1"
            accept=".png,.jpg,.jpeg,.webp"
            :on-change="onFileChange"
            :on-remove="onFileRemove"
            class="upload"
          >
            <button type="button" class="pill ghost sm">选择图片</button>
          </el-upload>
        </label>
      </div>

      <div v-if="previewUrl" class="preview">
        <img :src="previewUrl" alt="反馈截图预览" />
        <button type="button" class="del-img" @click="clearFile">移除</button>
      </div>

      <div class="submit-row">
        <span class="hint">同一账号 10 分钟内最多提交 3 条，请勿重复提交。</span>
        <button class="pill primary" :disabled="submitting" @click="submit">
          {{ submitting ? '提交中…' : '提交反馈' }}
        </button>
      </div>
    </section>

    <section class="history">
      <div class="history-head">
        <h2>我的反馈</h2>
        <span v-if="total" class="muted">共 {{ total }} 条</span>
      </div>

      <div v-loading="loading" class="list">
        <article v-for="f in items" :key="f.id" class="fb card">
          <div class="fb-head">
            <span class="fb-type">{{ f.typeLabel }}</span>
            <span class="status" :class="f.status">{{ STATUS_LABEL[f.status] || f.status }}</span>
            <span class="time">{{ formatDate(f.createdAt) }}</span>
          </div>
          <p class="content">{{ f.content }}</p>
          <a v-if="f.imageUrl" class="shot" :href="f.imageUrl" target="_blank" rel="noopener">
            <img :src="f.imageUrl" alt="反馈截图" loading="lazy" />
          </a>
          <div v-if="f.reply" class="reply">
            <strong>管理员回复</strong>
            <p>{{ f.reply }}</p>
            <span>{{ formatDate(f.repliedAt) }}</span>
          </div>
          <span v-else-if="f.status === 'pending'" class="waiting">已收到，等待超管处理</span>
          <span v-else-if="f.status === 'processing'" class="waiting">处理中，请耐心等待</span>
        </article>

        <div v-if="!loading && !items.length" class="empty">
          <p>还没有提交过反馈</p>
          <span>遇到问题可以在上方直接提交，处理结果会通过站内消息通知你</span>
        </div>
      </div>

      <div v-if="total > items.length" class="more">
        <button class="pill ghost sm" :disabled="loading" @click="loadMore">加载更多</button>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { ElMessage } from 'element-plus';
import { api, formatDate } from '@/api';
import { errorMessage } from '@/api/http';

const TYPES = [
  { value: 'bug', label: '资料 / 页面报错' },
  { value: 'request', label: '求资料' },
  { value: 'copyright', label: '版权投诉' },
  { value: 'other', label: '其他' },
];

const STATUS_LABEL: Record<string, string> = {
  pending: '待处理',
  processing: '处理中',
  done: '已处理',
  rejected: '已驳回',
};

const form = reactive({ type: 'bug', content: '', contact: '' });
const file = ref<File | null>(null);
const previewUrl = ref('');
const submitting = ref(false);

const items = ref<any[]>([]);
const total = ref(0);
const page = ref(1);
const loading = ref(false);

function onFileChange(uploadFile: any) {
  const raw: File | undefined = uploadFile?.raw;
  if (!raw) return;
  if (raw.size > 5 * 1024 * 1024) {
    ElMessage.warning('截图不能超过 5MB');
    return;
  }
  file.value = raw;
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value);
  previewUrl.value = URL.createObjectURL(raw);
}

function onFileRemove() {
  clearFile();
}

function clearFile() {
  file.value = null;
  if (previewUrl.value) URL.revokeObjectURL(previewUrl.value);
  previewUrl.value = '';
}

async function submit() {
  if (form.content.trim().length < 5) return ElMessage.warning('请把问题描述清楚一些（至少 5 个字）');
  if (submitting.value) return;
  submitting.value = true;
  try {
    const fd = new FormData();
    fd.append('type', form.type);
    fd.append('content', form.content.trim());
    if (form.contact.trim()) fd.append('contact', form.contact.trim());
    if (file.value) fd.append('file', file.value);
    const r = await api.submitFeedback(fd);
    ElMessage.success('反馈已提交，超管处理后会通过站内消息通知你');
    form.content = '';
    form.contact = '';
    clearFile();
    page.value = 1;
    await load(true);
    if (r?.id) window.dispatchEvent(new Event('notifications:changed'));
  } catch (e) {
    ElMessage.error(errorMessage(e, '提交失败'));
  } finally {
    submitting.value = false;
  }
}

async function load(reset = false) {
  loading.value = true;
  try {
    const data = await api.myFeedback({ page: reset ? 1 : page.value, pageSize: 10 });
    items.value = reset ? data.items : [...items.value, ...data.items];
    total.value = data.total;
    page.value = data.page;
  } catch (e) {
    ElMessage.error(errorMessage(e, '加载失败'));
  } finally {
    loading.value = false;
  }
}

function loadMore() {
  page.value += 1;
  load(false);
}

onMounted(() => load(true));
</script>

<style scoped>
.wrap {
  width: min(900px, calc(100% - 32px));
  margin: 26px auto 60px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.intro {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 22px 24px;
}
.intro h1 {
  margin: 0 0 6px;
  font-size: 22px;
}
.intro p {
  margin: 0;
  max-width: 620px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--ink-3);
}
.form-card {
  padding: 22px 24px 20px;
}
.form-card h2,
.history-head h2 {
  margin: 0 0 14px;
  font-size: 16px;
}
.types {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 16px;
}
.type-btn {
  height: 34px;
  padding: 0 14px;
  border-radius: 999px;
  border: 1px solid var(--line);
  background: #fff;
  color: var(--ink-2);
  font-size: 13px;
  cursor: pointer;
}
.type-btn.on {
  border-color: var(--brand);
  color: var(--brand);
  background: var(--brand-softer);
  font-weight: 600;
}
.field {
  display: block;
  margin-bottom: 14px;
}
.field > span {
  display: block;
  margin-bottom: 7px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--ink-2);
}
.field em {
  margin-left: 6px;
  font-style: normal;
  font-weight: 400;
  font-size: 11px;
  color: var(--ink-3);
}
.two {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}
.preview {
  position: relative;
  display: inline-block;
  margin-bottom: 12px;
}
.preview img {
  max-width: 220px;
  max-height: 150px;
  border-radius: 9px;
  border: 1px solid var(--line);
  object-fit: cover;
}
.del-img {
  position: absolute;
  right: 6px;
  bottom: 6px;
  border: 0;
  border-radius: 6px;
  padding: 3px 8px;
  background: rgba(0, 0, 0, 0.55);
  color: #fff;
  font-size: 11px;
  cursor: pointer;
}
.submit-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  padding-top: 6px;
}
.hint {
  font-size: 11.5px;
  color: var(--ink-3);
}
.history-head {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin: 6px 2px 10px;
}
.history-head h2 {
  margin: 0;
}
.list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-height: 120px;
}
.fb {
  padding: 16px 18px;
}
.fb-head {
  display: flex;
  align-items: center;
  gap: 9px;
}
.fb-type {
  font-size: 11.5px;
  font-weight: 600;
  color: var(--brand);
  background: var(--brand-softer);
  border-radius: 6px;
  padding: 2px 8px;
}
.status {
  font-size: 11px;
  border-radius: 999px;
  padding: 2px 9px;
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
.time {
  margin-left: auto;
  font-size: 11.5px;
  color: var(--ink-3);
}
.content {
  margin: 9px 0 0;
  font-size: 13.5px;
  line-height: 1.7;
  color: var(--ink-2);
  white-space: pre-wrap;
  word-break: break-word;
}
.shot {
  display: block;
  width: max-content;
  max-width: 100%;
  margin-top: 9px;
}
.shot img {
  max-width: 240px;
  max-height: 160px;
  border-radius: 8px;
  border: 1px solid var(--line);
}
.reply {
  margin-top: 11px;
  padding: 11px 13px;
  border-radius: 10px;
  background: #f7fbff;
  border: 1px solid #deebfa;
}
.reply strong {
  font-size: 12px;
  color: var(--brand);
}
.reply p {
  margin: 4px 0 2px;
  font-size: 13px;
  line-height: 1.65;
  color: var(--ink-2);
  white-space: pre-wrap;
}
.reply span {
  font-size: 11px;
  color: var(--ink-3);
}
.waiting {
  display: block;
  margin-top: 9px;
  font-size: 11.5px;
  color: var(--ink-3);
}
.empty {
  padding: 42px 20px;
  text-align: center;
  border: 1px dashed var(--line);
  border-radius: 14px;
  background: #fff;
}
.empty p {
  margin: 0 0 6px;
  font-weight: 600;
}
.empty span {
  font-size: 12.5px;
  color: var(--ink-3);
}
.more {
  display: flex;
  justify-content: center;
  margin-top: 14px;
}
@media (max-width: 640px) {
  .intro {
    flex-direction: column;
    align-items: flex-start;
  }
  .two {
    grid-template-columns: 1fr;
  }
  .submit-row {
    flex-direction: column;
    align-items: flex-start;
  }
}
</style>
