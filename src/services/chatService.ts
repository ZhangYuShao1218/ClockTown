import { onValue, push, serverTimestamp, update } from "firebase/database";
import { nref } from "./firebase";

export interface CustomChannel {
  id: string;
  name: string;
  members: Record<string, boolean>;
  createdBy: string;
  createdAt: number;
}

interface RawCustomChannel {
  name?: string;
  members?: Record<string, boolean>;
  createdBy?: string;
  createdAt?: number;
}

/**
 * 訂閱房間的自訂聊天頻道列表，並於元件卸載時自動取消訂閱。
 */
export const subscribeCustomChannels = (
  roomId: string,
  onChange: (channels: CustomChannel[]) => void
): (() => void) => {
  const channelsRef = nref(`rooms/${roomId}/customChannels`);
  return onValue(channelsRef, (snapshot) => {
    const data = snapshot.val() as Record<string, RawCustomChannel> | null;
    if (!data) {
      onChange([]);
      return;
    }
    const list: CustomChannel[] = Object.entries(data)
      .map(([id, val]) => ({
        id,
        name: val.name || "自訂頻道",
        members: val.members || {},
        createdBy: val.createdBy || "",
        createdAt: typeof val.createdAt === "number" ? val.createdAt : 0,
      }))
      .sort((a, b) => a.createdAt - b.createdAt);
    onChange(list);
  });
};

export interface CreateCustomChannelParams {
  roomId: string;
  hostUid: string;
  name: string;
  memberUids: string[];
  memberSummary?: string;
}

/**
 * 建立一個新的自訂多人聊天頻道，並發送一則系統提示訊息通知成員。
 * 回傳可直接作為 Chat activeChannel 使用的頻道 ID（`custom_${key}`）。
 */
export const createCustomChannel = async ({
  roomId,
  hostUid,
  name,
  memberUids,
  memberSummary,
}: CreateCustomChannelParams): Promise<string> => {
  const channelsRef = nref(`rooms/${roomId}/customChannels`);
  const newRef = push(channelsRef);
  const key = newRef.key;
  if (!key) {
    throw new Error("無法產生頻道 ID");
  }

  const members: Record<string, boolean> = {};
  for (const uid of memberUids) {
    if (uid && uid !== hostUid) {
      members[uid] = true;
    }
  }

  const channelId = `custom_${key}`;
  const sysMsgKey = `${Date.now()}_sys`;
  const trimmedName = name.trim() || "秘密頻道";
  const introText = memberSummary
    ? `說書人建立了頻道「${trimmedName}」\n成員：${memberSummary}`
    : `說書人建立了頻道「${trimmedName}」`;

  await update(nref(), {
    [`rooms/${roomId}/customChannels/${key}`]: {
      name: trimmedName,
      members,
      createdBy: hostUid,
      createdAt: serverTimestamp(),
    },
    [`rooms/${roomId}/messages/${channelId}/${sysMsgKey}`]: {
      senderUid: "system",
      senderName: "系統",
      kind: "info",
      text: introText,
      timestamp: Date.now(),
    },
    [`rooms/${roomId}/public/lastActivityAt`]: serverTimestamp(),
  });

  return channelId;
};

/**
 * 刪除指定的自訂聊天頻道及其中繼訊息。
 */
export const deleteCustomChannel = async (
  roomId: string,
  channelId: string
): Promise<void> => {
  const key = channelId.startsWith("custom_")
    ? channelId.slice("custom_".length)
    : channelId;
  if (!key) return;

  await update(nref(), {
    [`rooms/${roomId}/customChannels/${key}`]: null,
    [`rooms/${roomId}/messages/custom_${key}`]: null,
    [`rooms/${roomId}/public/lastActivityAt`]: serverTimestamp(),
  });
};
