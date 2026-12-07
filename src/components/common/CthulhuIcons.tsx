import React from 'react';

interface IconProps {
  className?: string;
}

/** 古老沙漏（計時器） */
export const HourglassIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M6.5 3.5h11M6.5 20.5h11" />
    <path d="M8 3.5c0 4 4 6.5 4 8.5s-4 4.5-4 8.5" />
    <path d="M16 3.5c0 4-4 6.5-4 8.5s4 4.5 4 8.5" />
    <path d="M9.5 18.5h5" strokeOpacity="0.7" />
    <circle cx="12" cy="14.5" r="0.6" fill="currentColor" />
  </svg>
);

/** 古老鐘樓吊鐘（音效開啟） */
export const BellSoundOnIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M12 3v1.5" />
    <path d="M7.5 11.5c0-3 2-5.5 4.5-5.5s4.5 2.5 4.5 5.5c0 3.2 1.2 4.8 2 5.5H5.5c.8-.7 2-2.3 2-5.5z" />
    <path d="M10 17a2 2 0 004 0" />
    <path d="M19.5 8.5c.9 1.3.9 3.7 0 5" strokeOpacity="0.75" />
    <path d="M4.5 8.5c-.9 1.3-.9 3.7 0 5" strokeOpacity="0.75" />
  </svg>
);

/** 靜音吊鐘（音效關閉） */
export const BellSoundOffIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M7.5 11.5c0-3 2-5.5 4.5-5.5s4.5 2.5 4.5 5.5c0 3.2 1.2 4.8 2 5.5H5.5c.8-.7 2-2.3 2-5.5z" opacity="0.55" />
    <path d="M10 17a2 2 0 004 0" opacity="0.55" />
    <path d="M4 4l16 16" className="text-red-400" stroke="currentColor" />
  </svg>
);

/** 羊皮紙與羽毛筆（文字戰報） */
export const ParchmentQuillIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M6 4.5h9.5l3 3V19a1.5 1.5 0 01-1.5 1.5H6A1.5 1.5 0 014.5 19V6A1.5 1.5 0 016 4.5z" />
    <path d="M8 9.5h5M8 13h6M8 16.5h3.5" strokeOpacity="0.75" />
    <path d="M19.5 4.5c-2.5.5-4.5 2.5-5.5 5.5l1.5 1.5c3-1 5-3 5.5-5.5l-1.5-1.5z" />
  </svg>
);

/** 秘術骨骰（Roll 點） */
export const EldritchDiceIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M12 2.5L20 7v10l-8 4.5L4 17V7l8-4.5z" />
    <path d="M12 2.5v9.5m0 0l8-5m-8 5L4 7m8 5v9.5" strokeOpacity="0.6" />
    <circle cx="12" cy="8.5" r="0.8" fill="currentColor" />
  </svg>
);

/** 神秘羅盤（抽座位） */
export const OccultCompassIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M15.2 8.8l-2 4.8-4.4 1.6 1.8-4.6 4.6-1.8z" />
    <path d="M12 2v1.5M12 20.5V22M2 12h1.5M20.5 12H22" strokeOpacity="0.65" />
  </svg>
);

/** 古老蠟封 / 標記（插入座位） */
export const WaxSealIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M12 3.5c1.8 0 2.5 1.3 4 1.5s2.8-.2 3.5 1.2-.2 2.7.5 4 .8 2.6-.2 3.8-1.5 2-1.8 3.5-1.5 2.3-3 2.1-2.3-.9-3-.9-1.5.7-3 .9-2.7-.6-3-2.1-1-2.3-1.8-3.5-.9-2.5-.2-3.8-.2-2.6.5-4 2-1 3.5-1.2 2.2-1.5 4-1.5z" />
    <circle cx="12" cy="12" r="3.5" strokeOpacity="0.75" />
  </svg>
);

/** 羊皮卷畫軸（傳送圖片） */
export const ScrollImageIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
    <path d="M5.5 16.5l4-4.5 3 3 2.5-2.5 3.5 4" />
    <circle cx="9" cy="9" r="1.2" />
  </svg>
);

/** 克蘇魯觸手 / 邪眼（選單或主題符號） */
export const EldritchEyeIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M2.5 12s3.8-6 9.5-6 9.5 6 9.5 6-3.8 6-9.5 6-9.5-6-9.5-6z" />
    <ellipse cx="12" cy="12" rx="1.6" ry="3.2" fill="currentColor" />
  </svg>
);

/** 古老魔典（魔典快照） */
export const GrimoireTomeIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M5 4.5A2.5 2.5 0 017.5 2H19v17H7.5A2.5 2.5 0 005 21.5V4.5z" />
    <path d="M5 19.5A2.5 2.5 0 017.5 17H19v4.5H7.5A2.5 2.5 0 015 19.5z" />
    <path d="M8.5 2v15" strokeOpacity="0.55" />
    <path d="M10.2 9.5s1.5-2.2 3.8-2.2 3.8 2.2 3.8 2.2-1.5 2.2-3.8 2.2-3.8-2.2-3.8-2.2z" />
    <circle cx="14" cy="9.5" r="0.9" fill="currentColor" />
  </svg>
);

/** 笑臉面具（講笑話） */
export const JokeMaskIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M5 4h14v7.5c0 4.8-3.2 8.2-7 9.5-3.8-1.3-7-4.7-7-9.5V4z" />
    <path d="M8.5 9.5c.6-.7 1.6-.7 2.2 0M13.3 9.5c.6-.7 1.6-.7 2.2 0" />
    <path d="M8.8 14c1 1.6 2.1 2.2 3.2 2.2s2.2-.6 3.2-2.2" />
  </svg>
);

/** 秘密投票箱（秘密投票） */
export const SecretVoteIcon: React.FC<IconProps> = ({ className = 'w-4 h-4' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M4 11h16l-1.2 9H5.2L4 11z" />
    <path d="M8 11V5.5h8V11" />
    <path d="M9.5 8h5" strokeOpacity="0.65" />
    <path d="M7.5 14.5h9" strokeOpacity="0.55" />
  </svg>
);

/** 猜拳：石頭 */
export const RockIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M7.5 11.5V9a1.8 1.8 0 013.6 0v2" />
    <path d="M11.1 10.5V8.2a1.8 1.8 0 013.6 0v2.5" />
    <path d="M14.7 11V9.2a1.7 1.7 0 013.4 0v4.6a5.8 5.8 0 01-5.8 5.7h-1.8a5.5 5.5 0 01-5.5-5.5v-2.2a1.8 1.8 0 013.5-.6" />
    <path d="M6.8 12.5c1.3-.8 3-.8 4.4 0" />
  </svg>
);

/** 猜拳：布 */
export const PaperIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M7 12V5.5a1.4 1.4 0 012.8 0V11" />
    <path d="M9.8 11V4a1.4 1.4 0 012.8 0v7" />
    <path d="M12.6 11V4.8a1.4 1.4 0 012.8 0V12" />
    <path d="M15.4 12V7.2a1.4 1.4 0 012.8 0v6.6a5.8 5.8 0 01-5.8 5.7h-1.2a5.7 5.7 0 01-5.7-5.7v-2.2a1.5 1.5 0 012.8-.7" />
  </svg>
);

/** 猜拳：剪刀 */
export const ScissorsIcon: React.FC<IconProps> = ({ className = 'w-5 h-5' }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className={className}>
    <path d="M8.5 12L6.2 4.8a1.4 1.4 0 012.7-.8l2.5 7.2" />
    <path d="M12.2 11.2l2.1-7.2a1.4 1.4 0 012.7.8L14.8 12" />
    <path d="M14.8 12a1.6 1.6 0 012.8 1v1.4a5.5 5.5 0 01-5.5 5.6h-1.4a5.2 5.2 0 01-5.2-5.2v-2.1a1.6 1.6 0 013-.7" />
    <path d="M8.5 14.2c1.2-.7 2.5-.7 3.7 0" />
  </svg>
);
