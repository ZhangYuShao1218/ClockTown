import { get, update, push, remove } from "firebase/database";
import { nref } from "./firebase";
import type { TownReplayPlayerSummary, TownReplaySummary } from "./townService";

export interface BoardSnapshot {
  seatRoles: Record<number, string>;
  seatStatus: Record<number, { isDead: boolean; hasGhostVote: boolean; pendingExecution?: boolean }>;
  seatTokens: Record<number, any[]>;
}

export type ReplayEventType =
  | 'GAME_START'
  | 'ROLE_ASSIGNED'
  | 'PHASE_CHANGE'
  | 'ACTION_LOG'
  | 'SITUATION_LOG'
  | 'NOMINATION'
  | 'VOTE_RESULT'
  | 'EXECUTION'
  | 'DEATH_TOGGLE'
  | 'GAME_END';

export interface ReplayEvent {
  id?: string;
  timestamp: number;
  dayNumber: number;
  timePhase: 'day' | 'night';
  type: ReplayEventType;
  title: string;
  description: string;
  actorSeat?: number | string;
  actorRole?: string;
  actionType?: string;
  targetSeats?: (number | string)[];
  resultText?: string;
  highlightedSeats?: number[];
  details?: any;
  snapshot: BoardSnapshot;
}

export interface GameReplay {
  replayId?: string;
  roomId: string;
  townId?: string;
  seatCount?: number;
  title?: string;
  note?: string;
  battleReportText?: string;
  storytellerUid?: string;
  storytellerName?: string;
  scriptId?: string;
  scriptName?: string;
  createdAt: number;
  endedAt?: number;
  winner?: 'good' | 'evil' | null;
  players: Record<string, { uid: string; name: string; seat?: number; roleId?: string }>;
  playersSummary?: TownReplayPlayerSummary[];
  timeline: ReplayEvent[];
}

/** RTDB 以座位號為 key 的節點可能回傳陣列（含 null 洞）或物件，統一轉成 [seat, value] */
const seatEntries = <T,>(node: Record<string, T | null> | (T | null)[] | null | undefined): [number, T][] =>
  Object.entries(node || {})
    .filter(([, v]) => v !== null && v !== undefined)
    .map(([seat, v]) => [Number(seat), v as T]);

/**
 * Capture current game board state snapshot
 * 復盤時全場看到的是說書人「舞台中央」頁面的樣子：舞台上的角色筆記與標記，不取鐘樓真相（魔典）的資料。
 * 只讀需要的節點，不抓整間房（聊天、覆盤時間軸可能很大）。
 */
export const captureBoardSnapshot = async (roomId: string): Promise<BoardSnapshot> => {
  try {
    const base = `rooms/${roomId}`;
    const [hostSnap, statusSnap] = await Promise.all([
      get(nref(`${base}/public/hostId`)),
      get(nref(`${base}/public/seatStatus`)),
    ]);
    const hostId = hostSnap.val() as string | null;
    const [notesSnap, stageTokensSnap] = hostId
      ? await Promise.all([
          get(nref(`${base}/private/notes/${hostId}`)),
          get(nref(`${base}/private/seatTokens/${hostId}`)),
        ])
      : [null, null];

    const seatRoles: Record<number, string> = {};
    seatEntries<string>(notesSnap?.val()).forEach(([seat, roleId]) => {
      seatRoles[seat] = roleId;
    });

    const seatTokens: Record<number, any[]> = {};
    seatEntries<any[]>(stageTokensSnap?.val()).forEach(([seat, tokens]) => {
      const list = Object.values(tokens || {}).filter(Boolean);
      if (list.length > 0) seatTokens[seat] = list;
    });

    return {
      seatRoles,
      seatStatus: statusSnap.val() || {},
      seatTokens,
    };
  } catch (e) {
    console.error("Failed to capture board snapshot", e);
    return {
      seatRoles: {},
      seatStatus: {},
      seatTokens: {}
    };
  }
};

/**
 * Record a game event with a state snapshot to the replay timeline
 */
export const recordReplayEvent = async (
  roomId: string,
  event: Omit<ReplayEvent, 'snapshot' | 'timestamp'> & { snapshot?: BoardSnapshot; timestamp?: number }
) => {
  try {
    const snapshot = event.snapshot || await captureBoardSnapshot(roomId);
    const fullEvent: ReplayEvent = {
      ...event,
      timestamp: event.timestamp || Date.now(),
      snapshot
    };

    const timelineRef = nref(`rooms/${roomId}/replay/timeline`);
    const newEventRef = push(timelineRef);
    await update(nref(), {
      [`rooms/${roomId}/replay/timeline/${newEventRef.key}`]: {
        ...fullEvent,
        id: newEventRef.key
      }
    });
    return newEventRef.key;
  } catch (e) {
    console.error("Failed to record replay event", e);
    return null;
  }
};

/**
 * Delete a specific replay event
 */
export const deleteReplayEvent = async (roomId: string, eventId: string) => {
  try {
    await remove(nref(`rooms/${roomId}/replay/timeline/${eventId}`));
  } catch (e) {
    console.error("Failed to delete replay event", e);
  }
};

/**
 * Reorder replay events by rewriting their timestamps to match the given id order
 * (timeline 的排序完全依賴 timestamp，拖曳排序只需要依新順序重新分配遞增的 timestamp)
 */
export const reorderReplayTimeline = async (
  roomId: string,
  orderedIds: string[],
  timeUpdates?: Record<string, { dayNumber: number; timePhase: 'day' | 'night' }>
) => {
  try {
    const base = Date.now() - orderedIds.length * 1000;
    const updates: Record<string, number | string> = {};
    orderedIds.forEach((id, index) => {
      updates[`rooms/${roomId}/replay/timeline/${id}/timestamp`] = base + index * 1000;
      const t = timeUpdates?.[id];
      if (t) {
        updates[`rooms/${roomId}/replay/timeline/${id}/dayNumber`] = t.dayNumber;
        updates[`rooms/${roomId}/replay/timeline/${id}/timePhase`] = t.timePhase;
      }
    });
    await update(nref(), updates);
  } catch (e) {
    console.error("Failed to reorder replay timeline", e);
  }
};

export const updateReplayEventTime = async (
  roomId: string,
  eventId: string,
  dayNumber: number,
  timePhase: 'day' | 'night'
) => {
  try {
    await update(nref(), {
      [`rooms/${roomId}/replay/timeline/${eventId}/dayNumber`]: dayNumber,
      [`rooms/${roomId}/replay/timeline/${eventId}/timePhase`]: timePhase,
    });
  } catch (e) {
    console.error("Failed to update replay event time", e);
  }
};

/**
 * Clear all replay events in room
 */
export const clearReplayTimeline = async (roomId: string) => {
  try {
    await remove(nref(`rooms/${roomId}/replay/timeline`));
    await update(nref(), {
      [`rooms/${roomId}/public/replayMode`]: null
    });
  } catch (e) {
    console.error("Failed to clear replay timeline", e);
  }
};

/**
 * Fetch full game replay from permanent town replays or live room data
 */
export const getGameReplay = async (idOrRoomId: string): Promise<GameReplay | null> => {
  try {
    const savedSnap = await get(nref(`replays/${idOrRoomId}`));
    if (savedSnap.exists()) {
      const saved = savedSnap.val() as GameReplay;
      const timeline: ReplayEvent[] = Array.isArray(saved.timeline)
        ? saved.timeline
        : Object.values((saved.timeline || {}) as Record<string, ReplayEvent>);
      return {
        ...saved,
        timeline: [...timeline].sort((a, b) => a.timestamp - b.timestamp),
      };
    }

    // 只讀覆盤需要的節點；整間房含聊天紀錄，覆盤每走一步都抓會很浪費
    const base = `rooms/${idOrRoomId}`;
    const [publicSnap, playersSnap, timelineSnap] = await Promise.all([
      get(nref(`${base}/public`)),
      get(nref(`${base}/players`)),
      get(nref(`${base}/replay/timeline`)),
    ]);
    if (!publicSnap.exists()) return null;

    const data = { public: publicSnap.val(), players: playersSnap.val() };
    const rawTimeline = timelineSnap.val() || {};
    const timeline: ReplayEvent[] = Object.entries(rawTimeline).map(([key, ev]: [string, any]) => ({
      id: key,
      ...ev
    })).sort((a, b) => a.timestamp - b.timestamp);

    return {
      roomId: idOrRoomId,
      scriptId: data.public?.scriptId,
      scriptName: data.public?.currentScript,
      createdAt: data.public?.createdAt || Date.now(),
      winner: data.public?.winner || null,
      players: data.players || {},
      timeline
    };
  } catch (e) {
    console.error("Failed to get game replay", e);
    return null;
  }
};

/**
 * Save a room's replay & match summary permanently to a Town
 */
export const saveRoomReplayToTown = async (params: {
  roomId: string;
  townId: string;
  storytellerUid: string;
  storytellerName: string;
  title: string;
  winner: 'good' | 'evil' | null;
  note?: string;
  battleReportText?: string;
  tags?: string[];
  playersSummaryOverride?: TownReplayPlayerSummary[];
  scriptOverride?: { scriptId?: string; scriptName?: string };
  playedAt?: number;
}): Promise<string> => {
  const replay = await getGameReplay(params.roomId);
  if (!replay) {
    throw new Error("找不到房間資料，無法儲存戰報。");
  }

  let timeline = replay.timeline;
  if (timeline.length === 0) {
    const snap = await captureBoardSnapshot(params.roomId);
    timeline = [
      {
        dayNumber: 0,
        timePhase: 'day',
        type: 'GAME_START',
        title: '戰報紀錄快照',
        description: '由說書人儲存當下盤面狀態。',
        timestamp: Date.now(),
        snapshot: snap,
      },
    ];
  }

  // 從魔典、座位數或最後一個快照補齊並過濾合法座位（排除空座與舊的多餘座位）
  const [grimoireSnap, townMembersSnap, seatCountSnap] = await Promise.all([
    get(nref(`rooms/${params.roomId}/private/grimoire`)),
    get(nref(`townStorytellers/${params.townId}`)),
    get(nref(`rooms/${params.roomId}/public/seatCount`)),
  ]);
  const grimoire = (grimoireSnap.val() || {}) as Record<string, { roleId?: string }>;
  const townMembers = (townMembersSnap.val() || {}) as Record<string, unknown>;
  const lastSnapshotRoles = timeline[timeline.length - 1]?.snapshot?.seatRoles || {};

  const rawPlayersSummary: TownReplayPlayerSummary[] = params.playersSummaryOverride
    ? params.playersSummaryOverride
    : Object.values(replay.players || {})
        .filter((p) => p && typeof p.seat === 'number')
        .sort((a, b) => (a.seat || 0) - (b.seat || 0))
        .map((p) => {
          const seatKey = String(p.seat);
          const roleId =
            grimoire[seatKey]?.roleId ||
            lastSnapshotRoles[p.seat as number] ||
            p.roleId;
          const isTownMember = Boolean(p.uid && townMembers[p.uid]);
          return {
            ...(p.uid ? { uid: p.uid } : {}),
            name: p.name,
            seat: p.seat,
            isTownMember,
            ...(roleId ? { roleId } : {}),
          };
        });

  const maxSeatFromSummary = rawPlayersSummary.reduce(
    (max, p) => (typeof p.seat === 'number' && p.seat > max ? p.seat : max),
    0,
  );
  const actualSeatCount =
    maxSeatFromSummary > 0
      ? maxSeatFromSummary
      : Number(seatCountSnap.val()) || Object.keys(replay.players || {}).length || 0;

  // 過濾快照中超出 actualSeatCount 的舊座位資料
  const filterSeatRecord = <T,>(rec: Record<number, T> | undefined): Record<number, T> => {
    const out: Record<number, T> = {};
    if (!rec || actualSeatCount <= 0) return rec || out;
    Object.entries(rec).forEach(([k, v]) => {
      const n = Number(k);
      if (n >= 1 && n <= actualSeatCount && v !== undefined && v !== null) {
        out[n] = v;
      }
    });
    return out;
  };

  const cleanedTimeline: ReplayEvent[] = timeline.map((ev) => ({
    ...ev,
    snapshot: {
      seatRoles: filterSeatRecord(ev.snapshot?.seatRoles),
      seatStatus: filterSeatRecord(ev.snapshot?.seatStatus),
      seatTokens: filterSeatRecord(ev.snapshot?.seatTokens),
    },
  }));

  // Firebase RTDB 不允許物件內含 undefined 欄位，需過濾乾淨
  const playersSummary: TownReplayPlayerSummary[] = rawPlayersSummary.map((p) => ({
    name: p.name || '未知玩家',
    ...(typeof p.seat === 'number' ? { seat: p.seat } : {}),
    ...(p.uid ? { uid: p.uid } : {}),
    ...(p.roleId ? { roleId: p.roleId } : {}),
    ...(p.customRoleName !== undefined && p.customRoleName.trim()
      ? { customRoleName: p.customRoleName.trim() }
      : {}),
    ...(p.finalAlignment ? { finalAlignment: p.finalAlignment } : {}),
    ...(typeof p.isTownMember === 'boolean' ? { isTownMember: p.isTownMember } : {}),
  }));

  const cleanedPlayers: Record<string, { uid: string; name: string; seat?: number; roleId?: string }> = {};
  Object.entries(replay.players || {}).forEach(([k, p]) => {
    if (p && typeof p.seat === 'number' && p.seat >= 1 && (actualSeatCount <= 0 || p.seat <= actualSeatCount)) {
      cleanedPlayers[k] = {
        uid: p.uid || k,
        name: p.name,
        seat: p.seat,
        ...(p.roleId ? { roleId: p.roleId } : {}),
      };
    }
  });

  const newReplayRef = push(nref("replays"));
  const replayId = newReplayRef.key;
  if (!replayId) {
    throw new Error("無法產生戰報 ID。");
  }

  const endedAt = params.playedAt || Date.now();
  const finalScriptId = params.scriptOverride?.scriptId || replay.scriptId;
  const finalScriptName = params.scriptOverride?.scriptName || replay.scriptName;
  const fullReplay: GameReplay = {
    ...replay,
    ...(finalScriptId ? { scriptId: finalScriptId } : {}),
    ...(finalScriptName ? { scriptName: finalScriptName } : {}),
    replayId,
    townId: params.townId,
    seatCount: actualSeatCount,
    title: params.title.trim() || `${finalScriptName || '血染鐘樓'} 對局`,
    note: params.note?.trim() || "",
    ...(params.battleReportText?.trim() ? { battleReportText: params.battleReportText.trim() } : {}),
    storytellerUid: params.storytellerUid,
    storytellerName: params.storytellerName,
    winner: params.winner,
    endedAt,
    players: cleanedPlayers,
    playersSummary,
    timeline: cleanedTimeline,
  };

  const summary: TownReplaySummary = {
    replayId,
    roomId: params.roomId,
    townId: params.townId,
    title: fullReplay.title || "血染鐘樓對局",
    ...(finalScriptId ? { scriptId: finalScriptId } : {}),
    ...(finalScriptName ? { scriptName: finalScriptName } : {}),
    winner: params.winner,
    playerCount: playersSummary.length || Object.keys(replay.players || {}).length,
    storytellerUid: params.storytellerUid,
    storytellerName: params.storytellerName,
    ...(fullReplay.note ? { note: fullReplay.note } : {}),
    ...(fullReplay.battleReportText ? { battleReportText: fullReplay.battleReportText } : {}),
    ...(params.tags && params.tags.length > 0 ? { tags: params.tags } : {}),
    createdAt: replay.createdAt,
    endedAt,
    playersSummary,
  };

  await update(nref(), {
    [`replays/${replayId}`]: fullReplay,
    [`townReplays/${params.townId}/${replayId}`]: summary,
  });

  return replayId;
};

/**
 * Start synchronous in-room replay mode
 */
export const startRoomReplay = async (roomId: string) => {
  const replay = await getGameReplay(roomId);
  if (!replay || replay.timeline.length === 0) {
    // If no timeline events exist yet, create a baseline snapshot event
    const snap = await captureBoardSnapshot(roomId);
    await recordReplayEvent(roomId, {
      dayNumber: 0,
      timePhase: 'day',
      type: 'GAME_START',
      title: '遊戲初始配置',
      description: '全場座位與角色的初始配置狀態。',
      snapshot: snap
    });
    const updated = await getGameReplay(roomId);
    if (updated && updated.timeline.length > 0) {
      return setRoomReplayStep(roomId, 0, updated.timeline);
    }
    return;
  }
  await setRoomReplayStep(roomId, 0, replay.timeline);
};

/**
 * Update current replay step for all players in room
 */
export const setRoomReplayStep = async (roomId: string, stepIndex: number, timeline: ReplayEvent[]) => {
  if (stepIndex < 0 || stepIndex >= timeline.length) return;
  const event = timeline[stepIndex];

  await update(nref(), {
    [`rooms/${roomId}/public/replayMode`]: {
      isActive: true,
      currentStepIndex: stepIndex,
      totalSteps: timeline.length,
      eventTitle: event.title || '',
      eventDescription: event.description || '',
      eventType: event.type || '',
      actorSeat: typeof event.actorSeat === 'number' ? event.actorSeat : null,
      targetSeats: event.targetSeats || [],
      dayNumber: event.dayNumber ?? 0,
      timePhase: event.timePhase || 'day',
      highlightedSeats: event.highlightedSeats || [],
      snapshot: event.snapshot || null
    }
  });
};

/**
 * Step the in-room replay forward/backward by one, fetching the timeline itself.
 * Used by the storyteller's floating replay controls.
 */
export const stepRoomReplay = async (roomId: string, direction: 1 | -1, currentStepIndex: number) => {
  const replay = await getGameReplay(roomId);
  if (!replay || replay.timeline.length === 0) return;
  const next = Math.max(0, Math.min(replay.timeline.length - 1, currentStepIndex + direction));
  await setRoomReplayStep(roomId, next, replay.timeline);
};

/**
 * Stop in-room replay mode and return to live game
 */
export const stopRoomReplay = async (roomId: string) => {
  await update(nref(), {
    [`rooms/${roomId}/public/replayMode/isActive`]: false,
    [`rooms/${roomId}/public/replayMode/highlightedSeats`]: []
  });
};
