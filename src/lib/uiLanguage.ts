import { ref } from 'vue';
export const uiLanguage = ref(localStorage.getItem('bot-studio.language') === 'en' ? 'en' : 'zh-CN');
export const uiText = (en: string, zh: string) => uiLanguage.value === 'en' ? en : zh;
export const schemaText = (item: { description: string; descriptionZh?: string }) =>
  uiLanguage.value === 'en' ? item.description : item.descriptionZh || item.description;

const categoryNamesZh: Record<string, string> = {
  'All': '全部',
  'Getting updates': '获取更新',
  'Available types': '可用类型',
  'Available methods': '可用方法',
  'Updating messages': '更新消息',
  'Stickers': '贴纸',
  'Rich messages': '富媒体消息',
  'Inline mode': '内联模式',
  'Payments': '支付',
  'Telegram Passport': 'Telegram Passport',
  'Games': '游戏',
};
export const categoryText = (category: string) =>
  uiLanguage.value === 'en' ? category : categoryNamesZh[category] || category;
