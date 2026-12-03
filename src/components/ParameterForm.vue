<script setup lang="ts">
import ParameterInput from '@/components/ParameterInput.vue';
import type { ParamValue, TelegramMethod, TelegramSchema } from '@/types/schema';

const props = defineProps<{ language?: string; method: TelegramMethod | null; schema: TelegramSchema | null }>();
const tr = (en: string, zh: string) => props.language === 'en' ? en : zh;
const values = defineModel<Record<string, ParamValue>>({ required: true });
</script>

<template>
  <div v-if="!method" class="empty-pane">
    {{ tr('Choose a Telegram Bot API method from the list to generate its parameter form.', '请从列表选择 Telegram Bot API 方法以生成参数表单。') }}
  </div>
  <div v-else-if="method.parameters.length === 0" class="empty-pane">
    {{ tr('This method has no parameters. Add a token and run it.', '此方法无需参数，输入 Token 即可运行。') }}
  </div>
  <!-- Keep a single readable column until the form lane has enough room for comfortable cards. -->
  <div v-else class="grid grid-cols-1 gap-3 2xl:grid-cols-2">
    <ParameterInput
      v-for="parameter in method.parameters"
      :key="parameter.name"
      v-model="values[parameter.name]"
      class="min-w-0"
      :parameter="parameter"
      :schema="schema"
    />
  </div>
</template>
