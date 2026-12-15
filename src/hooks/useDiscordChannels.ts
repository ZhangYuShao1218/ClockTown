import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  clearRoomDiscordBinding,
  moveDiscordMembers,
  saveRoomDiscordSyncResult,
  setRoomDiscordAllowedChannels,
  setRoomDiscordSeatMap,
  setRoomStorytellerDiscordId,
  subscribeRoomDiscordConfig,
  syncDiscordGuildState,
  type DiscordBinding,
  type DiscordGuildState,
  type DiscordVoiceChannel,
  type DiscordVoiceChannelSummary,
  type DiscordVoiceMember,
} from "../services/discordService";

const STORYTELLER_DC_STORAGE_KEY = "botc_storyteller_discord_id";

export interface UseDiscordChannelsOptions {
  roomId: string;
  isHost: boolean;
  mySeat: number | null;
  isOpen: boolean;
}

export interface UseDiscordChannelsResult {
  binding: DiscordBinding | null;
  selectedGuild: DiscordGuildState | null;
  channels: DiscordVoiceChannel[];
  availableChannels: DiscordVoiceChannelSummary[];
  allMembers: DiscordVoiceMember[];
  storytellerDiscordId: string | null;
  seatMap: Record<string, string>;
  isSyncing: boolean;
  isMoving: boolean;
  movingChannelId: string | null;
  feedback: { type: "success" | "error"; text: string } | null;
  clearFeedback: () => void;
  selectStorytellerDiscordId: (discordUserId: string | null) => Promise<void>;
  updateSeatMapping: (seatNumber: number, discordUserId: string | null) => Promise<void>;
  toggleAllowedChannel: (channelId: string) => Promise<void>;
  resetAllowedChannels: () => Promise<void>;
  unbindDiscord: () => Promise<void>;
  refreshChannels: () => Promise<void>;
  moveToChannel: (channelId: string) => Promise<void>;
  moveAllToChannel: (channelId: string) => Promise<void>;
  getChannelMembers: (channel: DiscordVoiceChannel) => DiscordVoiceMember[];
  findMyCurrentChannelId: () => string | null;
}

export const useDiscordChannels = ({
  roomId,
  isHost,
  mySeat,
  isOpen,
}: UseDiscordChannelsOptions): UseDiscordChannelsResult => {
  const [binding, setBinding] = useState<DiscordBinding | null>(null);
  const [roomStorytellerId, setRoomStorytellerId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(STORYTELLER_DC_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [seatMap, setSeatMap] = useState<Record<string, string>>({});
  const [voiceState, setVoiceState] = useState<DiscordGuildState | null>(null);
  const [allMembers, setAllMembers] = useState<DiscordVoiceMember[]>([]);
  const [availableChannels, setAvailableChannels] = useState<DiscordVoiceChannelSummary[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [movingChannelId, setMovingChannelId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const lastSyncedKeyRef = useRef<string>("");

  useEffect(() => {
    const unsubConfig = subscribeRoomDiscordConfig(roomId, (config) => {
      setBinding(config.binding);
      if (config.storytellerDiscordId) {
        setRoomStorytellerId(config.storytellerDiscordId);
      }
      setSeatMap(config.seatMap);
      setVoiceState(config.voiceState);
      setAllMembers(config.allMembers);
      setAvailableChannels(config.availableChannels);
    });
    return () => unsubConfig();
  }, [roomId]);

  useEffect(() => {
    if (!isOpen) {
      lastSyncedKeyRef.current = "";
    }
  }, [isOpen]);

  const extraUserIds = useMemo(() => {
    const ids = new Set<string>();
    if (roomStorytellerId) ids.add(roomStorytellerId);
    for (const uid of Object.values(seatMap)) {
      if (uid) ids.add(uid);
    }
    return Array.from(ids);
  }, [roomStorytellerId, seatMap]);

  const runSync = useCallback(
    async (
      targetBinding: DiscordBinding,
      overrideAllowed?: string[] | null,
      overrideExtras?: string[]
    ) => {
      setIsSyncing(true);
      try {
        const result = await syncDiscordGuildState(targetBinding.guildId, {
          categoryId: targetBinding.categoryId || null,
          allowedChannelIds:
            overrideAllowed !== undefined ? overrideAllowed : targetBinding.allowedChannelIds || null,
          extraUserIds: overrideExtras || extraUserIds,
        });
        setVoiceState(result.guild);
        setAllMembers(result.allMembers);
        setAvailableChannels(result.availableChannels);
        await saveRoomDiscordSyncResult(
          roomId,
          result.guild,
          result.allMembers,
          result.availableChannels
        );
      } catch (err) {
        setFeedback({
          type: "error",
          text: err instanceof Error ? err.message : "同步 Discord 語音頻道失敗",
        });
      } finally {
        setIsSyncing(false);
      }
    },
    [extraUserIds, roomId]
  );

  // 開啟視窗或綁定設定變更時，自動同步一次
  useEffect(() => {
    if (!isOpen || !binding?.guildId) return;
    const syncKey = `${binding.guildId}:${binding.categoryId || ""}:${(binding.allowedChannelIds || []).join(",")}`;
    const isStale = !voiceState?.updatedAt || Date.now() - voiceState.updatedAt > 15_000;
    if (lastSyncedKeyRef.current !== syncKey && (isStale || !voiceState || voiceState.id !== binding.guildId)) {
      lastSyncedKeyRef.current = syncKey;
      void runSync(binding);
    }
  }, [binding, isOpen, runSync, voiceState]);

  const refreshChannels = useCallback(async () => {
    if (!binding?.guildId) {
      setFeedback({ type: "error", text: "此房間尚未綁定 Discord 伺服器" });
      return;
    }
    setFeedback(null);
    await runSync(binding);
  }, [binding, runSync]);

  const channels = useMemo(() => {
    if (!voiceState?.channels) return [];
    return Object.values(voiceState.channels).sort((a, b) => a.position - b.position);
  }, [voiceState]);

  const getChannelMembers = useCallback((channel: DiscordVoiceChannel): DiscordVoiceMember[] => {
    if (!channel.members) return [];
    return Object.values(channel.members).sort((a, b) => {
      if (a.seatNumber !== null && b.seatNumber !== null) return a.seatNumber - b.seatNumber;
      if (a.seatNumber !== null) return -1;
      if (b.seatNumber !== null) return 1;
      return a.displayName.localeCompare(b.displayName, "zh-Hant");
    });
  }, []);

  const findMyCurrentChannelId = useCallback((): string | null => {
    const mappedId = mySeat !== null ? seatMap[String(mySeat)] : undefined;
    for (const ch of channels) {
      const members = getChannelMembers(ch);
      if (isHost && roomStorytellerId) {
        if (members.some((m) => m.id === roomStorytellerId)) return ch.id;
      }
      if (mappedId) {
        if (members.some((m) => m.id === mappedId)) return ch.id;
      } else if (mySeat !== null) {
        if (members.some((m) => m.seatNumber === mySeat)) return ch.id;
      }
    }
    return null;
  }, [channels, getChannelMembers, isHost, mySeat, roomStorytellerId, seatMap]);

  const clearFeedback = useCallback(() => setFeedback(null), []);

  const selectStorytellerDiscordId = useCallback(
    async (discordUserId: string | null) => {
      if (!isHost) return;
      try {
        if (discordUserId) {
          localStorage.setItem(STORYTELLER_DC_STORAGE_KEY, discordUserId);
        } else {
          localStorage.removeItem(STORYTELLER_DC_STORAGE_KEY);
        }
      } catch {
        // ignore storage errors
      }
      setRoomStorytellerId(discordUserId);
      await setRoomStorytellerDiscordId(roomId, discordUserId);
      if (binding?.guildId && discordUserId) {
        const nextExtras = Array.from(new Set([...extraUserIds, discordUserId]));
        await runSync(binding, undefined, nextExtras);
      }
    },
    [binding, extraUserIds, isHost, roomId, runSync]
  );

  const updateSeatMapping = useCallback(
    async (seatNumber: number, discordUserId: string | null) => {
      if (!isHost) return;
      const nextMap = { ...seatMap };
      if (discordUserId) {
        nextMap[String(seatNumber)] = discordUserId;
      } else {
        delete nextMap[String(seatNumber)];
      }
      setSeatMap(nextMap);
      await setRoomDiscordSeatMap(roomId, nextMap);
    },
    [isHost, roomId, seatMap]
  );

  const toggleAllowedChannel = useCallback(
    async (channelId: string) => {
      if (!isHost || !binding?.guildId) return;
      const currentAllowed =
        Array.isArray(binding.allowedChannelIds) && binding.allowedChannelIds.length > 0
          ? binding.allowedChannelIds
          : availableChannels.map((c) => c.id);

      const nextSet = new Set(currentAllowed);
      if (nextSet.has(channelId)) {
        if (nextSet.size <= 1) {
          setFeedback({ type: "error", text: "至少需保留 1 個語音頻道" });
          return;
        }
        nextSet.delete(channelId);
      } else {
        nextSet.add(channelId);
      }

      const nextList = Array.from(nextSet);
      await setRoomDiscordAllowedChannels(roomId, nextList);
      await runSync(binding, nextList);
    },
    [availableChannels, binding, isHost, roomId, runSync]
  );

  const resetAllowedChannels = useCallback(async () => {
    if (!isHost || !binding?.guildId) return;
    await setRoomDiscordAllowedChannels(roomId, null);
    await runSync(binding, null);
  }, [binding, isHost, roomId, runSync]);

  const unbindDiscord = useCallback(async () => {
    if (!isHost) return;
    await clearRoomDiscordBinding(roomId);
    setFeedback({ type: "success", text: "已解除本房間與 Discord 的綁定" });
  }, [isHost, roomId]);

  const executeMove = useCallback(
    async (
      targetChannelId: string,
      opts: { seatNumber?: number; discordUserId?: string; moveAll?: boolean }
    ) => {
      if (!binding?.guildId) {
        setFeedback({ type: "error", text: "尚未綁定任何 Discord 伺服器" });
        return;
      }

      setMovingChannelId(targetChannelId);
      setFeedback(null);

      try {
        const res = await moveDiscordMembers({
          guildId: binding.guildId,
          targetChannelId,
          seatMap,
          extraUserIds,
          categoryId: binding.categoryId || null,
          allowedChannelIds: binding.allowedChannelIds || null,
          ...opts,
        });

        if (res.guild && res.allMembers && res.availableChannels) {
          setVoiceState(res.guild);
          setAllMembers(res.allMembers);
          setAvailableChannels(res.availableChannels);
          await saveRoomDiscordSyncResult(
            roomId,
            res.guild,
            res.allMembers,
            res.availableChannels
          );
        }

        setFeedback({
          type: res.ok ? "success" : "error",
          text: res.message,
        });
      } catch (err) {
        setFeedback({
          type: "error",
          text: err instanceof Error ? err.message : "切換頻道失敗",
        });
      } finally {
        setMovingChannelId(null);
      }
    },
    [binding, extraUserIds, roomId, seatMap]
  );

  const moveToChannel = useCallback(
    async (channelId: string) => {
      if (isHost) {
        if (!roomStorytellerId) {
          setFeedback({
            type: "error",
            text: "請先在上方選擇您自己的 DC 名稱，才能自動切換說書人頻道",
          });
          return;
        }
        await executeMove(channelId, { discordUserId: roomStorytellerId });
        return;
      }

      if (mySeat === null) {
        setFeedback({
          type: "error",
          text: "您尚未入座，無法對應座位號碼（需先入座 1～20 號）",
        });
        return;
      }

      await executeMove(channelId, { seatNumber: mySeat });
    },
    [executeMove, isHost, mySeat, roomStorytellerId]
  );

  const moveAllToChannel = useCallback(
    async (channelId: string) => {
      if (!isHost) return;
      await executeMove(channelId, { moveAll: true });
    },
    [executeMove, isHost]
  );

  return {
    binding,
    selectedGuild: voiceState,
    channels,
    availableChannels,
    allMembers,
    storytellerDiscordId: roomStorytellerId,
    seatMap,
    isSyncing,
    isMoving: movingChannelId !== null,
    movingChannelId,
    feedback,
    clearFeedback,
    selectStorytellerDiscordId,
    updateSeatMapping,
    toggleAllowedChannel,
    resetAllowedChannels,
    unbindDiscord,
    refreshChannels,
    moveToChannel,
    moveAllToChannel,
    getChannelMembers,
    findMyCurrentChannelId,
  };
};
