import { set, get, update, onValue, runTransaction, serverTimestamp } from "firebase/database";
import type { BlindDrawCardSecret, BlindDrawState } from "../data/types";
import { nref } from "./firebase";
import { deleteRoom, writeRoomIndex } from "./roomIndexService";
import { formatGameTime } from "../lib/gameTime";

const generateRoomId = () => {
  return Math.random().toString(36).substring(2, 6).toUpperCase();
};

/**
 * 寫入房間資料，並順手把 public/lastActivityAt 設為伺服器時間。
 * 排程清理（functions/cleanupStaleRooms）用這個欄位判斷「多久沒動過」的死房。
 * 註：presence 類型的寫入（如離線標記）不該經過這裡，否則死房會被續命。
 */
const touchAndUpdate = (roomId: string, updates: Record<string, any>) => {
  updates[`rooms/${roomId}/public/lastActivityAt`] = serverTimestamp();
  return update(nref(), updates);
};

/** 廣場公告自動訊息的種類；Chat 會依此上色（time = 時間變更用不同顏色）。 */
export type AnnouncementKind = 'time' | 'nomination' | 'death' | 'info';

/**
 * 系統自動發布一則「廣場公告」訊息（time / 提名 / 死亡生存等）。
 * senderUid 固定為 'system'，DB 規則允許；timestamp 用 Date.now() 與既有系統訊息一致。
 */
export const postTownSquareAnnouncement = async (
  roomId: string,
  text: string,
  kind: AnnouncementKind = 'info',
  extra: Record<string, any> = {},
) => {
  const key = `${Date.now()}_sys`;
  await update(nref(), {
    [`rooms/${roomId}/messages/town_square/${key}`]: {
      senderUid: 'system',
      senderName: '廣場公告',
      text,
      kind,
      ...extra,
      timestamp: Date.now(),
    },
  });
};

export const createRoom = async (
  hostId: string,
  hostName: string,
  hostAvatarUrl?: string | null,
  townInfo?: { townId: string; townName: string } | null,
): Promise<string> => {
  const roomId = generateRoomId();
  const roomRef = nref(`rooms/${roomId}`);

  const snapshot = await get(roomRef);
  if (snapshot.exists()) {
    return createRoom(hostId, hostName, hostAvatarUrl, townInfo);
  }

  const initialRoomState = {
    public: {
      status: "lobby", // lobby, playing, finished
      phase: "setup", 
      dayNumber: 0,
      timePhase: "day",
      isNight: false,
      hostId: hostId,
      townId: townInfo?.townId || null,
      townName: townInfo?.townName || null,
      scriptId: "trouble_brewing",
      customScript: null,
      seatCount: 12,
      distribution: [7, 2, 2, 1], // Default for 12 players
      settings: {
        evilKnowsEachOther: true,
        evilCanMsg: false,
        demonKnowsBluffs: true,
        minionKnowsBluffs: true,
        privateMsgMode: 'none', // 'none' | 'adjacent' | 'all'
      },
      createdAt: Date.now(),
      lastActivityAt: serverTimestamp()
    },
    players: {
      [hostId]: {
        name: hostName,
        avatarUrl: hostAvatarUrl || null,
        isHost: true,
        isAlive: true,
        hasGhostVote: true,
        isOnline: true,
        seat: null
      }
    },
    private: {
      [hostId]: { role: "storyteller" },
      grimoire: {}, // seatIndex -> { roleId }
      bluffs: [null, null, null] // 3 Demon Bluffs
    }
  };

  await set(roomRef, initialRoomState);
  // 索引寫入失敗不影響開房（說書人進房後 useRoomIndexSync 會再補寫）
  await writeRoomIndex(roomId, {
    hostName,
    playerCount: 1,
    status: "lobby",
    scriptId: initialRoomState.public.scriptId,
    scriptLogo: null,
    createdAt: initialRoomState.public.createdAt,
    lastActivityAt: initialRoomState.public.createdAt,
  }).catch((err) => console.error("寫入大廳索引失敗:", err));
  return roomId;
};

export const joinRoom = async (roomId: string, userId: string, userName: string, avatarUrl?: string | null): Promise<string> => {
  // 只讀 public 與 players：不再監聽整間房後，get 整間房會真的下載聊天與覆盤紀錄
  const [publicSnap, playersSnap] = await Promise.all([
    get(nref(`rooms/${roomId}/public`)),
    get(nref(`rooms/${roomId}/players`)),
  ]);

  if (!publicSnap.exists()) {
    throw new Error("找不到該房間，請確認房號是否正確。");
  }

  const roomData = { public: publicSnap.val(), players: playersSnap.val() };

  // 如果玩家已經在裡面（斷線重連）
  if (roomData.players && roomData.players[userId]) {
    // 標記為上線並允許進入，即使遊戲已經開始；
    // 順便補寫名字/頭像 —— 若先前的 entry 是被 sitDown 等操作建立、沒有 name，會導致座位空白 / 顯示「未知玩家」
    const patch: Record<string, any> = { [`rooms/${roomId}/players/${userId}/isOnline`]: true };
    if (userName && roomData.players[userId].name !== userName) {
      patch[`rooms/${roomId}/players/${userId}/name`] = userName;
    }
    if (avatarUrl !== undefined && roomData.players[userId].avatarUrl !== avatarUrl) {
      patch[`rooms/${roomId}/players/${userId}/avatarUrl`] = avatarUrl || null;
    }
    await touchAndUpdate(roomId, patch);
    return roomId;
  }

  // 遊戲已結束才拒絕加入；遊戲進行中仍允許進場——
  // 可能是被說書人移除（驅逐斷線者）後重新連線的玩家。以無座位狀態進場。
  if (roomData.public.status === "finished") {
    throw new Error("遊戲已經結束，無法加入。");
  }


  const updates: Record<string, any> = {};
  updates[`rooms/${roomId}/players/${userId}`] = {
    name: userName,
    avatarUrl: avatarUrl || null,
    isHost: false,
    isAlive: true,
    hasGhostVote: true,
    isOnline: true,
    seat: null
  };

  await touchAndUpdate(roomId, updates);
  return roomId;
};

export const leaveRoom = async (roomId: string, userId: string) => {
  // 只讀判斷需要的 public 與 players，不抓整間房（聊天、覆盤時間軸可能很大）
  const [publicSnap, playersSnap] = await Promise.all([
    get(nref(`rooms/${roomId}/public`)),
    get(nref(`rooms/${roomId}/players`)),
  ]);
  if (!publicSnap.exists()) return;

  const roomData = { public: publicSnap.val(), players: playersSnap.val() };

  // 房主在 lobby 階段離開 → 直接解散房間
  if (roomData.public?.status === "lobby" && roomData.public?.hostId === userId) {
    await deleteRoom(roomId);
    return;
  }

  // 標記為離線（presence，不更新 lastActivityAt，才不會續命死房）
  await update(nref(), { [`rooms/${roomId}/players/${userId}/isOnline`]: false });

  // 若這次離開後房裡已無任何在線玩家 → 刪掉整個房間
  const players: Record<string, any> = roomData.players || {};
  const someoneElseOnline = Object.entries(players).some(
    ([uid, p]) => uid !== userId && (p as any)?.isOnline
  );
  if (!someoneElseOnline) {
    await deleteRoom(roomId);
  }
};

/**
 * 說書人強制將指定玩家移出房間：清掉玩家節點、其私有 role 節點與本輪投票。
 * - seatStatus / grimoire 以「座位號」索引，移除後座位自然空出、座位角色標記保留。
 * - 座位筆記（private/notes/*、seatTokens/*）屬玩家個人資料、也存在其瀏覽器 localStorage，
 *   不特別清除；他人入座同座位時讀的是自己的 uid，不會看到殘留。
 */
export const removePlayerFromRoom = async (roomId: string, targetUid: string) => {
  await touchAndUpdate(roomId, {
    [`rooms/${roomId}/players/${targetUid}`]: null,
    [`rooms/${roomId}/private/${targetUid}`]: null,
    [`rooms/${roomId}/public/votingState/votes/${targetUid}`]: null,
  });
};

/**
 * 說書人提醒玩家查看私訊：寫入當下時間戳到該玩家節點，玩家端偵測到這個值變動就跳出提示。
 * 用時間戳而不是布林值，是為了讓說書人可以連續按、每次都能重新觸發（同一個值 onValue 不會視為變動）。
 */
export const remindPlayer = async (roomId: string, targetUid: string) => {
  await touchAndUpdate(roomId, { [`rooms/${roomId}/players/${targetUid}/reminderAt`]: Date.now() });
};

export const setPlayerSeat = async (roomId: string, userId: string, seatIndex: number | null) => {
  const updates: Record<string, any> = { [`rooms/${roomId}/players/${userId}/seat`]: seatIndex };

  if (seatIndex !== null) {
    // 角色綁在座位上：入座後若該座位已有鐘樓真相角色、且角色已分配，
    // 自動把該角色指派給入座玩家（不論是不是原本那個人），並補上自己座位的筆記標示。
    // 其餘筆記維持清空（移除玩家時已清、新玩家本來就沒有）。
    const [grimSnap, distSnap] = await Promise.all([
      get(nref(`rooms/${roomId}/private/grimoire/${seatIndex}`)),
      get(nref(`rooms/${roomId}/public/rolesDistributed`)),
    ]);
    const seatRoleId = grimSnap.val()?.roleId || null;
    if (seatRoleId && distSnap.val()) {
      // 只寫 players/{uid}/roleId（遊戲狀態）；座位標示由前端以此值顯示，不寫玩家筆記。
      updates[`rooms/${roomId}/players/${userId}/roleId`] = seatRoleId;
    }
  }

  await touchAndUpdate(roomId, updates);
};

export const updateRoomScript = async (roomId: string, scriptId: string) => {
  await touchAndUpdate(roomId, { [`rooms/${roomId}/public/scriptId`]: scriptId });
};

export const updateSeatCount = async (roomId: string, seatCount: number) => {
  await touchAndUpdate(roomId, { [`rooms/${roomId}/public/seatCount`]: seatCount });
};

export const setGrimoireRole = async (roomId: string, seatIndex: number, roleId: string | null) => {
  const path = `rooms/${roomId}/private/grimoire/${seatIndex}`;
  await touchAndUpdate(roomId, { [path]: roleId === null ? null : { roleId } });
};

export const setGrimoireBluff = async (roomId: string, index: number, roleId: string | null) => {
  await touchAndUpdate(roomId, { [`rooms/${roomId}/private/bluffs/${index}`]: roleId });
};

export const setCustomScript = async (roomId: string, scriptData: any) => {
  await touchAndUpdate(roomId, { 
    [`rooms/${roomId}/public/scriptId`]: "custom",
    [`rooms/${roomId}/public/customScript`]: scriptData
  });
};

export const updateDistribution = async (roomId: string, distribution: number[]) => {
  await touchAndUpdate(roomId, { [`rooms/${roomId}/public/distribution`]: distribution });
};

export const applySetupToRoom = async (roomId: string, setup: any, setupId?: string, hostId?: string | null) => {
  const updates: any = {};

  updates[`rooms/${roomId}/public/scriptId`] = setup.scriptId;
  updates[`rooms/${roomId}/public/seatCount`] = setup.seatCount;
  updates[`rooms/${roomId}/public/distribution`] = setup.distribution;
  updates[`rooms/${roomId}/public/customScript`] = setup.customScript !== undefined ? setup.customScript : null;
  updates[`rooms/${roomId}/public/settings`] = setup.settings || {
    evilKnowsEachOther: true,
    evilCanMsg: false,
    demonKnowsBluffs: true,
    minionKnowsBluffs: true,
    privateMsgMode: 'none', // 'none' | 'adjacent' | 'all'
  };
  updates[`rooms/${roomId}/public/fabled`] = setup.fabled || [];
  
  if (setupId) {
    updates[`rooms/${roomId}/public/activeSetupId`] = setupId;
  }
  
  updates[`rooms/${roomId}/private/bluffs`] = setup.bluffs !== undefined ? setup.bluffs : null;
  updates[`rooms/${roomId}/private/grimoire`] = setup.grimoire !== undefined ? setup.grimoire : null;

  // 說書人在鐘樓真相放的座位提醒標記（完整配置匯入時一併還原）
  if (setup.grimoireTokens !== undefined && hostId) {
    updates[`rooms/${roomId}/private/grimoireTokens/${hostId}`] = setup.grimoireTokens || null;
  }

  await touchAndUpdate(roomId, updates);
};

export const updateRoomSettings = async (roomId: string, settings: any) => {
  await touchAndUpdate(roomId, { [`rooms/${roomId}/public/settings`]: settings });
};

export const updateFabled = async (roomId: string, fabled: string[]) => {
  await touchAndUpdate(roomId, { [`rooms/${roomId}/public/fabled`]: fabled });
};

export const updateFabledIndex = async (roomId: string, index: number, roleId: string | null) => {
  await touchAndUpdate(roomId, { [`rooms/${roomId}/public/fabled/${index}`]: roleId });
};

export const updateCustomFabledRule = async (roomId: string, customRule: string) => {
  await touchAndUpdate(roomId, { [`rooms/${roomId}/public/customFabledRule`]: customRule });
};

const applySeatPermutation = async (
  roomId: string,
  grimoireState: any,
  seatCount: number,
  sourceSeats: number[],
  extra?: {
    hostId?: string | null;
    tokens?: Record<number, any> | null;
  },
) => {
  const updates: Record<string, any> = {};
  const hostId = extra?.hostId;
  const tokens = extra?.tokens || null;
  for (let i = 1; i <= seatCount; i++) {
    const sourceSeat = sourceSeats[i - 1];
    updates[`rooms/${roomId}/private/grimoire/${i}`] = grimoireState?.[sourceSeat] || null;
    // 鐘樓真相分頁：說書人放在座位上的提醒標記（grimoireTokens）跟著角色一起移動。
    // 只動說書人（hostId）在鐘樓真相分頁的 grimoireTokens，不碰 public、其他玩家、
    // 也不碰 seatTokens / notes（那是舞台中央用的）→ 舞台中央完全不受影響。
    if (hostId && tokens) {
      updates[`rooms/${roomId}/private/grimoireTokens/${hostId}/${i}`] = tokens[sourceSeat] || null;
    }
  }
  await touchAndUpdate(roomId, updates);
};

export const rotateGrimoireRoles = async (
  roomId: string,
  grimoireState: any,
  seatCount: number,
  direction: 'cw' | 'ccw',
  extra?: {
    hostId?: string | null;
    tokens?: Record<number, any> | null;
  },
) => {
  const sourceSeats = Array.from({ length: seatCount }, (_, idx) => {
    const i = idx + 1;
    return direction === 'cw' ? (i === 1 ? seatCount : i - 1) : (i === seatCount ? 1 : i + 1);
  });
  await applySeatPermutation(roomId, grimoireState, seatCount, sourceSeats, extra);
};

export const shuffleGrimoireRoles = async (
  roomId: string,
  grimoireState: any,
  seatCount: number,
  extra?: {
    hostId?: string | null;
    tokens?: Record<number, any> | null;
  },
) => {
  const sourceSeats = Array.from({ length: seatCount }, (_, idx) => idx + 1);
  for (let i = sourceSeats.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [sourceSeats[i], sourceSeats[j]] = [sourceSeats[j], sourceSeats[i]];
  }
  await applySeatPermutation(roomId, grimoireState, seatCount, sourceSeats, extra);
};

export const distributeRoles = async (roomId: string, players: Record<string, any>, grimoire: any, bluffs: any[], script: any, settings: any) => {
  const updates: Record<string, any> = {};
  
  const evilPlayers: {uid: string, name: string, roleId: string, type: string, seat: number}[] = [];
  
  Object.entries(players).forEach(([uid, p]) => {
    const seat = p.seat;
    if (seat && grimoire[seat]) {
      const roleId = grimoire[seat].roleId;
      const roleDef = script?.roles.find((r: any) => r.id === roleId);
      if (roleDef && (roleDef.type === 'demon' || roleDef.type === 'minion')) {
        evilPlayers.push({ uid, name: p.name, roleId, type: roleDef.type, seat });
      }
    }
  });

  const hostSnapshot = await get(nref(`rooms/${roomId}/public/hostId`));
  const hostId = hostSnapshot.val();

  Object.entries(players).forEach(([uid, p]) => {
    const seat = p.seat;
    if (seat && grimoire[seat]) {
      const roleId = grimoire[seat].roleId;
      const roleDef = script?.roles.find((r: any) => r.id === roleId);
      
      updates[`rooms/${roomId}/players/${uid}/roleId`] = roleId;
      
      if (roleDef) {
        let flavor = "";
        let colorTag = "";
        if (roleDef.type === 'demon' || roleDef.type === 'minion') {
          flavor = roleDef.flavor || `你是黑鍾鎮隱藏的邪惡存在 一段被遺忘的過去\n人們是如此稱呼你 ${roleDef.name}`;
          colorTag = "red";
        } else {
          flavor = roleDef.flavor || `你是這迷霧重重的黑鍾鎮中，尋求真相與希望的光芒\n人們是如此稱呼你 ${roleDef.name}`;
          colorTag = "blue";
        }

        let chatMsg = `[${colorTag}]${flavor}[/${colorTag}]\n\n你是黑鍾鎮的 - ${roleDef.name}\n\n你的能力是 - ${roleDef.ability}`;

        if (settings?.evilKnowsEachOther && (roleDef.type === 'demon' || roleDef.type === 'minion')) {
          chatMsg += `\n\n【邪惡陣營資訊】\n`;
          if (roleDef.type === 'demon') {
            const minions = evilPlayers.filter(e => e.type === 'minion');
            const otherDemons = evilPlayers.filter(e => e.type === 'demon' && e.uid !== uid);
            if (minions.length > 0) {
              chatMsg += `你的爪牙：\n`;
              minions.forEach(e => {
                const eRole = script?.roles.find((r: any) => r.id === e.roleId);
                chatMsg += `第 ${e.seat} 號座位：${e.name} (${eRole ? eRole.name : '未知'})\n`;
              });
            }
            if (otherDemons.length > 0) {
              chatMsg += `其他惡魔：\n`;
              otherDemons.forEach(e => {
                const eRole = script?.roles.find((r: any) => r.id === e.roleId);
                chatMsg += `第 ${e.seat} 號座位：${e.name} (${eRole ? eRole.name : '未知'})\n`;
              });
            }
            if (minions.length === 0 && otherDemons.length === 0) {
              chatMsg += `（無其他邪惡陣營玩家）\n`;
            }
          } else {
            const demons = evilPlayers.filter(e => e.type === 'demon');
            const otherMinions = evilPlayers.filter(e => e.type === 'minion' && e.uid !== uid);
            demons.forEach(e => {
              chatMsg += `惡魔：第 ${e.seat} 號座位：${e.name}\n`;
            });
            otherMinions.forEach(e => {
              chatMsg += `其他爪牙：第 ${e.seat} 號座位：${e.name}\n`;
            });
            if (demons.length === 0 && otherMinions.length === 0) {
              chatMsg += `（無其他邪惡陣營玩家）\n`;
            }
          }
        }

        // 偽裝牌：依「惡魔/爪牙得知偽裝」設定決定（不再依人數），預設開啟
        // 只採計當前劇本中找得到的角色，避免切換劇本後殘留的舊劇本 roleId（在 UI 中顯示為空白）被當成英文 ID 發送
        const knowsBluffs =
          (roleDef.type === 'demon' && settings?.demonKnowsBluffs !== false) ||
          (roleDef.type === 'minion' && settings?.minionKnowsBluffs !== false);
        if (knowsBluffs && bluffs && bluffs.length > 0) {
          const bluffNames = bluffs
            .map(b => (b ? script?.roles.find((r: any) => r.id === b)?.name : undefined))
            .filter(Boolean);
          if (bluffNames.length > 0) {
            chatMsg += `\n\n你的偽裝牌是：${bluffNames.join('、')}`;
          }
        }
        
        // Also send this chatMsg to the DM channel between hostId and uid
        if (hostId && hostId !== uid) {
          const uids = [uid, hostId].sort();
          const channelId = `dm_${uids[0]}_${uids[1]}`;
          updates[`rooms/${roomId}/messages/${channelId}/${Date.now()}_sys`] = {
            senderUid: 'system',
            senderName: '說書人',
            text: chatMsg,
            timestamp: Date.now()
          };
        }
        // 玩家自己座位的角色由前端依 players/{uid}/roleId 顯示，不再寫入 Firebase 玩家筆記。
      }
    } else {
      updates[`rooms/${roomId}/players/${uid}/roleId`] = null;
    }
  });

  // 如果有說書人，將鐘樓真相的角色與筆記帶入說書人的舞台中央
  if (hostId) {
    const hostNotes: Record<number, string> = {};
    Object.entries(grimoire || {}).forEach(([seat, g]: [string, any]) => {
      if (g?.roleId) {
        hostNotes[Number(seat)] = g.roleId;
      }
    });
    updates[`rooms/${roomId}/private/notes/${hostId}`] = hostNotes;

    // 複製說書人在真相的筆記標記到舞台中央
    const grimoireTokensSnapshot = await get(nref(`rooms/${roomId}/private/grimoireTokens/${hostId}`));
    const hostGrimoireTokens = grimoireTokensSnapshot.val() || null;
    updates[`rooms/${roomId}/private/seatTokens/${hostId}`] = hostGrimoireTokens;
  }
  
  // 標記角色已分配（鎖定會影響排版的說書人操作，直到收回角色）
  updates[`rooms/${roomId}/public/rolesDistributed`] = true;

  await touchAndUpdate(roomId, updates);

  // 記錄復盤事件
  import("./replayService").then(({ recordReplayEvent }) => {
    recordReplayEvent(roomId, {
      dayNumber: 0,
      timePhase: 'day',
      type: 'ROLE_ASSIGNED',
      title: '說書人分配角色',
      description: '說書人已完成全場座位角色與身分資訊發放。'
    }).catch(console.error);
  });
};

export const recallRoles = async (roomId: string, players: Record<string, any>) => {
  const updates: Record<string, any> = {};
  Object.keys(players).forEach(uid => {
    updates[`rooms/${roomId}/players/${uid}/roleId`] = null;
    updates[`rooms/${roomId}/private/notes/${uid}`] = null; // Clear all notes or just their own seat? Let's just clear roleId. Wait, better clear all notes? The user said "玩家的座位也自動放上...". If we recall roles, maybe they want to clear their role from the notes. I'll just clear the roleId from players so it counts as recalled.
  });
  updates[`rooms/${roomId}/public/rolesDistributed`] = false;
  updates[`rooms/${roomId}/public/blindDraw`] = null;
  updates[`rooms/${roomId}/private/blindDrawSecret`] = null;
  updates[`rooms/${roomId}/private/blindDrawRevealed`] = null;
  await touchAndUpdate(roomId, updates);
};

export const updateSeatStatus = async (roomId: string, seatIndex: number, status: Partial<import('../data/types').SeatStatus>) => {
  // 逐欄位寫入，等同 { ...current, ...status }，免去先讀再整包覆寫
  const updates: Record<string, any> = {};
  Object.entries(status).forEach(([k, v]) => {
    updates[`rooms/${roomId}/public/seatStatus/${seatIndex}/${k}`] = v ?? null;
  });
  await touchAndUpdate(roomId, updates);

  // 記錄復盤事件 (若生死狀態改變)
  if (status.isDead !== undefined) {
    import("./replayService").then(async ({ recordReplayEvent }) => {
      const [playersSnap, pubSnap] = await Promise.all([
        get(nref(`rooms/${roomId}/players`)),
        get(nref(`rooms/${roomId}/public`)),
      ]);
      const players = playersSnap.val() || {};
      const pub = pubSnap.val() || {};
      const seatLabel = String(seatIndex).padStart(2, '0');
      const player = Object.values(players).find((p: any) => p?.seat === seatIndex) as any;
      const name = player?.name || `${seatLabel} 號座位`;
      const day = pub.dayNumber ?? 0;
      const isNight = pub.timePhase === 'night';
      const currentPhase: 'day' | 'night' = isNight ? 'night' : 'day';
      const timeLabel = formatGameTime(day, currentPhase);
      recordReplayEvent(roomId, {
        dayNumber: day,
        timePhase: currentPhase,
        type: 'DEATH_TOGGLE',
        title: status.isDead
          ? `${seatLabel}. ${name} 於${timeLabel}死亡`
          : `${seatLabel}. ${name} 復活`,
        description: status.isDead
          ? `${seatLabel}. ${name} 於${timeLabel}死亡。`
          : `${seatLabel}. ${name} 於${timeLabel}被標記為存活。`,
        // 死亡：復盤時以紅框強調該座位（與行動者同色），標籤寫「死亡」
        ...(status.isDead ? { actorSeat: seatIndex, highlightedSeats: [seatIndex] } : {}),
      }).catch(console.error);

      postTownSquareAnnouncement(
        roomId,
        status.isDead
          ? `${seatLabel}. ${name} 於${timeLabel}死亡`
          : `${seatLabel}. ${name} 於${timeLabel}被標記為存活`,
        'death',
        {
          name: `${seatLabel}. ${name}`,
          day,
          phase: currentPhase,
          dead: !!status.isDead,
        },
      ).catch(console.error);
    });
  }
};

export const updateVotingState = async (roomId: string, stateUpdate: Partial<import('../data/types').VotingState>) => {
  // 逐欄位寫入，等同 { ...current, ...stateUpdate }；只推送有變的欄位，不再整包（含所有人的票）重送
  const updates: Record<string, any> = {};
  Object.entries(stateUpdate).forEach(([k, v]) => {
    updates[`rooms/${roomId}/public/votingState/${k}`] = v ?? null;
  });
  await touchAndUpdate(roomId, updates);
};

export const updatePlayerVote = async (roomId: string, userUid: string, vote: boolean) => {
  await touchAndUpdate(roomId, { [`rooms/${roomId}/public/votingState/votes/${userUid}`]: vote });
};


export const addVoteRecord = async (roomId: string, record: any) => {
  // 只寫新的一筆到陣列尾端（public 已在監聽中，這次 get 走本地快取），不再整個陣列重寫推送給全場
  const snapshot = await get(nref(`rooms/${roomId}/public/voteHistory`));
  const history = snapshot.val();
  const nextIndex = Array.isArray(history) ? history.length : Object.keys(history || {}).length;
  await touchAndUpdate(roomId, { [`rooms/${roomId}/public/voteHistory/${nextIndex}`]: record });

  // 提名／投票結果不再寫入復盤紀錄（只保留廣場公告與投票紀錄面板）；
  // 復盤時間軸僅記錄死亡等關鍵事件。

  postTownSquareAnnouncement(
    roomId,
    `${record.nominatorName} 提名 ${record.nomineeName}，${record.totalVotes} 票`,
    'nomination',
    {
      nominator: record.nominatorName,
      nominee: record.nomineeName,
      count: record.totalVotes,
    },
  ).catch(console.error);
};

export const updateGameTime = async (roomId: string, dayNumber: number, timePhase: 'day' | 'night') => {
  await touchAndUpdate(roomId, { 
    [`rooms/${roomId}/public/dayNumber`]: dayNumber,
    [`rooms/${roomId}/public/timePhase`]: timePhase,
    [`rooms/${roomId}/public/isNight`]: timePhase === 'night' 
  });

  const timeLabel = formatGameTime(dayNumber, timePhase);

  // 記錄復盤事件
  import("./replayService").then(({ recordReplayEvent }) => {
    recordReplayEvent(roomId, {
      dayNumber,
      timePhase,
      type: 'PHASE_CHANGE',
      title: `進入${timeLabel}`,
      description: `時間推進至${timeLabel} (${timePhase === 'night' ? '黑夜行動' : '白天公聊'})。`
    }).catch(console.error);
  });

  postTownSquareAnnouncement(
    roomId,
    `時間推進至，${timeLabel}`,
    'time',
    { day: dayNumber, phase: timePhase },
  ).catch(console.error);
};

export interface TimerState {
  durationSec: number;
  remainingSec: number;
  isRunning: boolean;
  startedAt: number | null;
}

export const setRoomTimer = async (roomId: string, durationSec: number, autoStart = true) => {
  const timer: TimerState = {
    durationSec,
    remainingSec: durationSec,
    isRunning: autoStart,
    startedAt: autoStart ? Date.now() : null,
  };
  await touchAndUpdate(roomId, { [`rooms/${roomId}/public/timer`]: timer });
};

export const toggleRoomTimer = async (roomId: string, timer: TimerState) => {
  if (timer.isRunning && timer.startedAt) {
    const elapsed = (Date.now() - timer.startedAt) / 1000;
    const remaining = Math.max(0, Math.round(timer.remainingSec - elapsed));
    await touchAndUpdate(roomId, {
      [`rooms/${roomId}/public/timer`]: {
        ...timer,
        remainingSec: remaining,
        isRunning: false,
        startedAt: null,
      },
    });
  } else {
    const remaining = timer.remainingSec > 0 ? timer.remainingSec : timer.durationSec;
    await touchAndUpdate(roomId, {
      [`rooms/${roomId}/public/timer`]: {
        ...timer,
        remainingSec: remaining,
        isRunning: true,
        startedAt: Date.now(),
      },
    });
  }
};

export const adjustRoomTimer = async (roomId: string, deltaSec: number, timer: TimerState) => {
  const currentRem = timer.isRunning && timer.startedAt
    ? Math.max(0, Math.round(timer.remainingSec - (Date.now() - timer.startedAt) / 1000))
    : timer.remainingSec;
  const nextRem = Math.max(0, currentRem + deltaSec);
  await touchAndUpdate(roomId, {
    [`rooms/${roomId}/public/timer`]: {
      durationSec: Math.max(timer.durationSec, nextRem),
      remainingSec: nextRem,
      isRunning: timer.isRunning && nextRem > 0,
      startedAt: timer.isRunning && nextRem > 0 ? Date.now() : null,
    },
  });
};

export const clearRoomTimer = async (roomId: string) => {
  await touchAndUpdate(roomId, { [`rooms/${roomId}/public/timer`]: null });
};

export const stopRoomTimer = async (roomId: string, timer: TimerState) => {
  await touchAndUpdate(roomId, {
    [`rooms/${roomId}/public/timer`]: {
      durationSec: timer.durationSec,
      remainingSec: 0,
      isRunning: false,
      startedAt: null,
    },
  });
};

const MOCK_PLAYER_NAMES = [
  '艾莉絲', '鮑伯', '克萊兒', '大衛', '伊芙', '弗蘭克', '格蕾絲', '漢斯',
  '艾比', '傑克', '凱文', '莉莉', '馬克', '妮娜', '奧斯卡',
];

export const fillMockPlayers = async (
  roomId: string,
  seatCount: number,
  existingPlayers: Record<string, any> | { uid: string; seat?: number | null }[],
) => {
  const playerList = Array.isArray(existingPlayers)
    ? existingPlayers
    : Object.entries(existingPlayers || {}).map(([uid, p]) => ({ uid, ...(p || {}) }));

  const occupiedSeats = new Set<number>(
    playerList.map((p) => p.seat).filter((s): s is number => typeof s === 'number' && s > 0),
  );

  const updates: Record<string, any> = {};
  let addedCount = 0;
  for (let seat = 1; seat <= seatCount; seat++) {
    if (occupiedSeats.has(seat)) continue;
    const mockUid = `mock-seat-${seat}-${Date.now().toString(36)}`;
    const baseName = MOCK_PLAYER_NAMES[(seat - 1) % MOCK_PLAYER_NAMES.length];
    updates[`rooms/${roomId}/players/${mockUid}`] = {
      name: `[假人] ${baseName}`,
      isHost: false,
      isAlive: true,
      hasGhostVote: true,
      isOnline: true,
      seat,
      isMock: true,
    };
    addedCount++;
  }

  if (addedCount > 0) {
    await touchAndUpdate(roomId, updates);
  }
  return addedCount;
};

export const clearMockPlayers = async (
  roomId: string,
  existingPlayers: Record<string, any> | { uid: string; isMock?: boolean }[],
) => {
  const playerList = Array.isArray(existingPlayers)
    ? existingPlayers
    : Object.entries(existingPlayers || {}).map(([uid, p]) => ({ uid, ...(p || {}) }));

  const updates: Record<string, any> = {};
  let removedCount = 0;
  playerList.forEach((p) => {
    if (p.uid.startsWith('mock-') || p.isMock) {
      updates[`rooms/${roomId}/players/${p.uid}`] = null;
      removedCount++;
    }
  });

  if (removedCount > 0) {
    await touchAndUpdate(roomId, updates);
  }
  return removedCount;
};

export const saveBattleReport = async (roomId: string, notes: { id: string; text: string; afterIndex: number }[]) => {
  await touchAndUpdate(roomId, {
    [`rooms/${roomId}/private/battleReport`]: {
      notes,
      updatedAt: Date.now(),
    },
  });
};

/** 僅供說書人訂閱每張盲抽卡片對應的真實角色與原始座位 */
export const subscribeBlindDrawSecret = (
  roomId: string,
  callback: (secret: Record<number, BlindDrawCardSecret> | null) => void,
) => {
  const secretRef = nref(`rooms/${roomId}/private/blindDrawSecret`);
  return onValue(secretRef, (snapshot) => {
    callback(snapshot.val() || null);
  });
};

/** 玩家僅訂閱自己抽到的盲抽角色（他人無法讀取） */
export const subscribeMyBlindDrawRole = (
  roomId: string,
  userUid: string,
  callback: (roleId: string | null) => void,
) => {
  const myRef = nref(`rooms/${roomId}/private/blindDrawRevealed/${userUid}`);
  return onValue(myRef, (snapshot) => {
    const val = snapshot.val();
    callback(typeof val === 'string' ? val : null);
  });
};

/** 說書人將已抽選卡片的真實角色寫入該玩家專屬的 private/blindDrawRevealed/{uid} */
export const revealBlindDrawRolesToPlayers = async (
  roomId: string,
  entries: Record<string, string | null>,
) => {
  const updates: Record<string, any> = {};
  Object.entries(entries).forEach(([uid, roleId]) => {
    updates[`rooms/${roomId}/private/blindDrawRevealed/${uid}`] = roleId;
  });
  if (Object.keys(updates).length > 0) {
    await update(nref(), updates);
  }
};

/** 啟動盲抽角色：將當前魔典各座位洗牌編號為 1..seatCount，並寫入說書人專用密文與公開狀態 */
export const startBlindDraw = async (
  roomId: string,
  seatCount: number,
  grimoireState: Record<number, any>,
) => {
  const sourceSeats = Array.from({ length: seatCount }, (_, idx) => idx + 1);
  for (let i = sourceSeats.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [sourceSeats[i], sourceSeats[j]] = [sourceSeats[j], sourceSeats[i]];
  }

  const secret: Record<number, BlindDrawCardSecret> = {};
  sourceSeats.forEach((sourceSeat, idx) => {
    const cardNumber = idx + 1;
    secret[cardNumber] = {
      sourceSeat,
      roleId: grimoireState?.[sourceSeat]?.roleId ?? null,
    };
  });

  const initialState: BlindDrawState = {
    status: 'selecting_starter',
    seatCount,
    starterSeat: null,
    currentTurnSeat: null,
    startedAt: Date.now(),
  };

  await touchAndUpdate(roomId, {
    [`rooms/${roomId}/private/blindDrawSecret`]: secret,
    [`rooms/${roomId}/private/blindDrawRevealed`]: null,
    [`rooms/${roomId}/public/blindDraw`]: initialState,
  });
};

/** 說書人指定起始抽選的座位號碼，開始順時鐘抽選 */
export const selectBlindDrawStarter = async (roomId: string, starterSeat: number) => {
  await touchAndUpdate(roomId, {
    [`rooms/${roomId}/public/blindDraw/status`]: 'drawing',
    [`rooms/${roomId}/public/blindDraw/starterSeat`]: starterSeat,
    [`rooms/${roomId}/public/blindDraw/currentTurnSeat`]: starterSeat,
  });
};

/** 玩家（或說書人代抽）抽選指定編號的卡片，並自動推進至下一位順時鐘座位 */
export const pickBlindDrawCard = async (
  roomId: string,
  seatNumber: number,
  cardNumber: number,
) => {
  const blindDrawRef = nref(`rooms/${roomId}/public/blindDraw`);
  await runTransaction(blindDrawRef, (current: BlindDrawState | null) => {
    if (!current || current.status !== 'drawing') return current;
    if (current.currentTurnSeat !== seatNumber) return current;
    if (current.picks?.[seatNumber] || current.cardOwners?.[cardNumber]) return current;

    const picks: Record<number, number> = {
      ...(current.picks || {}),
      [seatNumber]: cardNumber,
    };
    const cardOwners: Record<number, number> = {
      ...(current.cardOwners || {}),
      [cardNumber]: seatNumber,
    };

    let nextSeat: number | null = null;
    for (let offset = 1; offset <= current.seatCount; offset++) {
      const candidate = ((seatNumber - 1 + offset) % current.seatCount) + 1;
      if (!picks[candidate]) {
        nextSeat = candidate;
        break;
      }
    }

    return {
      ...current,
      picks,
      cardOwners,
      currentTurnSeat: nextSeat,
      status: nextSeat === null ? 'finalizing' : 'drawing',
    };
  });
};

/** 取消盲抽並清除暫存狀態（不影響既有排版與筆記） */
export const cancelBlindDraw = async (roomId: string) => {
  await touchAndUpdate(roomId, {
    [`rooms/${roomId}/public/blindDraw`]: null,
    [`rooms/${roomId}/private/blindDrawSecret`]: null,
    [`rooms/${roomId}/private/blindDrawRevealed`]: null,
  });
};

/** 全體盲抽完成後，依抽選結果轉移魔典角色與說書人排版筆記（grimoireTokens），並正式分配角色 */
export const finalizeBlindDraw = async (
  roomId: string,
  players: Record<string, any>,
  grimoireState: Record<number, any>,
  blindDrawState: BlindDrawState,
  blindDrawSecret: Record<number, BlindDrawCardSecret>,
  bluffs: any[],
  script: any,
  settings: any,
  hostId?: string | null,
  hostGrimoireTokens?: Record<number, any> | null,
) => {
  const { seatCount, picks } = blindDrawState;
  const sourceSeats: number[] = [];
  const newGrimoire: Record<number, any> = {};

  for (let seat = 1; seat <= seatCount; seat++) {
    const cardNum = picks?.[seat];
    const sourceSeat = (cardNum && blindDrawSecret[cardNum]?.sourceSeat) || seat;
    sourceSeats.push(sourceSeat);
    newGrimoire[seat] = grimoireState?.[sourceSeat] || null;
  }

  await applySeatPermutation(roomId, grimoireState, seatCount, sourceSeats, {
    hostId,
    tokens: hostGrimoireTokens,
  });

  await distributeRoles(roomId, players, newGrimoire, bluffs, script, settings);

  await touchAndUpdate(roomId, {
    [`rooms/${roomId}/public/blindDraw`]: null,
    [`rooms/${roomId}/private/blindDrawSecret`]: null,
    [`rooms/${roomId}/private/blindDrawRevealed`]: null,
  });
};
