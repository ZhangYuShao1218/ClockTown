import fs from "node:fs";
import path from "node:path";
import process from "node:process";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

loadEnvLocal();

const APP_ID = process.env.DISCORD_APP_ID?.trim() || "1582280092564983821";
const BOT_TOKEN = process.env.DISCORD_BOT_TOKEN?.trim();

if (!BOT_TOKEN) {
  console.error("❌ 找不到 DISCORD_BOT_TOKEN（請於 .env.local 或環境變數設定）");
  process.exit(1);
}

const commands = [
  {
    name: "clocktown",
    description: "綁定或管理 ClockTown 鐘樓鎮網頁房間的語音頻道",
    options: [
      {
        type: 1, // SUB_COMMAND
        name: "bind",
        description: "將此伺服器的指定分類語音頻道綁定至網頁房間",
        options: [
          {
            type: 3, // STRING
            name: "room_id",
            description: "網頁房間代碼（例如 ABCD）",
            required: true,
          },
          {
            type: 7, // CHANNEL
            name: "category",
            description: "要綁定的語音分類（未填則自動使用目前頻道所屬分類）",
            required: false,
            channel_types: [4], // GUILD_CATEGORY
          },
        ],
      },
      {
        type: 1, // SUB_COMMAND
        name: "unbind",
        description: "解除網頁房間與此伺服器的 Discord 綁定",
        options: [
          {
            type: 3, // STRING
            name: "room_id",
            description: "網頁房間代碼",
            required: true,
          },
        ],
      },
      {
        type: 1, // SUB_COMMAND
        name: "channel",
        description: "增減要顯示在網頁上的私聊／遊戲語音頻道",
        options: [
          {
            type: 3, // STRING
            name: "room_id",
            description: "網頁房間代碼",
            required: true,
          },
          {
            type: 3, // STRING
            name: "action",
            description: "操作類型",
            required: true,
            choices: [
              { name: "加入白名單", value: "add" },
              { name: "從白名單移除", value: "remove" },
              { name: "重設（顯示分類內全部）", value: "reset" },
            ],
          },
          {
            type: 7, // CHANNEL
            name: "channel",
            description: "要加入或移除的語音頻道",
            required: false,
            channel_types: [2, 13], // GUILD_VOICE, GUILD_STAGE_VOICE
          },
        ],
      },
    ],
  },
];

const res = await fetch(`https://discord.com/api/v10/applications/${APP_ID}/commands`, {
  method: "PUT",
  headers: {
    Authorization: `Bot ${BOT_TOKEN}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify(commands),
});

const text = await res.text();
if (!res.ok) {
  console.error(`❌ 註冊斜線指令失敗 (${res.status}):`, text);
  process.exit(1);
}

console.log("✅ 已成功向 Discord 註冊 /clocktown 斜線指令！");
