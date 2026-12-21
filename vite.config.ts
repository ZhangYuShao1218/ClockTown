import fs from "fs"
import path from "path"
import { defineConfig, loadEnv, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { moveMembersViaRest, syncGuildViaRest, type MoveRequestBody } from './functions/_lib/discord.ts'

const DEFAULT_DEV_PORT = 5173;

const devPortLogger = (): Plugin => ({
  name: 'dev-port-logger',
  configureServer(server) {
    server.httpServer?.once('listening', () => {
      const addr = server.httpServer?.address();
      if (addr && typeof addr === 'object') {
        if (addr.port !== DEFAULT_DEV_PORT) {
          console.log(`\n⚠️  Port ${DEFAULT_DEV_PORT} 已被占用，已自動切換至 Port ${addr.port}`);
        }
        console.log(`🚀 Dev Server 實際監聽 Port: ${addr.port}\n`);
      }
    });
  },
});

const devDiscordApiPlugin = (botToken: string): Plugin => ({
  name: 'dev-discord-api',
  configureServer(server) {
    server.middlewares.use('/api/discord', async (req, res, next) => {
      if (!req.url) return next();
      if (!botToken) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.end(JSON.stringify({ error: '本機 .env.local 尚未設定 DISCORD_BOT_TOKEN' }));
        return;
      }

      const url = new URL(req.url, 'http://localhost');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');

      try {
        if (url.pathname === '/sync' && req.method === 'GET') {
          const guildId = url.searchParams.get('guildId')?.trim();
          if (!guildId) {
            res.statusCode = 400;
            res.end(JSON.stringify({ error: '缺少 guildId 參數' }));
            return;
          }
          const categoryId = url.searchParams.get('categoryId')?.trim() || null;
          const allowedChannelIds = (url.searchParams.get('allowedChannelIds') || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          const extraUserIds = (url.searchParams.get('extraUserIds') || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          const result = await syncGuildViaRest(botToken, guildId, {
            categoryId,
            allowedChannelIds: allowedChannelIds.length > 0 ? allowedChannelIds : null,
            extraUserIds,
          });
          res.end(JSON.stringify(result));
          return;
        }

        if (url.pathname === '/move' && req.method === 'POST') {
          const chunks: Buffer[] = [];
          for await (const chunk of req) {
            chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
          }
          const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as MoveRequestBody;
          const result = await moveMembersViaRest(botToken, body);
          res.statusCode = result.ok ? 200 : 400;
          res.end(JSON.stringify(result));
          return;
        }

        next();
      } catch (err) {
        res.statusCode = 500;
        res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Discord API 錯誤' }));
      }
    });
  },
});

const DEFAULT_SITE_URL = 'https://clocktown.zhangyushao.dev';

const seoSiteUrlPlugin = (siteUrl: string): Plugin => {
  const normalized = siteUrl.trim().replace(/\/+$/, '');
  return {
    name: 'seo-site-url',
    transformIndexHtml(html) {
      if (!normalized || normalized === DEFAULT_SITE_URL) return html;
      return html.replaceAll(DEFAULT_SITE_URL, normalized);
    },
    closeBundle() {
      if (!normalized || normalized === DEFAULT_SITE_URL) return;
      for (const file of ['robots.txt', 'sitemap.xml']) {
        const target = path.resolve(process.cwd(), 'dist', file);
        if (fs.existsSync(target)) {
          const content = fs.readFileSync(target, 'utf8');
          fs.writeFileSync(target, content.replaceAll(DEFAULT_SITE_URL, normalized), 'utf8');
        }
      }
    },
  };
};

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const botToken = env.DISCORD_BOT_TOKEN?.trim() || '';
  const siteUrl = env.VITE_SITE_URL?.trim() || DEFAULT_SITE_URL;

  return {
    plugins: [
      react(),
      tailwindcss(),
      devPortLogger(),
      devDiscordApiPlugin(botToken),
      seoSiteUrlPlugin(siteUrl),
    ],
    // 監聽 0.0.0.0，讓同一區網（同 Wi-Fi）的手機可用「電腦區網 IP:Port」連入
    server: {
      host: true,
      port: DEFAULT_DEV_PORT,
      strictPort: false,
    },
    resolve: {
      alias: {
        "@": path.resolve(process.cwd(), "./src"),
      },
    },
    optimizeDeps: {
      include: [
        '@mui/material',
        '@mui/icons-material',
        '@emotion/react',
        '@emotion/styled',
        'mobx',
        'mobx-react-lite',
        'framer-motion',
        'overlayscrollbars',
        'markdown-it',
      ],
    },
  };
});
