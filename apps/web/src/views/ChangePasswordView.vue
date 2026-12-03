<template>
  <div class="pwd-page">
    <div class="pwd-card">
      <div class="pwd-head">
        <span class="pwd-icon">
          <svg viewBox="0 0 24 24" width="22" height="22">
            <rect x="4.5" y="10.5" width="15" height="9.5" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.7" />
            <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="1.7" />
          </svg>
        </span>
        <div>
          <h1>{{ forced ? '请先修改初始密码' : '修改登录密码' }}</h1>
          <p v-if="forced">当前使用的是初始密码或管理员重置的临时密码，修改后才能继续使用本站。</p>
          <p v-else>修改后请使用新密码重新登录其他设备。</p>
        </div>
      </div>

      <label class="field">
        <span>当前密码</span>
        <input v-model="form.currentPassword" type="password" autocomplete="current-password" placeholder="请输入当前密码" />
      </label>
      <label class="field">
        <span>新密码</span>
        <input v-model="form.password" type="password" autocomplete="new-password" placeholder="8-64 位，含大小写字母、数字、符号至少三类" />
      </label>
      <label class="field">
        <span>确认新密码</span>
        <input v-model="form.confirm" type="password" autocomplete="new-password" placeholder="再次输入新密码" />
      </label>

      <p class="pwd-tip">密码需为 8-64 位，且包含大写字母、小写字母、数字、符号中的至少三类；不能与当前密码相同。</p>

      <button class="pwd-submit" :disabled="busy" @click="submit">{{ busy ? '提交中…' : '确认修改' }}</button>
      <button v-if="!forced" class="pwd-cancel" @click="router.back()">返回</button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { ElMessage } from 'element-plus';
import { api } from '@/api';
import { useAuthStore } from '@/stores/auth';

const auth = useAuthStore();
const router = useRouter();
const route = useRoute();
const busy = ref(false);
const form = reactive({ currentPassword: '', password: '', confirm: '' });

const forced = computed(() => !!auth.user?.mustChangePassword || route.query.forced === '1');

function strong(pwd: string) {
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(pwd)).length;
  return pwd.length >= 8 && pwd.length <= 64 && classes >= 3;
}

async function submit() {
  if (!form.currentPassword) return ElMessage.warning('请输入当前密码');
  if (!strong(form.password)) return ElMessage.warning('新密码需 8-64 位，且包含大小写字母、数字、符号至少三类');
  if (form.password !== form.confirm) return ElMessage.warning('两次输入的新密码不一致');
  if (form.password === form.currentPassword) return ElMessage.warning('新密码不能与当前密码相同');
  busy.value = true;
  try {
    await api.changePassword({ currentPassword: form.currentPassword, password: form.password });
    await auth.fetchMe();
    ElMessage.success('密码已修改');
    const redirect = route.query.redirect as string | undefined;
    router.replace(redirect || (auth.isAdmin ? '/admin' : '/'));
  } catch (e: any) {
    ElMessage.error(e?.response?.data?.message || '修改失败，请检查当前密码');
  } finally {
    busy.value = false;
  }
}
</script>

<style scoped>
.pwd-page {
  min-height: 66vh;
  display: grid;
  place-items: center;
  padding: 48px 20px;
}
.pwd-card {
  width: 100%;
  max-width: 460px;
  background: #fff;
  border: 1px solid rgba(230, 235, 242, 0.95);
  border-radius: 20px;
  padding: 32px 34px 28px;
  box-shadow: var(--shadow-card, 0 22px 50px -34px rgba(1, 22, 69, 0.55));
}
.pwd-head {
  display: flex;
  gap: 14px;
  align-items: flex-start;
  margin-bottom: 22px;
}
.pwd-icon {
  flex: none;
  width: 44px;
  height: 44px;
  border-radius: 12px;
  display: grid;
  place-items: center;
  background: var(--brand-softer, #eaf2fe);
  color: var(--brand-deep, #0b3a86);
}
h1 {
  margin: 0 0 6px;
  font-size: 20px;
  letter-spacing: -0.01em;
  color: var(--brand-deep, #0b3a86);
}
.pwd-head p {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--ink-3, #6b7f9e);
}
.field {
  display: block;
  margin-bottom: 14px;
}
.field span {
  display: block;
  margin-bottom: 7px;
  font-size: 12.5px;
  color: var(--ink-2, #405a7d);
  font-weight: 600;
}
.field input {
  width: 100%;
  height: 44px;
  padding: 0 13px;
  border-radius: 11px;
  border: 1px solid #dde6f2;
  background: #fbfdff;
  font-size: 14px;
  color: var(--ink-1, #0f2b4d);
  outline: none;
  transition: border-color 0.18s ease, box-shadow 0.18s ease;
}
.field input:focus {
  border-color: var(--brand, #2f6fd0);
  box-shadow: 0 0 0 3px rgba(47, 111, 208, 0.12);
  background: #fff;
}
.pwd-tip {
  margin: 2px 0 18px;
  font-size: 12px;
  line-height: 1.65;
  color: var(--ink-3, #6b7f9e);
}
.pwd-submit {
  width: 100%;
  height: 46px;
  border: 0;
  border-radius: 12px;
  background: var(--brand, #2f6fd0);
  color: #fff;
  font-size: 14.5px;
  font-weight: 700;
  cursor: pointer;
  transition: filter 0.18s ease;
}
.pwd-submit:hover:not(:disabled) {
  filter: brightness(1.06);
}
.pwd-submit:disabled {
  opacity: 0.6;
  cursor: default;
}
.pwd-cancel {
  width: 100%;
  height: 40px;
  margin-top: 8px;
  border: 0;
  background: transparent;
  color: var(--ink-3, #6b7f9e);
  font-size: 13px;
  cursor: pointer;
}
</style>
