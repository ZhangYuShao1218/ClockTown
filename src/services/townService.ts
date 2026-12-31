import { get, onValue, push, update } from "firebase/database";
import { nref } from "./firebase";
import { AllRoles } from "../data/roles";

export type TownRole = "mayor" | "storyteller" | "villager";
export type ApplicationStatus = "pending" | "approved" | "rejected";

export interface Town {
  id: string;
  name: string;
  description?: string;
  icon?: string;
  mayorUid: string;
  mayorEmail: string;
  mayorName: string;
  passcodeHash: string;
  storytellersPublic?: boolean;
  membersPublic?: boolean;
  statsPublic?: boolean;
  requireJoinApproval?: boolean;
  customTags?: string[];
  createdAt: number;
}

export interface TownStoryteller {
  uid: string;
  name: string;
  email: string;
  avatarUrl?: string | null;
  role: TownRole;
  joinedAt: number;
}

export interface StorytellerTownMembership {
  townId: string;
  townName: string;
  role: TownRole;
}

export interface TownApplication {
  uid: string;
  townId: string;
  name: string;
  email: string;
  avatarUrl?: string | null;
  requestedRole?: "storyteller" | "villager";
  message: string;
  status: ApplicationStatus;
  createdAt: number;
  reviewedAt?: number;
}

export interface TownReplayPlayerSummary {
  uid?: string;
  name: string;
  seat?: number;
  roleId?: string;
  customRoleName?: string;
  finalAlignment?: "good" | "evil";
  isTownMember?: boolean;
}

export interface TownReplaySummary {
  replayId: string;
  roomId: string;
  townId: string;
  title: string;
  scriptId?: string;
  scriptName?: string;
  winner?: "good" | "evil" | null;
  playerCount: number;
  storytellerUid: string;
  storytellerName: string;
  note?: string;
  battleReportText?: string;
  tags?: string[];
  createdAt: number;
  endedAt: number;
  hasReplay?: boolean;
  playersSummary: TownReplayPlayerSummary[];
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string | null;
  updatedAt: number;
}

export const PASSCODE_MAX_LENGTH = 15;

export const hashPasscode = async (passcode: string): Promise<string> => {
  const trimmed = passcode.trim();
  if (!trimmed) return "";
  const data = new TextEncoder().encode(trimmed);
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
};

export const verifyTownPasscode = async (
  town: Town,
  inputPasscode: string,
): Promise<boolean> => {
  if (!town.passcodeHash) return true;
  const inputHash = await hashPasscode(inputPasscode);
  return inputHash === town.passcodeHash;
};

export const subscribeTowns = (
  callback: (towns: Town[]) => void,
  onError?: (err: Error) => void,
) => {
  return onValue(
    nref("towns"),
    (snapshot) => {
      const val = (snapshot.val() || {}) as Record<string, Omit<Town, "id">>;
      const list: Town[] = Object.entries(val)
        .map(([id, data]) => ({ id, ...data }))
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      callback(list);
    },
    (err) => {
      console.error("讀取小鎮列表失敗:", err);
      onError?.(err);
    },
  );
};

export const subscribeTown = (
  townId: string,
  callback: (town: Town | null) => void,
) => {
  return onValue(nref(`towns/${townId}`), (snapshot) => {
    if (!snapshot.exists()) {
      callback(null);
      return;
    }
    callback({ id: townId, ...(snapshot.val() as Omit<Town, "id">) });
  });
};

export const getTown = async (townId: string): Promise<Town | null> => {
  const snap = await get(nref(`towns/${townId}`));
  if (!snap.exists()) return null;
  return { id: townId, ...(snap.val() as Omit<Town, "id">) };
};

export const subscribeMyTownMembership = (
  uid: string | undefined,
  callback: (membership: StorytellerTownMembership | null) => void,
) => {
  if (!uid) {
    callback(null);
    return () => {};
  }
  return onValue(nref(`storytellerTownMap/${uid}`), (snapshot) => {
    callback(snapshot.exists() ? (snapshot.val() as StorytellerTownMembership) : null);
  });
};

export const getMyTownMembership = async (
  uid: string,
): Promise<StorytellerTownMembership | null> => {
  const snap = await get(nref(`storytellerTownMap/${uid}`));
  return snap.exists() ? (snap.val() as StorytellerTownMembership) : null;
};

export const subscribeTownStorytellers = (
  townId: string,
  callback: (list: TownStoryteller[]) => void,
) => {
  return onValue(nref(`townStorytellers/${townId}`), (snapshot) => {
    const val = (snapshot.val() || {}) as Record<string, TownStoryteller>;
    const list = Object.values(val).sort((a, b) => {
      if (a.role !== b.role) return a.role === "mayor" ? -1 : 1;
      return (a.joinedAt || 0) - (b.joinedAt || 0);
    });
    callback(list);
  });
};

export const subscribeTownReplays = (
  townId: string,
  callback: (list: TownReplaySummary[]) => void,
) => {
  return onValue(nref(`townReplays/${townId}`), (snapshot) => {
    const val = (snapshot.val() || {}) as Record<string, TownReplaySummary>;
    const list = Object.values(val).sort(
      (a, b) => (b.endedAt || b.createdAt || 0) - (a.endedAt || a.createdAt || 0),
    );
    callback(list);
  });
};

export const subscribeTownApplications = (
  townId: string,
  callback: (list: TownApplication[]) => void,
) => {
  return onValue(nref(`townApplications/${townId}`), (snapshot) => {
    const val = (snapshot.val() || {}) as Record<string, TownApplication>;
    const list = Object.values(val).sort(
      (a, b) => (b.createdAt || 0) - (a.createdAt || 0),
    );
    callback(list);
  });
};

export const subscribeMyTownApplication = (
  townId: string,
  uid: string | undefined,
  callback: (app: TownApplication | null) => void,
) => {
  if (!uid) {
    callback(null);
    return () => {};
  }
  return onValue(nref(`townApplications/${townId}/${uid}`), (snapshot) => {
    callback(snapshot.exists() ? (snapshot.val() as TownApplication) : null);
  });
};

export const applyToTown = async (
  townId: string,
  applicant: { uid: string; name: string; email: string; avatarUrl?: string | null },
  message: string,
  requestedRole: "storyteller" | "villager" = "storyteller",
) => {
  const existingMembership = await getMyTownMembership(applicant.uid);
  if (existingMembership) {
    throw new Error(`你已經是「${existingMembership.townName}」的成員，無法同時加入其他小鎮。`);
  }

  const town = await getTown(townId);
  if (!town) {
    throw new Error("找不到該小鎮。");
  }

  // 若申請成為鎮民且小鎮未開啟「進入審核」，直接加入
  if (requestedRole === "villager" && town.requireJoinApproval === false) {
    const now = Date.now();
    const member: TownStoryteller = {
      uid: applicant.uid,
      name: applicant.name,
      email: applicant.email,
      avatarUrl: applicant.avatarUrl || null,
      role: "villager",
      joinedAt: now,
    };
    const membership: StorytellerTownMembership = {
      townId,
      townName: town.name,
      role: "villager",
    };
    await update(nref(), {
      [`townStorytellers/${townId}/${applicant.uid}`]: member,
      [`storytellerTownMap/${applicant.uid}`]: membership,
    });
    return { autoJoined: true };
  }

  const application: TownApplication = {
    uid: applicant.uid,
    townId,
    name: applicant.name,
    email: applicant.email,
    avatarUrl: applicant.avatarUrl || null,
    requestedRole,
    message: message.trim(),
    status: "pending",
    createdAt: Date.now(),
  };

  await update(nref(), {
    [`townApplications/${townId}/${applicant.uid}`]: application,
  });
  return { autoJoined: false };
};

export const approveTownApplication = async (
  townId: string,
  townName: string,
  app: TownApplication,
) => {
  const existingMembership = await getMyTownMembership(app.uid);
  if (existingMembership && existingMembership.townId !== townId) {
    throw new Error(`該玩家已加入其他小鎮（${existingMembership.townName}）。`);
  }

  const assignedRole: TownRole =
    app.requestedRole === "villager" ? "villager" : "storyteller";
  const now = Date.now();
  const storyteller: TownStoryteller = {
    uid: app.uid,
    name: app.name,
    email: app.email,
    avatarUrl: app.avatarUrl || null,
    role: assignedRole,
    joinedAt: now,
  };
  const membership: StorytellerTownMembership = {
    townId,
    townName,
    role: assignedRole,
  };

  await update(nref(), {
    [`townApplications/${townId}/${app.uid}/status`]: "approved",
    [`townApplications/${townId}/${app.uid}/reviewedAt`]: now,
    [`townStorytellers/${townId}/${app.uid}`]: storyteller,
    [`storytellerTownMap/${app.uid}`]: membership,
  });
};

export const rejectTownApplication = async (townId: string, uid: string) => {
  await update(nref(), {
    [`townApplications/${townId}/${uid}/status`]: "rejected",
    [`townApplications/${townId}/${uid}/reviewedAt`]: Date.now(),
  });
};

export const removeTownStoryteller = async (townId: string, uid: string) => {
  const town = await getTown(townId);
  if (town?.mayorUid === uid) {
    throw new Error("無法移除鎮長身分。");
  }
  await update(nref(), {
    [`townStorytellers/${townId}/${uid}`]: null,
    [`storytellerTownMap/${uid}`]: null,
  });
};

export const updateTownMemberRole = async (
  townId: string,
  uid: string,
  role: "storyteller" | "villager",
) => {
  const town = await getTown(townId);
  if (town?.mayorUid === uid) {
    throw new Error("無法變更鎮長身分。");
  }
  await update(nref(), {
    [`townStorytellers/${townId}/${uid}/role`]: role,
    [`storytellerTownMap/${uid}/role`]: role,
  });
};

export const updateTownPasscode = async (townId: string, passcode: string) => {
  const trimmed = passcode.trim();
  if (trimmed.length > PASSCODE_MAX_LENGTH) {
    throw new Error(`密碼長度不得超過 ${PASSCODE_MAX_LENGTH} 個字元。`);
  }
  const passcodeHash = await hashPasscode(trimmed);
  await update(nref(), {
    [`towns/${townId}/passcodeHash`]: passcodeHash,
    [`townSecrets/${townId}/passcode`]: trimmed || null,
  });
};

export const subscribeTownSecretPasscode = (
  townId: string,
  callback: (passcode: string) => void,
) => {
  return onValue(nref(`townSecrets/${townId}/passcode`), (snapshot) => {
    callback(snapshot.exists() ? String(snapshot.val() || "") : "");
  });
};

export const updateTownInfo = async (
  townId: string,
  name: string,
  description: string,
) => {
  const trimmedName = name.trim();
  if (!trimmedName) {
    throw new Error("小鎮名稱不可為空。");
  }
  const updates: Record<string, unknown> = {
    [`towns/${townId}/name`]: trimmedName,
    [`towns/${townId}/description`]: description.trim(),
  };

  const stSnap = await get(nref(`townStorytellers/${townId}`));
  if (stSnap.exists()) {
    const storytellers = stSnap.val() as Record<string, TownStoryteller>;
    Object.keys(storytellers).forEach((uid) => {
      updates[`storytellerTownMap/${uid}/townName`] = trimmedName;
    });
  }

  await update(nref(), updates);
};

export const updateTownSettings = async (
  townId: string,
  patch: Partial<
    Pick<
      Town,
      "storytellersPublic" | "membersPublic" | "statsPublic" | "requireJoinApproval"
    >
  >,
) => {
  const updates: Record<string, boolean> = {};
  if (patch.storytellersPublic !== undefined) {
    updates[`towns/${townId}/storytellersPublic`] = patch.storytellersPublic;
  }
  if (patch.membersPublic !== undefined) {
    updates[`towns/${townId}/membersPublic`] = patch.membersPublic;
  }
  if (patch.statsPublic !== undefined) {
    updates[`towns/${townId}/statsPublic`] = patch.statsPublic;
  }
  if (patch.requireJoinApproval !== undefined) {
    updates[`towns/${townId}/requireJoinApproval`] = patch.requireJoinApproval;
  }
  if (Object.keys(updates).length > 0) {
    await update(nref(), updates);
  }
};

export const updateTownStorytellersVisibility = async (
  townId: string,
  storytellersPublic: boolean,
) => {
  await updateTownSettings(townId, { storytellersPublic });
};

export const updateTownCustomTags = async (
  townId: string,
  customTags: string[],
) => {
  const cleaned = Array.from(
    new Set(customTags.map((t) => t.trim()).filter(Boolean)),
  );
  await update(nref(), {
    [`towns/${townId}/customTags`]: cleaned,
  });
};

export const updateReplayTags = async (
  townId: string,
  replayId: string,
  tags: string[],
) => {
  const cleaned = Array.from(
    new Set(tags.map((t) => t.trim()).filter(Boolean)),
  );
  await update(nref(), {
    [`townReplays/${townId}/${replayId}/tags`]: cleaned,
  });
};

export const subscribeUserProfiles = (
  callback: (profiles: UserProfile[]) => void,
  onError?: (err: Error) => void,
) => {
  return onValue(
    nref("userProfiles"),
    (snapshot) => {
      const val = (snapshot.val() || {}) as Record<string, UserProfile>;
      const list = Object.values(val).sort(
        (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0),
      );
      callback(list);
    },
    (err) => {
      console.error("讀取使用者名單失敗:", err);
      onError?.(err);
    },
  );
};

export const createTown = async (params: {
  name: string;
  description?: string;
  mayorProfile: UserProfile;
}): Promise<string> => {
  const trimmedName = params.name.trim();
  if (!trimmedName) {
    throw new Error("請輸入小鎮名稱。");
  }

  const existingMembership = await getMyTownMembership(params.mayorProfile.uid);
  if (existingMembership) {
    throw new Error(
      `此帳號（${params.mayorProfile.email}）已屬於小鎮「${existingMembership.townName}」，請先解除原小鎮身分或更換鎮長帳號。`,
    );
  }

  const newTownRef = push(nref("towns"));
  const townId = newTownRef.key;
  if (!townId) {
    throw new Error("無法產生小鎮 ID");
  }

  const now = Date.now();
  const townData: Omit<Town, "id"> = {
    name: trimmedName,
    description: params.description?.trim() || "",
    mayorUid: params.mayorProfile.uid,
    mayorEmail: params.mayorProfile.email,
    mayorName: params.mayorProfile.displayName,
    passcodeHash: "",
    storytellersPublic: true,
    membersPublic: true,
    statsPublic: true,
    requireJoinApproval: true,
    customTags: [],
    createdAt: now,
  };

  const mayorStoryteller: TownStoryteller = {
    uid: params.mayorProfile.uid,
    name: params.mayorProfile.displayName,
    email: params.mayorProfile.email,
    avatarUrl: params.mayorProfile.photoURL || null,
    role: "mayor",
    joinedAt: now,
  };

  const membership: StorytellerTownMembership = {
    townId,
    townName: trimmedName,
    role: "mayor",
  };

  await update(nref(), {
    [`towns/${townId}`]: townData,
    [`townStorytellers/${townId}/${params.mayorProfile.uid}`]: mayorStoryteller,
    [`storytellerTownMap/${params.mayorProfile.uid}`]: membership,
  });

  return townId;
};

export const deleteTown = async (townId: string) => {
  const stSnap = await get(nref(`townStorytellers/${townId}`));
  const updates: Record<string, null> = {
    [`towns/${townId}`]: null,
    [`townStorytellers/${townId}`]: null,
    [`townApplications/${townId}`]: null,
    [`townReplays/${townId}`]: null,
  };

  if (stSnap.exists()) {
    const storytellers = stSnap.val() as Record<string, TownStoryteller>;
    Object.keys(storytellers).forEach((uid) => {
      updates[`storytellerTownMap/${uid}`] = null;
    });
  }

  await update(nref(), updates);
};

export const deleteTownReplay = async (townId: string, replayId: string) => {
  await update(nref(), {
    [`townReplays/${townId}/${replayId}`]: null,
    [`replays/${replayId}`]: null,
  });
};

const cleanPlayersSummary = (
  list: TownReplayPlayerSummary[] | undefined,
): TownReplayPlayerSummary[] =>
  (list || []).map((p) => ({
    name: p.name || "未知玩家",
    ...(typeof p.seat === "number" ? { seat: p.seat } : {}),
    ...(p.uid ? { uid: p.uid } : {}),
    ...(p.roleId ? { roleId: p.roleId } : {}),
    ...(p.customRoleName !== undefined && p.customRoleName.trim()
      ? { customRoleName: p.customRoleName.trim() }
      : {}),
    ...(p.finalAlignment ? { finalAlignment: p.finalAlignment } : {}),
    ...(typeof p.isTownMember === "boolean" ? { isTownMember: p.isTownMember } : {}),
  }));

export const createManualTownReplay = async (
  townId: string,
  params: {
    title: string;
    winner: "good" | "evil" | null;
    storytellerUid: string;
    storytellerName: string;
    note?: string;
    battleReportText?: string;
    tags?: string[];
    playersSummary?: TownReplayPlayerSummary[];
    scriptId?: string;
    scriptName?: string;
    playedAt?: number;
  },
): Promise<string> => {
  const newRef = push(nref(`townReplays/${townId}`));
  const replayId = newRef.key;
  if (!replayId) throw new Error("無法建立戰報 ID");

  const cleanedSummary = cleanPlayersSummary(params.playersSummary);
  const ts = params.playedAt || Date.now();
  const payload: TownReplaySummary = {
    replayId,
    roomId: "",
    townId,
    title: params.title.trim(),
    ...(params.scriptId ? { scriptId: params.scriptId } : {}),
    ...(params.scriptName ? { scriptName: params.scriptName } : {}),
    winner: params.winner,
    playerCount: cleanedSummary.length,
    storytellerUid: params.storytellerUid,
    storytellerName: params.storytellerName,
    ...(params.note?.trim() ? { note: params.note.trim() } : {}),
    ...(params.battleReportText?.trim()
      ? { battleReportText: params.battleReportText.trim() }
      : {}),
    ...(params.tags && params.tags.length > 0 ? { tags: params.tags } : {}),
    createdAt: ts,
    endedAt: ts,
    hasReplay: false,
    playersSummary: cleanedSummary,
  };

  await update(nref(), {
    [`townReplays/${townId}/${replayId}`]: payload,
  });
  return replayId;
};

export interface MemberStats {
  total: number;
  wins: number;
  winRate: number;
  redTotal: number;
  redWins: number;
  redWinRate: number;
  blueTotal: number;
  blueWins: number;
  blueWinRate: number;
}

export const findMemberEntryInReplay = (
  replay: TownReplaySummary,
  memberUid?: string,
  fallbackNames: (string | null | undefined)[] = [],
): TownReplayPlayerSummary | undefined => {
  const nameSet = new Set(
    fallbackNames
      .map((n) => n?.trim().toLowerCase())
      .filter((n): n is string => Boolean(n)),
  );
  return (replay.playersSummary || []).find((p) => {
    if (memberUid && p.uid) {
      return p.uid === memberUid;
    }
    return nameSet.has(p.name.trim().toLowerCase());
  });
};

export const computeMemberStats = (
  replays: TownReplaySummary[],
  memberUid?: string,
  fallbackNames: (string | null | undefined)[] = [],
): MemberStats => {
  let redTotal = 0;
  let redWins = 0;
  let blueTotal = 0;
  let blueWins = 0;

  for (const r of replays) {
    if (r.winner !== "good" && r.winner !== "evil") continue;
    const entry = findMemberEntryInReplay(r, memberUid, fallbackNames);
    if (!entry) continue;
    const alignment =
      entry.finalAlignment ||
      (entry.roleId ? AllRoles[entry.roleId]?.alignment : undefined);
    if (alignment === "good") {
      blueTotal += 1;
      if (r.winner === "good") blueWins += 1;
    } else if (alignment === "evil") {
      redTotal += 1;
      if (r.winner === "evil") redWins += 1;
    }
  }

  const total = redTotal + blueTotal;
  const wins = redWins + blueWins;
  return {
    total,
    wins,
    winRate: total > 0 ? Math.round((wins / total) * 100) : 0,
    redTotal,
    redWins,
    redWinRate: redTotal > 0 ? Math.round((redWins / redTotal) * 100) : 0,
    blueTotal,
    blueWins,
    blueWinRate: blueTotal > 0 ? Math.round((blueWins / blueTotal) * 100) : 0,
  };
};

export const formatReplayDate = (ts?: number): string => {
  if (!ts) return "";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}/${m}/${day}`;
};

export const toDateInputValue = (ts?: number): string => {
  const d = ts ? new Date(ts) : new Date();
  if (Number.isNaN(d.getTime())) return "";
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
};

export const parseDateInputToTimestamp = (dateStr?: string): number | undefined => {
  const trimmed = dateStr?.trim();
  if (!trimmed) return undefined;
  const ts = new Date(`${trimmed}T12:00:00`).getTime();
  return Number.isNaN(ts) ? undefined : ts;
};

export const updateTownReplay = async (
  townId: string,
  replayId: string,
  patch: {
    title: string;
    winner: "good" | "evil" | null;
    note?: string;
    battleReportText?: string;
    tags?: string[];
    playersSummary?: TownReplayPlayerSummary[];
    scriptId?: string;
    scriptName?: string;
    hasReplay?: boolean;
    playedDate?: string;
    storytellerUid?: string;
    storytellerName?: string;
  },
) => {
  const cleanedSummary = cleanPlayersSummary(patch.playersSummary);
  const includeFullReplay = patch.hasReplay !== false;
  const playedAt = parseDateInputToTimestamp(patch.playedDate);

  const updates: Record<string, unknown> = {
    [`townReplays/${townId}/${replayId}/title`]: patch.title.trim(),
    [`townReplays/${townId}/${replayId}/winner`]: patch.winner,
    [`townReplays/${townId}/${replayId}/note`]: patch.note?.trim() || null,
    [`townReplays/${townId}/${replayId}/battleReportText`]:
      patch.battleReportText?.trim() || null,
    [`townReplays/${townId}/${replayId}/tags`]:
      patch.tags && patch.tags.length > 0 ? patch.tags : null,
    [`townReplays/${townId}/${replayId}/playersSummary`]: cleanedSummary,
    ...(playedAt ? { [`townReplays/${townId}/${replayId}/endedAt`]: playedAt } : {}),
    ...(includeFullReplay
      ? {
          [`replays/${replayId}/title`]: patch.title.trim(),
          [`replays/${replayId}/winner`]: patch.winner,
          [`replays/${replayId}/note`]: patch.note?.trim() || null,
          [`replays/${replayId}/battleReportText`]:
            patch.battleReportText?.trim() || null,
          [`replays/${replayId}/playersSummary`]: cleanedSummary,
          ...(playedAt ? { [`replays/${replayId}/endedAt`]: playedAt } : {}),
        }
      : {}),
  };

  if (patch.scriptId) {
    updates[`townReplays/${townId}/${replayId}/scriptId`] = patch.scriptId;
    if (includeFullReplay) updates[`replays/${replayId}/scriptId`] = patch.scriptId;
  }
  if (patch.scriptName) {
    updates[`townReplays/${townId}/${replayId}/scriptName`] = patch.scriptName;
    if (includeFullReplay) updates[`replays/${replayId}/scriptName`] = patch.scriptName;
  }
  if (patch.storytellerUid && patch.storytellerName) {
    updates[`townReplays/${townId}/${replayId}/storytellerUid`] = patch.storytellerUid;
    updates[`townReplays/${townId}/${replayId}/storytellerName`] = patch.storytellerName;
    if (includeFullReplay) {
      updates[`replays/${replayId}/storytellerUid`] = patch.storytellerUid;
      updates[`replays/${replayId}/storytellerName`] = patch.storytellerName;
    }
  }

  await update(nref(), updates);
};

export const renameTownMember = async (
  townId: string,
  uid: string,
  newName: string,
  options?: {
    isMayorMember?: boolean;
    syncReplays?: boolean;
    oldName?: string;
  },
): Promise<number> => {
  const trimmed = newName.trim();
  if (!trimmed) throw new Error("名稱不可為空");

  const updates: Record<string, unknown> = {
    [`townStorytellers/${townId}/${uid}/name`]: trimmed,
  };
  if (options?.isMayorMember) {
    updates[`towns/${townId}/mayorName`] = trimmed;
  }

  let updatedReplayCount = 0;
  if (options?.syncReplays) {
    const snap = await get(nref(`townReplays/${townId}`));
    const raw = (snap.val() || {}) as Record<string, TownReplaySummary>;
    const oldLower = options.oldName?.trim().toLowerCase();

    Object.entries(raw).forEach(([replayId, r]) => {
      if (!r) return;
      let changed = false;
      const includeFullReplay = r.hasReplay !== false;

      if (r.storytellerUid === uid && r.storytellerName !== trimmed) {
        updates[`townReplays/${townId}/${replayId}/storytellerName`] = trimmed;
        if (includeFullReplay) {
          updates[`replays/${replayId}/storytellerName`] = trimmed;
        }
        changed = true;
      }

      if (Array.isArray(r.playersSummary)) {
        let summaryChanged = false;
        const nextSummary = r.playersSummary.map((p) => {
          const matchByUid = p.uid === uid;
          const matchByOldName =
            !p.uid && Boolean(oldLower) && p.name.trim().toLowerCase() === oldLower;
          if (matchByUid || matchByOldName) {
            summaryChanged = true;
            return {
              ...p,
              uid,
              name: trimmed,
              isTownMember: true,
            };
          }
          return p;
        });
        if (summaryChanged) {
          const cleaned = cleanPlayersSummary(nextSummary);
          updates[`townReplays/${townId}/${replayId}/playersSummary`] = cleaned;
          if (includeFullReplay) {
            updates[`replays/${replayId}/playersSummary`] = cleaned;
          }
          changed = true;
        }
      }

      if (changed) updatedReplayCount += 1;
    });
  }

  await update(nref(), updates);
  return updatedReplayCount;
};

export const updateTownMemberAvatar = async (
  townId: string,
  uid: string,
  avatarUrl: string | null,
) => {
  await update(nref(), {
    [`townStorytellers/${townId}/${uid}/avatarUrl`]: avatarUrl || null,
  });
};

export const syncStorytellerDisplayName = async (
  townId: string,
  uid: string,
  newName: string,
  isMayor: boolean,
) => {
  const trimmed = newName.trim();
  if (!trimmed) return;
  const updates: Record<string, string> = {
    [`townStorytellers/${townId}/${uid}/name`]: trimmed,
  };
  if (isMayor) {
    updates[`towns/${townId}/mayorName`] = trimmed;
  }
  await update(nref(), updates);
};

export const updateTownIcon = async (townId: string, icon: string) => {
  await update(nref(), {
    [`towns/${townId}/icon`]: icon || null,
  });
};
