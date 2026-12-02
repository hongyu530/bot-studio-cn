<script setup lang="ts">
import type { TelegramMethod } from '@/types/schema';
import { navigateOnClick } from '@/lib/navigation';

const props = defineProps<{
  language?: string;
  path: string;
  suggestions: TelegramMethod[];
}>();

const tr = (en: string, zh: string) => props.language === 'en' ? en : zh;
const emit = defineEmits<{ select: [method: TelegramMethod] }>();

function onSuggestionClick(event: MouseEvent, method: TelegramMethod) {
  if (!navigateOnClick(event)) return;
  emit('select', method);
}
</script>

<template>
  <div>
    <div class="border-ink-950/8 dark:border-paper-50/8 border-b pb-5">
      <h2 class="mt-1 text-3xl leading-none font-black tracking-normal sm:text-5xl">
        {{ tr('Method not found', '未找到方法') }}
      </h2>
      <p class="text-ink-700 dark:text-paper-300 mt-3 max-w-4xl text-sm leading-7">
        <code class="bg-paper-100 dark:bg-navy-900 rounded px-1.5 py-0.5 font-mono text-xs"
          >/{{ path }}</code
        >
        {{ tr('does not match any Telegram Bot API method. See the Response panel for details.', '不匹配任何 Telegram Bot API 方法，请查看响应面板了解详情。') }}
      </p>
    </div>

    <div v-if="suggestions.length" class="mt-5">
      <h3 class="text-ink-700 dark:text-paper-300 text-xs font-black tracking-wide uppercase">
        {{ tr('Did you mean', '你是否要查找') }}
      </h3>
      <div class="mt-2 flex flex-wrap gap-2">
        <a
          v-for="method in suggestions"
          :key="method.name"
          :href="method.name"
          class="border-ink-950/8 bg-paper-50 hover:border-signal-blue hover:bg-paper-100 dark:border-paper-50/8 dark:bg-navy-800 dark:hover:border-signal-blueDark dark:hover:bg-navy-700 rounded-lg border px-3 py-1.5 text-sm font-bold transition hover:-translate-y-0.5"
          @click="onSuggestionClick($event, method)"
        >
          {{ method.name }}
        </a>
      </div>
    </div>

    <p class="text-ink-700 dark:text-paper-300 mt-5 text-sm font-semibold">
      {{ tr('Or pick any method from the list on the left.', '也可以从左侧列表选择其他方法。') }}
    </p>
  </div>
</template>
