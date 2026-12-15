const DISCORD_API_BASE = "https://discord.com/api/v10";

export interface DiscordApiMember {
  id: string;
  displayName: string;
  seatNumber: number | null;
  avatarUrl?: string;
}

export interface DiscordVoiceChannelDto {
  id: string;
  name: string;
  position: number;
  userLimit: number;
  parentName?: string | null;
  members: Record<string, DiscordApiMember>;
}

export interface DiscordGuildStateDto {
  id: string;
  name: string;
  iconUrl?: string | null;
  botOnline: boolean;
  updatedAt: number;
  channels: Record<string, DiscordVoiceChannelDto>;
}

interface RawDiscordGuild {
  id: string;
  name: string;
  icon?: string | null;
}

interface RawDiscordChannel {
  id: string;
  name: string;
  type: number;
  position: number;
  user_limit?: number;
  parent_id?: string | null;
}

interface RawDiscordMember {
  nick?: string | null;
  user: {
    id: string;
    username: string;
    global_name?: string | null;
    avatar?: string | null;
    bot?: boolean;
  };
}

interface RawDiscordVoiceState {
  channel_id?: string | null;
  user_id: string;
}

export function parseSeatNumber(displayName: string): number | null {
  if (!displayName) return null;
  const match = displayName.trim().match(/^[([#【]?\s*0*(\d{1,2})(?:[\].\-_\s) 】]|$)/);
  if (!match) return null;
  const num = Number.parseInt(match[1], 10);
  if (Number.isNaN(num) || num < 1 || num > 20) return null;
  return num;
}

function getDisplayName(m: RawDiscordMember): string {
  return m.nick?.trim() || m.user.global_name?.trim() || m.user.username;
}

function getAvatarUrl(m: RawDiscordMember): string | undefined {
  if (!m.user.avatar) return undefined;
  return `https://cdn.discordapp.com/avatars/${m.user.id}/${m.user.avatar}.png?size=64`;
}

async function discordFetch<T>(
  botToken: string,
  path: string,
  init?: RequestInit
): Promise<{ ok: boolean; status: number; data?: T; errorCode?: number; errorText?: string }> {
  const res = await fetch(`${DISCORD_API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bot ${botToken}`,
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });

  if (res.status === 204) {
    return { ok: true, status: 204 };
  }

  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    // ignore non-JSON body
  }

  if (!res.ok) {
    const errObj = json as { code?: number; message?: string } | null;
    return {
      ok: false,
      status: res.status,
      errorCode: errObj?.code,
      errorText: errObj?.message || `Discord API 錯誤 (${res.status})`,
    };
  }

  return { ok: true, status: res.status, data: json as T };
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

export async function listBotGuilds(botToken: string): Promise<
  Array<{ id: string; name: string; iconUrl: string | null }>
> {
  const res = await discordFetch<RawDiscordGuild[]>(botToken, "/users/@me/guilds");
  if (!res.ok || !res.data) {
    throw new Error(res.errorText || "無法取得 Discord 伺服器列表");
  }
  return res.data.map((g) => ({
    id: g.id,
    name: g.name,
    iconUrl: g.icon ? `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png?size=64` : null,
  }));
}

export interface DiscordVoiceChannelSummary {
  id: string;
  name: string;
  position: number;
  userLimit: number;
  parentId?: string | null;
  parentName?: string | null;
}

export interface SyncGuildOptions {
  categoryId?: string | null;
  allowedChannelIds?: string[] | null;
  extraUserIds?: string[];
}

export async function syncGuildViaRest(
  botToken: string,
  guildId: string,
  options: SyncGuildOptions = {}
): Promise<{
  guild: DiscordGuildStateDto;
  allMembers: DiscordApiMember[];
  availableChannels: DiscordVoiceChannelSummary[];
}> {
  const { categoryId = null, allowedChannelIds = null, extraUserIds = [] } = options;
  const [guildRes, channelsRes, membersRes] = await Promise.all([
    discordFetch<RawDiscordGuild>(botToken, `/guilds/${guildId}`),
    discordFetch<RawDiscordChannel[]>(botToken, `/guilds/${guildId}/channels`),
    discordFetch<RawDiscordMember[]>(botToken, `/guilds/${guildId}/members?limit=1000`),
  ]);

  if (!guildRes.ok || !guildRes.data) {
    throw new Error(guildRes.errorText || "無法讀取 Discord 伺服器資訊");
  }
  if (!channelsRes.ok || !channelsRes.data) {
    throw new Error(channelsRes.errorText || "無法讀取 Discord 頻道列表");
  }
  if (!membersRes.ok || !membersRes.data) {
    throw new Error(
      membersRes.errorText || "無法讀取伺服器成員（請確認已開啟 SERVER MEMBERS INTENT）"
    );
  }

  const categoryMap = new Map<string, string>();
  for (const ch of channelsRes.data) {
    if (ch.type === 4) {
      categoryMap.set(ch.id, ch.name);
    }
  }

  const availableChannels: DiscordVoiceChannelSummary[] = [];
  const allowedSet =
    Array.isArray(allowedChannelIds) && allowedChannelIds.length > 0
      ? new Set(allowedChannelIds)
      : null;

  const channelsObj: Record<string, DiscordVoiceChannelDto> = {};
  for (const ch of channelsRes.data) {
    if (ch.type !== 2 && ch.type !== 13) continue;

    // 若有指定分類，僅納入該分類底下的語音頻道作為可選清單
    if (categoryId && ch.parent_id !== categoryId) continue;

    const parentName = ch.parent_id ? categoryMap.get(ch.parent_id) || null : null;
    const userLimit = typeof ch.user_limit === "number" ? ch.user_limit : 0;
    availableChannels.push({
      id: ch.id,
      name: ch.name,
      position: ch.position,
      userLimit,
      parentId: ch.parent_id || null,
      parentName,
    });

    // 若有設定白名單，僅顯示白名單內的頻道
    if (allowedSet && !allowedSet.has(ch.id)) continue;

    channelsObj[ch.id] = {
      id: ch.id,
      name: ch.name,
      position: ch.position,
      userLimit,
      parentName,
      members: {},
    };
  }

  availableChannels.sort((a, b) => a.position - b.position);

  const allMembers: DiscordApiMember[] = membersRes.data
    .filter((m) => !m.user.bot)
    .map((m) => {
      const displayName = getDisplayName(m);
      return {
        id: m.user.id,
        displayName,
        seatNumber: parseSeatNumber(displayName),
        avatarUrl: getAvatarUrl(m),
      };
    })
    .sort((a, b) => a.displayName.localeCompare(b.displayName, "zh-Hant"));

  const memberById = new Map(allMembers.map((m) => [m.id, m]));

  // 只查詢名單上的人（已對應座位 01~20 的成員 + 說書人/手動對應的 extraUserIds），控制在 35 人以內
  const trackIds = new Set<string>();
  for (const uid of extraUserIds) {
    if (uid && memberById.has(uid)) {
      trackIds.add(uid);
    }
  }
  for (const m of allMembers) {
    if (m.seatNumber !== null && trackIds.size < 35) {
      trackIds.add(m.id);
    }
  }

  const idList = Array.from(trackIds).slice(0, 35);
  const CONCURRENCY = 8;
  for (let i = 0; i < idList.length; i += CONCURRENCY) {
    const batch = idList.slice(i, i + CONCURRENCY);
    const results = await Promise.all(
      batch.map((uid) =>
        discordFetch<RawDiscordVoiceState>(botToken, `/guilds/${guildId}/voice-states/${uid}`)
      )
    );
    for (let j = 0; j < batch.length; j++) {
      const r = results[j];
      const uid = batch[j];
      if (r.ok && r.data?.channel_id && channelsObj[r.data.channel_id]) {
        const member = memberById.get(uid);
        if (member) {
          channelsObj[r.data.channel_id].members[uid] = member;
        }
      }
    }
  }

  return {
    guild: {
      id: guildRes.data.id,
      name: guildRes.data.name,
      iconUrl: guildRes.data.icon
        ? `https://cdn.discordapp.com/icons/${guildRes.data.id}/${guildRes.data.icon}.png?size=64`
        : null,
      botOnline: true,
      updatedAt: Date.now(),
      channels: channelsObj,
    },
    allMembers,
    availableChannels,
  };
}

export interface MoveRequestBody {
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

export async function moveMembersViaRest(
  botToken: string,
  body: MoveRequestBody
): Promise<{
  ok: boolean;
  message: string;
  guild?: DiscordGuildStateDto;
  allMembers?: DiscordApiMember[];
  availableChannels?: DiscordVoiceChannelSummary[];
}> {
  const {
    guildId,
    targetChannelId,
    seatNumber,
    discordUserId,
    moveAll,
    seatMap = {},
    extraUserIds = [],
    categoryId = null,
    allowedChannelIds = null,
  } = body;

  const membersRes = await discordFetch<RawDiscordMember[]>(
    botToken,
    `/guilds/${guildId}/members?limit=1000`
  );
  if (!membersRes.ok || !membersRes.data) {
    return {
      ok: false,
      message: membersRes.errorText || "無法讀取伺服器成員列表",
    };
  }

  const parsedMembers: DiscordApiMember[] = membersRes.data
    .filter((m) => !m.user.bot)
    .map((m) => {
      const displayName = getDisplayName(m);
      return {
        id: m.user.id,
        displayName,
        seatNumber: parseSeatNumber(displayName),
        avatarUrl: getAvatarUrl(m),
      };
    });

  const memberById = new Map(parsedMembers.map((m) => [m.id, m]));
  const mappedIds = Object.values(seatMap).filter(Boolean);
  const combinedExtraIds = Array.from(new Set([...extraUserIds, ...mappedIds]));

  const moveOne = (uid: string) =>
    discordFetch(botToken, `/guilds/${guildId}/members/${uid}`, {
      method: "PATCH",
      body: JSON.stringify({ channel_id: targetChannelId }),
    });

  // 1. 全體召集：手動對應名單 + 暱稱 01~20
  if (moveAll) {
    const targetIdSet = new Set<string>();
    for (const uid of mappedIds) {
      if (memberById.has(uid)) targetIdSet.add(uid);
    }
    for (const m of parsedMembers) {
      if (m.seatNumber !== null) targetIdSet.add(m.id);
    }

    const targets = Array.from(targetIdSet);
    if (targets.length === 0) {
      return { ok: false, message: "找不到可對應座位的 Discord 成員" };
    }

    const results = await Promise.all(targets.map((uid) => moveOne(uid)));
    const succeeded = results.filter((r) => r.ok).length;
    const syncResult = await syncGuildViaRest(botToken, guildId, {
      categoryId,
      allowedChannelIds,
      extraUserIds: combinedExtraIds,
    });

    if (succeeded === 0) {
      return {
        ok: false,
        message: "沒有任何玩家在語音頻道內，或機器人缺少「移動成員」權限",
        ...syncResult,
      };
    }

    return {
      ok: true,
      message: `已將 ${succeeded} 位在語音內的玩家移動至目標頻道`,
      ...syncResult,
    };
  }

  // 2. 指定 Discord User ID（說書人）
  if (discordUserId) {
    const res = await moveOne(discordUserId);
    const syncResult = await syncGuildViaRest(botToken, guildId, {
      categoryId,
      allowedChannelIds,
      extraUserIds: combinedExtraIds,
    });
    if (!res.ok) {
      return {
        ok: false,
        message:
          res.errorCode === 40032
            ? "您尚未進入任何 Discord 語音頻道，請先加入語音後再點擊"
            : res.errorText || "切換頻道失敗（請檢查機器人權限）",
        ...syncResult,
      };
    }
    return {
      ok: true,
      message: "已切換 Discord 語音頻道",
      ...syncResult,
    };
  }

  // 3. 依座位號碼（優先使用說書人手動對應 seatMap，其次才看暱稱開頭 01~20）
  if (typeof seatNumber === "number") {
    const mappedUserId = seatMap[String(seatNumber)];
    let targetMember: DiscordApiMember | undefined;

    if (mappedUserId) {
      targetMember = memberById.get(mappedUserId);
      if (!targetMember) {
        return { ok: false, message: "手動指定的 Discord 成員已不在伺服器內" };
      }
    } else {
      const matches = parsedMembers.filter((m) => m.seatNumber === seatNumber);
      const seatLabel = String(seatNumber).padStart(2, "0");
      if (matches.length === 0) {
        return {
          ok: false,
          message: `找不到 ${seatLabel} 號對應成員（請將 DC 暱稱開頭改為 ${seatLabel}，或請說書人手動指定）`,
        };
      }
      if (matches.length > 1) {
        return {
          ok: false,
          message: `伺服器內有多位 ${seatLabel} 號成員，請調整暱稱或請說書人手動指定`,
        };
      }
      targetMember = matches[0];
    }

    const res = await moveOne(targetMember.id);
    const syncResult = await syncGuildViaRest(botToken, guildId, {
      categoryId,
      allowedChannelIds,
      extraUserIds: combinedExtraIds,
    });
    if (!res.ok) {
      return {
        ok: false,
        message:
          res.errorCode === 40032
            ? `${targetMember.displayName} 尚未進入任何 Discord 語音頻道`
            : res.errorText || "切換頻道失敗（請檢查機器人權限）",
        ...syncResult,
      };
    }
    return {
      ok: true,
      message: `已將 ${targetMember.displayName} 切換至目標頻道`,
      ...syncResult,
    };
  }

  return { ok: false, message: "無效的移動請求參數" };
}
