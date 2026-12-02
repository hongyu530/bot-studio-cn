<script setup lang="ts">
import { Lock, ShieldCheck, ShieldOff } from '@lucide/vue';
import AppModal from '@/components/AppModal.vue';
import { PRIVACY_NOTICE_COOKIE, setCookie } from '@/lib/cookies';
const props = defineProps<{ language?: string }>();
const tr = (en: string, zh: string) => props.language === 'en' ? en : zh;
const open = defineModel<boolean>('open', { required: true });
function dismiss() {
  setCookie(PRIVACY_NOTICE_COOKIE, '1', 400);
  open.value = false;
}
</script>
<template>
  <AppModal
    v-model:open="open"
    :title="tr('Your data stays yours', '保护你的数据')"
    :eyebrow="tr('Privacy & security', '隐私与安全')"
    size="compact"
    @close="dismiss"
  >
    <template #icon><ShieldCheck class="h-5 w-5" /></template>
    <div class="space-y-5 text-sm leading-6">
      <p class="text-ink-950 dark:text-paper-50">
        {{ tr('Bot Studio has no backend. Requests are sent directly from your browser to Telegram.', 'Bot Studio 无后端服务，请求由浏览器直接发送至 Telegram。') }}
      </p>

      <div class="space-y-3">
        <div class="flex items-start gap-3">
          <div
            class="border-signal-cyan/30 bg-signal-cyan/10 text-signal-cyan dark:border-signal-cyan/25 dark:bg-signal-cyan/15 mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md border"
          >
            <ShieldOff class="h-4 w-4" />
          </div>
          <p class="text-ink-700 dark:text-paper-300">
            {{ tr('Use a trusted browser and deployment; extensions or modified page code can access your token.', '请使用可信浏览器和部署环境；浏览器扩展或被篡改的网页代码可能读取 Token。') }}
          </p>
        </div>
        <div class="flex items-start gap-3">
          <div
            class="border-signal-blueBright/30 bg-signal-blueBright/10 text-signal-blueBright dark:border-signal-blueBright/25 dark:bg-signal-blueBright/15 mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md border"
          >
            <Lock class="h-4 w-4" />
          </div>
          <p class="text-ink-700 dark:text-paper-300">
            {{ tr('Tokens and bot profiles are kept in page memory and are not intentionally persisted.', 'Token 和 Bot 配置仅保存在页面内存中，不主动持久化。') }}
          </p>
        </div>
      </div>

      <p class="text-ink-700 dark:text-paper-300">
        {{ tr('The app sends API requests to Telegram only. Avoid sharing sensitive responses.', '应用仅向 Telegram 发送 API 请求，请勿分享敏感响应。') }}
      </p>
    </div>
    <template #footer
      ><button type="button" class="modal-primary ml-auto" @click="dismiss">
        <ShieldCheck class="h-4 w-4" /> {{ tr('Got it, understood', '我已了解') }}
      </button></template
    >
  </AppModal>
</template>
