<template>
  <div
    ref="containerRef"
    class="ba-slider"
    :style="{ aspectRatio: aspect }"
    @pointerdown="onDown"
  >
    <!-- 底层：优化后（向左滑可见更多） -->
    <img :src="after" class="ba-img ba-after" alt="优化结果" draggable="false" />
    <!-- 上层：原图，用 clip-path 控制可见区域（左侧） -->
    <img
      :src="before"
      class="ba-img ba-before"
      :style="{ clipPath: `inset(0 ${100 - pos}% 0 0)` }"
      alt="原图"
      draggable="false"
    />

    <!-- 角标 -->
    <span class="ba-tag ba-tag-left">原图</span>
    <span class="ba-tag ba-tag-right">优化</span>

    <!-- 拖拽手柄 -->
    <div class="ba-handle" :style="{ left: pos + '%' }">
      <div class="ba-line" />
      <div class="ba-knob">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="13 17 8 12 13 7" />
          <polyline points="11 17 16 12 11 7" />
        </svg>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';

const props = withDefaults(defineProps<{
  before: string;
  after: string;
  aspect?: string;
}>(), { aspect: '3 / 4' });

const containerRef = ref<HTMLDivElement | null>(null);
// 手柄位置百分比（原图可见区域宽度）。50 = 居中。
const pos = ref(50);

let dragging = false;

function updateFromEvent(clientX: number) {
  const el = containerRef.value;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  const ratio = (clientX - rect.left) / rect.width;
  pos.value = Math.min(100, Math.max(0, ratio * 100));
}

function onDown(e: PointerEvent) {
  dragging = true;
  updateFromEvent(e.clientX);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
}

function onMove(e: PointerEvent) {
  if (!dragging) return;
  updateFromEvent(e.clientX);
}

function onUp() {
  dragging = false;
  window.removeEventListener('pointermove', onMove);
  window.removeEventListener('pointerup', onUp);
}
</script>

<style scoped>
.ba-slider {
  position: relative;
  width: 100%;
  overflow: hidden;
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border-subtle);
  background: var(--color-bg-card);
  cursor: ew-resize;
  user-select: none;
  touch-action: none;
}

.ba-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  pointer-events: none;
}

.ba-tag {
  position: absolute;
  top: 8px;
  padding: 2px 8px;
  border-radius: var(--radius-sm);
  background: rgba(0, 0, 0, 0.55);
  color: #fff;
  font-size: var(--font-size-xs);
  pointer-events: none;
  z-index: 2;
}

.ba-tag-left { left: 8px; }
.ba-tag-right { right: 8px; }

.ba-handle {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 0;
  z-index: 3;
  transform: translateX(-50%);
}

.ba-line {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  width: 2px;
  transform: translateX(-50%);
  background: var(--color-accent-primary);
  box-shadow: 0 0 8px rgba(147, 51, 234, 0.6);
}

.ba-knob {
  position: absolute;
  top: 50%;
  left: 50%;
  width: 28px;
  height: 28px;
  transform: translate(-50%, -50%);
  border-radius: 50%;
  background: var(--color-accent-primary);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.4);
  pointer-events: none;
}
</style>
