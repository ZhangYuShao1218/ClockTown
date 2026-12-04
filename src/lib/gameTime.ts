export type TimePhase = 'day' | 'night';

/**
 * 格式化遊戲時間：
 * - dayNumber <= 0 且為白天 →「黎明日」
 * - 其餘依序為「第 1 夜」「第 1 日」「第 2 夜」「第 2 日」…
 */
export function formatGameTime(dayNumber: number, timePhase: TimePhase): string {
  if (dayNumber <= 0 && timePhase === 'day') return '黎明日';
  const safeDay = Math.max(1, dayNumber);
  return `第 ${safeDay} ${timePhase === 'night' ? '夜' : '日'}`;
}

/**
 * 計算上一個時間階段（黎明日為起點，無法再往前）。
 */
export function getPrevGameTime(dayNumber: number, timePhase: TimePhase): { dayNumber: number; timePhase: TimePhase } | null {
  if (dayNumber <= 0 && timePhase === 'day') return null;
  if (timePhase === 'night') {
    return { dayNumber: Math.max(0, dayNumber - 1), timePhase: 'day' };
  }
  return { dayNumber, timePhase: 'night' };
}

/**
 * 計算下一個時間階段（黎明日 → 第 1 夜 → 第 1 日 → 第 2 夜 → 第 2 日 …）。
 */
export function getNextGameTime(dayNumber: number, timePhase: TimePhase): { dayNumber: number; timePhase: TimePhase } {
  if (timePhase === 'day') {
    return { dayNumber: Math.max(1, dayNumber + 1), timePhase: 'night' };
  }
  return { dayNumber: Math.max(1, dayNumber), timePhase: 'day' };
}
