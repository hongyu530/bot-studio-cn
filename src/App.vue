<script setup lang="ts">
import { methodNamesZh } from '@/lib/methodNamesZh';
import {
  computed,
  nextTick,
  onErrorCaptured,
  onMounted,
  onUnmounted,
  ref,
  watch,
  watchEffect,
} from 'vue';
import { Bot, Moon, Sun, Monitor, CodeXml, Send, TriangleAlert } from '@lucide/vue';
import { version as appVersion } from '../package.json';
import ExpandableText from '@/components/ExpandableText.vue';
import MethodSidebar from '@/components/MethodSidebar.vue';
import TokenBox from '@/components/TokenBox.vue';
import ParameterForm from '@/components/ParameterForm.vue';
import ResultRail from '@/components/ResultRail.vue';
import ToastStack from '@/components/ToastStack.vue';
import NotFoundView from '@/components/NotFoundView.vue';
import PrivacyNoticeModal from '@/components/PrivacyNoticeModal.vue';
import { schemaText, uiLanguage } from '@/lib/uiLanguage';
import { useTelegramStudio } from '@/composables/useTelegramStudio';
import { navigateOnClick } from '@/lib/navigation';
import { getCookie, PRIVACY_NOTICE_COOKIE } from '@/lib/cookies';

const studio = useTelegramStudio();
const {
  schema,
  selected,
  values,
  requestJson,
  requestJsonError,
  token,
  search,
  category,
  categories,
  filteredMethods,
  formError,
  response,
  displayResponse,
  loadingSchema,
  notices,
  notFound,
  notFoundPath,
  notFoundSuggestions,
  loadSchema,
  goHome,
  selectMethod,
  submit,
  copy,
} = studio;

const homeHref = import.meta.env.BASE_URL;
const mobileSection = ref<'methods' | 'builder' | 'results'>('methods');
const resultTab = ref<'request' | 'response'>('request');
const language = uiLanguage;
const tr = (en: string, zh: string) => language.value === 'en' ? en : zh;
watchEffect(() => { document.documentElement.lang = language.value; localStorage.setItem('bot-studio.language', language.value); });
const mobileSections = [
  { id: 'methods', label: 'Methods' },
  { id: 'builder', label: 'Request' },
  { id: 'results', label: 'Response' },
] as const;

const quickMethods = [
  { name: 'getMe', en: 'Validate token', zh: '验证 Token' },
  { name: 'getWebhookInfo', en: 'Check webhook', zh: '检查 Webhook' },
  { name: 'getUpdates', en: 'Inspect updates', zh: '查看消息更新' },
  { name: 'sendMessage', en: 'Test notification', zh: '测试通知' },
];
function openQuickMethod(name: string) {
  const method = schema.value?.methods.find((item) => item.name === name);
  if (method) {
    window.history.pushState(null, '', method.name);
    onSelectMethod(method);
  }
}

// Extract only chat-bearing update objects; never acknowledge pending updates.
const destinations = ref<{ chatId: string; threadId: string; title: string }[]>([]);
const destinationOwner = ref('');
const profiles = ref<{ name: string; token: string }[]>([]);
const profileName = ref('');
const activeProfile = ref('');
function saveProfile() {
  const name = profileName.value.trim();
  if (!name || !token.value.trim() || response.value.status === 'loading') return;
  profiles.value = [...profiles.value.filter(p => p.name !== name), { name, token: token.value }];
  activeProfile.value = name;
}
function switchProfile() {
  if (response.value.status === 'loading') return;
  token.value = profiles.value.find(p => p.name === activeProfile.value)?.token || '';
  profileName.value = activeProfile.value;
  selectMethod(selected.value);
}
function removeProfile() {
  profiles.value = profiles.value.filter(p => p.name !== activeProfile.value);
  activeProfile.value = '';
  switchProfile();
}
const requestOwner = ref('');

watch(token, () => { destinations.value = []; destinationOwner.value = ''; });
watch(() => response.value.status, (status) => {
  if (status !== 'ok' || selected.value?.name !== 'getUpdates' || requestOwner.value !== token.value) return;
  const payload = response.value.payload as { result?: unknown[] } | null;
  if (!Array.isArray(payload?.result)) return;
  const found = new Map<string, { chatId: string; threadId: string; title: string }>();
  for (const update of payload.result) {
    if (!update || typeof update !== 'object') continue;
    const u = update as Record<string, unknown>;
    type ChatUpdate = { chat?: { id?: number; title?: string; username?: string; first_name?: string }; message_thread_id?: number };
    const callback = u.callback_query as { message?: unknown } | undefined;
    for (const candidate of [u.message, u.edited_message, u.channel_post, u.edited_channel_post, u.business_message, callback?.message, u.my_chat_member, u.chat_member, u.chat_join_request]) {
      const m = candidate as ChatUpdate | undefined;
      if (!m?.chat || !Number.isSafeInteger(m.chat.id)) continue;
      const chatId = String(m.chat.id);
      const threadId = Number.isSafeInteger(m.message_thread_id) ? String(m.message_thread_id) : '';
      found.set(chatId + ':' + threadId, { chatId, threadId, title: String(m.chat.title || m.chat.username || m.chat.first_name || chatId) });
    }
  }
  destinations.value = [...found.values()];
  destinationOwner.value = token.value;
});
function useDestination(d: { chatId: string; threadId: string }) {
  if (destinationOwner.value !== token.value || response.value.status === 'loading') return;
  openQuickMethod('sendMessage');
  if (selected.value?.name !== 'sendMessage') return;
  values.value = { ...values.value, chat_id: d.chatId, message_thread_id: d.threadId };
}
function copyDestination(d: { chatId: string; threadId: string }, format: 'json' | 'env' | 'yaml') {
  const data = { TELEGRAM_CHAT_ID: d.chatId, ...(d.threadId ? { TELEGRAM_THREAD_ID: d.threadId } : {}) };
  const output = format === 'json' ? JSON.stringify(data, null, 2) : Object.entries(data).map(([k,v]) => format === 'env' ? k + '=' + v : k + ': ' + JSON.stringify(v)).join('\n');
  void copy(output, format.toUpperCase());
}

function onSelectMethod(method: Parameters<typeof selectMethod>[0]) {
  selectMethod(method);
  mobileSection.value = 'builder';
  resultTab.value = 'request';
}

function setMobileSection(section: (typeof mobileSections)[number]['id']) {
  mobileSection.value = section;
  if (section === 'builder') resultTab.value = 'request';
  if (section === 'results') resultTab.value = 'response';
}

async function submitAndShowResult() {
  requestOwner.value = token.value;
  const pendingRequest = submit();
  await nextTick();
  if (response.value.status === 'loading') setMobileSection('results');
  await pendingRequest;
}

function onLogoClick(event: MouseEvent) {
  if (!navigateOnClick(event)) return;
  goHome();
  mobileSection.value = 'methods';
}
const theme = ref(localStorage.getItem('bot-studio.theme') || 'system');
const systemDark = window.matchMedia('(prefers-color-scheme: dark)');
const systemPrefersDark = ref(systemDark.matches);

const resolvedTheme = computed(() =>
  theme.value === 'system' ? (systemPrefersDark.value ? 'dark' : 'light') : theme.value,
);
const themeIcon = computed(() =>
  theme.value === 'dark' ? Moon : theme.value === 'light' ? Sun : Monitor,
);
const themeLabel = computed(() =>
  theme.value === 'dark' ? tr('Dark', '深色') : theme.value === 'light' ? tr('Light', '浅色') : tr('System', '跟随系统'),
);

const themeOrder = ['system', 'light', 'dark'];
function cycleTheme() {
  const index = themeOrder.indexOf(theme.value);
  theme.value = themeOrder[(index + 1) % themeOrder.length];
}

function handleSystemThemeChange(event: MediaQueryListEvent) {
  systemPrefersDark.value = event.matches;
}

const privacyNoticeOpen = ref(false);

const fatalError = ref(false);
onErrorCaptured((error) => {
  console.error(error);
  fatalError.value = true;
  return false;
});
function reloadPage() {
  window.location.reload();
}

watch(theme, () => {
  localStorage.setItem('bot-studio.theme', theme.value);
});

watchEffect(() => {
  document.documentElement.dataset.theme = resolvedTheme.value;
  document.documentElement.dataset.themeMode = theme.value;
});

onMounted(async () => {
  systemDark.addEventListener('change', handleSystemThemeChange);
  if (!getCookie(PRIVACY_NOTICE_COOKIE)) {
    privacyNoticeOpen.value = true;
  }
  await loadSchema();
  if (selected.value || notFound.value) mobileSection.value = 'builder';
});

onUnmounted(() => {
  systemDark.removeEventListener('change', handleSystemThemeChange);
});
</script>

<template>
  <div class="app-shell">
    <ToastStack :notices="notices" />
    <PrivacyNoticeModal v-model:open="privacyNoticeOpen" :language="language" />

    <header
      class="border-ink-950/8 dark:border-paper-50/8 sticky top-0 z-30 border-b bg-(--page-bg)/90 px-4 py-3 sm:px-6"
    >
      <div class="mx-auto flex w-full max-w-[1680px] flex-row items-center justify-between gap-3">
        <a
          :href="homeHref"
          class="group focus-visible:ring-signal-blue/15 dark:focus-visible:ring-signal-blueDark/25 flex min-w-0 items-center gap-3 rounded-lg transition focus:outline-none focus-visible:ring-4"
          :aria-label="tr('Bot Studio home', 'Bot Studio 首页')"
          @click="onLogoClick"
        >
          <div class="relative shrink-0">
            <span
              class="bg-signal-blue/10 dark:bg-signal-blueDark/15 absolute inset-0 -z-10 rounded-xl"
              aria-hidden="true"
            />
            <div
              class="bg-signal-blue text-paper-50 dark:bg-signal-blueDark relative grid h-10 w-10 place-items-center rounded-xl transition-transform duration-200 group-hover:scale-[1.03]"
            >
              <Bot class="h-6 w-6" />
            </div>
          </div>
          <div class="flex min-w-0 items-baseline gap-1.5">
            <h1
              class="from-ink-950 via-ink-950 to-signal-blueHover dark:from-paper-50 dark:via-paper-50 dark:to-signal-blueBright min-w-0 truncate bg-linear-to-r bg-clip-text text-xl font-black tracking-normal text-transparent"
            >
              Bot Studio
            </h1>
            <span
              class="text-ink-700 dark:text-paper-300 hidden shrink-0 font-mono text-xs font-bold sm:inline"
            >
              v{{ appVersion }}
            </span>
          </div>
        </a>

        <div class="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button type="button" class="icon-button" :aria-label="tr('Switch language', '切换语言')" @click="language = language === 'en' ? 'zh-CN' : 'en'">{{ language === 'en' ? '中' : 'EN' }}</button>
          <button
            type="button"
            class="group/theme icon-button relative"
            :aria-label="tr(`Theme: ${themeLabel}. Click to switch.`, `主题：${themeLabel}。点击切换。`)"
            :title="tr(`Theme: ${themeLabel}. Click to switch.`, `主题：${themeLabel}。点击切换。`)"
            @click="cycleTheme"
          >
            <component :is="themeIcon" class="h-4 w-4" />
            <span
              role="tooltip"
              class="border-ink-950/8 bg-paper-50 text-ink-950 shadow-soft dark:border-paper-50/8 dark:bg-navy-800 dark:text-paper-50 dark:shadow-darkSoft pointer-events-none absolute top-full left-1/2 z-40 mt-2 -translate-x-1/2 translate-y-1 rounded-md border px-2 py-1 text-xs font-bold whitespace-nowrap opacity-0 transition duration-150 group-hover/theme:translate-y-0 group-hover/theme:opacity-100 group-focus-visible/theme:translate-y-0 group-focus-visible/theme:opacity-100"
            >
              {{ themeLabel }}
            </span>
          </button>
          <button
            type="button"
            class="icon-button"
            :title="tr('Privacy & security notice', '隐私与安全说明')"
            :aria-label="tr('Privacy & security notice', '隐私与安全说明')"
            @click="privacyNoticeOpen = true"
          >
            <TriangleAlert class="h-4 w-4" />
          </button>
          <a
            class="icon-button"
            href="https://github.com/hongyu530/bot-studio-cn"
            target="_blank"
            rel="noreferrer"
            title="telefunction"
            :aria-label="tr('View Bot Studio source on GitHub', '在 GitHub 查看 Bot Studio 源码')"
          >
            <CodeXml class="h-4 w-4" />
          </a>
        </div>
      </div>
    </header>

    <nav
      class="border-ink-950/8 dark:border-paper-50/8 sticky top-[65px] z-20 mx-auto grid w-full max-w-[1680px] grid-cols-3 gap-1 border-b bg-(--page-bg)/95 px-3 py-2 backdrop-blur-md xl:hidden"
      :aria-label="tr('Workspace sections', '工作区分区')"
    >
      <button
        v-for="section in mobileSections"
        :key="section.id"
        type="button"
        class="rounded-lg px-3 py-2.5 text-xs font-semibold transition"
        :class="
          mobileSection === section.id
            ? 'bg-paper-50 text-signal-blueHover dark:bg-navy-800 dark:text-signal-blueBright shadow-sm'
            : 'text-ink-700 dark:text-paper-300'
        "
        :aria-pressed="mobileSection === section.id"
        @click="setMobileSection(section.id)"
      >
        {{ tr(section.label, section.id === 'methods' ? '方法' : section.id === 'builder' ? '请求' : '响应') }}
      </button>
    </nav>

    <main
      v-if="fatalError"
      class="mx-auto flex w-full max-w-[1680px] flex-col items-center gap-3 p-10 text-center"
    >
      <TriangleAlert class="text-signal-red h-8 w-8" />
      <h2 class="text-2xl leading-none font-black tracking-normal">{{ tr('Something went wrong', '发生错误') }}</h2>
      <p class="text-ink-700 dark:text-paper-300 max-w-md text-sm leading-7">
        {{ tr("Bot Studio hit an unexpected error and can't continue safely. Reloading should fix it.", '发生意外错误，无法安全继续。请重新加载页面。') }}
      </p>
      <button
        type="button"
        class="border-signal-blue from-signal-blue to-signal-blueHover text-paper-50 hover:shadow-glow dark:border-signal-blueDark dark:from-signal-blueDark dark:to-signal-blueBright dark:hover:shadow-glowDark mt-2 inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border bg-linear-to-r px-4 font-black transition-all duration-200 ease-out hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]"
        @click="reloadPage"
      >
        {{ tr('Reload', '重新加载') }}
      </button>
    </main>

    <main
      v-else
      class="mx-auto grid w-full max-w-[1680px] grid-cols-1 items-start gap-4 p-3 sm:gap-5 sm:p-5 xl:grid-cols-[17rem_minmax(0,1.45fr)_minmax(22rem,0.9fr)] xl:p-6"
    >
      <MethodSidebar
        v-model:search="search"
        v-model:category="category"
        :language="language"
        :class="mobileSection === 'methods' ? '' : 'hidden xl:block'"
        :categories="categories"
        :methods="filteredMethods"
        :selected-name="selected?.name"
        :loading="loadingSchema"
        @select="onSelectMethod"
      />

      <section :class="[mobileSection === 'builder' ? '' : 'hidden xl:block', 'panel p-4 sm:p-6']">
        <NotFoundView
          v-if="notFound"
          :language="language"
          :path="notFoundPath"
          :suggestions="notFoundSuggestions"
          @select="onSelectMethod"
        />
        <template v-else>
          <div class="border-ink-950/8 dark:border-paper-50/8 border-b pb-5">
            <div class="flex min-w-0 items-start justify-between gap-3">
              <div class="min-w-0">
                <p class="section-kicker mb-2">{{ tr('Method workspace', '方法工作区') }}</p>
                <h2
                  class="text-2xl leading-tight font-bold tracking-tight wrap-break-word sm:text-3xl"
                >
                  {{ selected?.name || tr('Select a method', '请选择 API 方法') }}
                </h2>
                <ExpandableText
                  :language="language"
                  tag="p"
                  class="text-ink-700 dark:text-paper-300 mt-3 max-w-4xl text-sm leading-7"
                  :text="
                    (language !== 'en' && selected ? methodNamesZh[selected.name] + '。' : '') + (selected ? schemaText(selected) :
                    tr('Search or browse the generated Telegram Bot API schema, then choose a method to build a request.', '搜索或浏览 Telegram Bot API，选择方法以构建请求。'))
                  "
                  :lines="3"
                />
              </div>
              <a
                class="icon-button"
                :href="
                  selected?.officialUrl || schema?.source || 'https://core.telegram.org/bots/api'
                "
                target="_blank"
                rel="noreferrer"
                :title="tr('Official docs', '官方文档')"
              >
                ↗
              </a>
            </div>
          </div>

          <TokenBox v-model="token" :method-name="selected?.name" :language="language" />
          <section class="mt-4 rounded-xl border p-3">
            <h3 class="text-sm font-bold">{{ tr('Bot profiles', '多 Bot 配置') }}</h3>
            <p class="mt-1 text-xs">{{ tr('Profiles stay in memory until this page closes or reloads.', '配置仅保存在当前页面内存中，关闭或刷新页面后清除。') }}</p>
            <fieldset :disabled="response.status === 'loading'" class="mt-2 flex flex-wrap gap-2">
              <select v-model="activeProfile" class="rounded border p-2" @change="switchProfile">
                <option value="">{{ tr('Select profile', '选择配置') }}</option>
                <option v-for="p in profiles" :key="p.name" :value="p.name">{{ p.name }}</option>
              </select>
              <input v-model="profileName" class="rounded border p-2" :placeholder="tr('Profile name', '配置名称')" />
              <button type="button" class="rounded border p-2" :disabled="!profileName.trim() || !token.trim()" @click="saveProfile">{{ tr('Save in memory', '保存到内存') }}</button>
              <button type="button" class="rounded border p-2" :disabled="!activeProfile" @click="removeProfile">{{ tr('Remove', '删除') }}</button>
            </fieldset>
          </section>

          <section class="mt-5 rounded-xl border p-3">
            <h3 class="text-sm font-bold">{{ tr('Quick notification setup', '通知快速配置') }}</h3>
            <div class="mt-2 flex flex-wrap gap-2">
              <button
v-for="item in quickMethods" :key="item.name" type="button"
                class="rounded-lg border px-3 py-2 text-xs font-semibold"
                :disabled="loadingSchema || response.status === 'loading'"
                @click="openQuickMethod(item.name)">
                {{ tr(item.en, item.zh) }}
              </button>
            </div>
            <p class="mt-2 text-xs leading-5">
              {{ tr('Check webhook first. Only inspect updates if no webhook or other polling client is active. Do not set an offset to acknowledge updates.', '先检查 Webhook。仅在没有 Webhook 或其他轮询客户端时查看更新，不要设置 offset 确认更新。') }}
            </p>
          </section>

          <section v-if="destinations.length && destinationOwner === token" class="mt-4 rounded-xl border p-3">
            <h3 class="text-sm font-bold">{{ tr('Discovered destinations', '已发现的聊天与话题') }}</h3>
            <p class="mt-1 text-xs">{{ tr('From available updates only; exports omit the token.', '仅来自当前可用更新；导出不包含 Token。') }}</p>
            <div v-for="d in destinations" :key="d.chatId + ':' + d.threadId" class="mt-3 break-all rounded-lg border p-2 text-xs">
              <strong>{{ d.title }}</strong>
              <p>Chat ID: {{ d.chatId }} <span v-if="d.threadId"> · Thread ID: {{ d.threadId }}</span></p>
              <div class="mt-2 flex flex-wrap gap-2">
                <button type="button" class="rounded border px-2 py-1" @click="copy(d.chatId, 'Chat ID')">Chat ID {{ tr('Copy', '复制') }}</button>
                <button v-if="d.threadId" type="button" class="rounded border px-2 py-1" @click="copy(d.threadId, 'Thread ID')">Thread ID {{ tr('Copy', '复制') }}</button>
                <button type="button" class="rounded border px-2 py-1" :disabled="response.status === 'loading'" @click="useDestination(d)">{{ tr('Prepare test', '准备测试通知') }}</button>
                <button v-for="format in (['json', 'env', 'yaml'] as const)" :key="format" type="button" class="rounded border px-2 py-1" @click="copyDestination(d, format)">{{ format.toUpperCase() }}</button>
              </div>
            </div>
          </section>

          <form class="mt-5" @submit.prevent="submitAndShowResult">
            <ParameterForm v-model="values" :language="language" :method="selected" :schema="schema" />

            <div
              v-if="formError"
              class="border-signal-red/30 bg-signal-red/10 text-signal-red mt-4 rounded-lg border p-3 text-sm font-semibold"
            >
              {{ formError }}
            </div>

            <div class="mt-5 flex flex-col gap-2 sm:flex-row">
              <button
                class="border-signal-blue from-signal-blue to-signal-blueHover text-paper-50 hover:shadow-glow dark:border-signal-blueDark dark:from-signal-blueDark dark:to-signal-blueBright dark:hover:shadow-glowDark inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border bg-linear-to-r px-4 font-black transition-all duration-200 ease-out hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] disabled:hover:translate-y-0 disabled:hover:shadow-none"
                type="submit"
                :disabled="!selected || response.status === 'loading'"
              >
                <Send class="h-4 w-4" />
                {{ response.status === 'loading' ? tr('Sending...', '发送中…') : tr('Submit to Telegram', '发送至 Telegram') }}
              </button>
            </div>
          </form>
        </template>
      </section>

      <ResultRail
        v-model:request-json="requestJson"
        v-model:active-tab="resultTab"
        :language="language"
        :class="mobileSection === 'results' ? '' : 'hidden xl:block'"
        :request-error="requestJsonError"
        :response="displayResponse"
        @copy-request="copy(requestJson, 'Request JSON')"
        @copy-response="
          displayResponse.payload &&
          copy(JSON.stringify(displayResponse.payload, null, 2), 'Response JSON')
        "
      />
    </main>

    <footer
      class="text-ink-700 dark:text-paper-300 mx-auto mt-5 flex w-full max-w-[1680px] flex-col items-center justify-center gap-2 px-6 pb-5 text-center text-xs font-medium sm:flex-row sm:justify-between sm:text-left"
    >
      <div>
        {{ tr('Powered by', '原项目作者') }}
        <a
          class="text-signal-blueHover dark:text-signal-blueDark dark:hover:text-signal-blueBright font-black hover:underline"
          href="https://github.com/telefunction"
          target="_blank"
          rel="noreferrer"
          :aria-label="tr('Telefunction on GitHub', '在 GitHub 查看 Telefunction')"
        >
          @Telefunction
        </a>
      </div>

      <div
        class="flex flex-nowrap items-center justify-center gap-2 font-mono text-xs tracking-normal whitespace-nowrap uppercase"
      >
        <span>{{ schema?.methodCount || 0 }} {{ tr('methods', '个方法') }}</span>
        <span>·</span>
        <span>{{ schema?.typeCount || 0 }} {{ tr('types', '种类型') }}</span>
      </div>
    </footer>
  </div>
</template>
