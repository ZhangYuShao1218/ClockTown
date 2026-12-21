import React from 'react';
import OfficialApp from './official/App';
import { I18nProvider } from './official/utils/i18n';
import { usePageMeta } from '../../hooks/usePageMeta';
import './official/index.css';
import './official/print.css';

export const ScriptTool: React.FC = () => {
  usePageMeta({
    title: '劇本製作工具｜ClockTown 鐘樓鎮 - 血染鐘樓',
    description:
      '血染鐘樓自訂劇本編輯器：自由搭配角色、編輯夜晚順序與相剋規則、支援 AI 生成與標準 JSON 匯入匯出。',
    canonicalPath: '/script-tool',
  });

  return (
    <I18nProvider>
      <OfficialApp />
    </I18nProvider>
  );
};

export default ScriptTool;
