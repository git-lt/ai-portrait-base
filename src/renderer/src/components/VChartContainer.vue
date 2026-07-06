<template>
  <div ref="domRef" class="vchart-container" />
</template>

<script setup lang="ts">
/**
 * VChart 通用容器：封装 new VChart 生命周期 + 主题跟随应用（深/浅）。
 *
 * - 接收完整 spec，spec 变化时 updateSpec 全量替换。
 * - 主题：监听 useColorMode，切换时 setCurrentTheme。
 * - 颜色不硬编码：主题在注册时读取 design token 的计算值（getComputedStyle），
 *   这样深/浅两套主题都自动用项目的 --color-* 变量。
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useColorMode } from '@vueuse/core';
import VChart from '@visactor/vchart';

/**
 * VChart 实例的最小类型声明。
 * VChart 2.x 打包的 d.ts 对实例方法声明不完整（dispose/updateSpec/setCurrentTheme
 * 运行时存在但类型缺失），这里按实际使用的子集补齐，避免滥用 any。
 */
interface IVChartInstance {
  renderAsync(): Promise<unknown>;
  updateSpec(spec: Record<string, unknown>): unknown;
  setCurrentTheme(name: string): Promise<unknown>;
  dispose(): void;
}

const props = defineProps<{
  spec: Record<string, unknown>;
}>();

const domRef = ref<HTMLDivElement | null>(null);
let chart: IVChartInstance | null = null;

// 与 App.vue / WorkspaceLayout.vue 共享 storageKey，确保主题状态一致
const colorMode = useColorMode({
  selector: 'html',
  attribute: 'class',
  modes: { dark: 'dark', light: 'light' },
  initialValue: 'dark',
  storageKey: 'portraitbase-color-scheme'
});

/** 主题名（pb-dark / pb-light），随 colorMode 派生 */
function themeName() {
  return colorMode.state.value === 'dark' ? 'pb-dark' : 'pb-light';
}

/** 读取一个 CSS 变量的当前计算值（fallback 为第二个变量名或默认值） */
function cssVar(name: string, fallback = ''): string {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

/**
 * 注册应用主题。颜色全部来自 design token，所以深/浅主题切换时只需重算注册一次。
 * 色板用 accent + 语义色组合，覆盖柱状/饼图/条形图的多系列场景。
 */
function registerAppTheme() {
  const palette = [
    cssVar('--color-accent-primary', '#9333EA'),
    cssVar('--color-accent-light', '#A855F7'),
    cssVar('--color-success', '#10B981'),
    cssVar('--color-warning', '#F59E0B'),
    cssVar('--color-error', '#EF4444'),
    cssVar('--color-text-tertiary', '#9CA3AF')
  ];
  const isDark = colorMode.state.value === 'dark';
  const textPrimary = cssVar('--color-text-primary', isDark ? '#FFFFFF' : '#0D0518');
  const textSecondary = cssVar('--color-text-secondary', isDark ? '#C4B5FD' : '#4B5563');
  const textHint = cssVar('--color-text-hint', isDark ? '#8B7DA8' : '#9CA3AF');
  const bgCard = cssVar('--color-bg-card', isDark ? 'rgba(255,255,255,0.04)' : '#FFFFFF');
  const borderSubtle = cssVar('--color-border-subtle', isDark ? 'rgba(255,255,255,0.08)' : '#E5E7EB');
  const fontFamily = cssVar('--font-family', 'Inter, sans-serif');

  const theme = {
    colors: palette,
    fontFamily,
    background: 'transparent',
    title: { textStyle: { fill: textPrimary } },
    axis: {
      domainLine: { stroke: borderSubtle },
      tick: { stroke: borderSubtle },
      label: { fill: textHint },
      title: { fill: textSecondary }
    },
    legend: {
      itemLabel: { fill: textSecondary },
      pager: { fill: textSecondary }
    },
    tooltip: {
      panel: { fill: bgCard, border: { color: borderSubtle } },
      shape: { fill: textPrimary },
      key: { fill: textSecondary },
      value: { fill: textPrimary },
      title: { fill: textPrimary }
    },
    color: palette,
    // 数据标签（柱顶/条形旁数字）：覆盖 VChart 默认的蓝色，跟随主题主文本色。
    // 注意：必须用 markByName.<图表类型>.label，顶层 label 会被 series 默认样式覆盖。
    markByName: {
      bar: {
        label: {
          style: { fill: textPrimary, stroke: 'transparent', lineWidth: 0 }
        }
      }
    }
  };

  VChart.ThemeManager.registerTheme(themeName(), theme);
}

onMounted(async () => {
  if (!domRef.value) return;
  registerAppTheme();
  // VChart 构造参数类型不完整，用双重断言规避 ISpec 校验（运行时由 VChart 自身校验）
  const instance = new (VChart as unknown as new (
    spec: Record<string, unknown>,
    options: { dom: HTMLElement }
  ) => IVChartInstance)({ ...props.spec, theme: themeName() }, { dom: domRef.value });
  chart = instance;
  await chart.renderAsync();
});

// spec 变化：全量更新
watch(
  () => props.spec,
  (newSpec) => {
    if (!chart) return;
    chart.updateSpec({ ...newSpec, theme: themeName() });
  },
  { deep: true }
);

// 主题切换：重新注册（重算 CSS 变量计算值）+ 应用主题
watch(
  () => colorMode.state.value,
  async () => {
    if (!chart) return;
    registerAppTheme();
    await chart.setCurrentTheme(themeName());
  }
);

onBeforeUnmount(() => {
  chart?.dispose();
  chart = null;
});
</script>

<style scoped>
.vchart-container {
  width: 100%;
  height: 100%;
}

.vchart-container :deep(canvas) {
  width: 100% !important;
  height: 100% !important;
}
</style>
