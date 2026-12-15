import { onValue, update, type Unsubscribe } from "firebase/database";
import { nref } from "./firebase";

export interface DiscordVoiceMember {
  id: string;
  displayName: string;
  seatNumber: number | null;
  avatarUrl?: string;
}

export interface DiscordVoiceChannel {
  id: string;
  name: string;
  position: number;
  userLimit?: number;
  parentName?: string | null;
  members?: Record<string, DiscordVoiceMember>;
}

export interface DiscordVoiceChannelSummary {
  id: string;
  name: string;
  position: number;
  userLimit?: number;
  parentId?: string | null;
  parentName?: string | null;
}

export interface DiscordGuildState {
  id: string;
  name: string;
  iconUrl?: string | null;
  botOnline?: boolean;
  updatedAt?: number;
  channels?: Record<string, DiscordVoiceChannel>;
}

export interface DiscordBinding {
  guildId: string;
  categoryId?: string | null;
  allowedChannelIds?: string[] | null;
  boundByDiscordId?: string | null;
  boundAt?: number;
}

export interface RoomDiscordConfig {
  binding: DiscordBinding | null;
  storytellerDiscordId: string | null;
  seatMap: Record<string, string>;
  voiceState: DiscordGuildState | null;
  allMembers: DiscordVoiceMember[];
  availableChannels: DiscordVoiceChannelSummary[];
}

export interface MoveDiscordPayload {
  guildId: string;
  targetChannelId: string;
  seatNumber?: number;
  discordUserId?: string;
  moveAll?: boolean;
  seatMap?: Record<string, string>;
  extraUserIds?: string[];
  categoryId?: string | null;
  allowedChannelIds?: string[] | null;
}

export interface MoveDiscordResponse {
  ok: boolean;
  message: string;
  guild?: DiscordGuildState;
  allMembers?: DiscordVoiceMember[];
  availableChannels?: DiscordVoiceChannelSummary[];
}

/**
 * 透過 REST API 同步指定伺服器的語音頻道與名單成員位置
 */
export const syncDiscordGuildState = async (
  guildId: string,
  options: {
    categoryId?: string | null;
    allowedChannelIds?: string[] | null;
    extraUserIds?: string[];
  } = {}
): Promise<{
  guild: DiscordGuildState;
  allMembers: DiscordVoiceMember[];
  availableChannels: DiscordVoiceChannelSummary[];
}> => {
  const params = new URLSearchParams({ guildId });
  if (options.categoryId) {
    params.set("categoryId", options.categoryId);
  }
  if (options.allowedChannelIds && options.allowedChannelIds.length > 0) {
    params.set("allowedChannelIds", options.allowedChannelIds.join(","));
  }
  if (options.extraUserIds && options.extraUserIds.length > 0) {
    params.set("extraUserIds", options.extraUserIds.join(","));
  }

  const res = await fetch(`/api/discord/sync?${params.toString()}`);
  const data = (await res.json()) as {
    guild?: DiscordGuildState;
    allMembers?: DiscordVoiceMember[];
    availableChannels?: DiscordVoiceChannelSummary[];
    error?: string;
  };

  if (!res.ok || !data.guild) {
    throw new Error(data.error || "同步 Discord 語音頻道失敗");
  }

  return {
    guild: data.guild,
    allMembers: data.allMembers || [],
    availableChannels: data.availableChannels || [],
  };
};

/**
 * 透過 REST API 移動 Discord 語音成員，並取回最新全體位置
 */
export const moveDiscordMembers = async (
  payload: MoveDiscordPayload
): Promise<MoveDiscordResponse> => {
  const res = await fetch("/api/discord/move", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return (await res.json()) as MoveDiscordResponse;
};

/**
 * 訂閱房間的 Discord 綁定狀態與即時共享語音狀態
 */
export const subscribeRoomDiscordConfig = (
  roomId: string,
  callback: (config: RoomDiscordConfig) => void
): Unsubscribe => {
  const publicRef = nref(`rooms/${roomId}/public`);
  return onValue(publicRef, (snapshot) => {
    const val = snapshot.val() as {
      discordBinding?: DiscordBinding | null;
      discordStorytellerId?: string | null;
      discordSeatMap?: Record<string, string> | null;
      discordVoiceState?: DiscordGuildState | null;
      discordAllMembers?: DiscordVoiceMember[] | Record<string, DiscordVoiceMember> | null;
      discordAvailableChannels?:
        | DiscordVoiceChannelSummary[]
        | Record<string, DiscordVoiceChannelSummary>
        | null;
    } | null;

    const rawMembers = val?.discordAllMembers;
    const allMembers: DiscordVoiceMember[] = Array.isArray(rawMembers)
      ? rawMembers.filter(Boolean)
      : rawMembers && typeof rawMembers === "object"
        ? Object.values(rawMembers).filter(Boolean)
        : [];

    const rawAvail = val?.discordAvailableChannels;
    const availableChannels: DiscordVoiceChannelSummary[] = Array.isArray(rawAvail)
      ? rawAvail.filter(Boolean)
      : rawAvail && typeof rawAvail === "object"
        ? Object.values(rawAvail).filter(Boolean)
        : [];

    callback({
      binding: val?.discordBinding?.guildId ? val.discordBinding : null,
      storytellerDiscordId: val?.discordStorytellerId || null,
      seatMap: val?.discordSeatMap || {},
      voiceState: val?.discordVoiceState || null,
      allMembers,
      availableChannels,
    });
  });
};

/**
 * 設定說書人在 Discord 上的使用者 ID（僅說書人/房主）
 */
export const setRoomStorytellerDiscordId = async (
  roomId: string,
  discordUserId: string | null
): Promise<void> => {
  await update(nref(`rooms/${roomId}/public`), {
    discordStorytellerId: discordUserId,
  });
};

/**
 * 更新房間的「座位 ↔ Discord 成員」手動對應表
 */
export const setRoomDiscordSeatMap = async (
  roomId: string,
  seatMap: Record<string, string>
): Promise<void> => {
  await update(nref(`rooms/${roomId}/public`), {
    discordSeatMap: seatMap,
  });
};

/**
 * 更新房間允許顯示的語音頻道白名單（null 代表顯示綁定範圍內全部）
 */
export const setRoomDiscordAllowedChannels = async (
  roomId: string,
  allowedChannelIds: string[] | null
): Promise<void> => {
  await update(nref(`rooms/${roomId}/public/discordBinding`), {
    allowedChannelIds,
  });
};

/**
 * 解除房間的 Discord 綁定
 */
export const clearRoomDiscordBinding = async (roomId: string): Promise<void> => {
  await update(nref(`rooms/${roomId}/public`), {
    discordBinding: null,
    discordGuildId: null,
    discordVoiceState: null,
    discordAllMembers: null,
    discordAvailableChannels: null,
  });
};

/**
 * 將 REST API 查到的最新頻道與成員位置寫入 Firebase RTDB，讓房內所有玩家同步更新
 */
export const saveRoomDiscordSyncResult = async (
  roomId: string,
  voiceState: DiscordGuildState,
  allMembers: DiscordVoiceMember[],
  availableChannels: DiscordVoiceChannelSummary[]
): Promise<void> => {
  await update(nref(`rooms/${roomId}/public`), {
    discordVoiceState: voiceState,
    discordAllMembers: allMembers,
    discordAvailableChannels: availableChannels,
  });
};
