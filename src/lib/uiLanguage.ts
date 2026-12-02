import { ref } from 'vue';
export const uiLanguage = ref(localStorage.getItem('bot-studio.language') === 'en' ? 'en' : 'zh-CN');
export const uiText = (en: string, zh: string) => uiLanguage.value === 'en' ? en : zh;
