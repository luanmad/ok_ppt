<template>
  <RouterLink :to="`/material/${item.code}`" class="mcard">
    <div class="cover">
      <img v-if="item.coverUrl" :src="item.coverUrl" :alt="item.title" loading="lazy" />
      <div v-else class="ph">
        <span class="ph-code num">{{ item.code }}</span>
        <span v-if="!item.hasPreview" class="ph-tip">暂无预览图</span>
      </div>

      <div v-if="!item.canPreview" class="mask">
        <span class="lock">
          <svg viewBox="0 0 24 24" width="15" height="15">
            <rect x="4.5" y="10.5" width="15" height="9.5" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.7" />
            <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="currentColor" stroke-width="1.7" />
          </svg>
          {{ item.docVipOnly ? 'VIP 可预览' : item.hasPreview ? '登录后查看预览' : '登录后查看详情' }}
        </span>
      </div>

      <span v-if="item.pageCount > 0" class="pages num">共 {{ item.pageCount }} 页</span>
    </div>
    <div class="body">
      <h3 :title="item.title">{{ item.title }}</h3>
      <div class="meta">
        <span class="major">{{ item.categoryName }}</span>
        <span class="dot">·</span>
        <span class="num">{{ formatSize(item.fileSize) }}</span>
      </div>
      <div class="foot">
        <span class="num">{{ item.downloadCount }} 次下载</span>
        <span class="fmt">{{ (item.ext || 'ppt').toUpperCase() }}</span>
      </div>
    </div>
  </RouterLink>
</template>

<script setup lang="ts">
import type { MaterialItem } from '@/api';
import { formatSize } from '@/api';

defineProps<{ item: MaterialItem }>();
</script>

<style scoped>
.mcard {
  display: block;
  background: #fff;
  border-radius: var(--radius);
  border: 1px solid rgba(230, 235, 242, 0.9);
  overflow: hidden;
  transition: transform 0.22s ease, box-shadow 0.22s ease, border-color 0.22s ease;
}
.mcard:hover {
  transform: translateY(-4px);
  box-shadow: var(--shadow-float);
  border-color: #d8e6fa;
}
.cover {
  position: relative;
  aspect-ratio: 16 / 9;
  background: var(--surface-2);
  overflow: hidden;
}
.cover img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: top center;
  display: block;
  transition: transform 0.4s ease;
}
.mcard:hover .cover img {
  transform: scale(1.03);
}
.ph {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  background: linear-gradient(140deg, #eef4fd, #dde9fa 55%, #e9f0fb);
  color: #7f9cc4;
}
.ph-code {
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 0.12em;
}
.ph-tip {
  font-size: 12px;
}
.pages {
  position: absolute;
  left: 10px;
  bottom: 10px;
  height: 26px;
  padding: 0 10px;
  border-radius: 8px;
  background: rgba(0, 22, 69, 0.78);
  color: #fff;
  font-size: 11px;
  display: inline-flex;
  align-items: center;
  backdrop-filter: blur(6px);
}
.mask {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgba(247, 250, 255, 0.55);
  backdrop-filter: blur(9px);
}
.lock {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  height: 34px;
  padding: 0 14px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.92);
  color: var(--brand-deep);
  font-size: 12px;
  font-weight: 600;
  box-shadow: 0 10px 24px -14px rgba(1, 22, 69, 0.5);
}
.body {
  padding: 16px 18px 18px;
}
h3 {
  margin: 0;
  font-size: 15px;
  line-height: 1.5;
  font-weight: 600;
  letter-spacing: -0.01em;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  min-height: 45px;
}
.meta {
  margin-top: 9px;
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--ink-3);
  white-space: nowrap;
  overflow: hidden;
}
.major {
  max-width: 70%;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dot {
  opacity: 0.6;
}
.foot {
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px dashed var(--line);
  display: flex;
  justify-content: space-between;
  font-size: 12px;
  color: var(--ink-3);
}
.fmt {
  color: var(--brand);
  font-weight: 600;
}
</style>
