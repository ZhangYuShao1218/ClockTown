import { onRequestPost as handleInteractionsPost } from "../functions/api/discord/interactions";
import { onRequestPost as handleMovePost } from "../functions/api/discord/move";
import { onRequestGet as handleSyncGet } from "../functions/api/discord/sync";

interface AssetsBinding {
  fetch(request: Request): Promise<Response>;
}

interface WorkerEnv {
  ASSETS: AssetsBinding;
  DISCORD_BOT_TOKEN?: string;
  DISCORD_PUBLIC_KEY?: string;
  FIREBASE_DATABASE_URL?: string;
  FIREBASE_SERVICE_ACCOUNT_JSON?: string;
  DB_ENV?: string;
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/discord/interactions" && request.method === "POST") {
      return handleInteractionsPost({ request, env });
    }

    if (url.pathname === "/api/discord/sync" && request.method === "GET") {
      return handleSyncGet({ request, env });
    }

    if (url.pathname === "/api/discord/move" && request.method === "POST") {
      return handleMovePost({ request, env });
    }

    return env.ASSETS.fetch(request);
  },
};
