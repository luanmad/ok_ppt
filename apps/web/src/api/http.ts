import axios, { AxiosError } from 'axios';

const http = axios.create({
  baseURL: '/api',
  withCredentials: true,
  timeout: 30000,
});

function nonce() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID().replace(/-/g, '');
  return `${Date.now()}${Math.random().toString(16).slice(2)}`;
}

http.interceptors.request.use((config) => {
  config.headers.set('X-Timestamp', String(Date.now()));
  config.headers.set('X-Nonce', nonce());
  return config;
});

let refreshing: Promise<boolean> | null = null;

http.interceptors.response.use(
  (res) => res,
  async (error: AxiosError<any>) => {
    const { response, config } = error;
    const url = config?.url || '';
    if (response?.status === 401 && !url.includes('/auth/refresh') && !url.includes('/auth/login') && !url.includes('/auth/captcha') && !url.includes('/auth/me')) {
      if (!refreshing) {
        refreshing = http
          .post('/auth/refresh')
          .then(() => true)
          .catch(() => false)
          .finally(() => {
            refreshing = null;
          });
      }
      const ok = await refreshing;
      if (ok) return http.request(config as any);
    }
    return Promise.reject(error);
  },
);

export function errorMessage(e: any, fallback = '操作失败，请稍后再试') {
  const data = e?.response?.data;
  if (data?.message) return String(data.message);
  if (e?.message === 'Network Error') return '网络异常，请检查服务是否已启动';
  return fallback;
}

export default http;
