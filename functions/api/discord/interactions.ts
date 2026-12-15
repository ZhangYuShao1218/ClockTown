import { jsonResponse } from "../../_lib/discord";
import { rtdbGet, rtdbPatch, type FirebaseRestConfig } from "../../_lib/firebaseAdminRest";

interface Env {
  DISCORD_PUBLIC_KEY?: string;
  DISCORD_BOT_TOKEN?: string;
  FIREBASE_DATABASE_URL?: string;
  FIREBASE_SERVICE_ACCOUNT_JSON?: string;
  DB_ENV?: string;
}

interface InteractionOption {
  name: string;
  type: number;
  value?: string;
  options?: InteractionOption[];
}

interface DiscordInteraction {
  type: number;
  guild_id?: string;
  channel_id?: string;
  member?: {
    permissions?: string;
    user?: { id: string; username: string };
  };
  data?: {
    name: string;
    options?: InteractionOption[];
    resolved?: {
      channels?: Record<
        string,
        { id: string; name: string; type: number; parent_id?: string | null }
      >;
    };
  };
}

function hexToUint8Array(hex: string): Uint8Array {
  const clean = hex.trim();
  const bytes = new Uint8Array(clean.length / 2);
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

async function verifyDiscordSignature(
  publicKeyHex: string,
  signatureHex: string,
  timestamp: string,
  rawBody: string
): Promise<boolean> {
  try {
    const key = await crypto.subtle.importKey(
      "raw",
      hexToUint8Array(publicKeyHex),
      { name: "Ed25519" },
      false,
      ["verify"]
    );
    const message = new TextEncoder().encode(timestamp + rawBody);
    return await crypto.subtle.verify("Ed25519", key, hexToUint8Array(signatureHex), message);
  } catch {
    return false;
  }
}

function getOptionValue(options: InteractionOption[] | undefined, name: string): string | undefined {
  return options?.find((o) => o.name === name)?.value;
}

function ephemeralReply(content: string): Response {
  return jsonResponse({
    type: 4,
    data: {
      content,
      flags: 64,
    },
  });
}

function hasManageOrMovePermission(permissionsStr?: string): boolean {
  if (!permissionsStr) return false;
  try {
    const perms = BigInt(permissionsStr);
    const ADMINISTRATOR = 1n << 3n;
    const MANAGE_CHANNELS = 1n << 4n;
    const MOVE_MEMBERS = 1n << 24n;
    return (
      (perms & ADMINISTRATOR) !== 0n ||
      (perms & MANAGE_CHANNELS) !== 0n ||
      (perms & MOVE_MEMBERS) !== 0n
    );
  } catch {
    return false;
  }
}

export const onRequestPost = async (context: { request: Request; env: Env }): Promise<Response> => {
  const publicKey = context.env.DISCORD_PUBLIC_KEY?.trim();
  if (!publicKey) {
    return jsonResponse({ error: "尚未設定 DISCORD_PUBLIC_KEY" }, 500);
  }

  const signature = context.request.headers.get("X-Signature-Ed25519") || "";
  const timestamp = context.request.headers.get("X-Signature-Timestamp") || "";
  const rawBody = await context.request.text();

  const isValid = await verifyDiscordSignature(publicKey, signature, timestamp, rawBody);
  if (!isValid) {
    return new Response("Invalid request signature", { status: 401 });
  }

  const interaction = JSON.parse(rawBody) as DiscordInteraction;

  // Discord PING 驗證
  if (interaction.type === 1) {
    return jsonResponse({ type: 1 });
  }

  if (interaction.type !== 2 || interaction.data?.name !== "clocktown") {
    return ephemeralReply("不支援的指令");
  }

  if (!interaction.guild_id) {
    return ephemeralReply("此指令只能在 Discord 伺服器內使用（不可於私訊使用）。");
  }

  if (!hasManageOrMovePermission(interaction.member?.permissions)) {
    return ephemeralReply("權限不足：需要具備「管理頻道」、「移動成員」或「管理員」權限才能操作房間綁定。");
  }

  const dbUrl = context.env.FIREBASE_DATABASE_URL?.trim();
  const saJson = context.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!dbUrl || !saJson) {
    return ephemeralReply("伺服器尚未設定 FIREBASE_DATABASE_URL 或 FIREBASE_SERVICE_ACCOUNT_JSON。");
  }

  const fbConfig: FirebaseRestConfig = {
    databaseUrl: dbUrl,
    serviceAccountJson: saJson,
    dbEnv: context.env.DB_ENV?.trim() || "prod",
  };

  const subcommand = interaction.data.options?.[0];
  if (!subcommand) {
    return ephemeralReply("請指定子指令（bind / unbind / channel）。");
  }

  const rawRoomInput =
    getOptionValue(subcommand.options, "room") || getOptionValue(subcommand.options, "room_id");
  const rawRoomId = rawRoomInput
    ?.replace(/^(room_id|room)\s*:/i, "")
    .trim()
    .toUpperCase();
  if (!rawRoomId) {
    return ephemeralReply("請提供有效的網頁房間代碼（例如 9XSX）。");
  }

  try {
    const roomPublic = await rtdbGet<{
      hostId?: string;
      discordBinding?: {
        guildId?: string;
        categoryId?: string | null;
        allowedChannelIds?: string[] | null;
      } | null;
    }>(fbConfig, `rooms/${rawRoomId}/public`);

    if (!roomPublic) {
      return ephemeralReply(`找不到網頁房間 \`${rawRoomId}\`，請確認房間代碼與環境（DB_ENV=${fbConfig.dbEnv}）是否正確。`);
    }

    if (subcommand.name === "bind") {
      const explicitCategoryId = getOptionValue(subcommand.options, "category") || null;
      let categoryId = explicitCategoryId;
      let categoryName: string | null = null;

      if (categoryId && interaction.data.resolved?.channels?.[categoryId]) {
        categoryName = interaction.data.resolved.channels[categoryId].name;
      }

      // 若未指定 category，嘗試自動抓取下指令文字頻道所屬的分類
      if (!categoryId && interaction.channel_id && context.env.DISCORD_BOT_TOKEN) {
        const chRes = await fetch(
          `https://discord.com/api/v10/channels/${interaction.channel_id}`,
          { headers: { Authorization: `Bot ${context.env.DISCORD_BOT_TOKEN.trim()}` } }
        );
        if (chRes.ok) {
          const chData = (await chRes.json()) as { parent_id?: string | null };
          if (chData.parent_id) {
            categoryId = chData.parent_id;
          }
        }
      }

      await rtdbPatch(fbConfig, `rooms/${rawRoomId}/public`, {
        discordBinding: {
          guildId: interaction.guild_id,
          categoryId,
          allowedChannelIds: null,
          boundByDiscordId: interaction.member?.user?.id || null,
          boundAt: Date.now(),
        },
        discordGuildId: interaction.guild_id,
        discordVoiceState: null,
        discordAllMembers: null,
      });

      const scopeText = categoryName
        ? `分類「**${categoryName}**」底下的語音頻道`
        : categoryId
          ? "目前文字頻道所屬分類底下的語音頻道"
          : "此伺服器的語音頻道（可在網頁視窗內篩選私聊房）";

      return ephemeralReply(
        `✅ 已將房間 \`${rawRoomId}\` 綁定至此伺服器，目前僅顯示 **${scopeText}**！\n請回到網頁點擊「同步」即可載入頻道。`
      );
    }

    if (subcommand.name === "unbind") {
      await rtdbPatch(fbConfig, `rooms/${rawRoomId}/public`, {
        discordBinding: null,
        discordGuildId: null,
        discordVoiceState: null,
        discordAllMembers: null,
      });
      return ephemeralReply(`✅ 已解除網頁房間 \`${rawRoomId}\` 的 Discord 綁定。`);
    }

    if (subcommand.name === "channel") {
      const binding = roomPublic.discordBinding;
      if (!binding || binding.guildId !== interaction.guild_id) {
        return ephemeralReply(`房間 \`${rawRoomId}\` 尚未綁定到此伺服器，請先執行 \`/clocktown bind ${rawRoomId}\`。`);
      }

      const action = getOptionValue(subcommand.options, "action");
      const channelId = getOptionValue(subcommand.options, "channel");
      const currentList = Array.isArray(binding.allowedChannelIds)
        ? binding.allowedChannelIds
        : [];

      if (action === "reset") {
        await rtdbPatch(fbConfig, `rooms/${rawRoomId}/public/discordBinding`, {
          allowedChannelIds: null,
        });
        await rtdbPatch(fbConfig, `rooms/${rawRoomId}/public`, {
          discordVoiceState: null,
        });
        return ephemeralReply(`✅ 已重設房間 \`${rawRoomId}\` 的語音頻道白名單。`);
      }

      if (!channelId) {
        return ephemeralReply("請選擇要加入或移除的語音頻道。");
      }

      const nextSet = new Set(currentList);
      if (action === "add") {
        nextSet.add(channelId);
      } else if (action === "remove") {
        nextSet.delete(channelId);
      }

      await rtdbPatch(fbConfig, `rooms/${rawRoomId}/public/discordBinding`, {
        allowedChannelIds: Array.from(nextSet),
      });
      await rtdbPatch(fbConfig, `rooms/${rawRoomId}/public`, {
        discordVoiceState: null,
      });

      return ephemeralReply(
        `✅ 已${action === "add" ? "加入" : "移除"}頻道 <#${channelId}>（房間 \`${rawRoomId}\`）。`
      );
    }

    return ephemeralReply("未知的子指令。");
  } catch (err) {
    return ephemeralReply(
      `❌ 操作失敗：${err instanceof Error ? err.message : "系統錯誤"}`
    );
  }
};
