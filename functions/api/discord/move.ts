import { jsonResponse, moveMembersViaRest, type MoveRequestBody } from "../../_lib/discord";

interface Env {
  DISCORD_BOT_TOKEN?: string;
}

export const onRequestPost = async (context: { request: Request; env: Env }): Promise<Response> => {
  const token = context.env.DISCORD_BOT_TOKEN?.trim();
  if (!token) {
    return jsonResponse({ ok: false, message: "伺服器尚未設定 DISCORD_BOT_TOKEN" }, 500);
  }

  try {
    const body = (await context.request.json()) as MoveRequestBody;
    if (!body?.guildId || !body?.targetChannelId) {
      return jsonResponse({ ok: false, message: "缺少 guildId 或 targetChannelId" }, 400);
    }
    const result = await moveMembersViaRest(token, body);
    return jsonResponse(result, result.ok ? 200 : 400);
  } catch (err) {
    return jsonResponse(
      { ok: false, message: err instanceof Error ? err.message : "移動請求處理失敗" },
      500
    );
  }
};
