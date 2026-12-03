import { methodNamesZh } from '@/lib/methodNamesZh';
import { schemaText, uiText } from '@/lib/uiLanguage';
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import type {
  Notice,
  ParamValue,
  ResponseState,
  TelegramMethod,
  TelegramSchema,
} from '@/types/schema';
import {
  buildPreviewPayload,
  buildRequestInitFromPayload,
  dangerousMethods,
  defaultValues,
  fileParamValue,
  inferKind,
  jsonForDisplay,
  missingRequiredFromPayload,
  normalizeToken,
  parseRequestJson,
  suggestMethods,
} from '@/lib/telegram';

export function useTelegramStudio() {
  const schema = ref<TelegramSchema | null>(null);
  const selected = ref<TelegramMethod | null>(null);
  const values = ref<Record<string, ParamValue>>({});
  const requestJson = ref('{}');
  const requestJsonError = ref('');
  const token = ref('');
  const search = ref('');
  const category = ref('All');
  const formError = ref('');
  const loadingSchema = ref(true);
  const response = ref<ResponseState>({ status: 'waiting', payload: null, error: '' });
  const notices = ref<Notice[]>([]);
  let noticeId = 0;
  let requestGeneration = 0;
  let controller: AbortController | undefined;
  watch([token, selected], () => {
    requestGeneration++;
    controller?.abort();
    response.value = { status: 'waiting', payload: null, error: '' };
  }, { flush: 'sync' });

  const categories = computed(() => [
    'All',
    ...new Set((schema.value?.methods ?? []).map((method) => method.category)),
  ]);

  const filteredMethods = computed(() => {
    const query = search.value.trim().toLowerCase();
    return (schema.value?.methods ?? []).filter((method) => {
      const categoryMatch = category.value === 'All' || method.category === category.value;
      const queryMatch =
        !query ||
        method.name.toLowerCase().includes(query) ||
        (methodNamesZh[method.name] || '').toLowerCase().includes(query) ||
        method.description.toLowerCase().includes(query) ||
        (method.descriptionZh || '').toLowerCase().includes(query) ||
        method.parameters.some((parameter) => parameter.name.toLowerCase().includes(query) ||
          (parameter.descriptionZh || '').toLowerCase().includes(query));
      return categoryMatch && queryMatch;
    });
  });

  let syncingFromRequest = false;
  let syncingFromValues = false;

  const knownParameterNames = computed(
    () => new Set((selected.value?.parameters ?? []).map((parameter) => parameter.name)),
  );

  function readRequestPayload() {
    const payload = parseRequestJson(requestJson.value);
    requestJsonError.value = '';
    return payload;
  }

  function valueFromRequest(
    parameter: TelegramMethod['parameters'][number],
    value: unknown,
  ): ParamValue {
    const kind = inferKind(parameter);
    if (kind === 'boolean') {
      if (typeof value === 'boolean') return value;
      if (typeof value === 'string') return value.trim().toLowerCase() === 'true';
      return Boolean(value);
    }

    if (kind === 'file') {
      const current = values.value[parameter.name];
      if (current && typeof current === 'object' && current.mode === 'file' && current.file)
        return current;
      return {
        mode: 'text',
        text: value === undefined || value === null ? '' : String(value),
        file: null,
      };
    }

    if (value === undefined || value === null) return '';
    return typeof value === 'object' ? jsonForDisplay(value) : String(value);
  }

  function payloadForSubmit() {
    const payload = readRequestPayload();
    for (const parameter of selected.value?.parameters ?? []) {
      if (inferKind(parameter) !== 'file') continue;
      const fileValue = fileParamValue(values.value[parameter.name]);
      if (fileValue instanceof File) payload[parameter.name] = fileValue;
    }
    return payload;
  }

  function syncRequestFromValues() {
    if (syncingFromRequest || requestJsonError.value) return;
    syncingFromValues = true;

    try {
      const formPayload = buildPreviewPayload(selected.value, values.value);
      const base = readRequestPayload();

      for (const name of knownParameterNames.value) {
        if (Object.hasOwn(formPayload, name)) {
          base[name] = formPayload[name];
        } else {
          delete base[name];
        }
      }

      requestJson.value = jsonForDisplay(base);
      requestJsonError.value = '';
    } finally {
      syncingFromValues = false;
    }
  }

  function syncValuesFromRequest() {
    if (syncingFromValues || !selected.value) return;

    let payload: Record<string, unknown>;
    try {
      payload = readRequestPayload();
    } catch (error) {
      requestJsonError.value = uiText(error instanceof Error ? error.message : 'Invalid request JSON.', '请求 JSON 格式无效。');
      return;
    }

    syncingFromRequest = true;
    try {
      const nextValues = { ...values.value };
      for (const parameter of selected.value.parameters) {
        if (Object.hasOwn(payload, parameter.name)) {
          nextValues[parameter.name] = valueFromRequest(parameter, payload[parameter.name]);
        } else {
          nextValues[parameter.name] = defaultValues(selected.value)[parameter.name];
        }
      }
      values.value = nextValues;
      requestJsonError.value = '';
    } finally {
      syncingFromRequest = false;
    }
  }

  watch(values, syncRequestFromValues, { deep: true });
  watch(requestJson, syncValuesFromRequest);

  // SEO / deep-link support: methods live at a URL of the form `/methodName`
  // (one path segment deep, resolved relative to wherever the app is hosted -
  // see the <a :href="method.name"> links in MethodSidebar.vue). These
  // helpers translate between that URL segment and a schema method, and keep
  // <title>/<meta name="description"> in sync with the current selection.
  const metaDescriptionEl =
    typeof document !== 'undefined' ? document.querySelector('meta[name="description"]') : null;
  const defaultTitle = typeof document !== 'undefined' ? document.title : 'Bot Studio';
  const defaultDescription = metaDescriptionEl?.getAttribute('content') ?? '';

  // The app is built with a relative `base` (see vite.config.ts) so the same
  // docs/ output works whether it's served from a domain root or, as on
  // GitHub Pages project sites, from a one-segment subpath like
  // `/bot-studio/`. window.location.pathname always includes that subpath,
  // so splitting it directly would count `/bot-studio/getUpdates` as two
  // segments and misreport a real method page as an unmatched (404) route.
  // The entry <script type="module"> tag's resolved `src` always lives one
  // directory below the app root (assets/<name>.js, see the
  // `assetFileNames` config below), so walking up one level from it gives
  // the deployed root regardless of what subpath it's hosted under.
  const appBasePathname = (() => {
    if (typeof document === 'undefined') return '/';
    const script = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
    if (!script) return '/';
    return new URL('..', script.src).pathname;
  })();

  function pathSegments(pathname: string): string[] {
    const relative = pathname.startsWith(appBasePathname)
      ? pathname.slice(appBasePathname.length)
      : pathname;
    return relative
      .split('/')
      .filter(Boolean)
      .map((segment) => {
        try {
          return decodeURIComponent(segment);
        } catch {
          return segment;
        }
      });
  }

  // A non-empty segment that matches no method is a genuine 404 (as opposed
  // to the root path, where "no method" just means the landing state).
  const unresolvedPath = ref('');
  const notFound = computed(
    () => !loadingSchema.value && !!unresolvedPath.value && !selected.value,
  );
  const notFoundSuggestions = computed(() =>
    notFound.value ? suggestMethods(schema.value?.methods ?? [], unresolvedPath.value) : [],
  );

  // On a 404, ResultRail's Response panel doubles as the error display: it
  // gets a synthetic payload shaped like a real Telegram API error instead of
  // the actual (unused) request/response cycle, so the same "HTTP xxx" pill
  // and JSON-highlighted pane used for a real failed call apply here too.
  const displayResponse = computed<ResponseState>(() =>
    notFound.value
      ? {
          status: 'HTTP 404',
          payload: {
            ok: false,
            error_code: 404,
            description: `Bad Request: method "${unresolvedPath.value}" not found`,
          },
          error: '',
        }
      : response.value,
  );

  function syncSelectionFromLocation() {
    // A method only lives exactly one path segment deep (see the comment
    // above). A deeper path like `/ssss/sendMessage` must never resolve to
    // `sendMessage` just because it's the last segment - treat it as an
    // unmatched route (404) and show the full path, not just its tail.
    const segments = pathSegments(window.location.pathname);
    const name = segments.length === 1 ? segments[0] : segments.join('/');
    unresolvedPath.value = name;
    const method =
      segments.length === 1
        ? ((schema.value?.methods ?? []).find((candidate) => candidate.name === segments[0]) ??
          null)
        : null;
    selectMethod(method);
    if (!method && name && typeof document !== 'undefined') {
      document.title = uiText('Not found · Bot Studio', '未找到方法 · Bot Studio');
      metaDescriptionEl?.setAttribute('content', `No Telegram Bot API method matches "${name}".`);
    }
  }

  // Used by the header logo/title link: same end state as landing on the bare
  // root path, but driven directly instead of re-parsing window.location (the
  // caller already pushed the new URL itself, mirroring MethodSidebar.vue).
  function goHome() {
    unresolvedPath.value = '';
    selectMethod(null);
  }

  function updateDocumentMeta(method: TelegramMethod | null) {
    if (typeof document === 'undefined') return;
    document.title = method ? `${method.name} · Bot Studio` : defaultTitle;
    if (metaDescriptionEl) {
      metaDescriptionEl.setAttribute(
        'content',
        method
          ? schemaText(method) ||
              `Build and test the Telegram Bot API "${method.name}" method with Bot Studio.`
          : defaultDescription,
      );
    }
  }

  function handlePopState() {
    // The browser has already updated location.pathname for us (back/forward
    // navigation); just resync in-memory state to match.
    syncSelectionFromLocation();
  }

  onMounted(() => {
    window.addEventListener('popstate', handlePopState);
  });

  onUnmounted(() => {
    window.removeEventListener('popstate', handlePopState);
  });

  function notify(tone: Notice['tone'], title: string, message: string) {
    const notice = { id: ++noticeId, tone, title, message };
    notices.value = [notice, ...notices.value].slice(0, 4);
    window.setTimeout(() => {
      notices.value = notices.value.filter((item) => item.id !== notice.id);
    }, 4200);
  }

  function selectMethod(method: TelegramMethod | null) {
    selected.value = method;
    values.value = defaultValues(method);
    requestJson.value = jsonForDisplay(buildPreviewPayload(method, values.value));
    requestJsonError.value = '';
    formError.value = '';
    response.value.status = 'waiting';
    response.value.payload = null;
    response.value.error = '';
    updateDocumentMeta(method);
  }

  async function loadSchema() {
    loadingSchema.value = true;
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}schema/bot-api.json`, {
        cache: 'no-store',
      });
      if (!res.ok) throw new Error(uiText(`Failed to fetch schema (HTTP ${res.status}).`, `获取接口定义失败（HTTP ${res.status}）。`));
      const nextSchema = (await res.json()) as TelegramSchema;
      if (!Array.isArray(nextSchema.methods) || nextSchema.methods.length === 0)
        throw new Error(uiText('No Telegram methods found.', '未找到 Telegram API 方法。'));
      schema.value = nextSchema;
      // Deep-link support: if the page was loaded (or hard-refreshed) at
      // `/methodName`, land on that method already selected instead of
      // resetting to "no selection".
      syncSelectionFromLocation();
    } catch (error) {
      notify(
        'error',
        uiText('Failed to load schema', '加载接口定义失败'),
        error instanceof Error ? error.message : uiText('Could not load the Telegram Bot API schema.', '无法加载 Telegram Bot API 定义。'),
      );
    } finally {
      loadingSchema.value = false;
    }
  }

  async function submit() {
    formError.value = '';
    const cleanToken = normalizeToken(token.value);
    if (!selected.value) {
      formError.value = uiText('Choose a method first.', '请先选择方法。');
      return;
    }
    if (!/^[0-9]+:[A-Za-z0-9_-]+$/.test(cleanToken)) {
      formError.value = uiText('A valid Bot token is required.', '请输入有效的 Bot Token。');
      return;
    }

    let requestPayload: Record<string, unknown>;
    try {
      requestPayload = payloadForSubmit();
    } catch (error) {
      formError.value = uiText(error instanceof Error ? error.message : 'Invalid request JSON.', '请求 JSON 格式无效。');
      requestJsonError.value = formError.value;
      notify('warning', uiText('Invalid request JSON', '请求 JSON 无效'), formError.value);
      return;
    }

    const missing = missingRequiredFromPayload(selected.value, requestPayload);
    if (missing.length) {
      formError.value = `${uiText('Required parameter missing', '缺少必填参数')}: ${missing.map((item) => item.name).join(', ')}`;
      notify('warning', uiText('Missing parameters', '缺少参数'), formError.value);
      return;
    }

    if (
      dangerousMethods.has(selected.value.name) &&
      !window.confirm(uiText(`${selected.value.name} can change bot or chat state. Continue?`, `${selected.value.name} 可能改变 Bot 或聊天状态，是否继续？`))
    )
      return;

    const requestMethod = selected.value.name;
    const requestToken = token.value;
    if (response.value.status === 'loading') return;
    const generation = ++requestGeneration;
    controller = new AbortController();
    response.value.status = 'loading';
    response.value.payload = null;
    response.value.error = '';

    try {
      const res = await fetch(`https://api.telegram.org/bot${cleanToken}/${requestMethod}`, {
        method: 'POST',
        ...buildRequestInitFromPayload(requestPayload),
        signal: controller.signal,
        redirect: 'error',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
      });
      const text = await res.text();
      let payload: unknown;
      try {
        payload = JSON.parse(text);
      } catch {
        payload = { ok: false, description: text };
      }
      if (generation !== requestGeneration || token.value !== requestToken || selected.value?.name !== requestMethod) return;
      response.value.payload = payload;
      const telegramOk =
        typeof payload === 'object' &&
        payload &&
        'ok' in payload &&
        Boolean((payload as { ok?: unknown }).ok);
      response.value.status = telegramOk ? 'ok' : `HTTP ${res.status}`;
      notify(
        response.value.status === 'ok' ? 'success' : 'error',
        response.value.status === 'ok' ? uiText('Request succeeded', '请求成功') : uiText('Telegram returned an error', 'Telegram 返回错误'),
        response.value.status,
      );
    } catch {
      if (generation !== requestGeneration || token.value !== requestToken || selected.value?.name !== requestMethod) return;
      response.value.status = 'failed';
      response.value.error = uiText('Telegram request failed. Check network connectivity and token.', 'Telegram 请求失败，请检查网络连接和 Token。');
      notify('error', uiText('Request failed', '请求失败'), response.value.error);
    } finally {
      if (generation === requestGeneration) controller = undefined;
    }
  }

  async function copy(text: string, label: string) {
    try {
      await navigator.clipboard.writeText(text);
      notify('success', uiText('Copied', '已复制'), uiText(`${label} copied to clipboard.`, `${label} 已复制到剪贴板。`));
    } catch (error) {
      notify(
        'error',
        uiText('Copy failed', '复制失败'),
        uiText(error instanceof Error ? error.message : `Could not copy ${label.toLowerCase()}.`, `无法复制 ${label}。`),
      );
    }
  }

  return {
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
    notFoundPath: unresolvedPath,
    notFoundSuggestions,
    loadSchema,
    goHome,
    selectMethod,
    submit,
    copy,
  };
}
