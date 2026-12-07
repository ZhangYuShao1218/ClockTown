import path from "path"
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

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

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    devPortLogger(),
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
})
