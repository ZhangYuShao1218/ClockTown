import { jsonResponse, syncGuildViaRest } from "../../_lib/discord";

interface Env {
  DISCORD_BOT_TOKEN?: string;
}

export const onRequestGet = async (context: { request: Request; env: Env }): Promise<Response> => {
  const token = context.env.DISCORD_BOT_TOKEN?.trim();
  if (!token) {
    return jsonResponse({ error: "伺服器尚未設定 DISCORD_BOT_TOKEN" }, 500);
  }

  const url = new URL(context.request.url);
  const guildId = url.searchParams.get("guildId")?.trim();
  if (!guildId) {
    return jsonResponse({ error: "缺少 guildId 參數" }, 400);
  }

  const categoryId = url.searchParams.get("categoryId")?.trim() || null;
  const allowedRaw = url.searchParams.get("allowedChannelIds") || "";
  const allowedChannelIds = allowedRaw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const extraRaw = url.searchParams.get("extraUserIds") || "";
  const extraUserIds = extraRaw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  try {
    const result = await syncGuildViaRest(token, guildId, {
      categoryId,
      allowedChannelIds: allowedChannelIds.length > 0 ? allowedChannelIds : null,
      extraUserIds,
    });
    return jsonResponse(result);
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : "同步 Discord 頻道失敗" },
      500
    );
  }
};
