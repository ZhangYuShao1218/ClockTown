import { AllRoles } from '../data/roles';
import type { Role, Script } from '../data/types';
import type { ReplayEvent } from '../services/replayService';
import type { SeatToken } from '../components/game/SeatTokenModal';
import { formatGameTime } from './gameTime';

export interface ReportPlayerInfo {
  uid?: string;
  name?: string;
  seat?: number | null;
}

export interface BattleReportNote {
  id: string;
  text: string;
  /** 插入在哪一行模板文字之後（-1 代表最頂端） */
  afterIndex: number;
}

/**
 * 依劇本與全域角色表查找角色
 */
export function findRoleByNameOrId(query: string, script?: Script): Role | undefined {
  const clean = query.trim();
  if (!clean) return undefined;
  const scriptMatch = script?.roles.find((r) => r.name === clean || r.id === clean);
  if (scriptMatch) return scriptMatch;
  if (AllRoles[clean]) return AllRoles[clean];
  return Object.values(AllRoles).find((r) => r.name === clean);
}

/**
 * 從魔典座位標記中找出代表「真角色」的角色標記（例如酒鬼、提線木偶或角色圖示標記）
 */
function findTrueRoleFromTokens(tokens: SeatToken[] | undefined, script?: Script): Role | undefined {
  if (!Array.isArray(tokens) || tokens.length === 0) return undefined;
  for (const tok of tokens) {
    if (!tok) continue;
    if (tok.roleId) {
      const r = findRoleByNameOrId(tok.roleId, script);
      if (r) return r;
    }
    const label = (tok.text || tok.content || '').trim();
    if (!label) continue;
    if (label === '是酒鬼') {
      return findRoleByNameOrId('drunk', script) || findRoleByNameOrId('酒鬼', script);
    }
    const matched = findRoleByNameOrId(label, script);
    if (matched) return matched;
  }
  return undefined;
}

export interface VoteHistoryRecord {
  time?: string;
  dayNumber?: number;
  nominatorSeat?: number | null;
  nomineeSeat?: number | null;
  nominatorName?: string;
  nomineeName?: string;
  totalVotes?: number;
  votes?: Record<string, boolean>;
}

/**
 * 依時間軸復盤紀錄、當前魔典、魔典角色標記與每日投票紀錄產生不可編輯的文字戰報模板
 */
export function generateBattleReportDraft(params: {
  events: ReplayEvent[];
  players: ReportPlayerInfo[];
  grimoireState?: Record<string, { roleId?: string }> | null;
  grimoireTokens?: Record<string, SeatToken[] | undefined> | null;
  voteHistory?: VoteHistoryRecord[];
  script?: Script;
  bluffs?: (string | null)[];
}): string {
  const { events, players, grimoireState, grimoireTokens, voteHistory = [], script, bluffs = [] } = params;
  const lines: string[] = [];

  lines.push(`【${script?.name || '血染鐘樓'} — 對局文字戰報】`);
  lines.push('');

  // 1. 開頭：座位與角色總覽（含標示真角色，如 3號 - 廚師 (酒鬼)）
  const seated = players
    .filter((p) => typeof p.seat === 'number' && p.seat > 0)
    .sort((a, b) => (a.seat ?? 0) - (b.seat ?? 0));

  if (seated.length > 0) {
    lines.push('▎ 玩家陣容');
    seated.forEach((p) => {
      const seat = p.seat as number;
      const roleId = grimoireState?.[seat]?.roleId || grimoireState?.[String(seat)]?.roleId;
      const role = roleId ? findRoleByNameOrId(roleId, script) : undefined;
      const tokens = grimoireTokens?.[seat] || grimoireTokens?.[String(seat)];
      const trueRole = findTrueRoleFromTokens(tokens, script);

      const playerSuffix = p.name ? `丨${p.name}` : '';
      if (role) {
        const trueRoleSuffix = trueRole && trueRole.id !== role.id ? ` (#${trueRole.name})` : '';
        lines.push(`[yellow]${seat}號[/yellow] - #${role.name}${trueRoleSuffix}${playerSuffix}`);
      } else {
        const trueRoleSuffix = trueRole ? ` (#${trueRole.name})` : '';
        lines.push(`[yellow]${seat}號[/yellow] - 未分配角色${trueRoleSuffix}${playerSuffix}`);
      }
    });
    const bluffRoles = (bluffs || [])
      .filter((id): id is string => Boolean(id))
      .map((id) => findRoleByNameOrId(id, script))
      .filter((r): r is Role => Boolean(r));
    const bluffText = bluffRoles.length > 0
      ? bluffRoles.map((r) => `#${r.name}`).join('、')
      : '無';
    lines.push(`本局惡魔的偽裝為 : ${bluffText}`);
    lines.push('');
  }

  const visibleEvents = events.filter((ev) => ev.type !== 'PHASE_CHANGE');

  // 依 dayNumber 分組投票紀錄
  const safeVoteHistory = Array.isArray(voteHistory)
    ? voteHistory.filter(Boolean)
    : voteHistory && typeof voteHistory === 'object'
      ? (Object.values(voteHistory) as VoteHistoryRecord[]).filter(Boolean)
      : [];
  const votesByDay = new Map<number, VoteHistoryRecord[]>();
  safeVoteHistory.forEach((rec) => {
    const d = typeof rec.dayNumber === 'number'
      ? rec.dayNumber
      : rec.time === '黎明日'
        ? 0
        : Number((rec.time || '').match(/\d+/)?.[0] ?? 0);
    const list = votesByDay.get(d) || [];
    list.push(rec);
    votesByDay.set(d, list);
  });

  // 2. 按「第 N 天 + 晝夜」分組時間軸事件（不含時間推進事件，並於每個白天下方附上投票紀錄）
  if (visibleEvents.length === 0 && votesByDay.size === 0) {
    lines.push('▎ 對局經過');
    lines.push('（尚無時間軸紀錄）');
    return lines.join('\n');
  }

  lines.push('▎ 對局經過');
  let lastGroupKey = '';
  const emittedVoteDays = new Set<number>();

  const formatTarget = (target: number | string): string => {
    if (target === 'good') return '[好人]';
    if (target === 'evil') return '[邪惡]';
    if (target === 'storyteller') return '[說書人]';
    return `@${target}`;
  };

  const appendVotesForDay = (day: number) => {
    if (emittedVoteDays.has(day)) return;
    const dayVotes = votesByDay.get(day);
    if (!dayVotes || dayVotes.length === 0) return;
    emittedVoteDays.add(day);
    lines.push('  ──────────');
    dayVotes.forEach((rec) => {
      const nomFrom = rec.nominatorSeat != null ? `@${rec.nominatorSeat}` : (rec.nominatorName || '未知');
      const nomTo = rec.nomineeSeat != null ? `@${rec.nomineeSeat}` : (rec.nomineeName || '未知');
      const supporterSeats = Object.entries(rec.votes || {})
        .filter(([, voted]) => Boolean(voted))
        .map(([uid]) => players.find((p) => p.uid === uid)?.seat)
        .filter((s): s is number => typeof s === 'number' && s > 0)
        .sort((a, b) => a - b);
      const supStr = supporterSeats.length > 0 ? `：${supporterSeats.join(', ')}號` : '';
      lines.push(`  • [投票] ${nomFrom} → ${nomTo}（${rec.totalVotes ?? 0} 票${supStr}）`);
    });
  };

  // 先建立時間軸分組清單，確保「第 N 天 白天」即使沒有其他事件但有投票時也能顯示
  type GroupBucket = { day: number; phase: 'night' | 'day'; items: ReplayEvent[] };
  const buckets: GroupBucket[] = [];
  const bucketMap = new Map<string, GroupBucket>();

  visibleEvents.forEach((ev) => {
    const key = `${ev.dayNumber}-${ev.timePhase}`;
    let b = bucketMap.get(key);
    if (!b) {
      b = { day: ev.dayNumber, phase: ev.timePhase, items: [] };
      bucketMap.set(key, b);
      buckets.push(b);
    }
    b.items.push(ev);
  });

  // 補上只有投票紀錄、沒有其他白天事件的天數
  Array.from(votesByDay.keys())
    .sort((a, b) => a - b)
    .forEach((day) => {
      const key = `${day}-day`;
      if (!bucketMap.has(key)) {
        const b: GroupBucket = { day, phase: 'day', items: [] };
        bucketMap.set(key, b);
        // 插在該天黑夜之後，或依天數順序插入
        const nightIdx = buckets.findIndex((x) => x.day === day && x.phase === 'night');
        if (nightIdx >= 0) {
          buckets.splice(nightIdx + 1, 0, b);
        } else {
          const nextDayIdx = buckets.findIndex((x) => x.day > day);
          if (nextDayIdx >= 0) buckets.splice(nextDayIdx, 0, b);
          else buckets.push(b);
        }
      }
    });

  const stripLeadingBracketTag = (desc: string): string => {
    if (!desc.startsWith('[')) return desc;
    let depth = 0;
    for (let i = 0; i < desc.length; i++) {
      if (desc[i] === '[') depth++;
      else if (desc[i] === ']') {
        depth--;
        if (depth === 0) {
          const rest = desc.slice(i + 1).trimStart();
          return rest || desc;
        }
      }
    }
    return desc;
  };

  buckets.forEach((bucket) => {
    const groupKey = formatGameTime(bucket.day, bucket.phase);
    if (groupKey !== lastGroupKey) {
      if (lastGroupKey !== '') {
        lines.push('');
      }
      lines.push(`▸ ${groupKey}`);
      lastGroupKey = groupKey;
    }

    const actionItems = bucket.items.filter((ev) => ev.type !== 'SITUATION_LOG');
    const situationItems = bucket.items.filter((ev) => ev.type === 'SITUATION_LOG');

    actionItems.forEach((ev) => {
      if (ev.type === 'DEATH_TOGGLE') {
        const isRevive = ev.description?.includes('存活');
        const seatTag = ev.actorSeat !== null && ev.actorSeat !== undefined ? `@${ev.actorSeat}` : '[說書人]';
        lines.push(`  • ${isRevive ? '[存活]' : '[死亡]'} : ${seatTag}`);
        return;
      }

      const actorStr =
        ev.actorSeat === null || ev.actorSeat === undefined || ev.actorSeat === 'storyteller'
          ? '[說書人]'
          : `@${ev.actorSeat}`;
      const targetsStr =
        ev.targetSeats && ev.targetSeats.length > 0
          ? ` → ${ev.targetSeats.map((t) => formatTarget(t)).join('、')}`
          : '';

      if (ev.type === 'ACTION_LOG' && ev.actionType) {
        const res = ev.resultText ? `：${ev.resultText}` : '';
        lines.push(`  • [${ev.actionType}] ${actorStr}${targetsStr}${res}`);
        return;
      }

      const descStr = ev.description ? `：${ev.description}` : '';
      lines.push(`  • ${actorStr}${targetsStr}${descStr}`);
    });

    if (situationItems.length > 0) {
      if (actionItems.length > 0) {
        lines.push('  ──────────');
      }
      situationItems.forEach((ev) => {
        const tags = (ev.targetSeats || []).map((t) => formatTarget(t)).join('、');
        const prefix = tags ? `${tags} ` : '';
        const rawDesc = ev.description || '（無描述）';
        const cleanDesc = tags ? stripLeadingBracketTag(rawDesc) : rawDesc;
        lines.push(`  • [局勢] ${prefix}${cleanDesc}`);
      });
    }

    if (bucket.phase === 'day') {
      appendVotesForDay(bucket.day);
    }
  });

  return lines.join('\n');
}

/**
 * 將含有 @座位、#角色、[yellow]/[blue]/[red] 標記的戰報轉為適合貼到 Discord/社群的乾淨純文字
 */
export function exportBattleReportPlainText(
  rawText: string,
  players: ReportPlayerInfo[],
  grimoireState?: Record<string, { roleId?: string }>,
  script?: Script
): string {
  return rawText
    .replace(/@(\d+)/g, (_, numStr) => {
      const seatNum = Number(numStr);
      const roleId = grimoireState?.[String(seatNum)]?.roleId;
      const role = roleId ? findRoleByNameOrId(roleId, script) : undefined;
      if (role?.name) {
        return `${seatNum}號 [${role.name}]`;
      }
      const p = players.find((pl) => pl.seat === seatNum);
      return p?.name ? `${seatNum}號 - ${p.name}` : `${seatNum}號`;
    })
    .replace(/#([^\s，。、：；！？（）()丨\n]+)/g, '$1')
    .replace(/\[\/?(yellow|blue|red)\]/g, '');
}
