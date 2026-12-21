import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, FileText, Shield } from "lucide-react";
import { usePageMeta } from "../../hooks/usePageMeta";

interface LegalPageProps {
  defaultTab: "privacy" | "terms";
}

export const LegalPage = ({ defaultTab }: LegalPageProps) => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<"privacy" | "terms">(defaultTab);

  usePageMeta({
    title:
      activeTab === "privacy"
        ? "隱私權政策｜ClockTown 鐘樓鎮"
        : "服務條款｜ClockTown 鐘樓鎮",
    description:
      activeTab === "privacy"
        ? "ClockTown 鐘樓鎮《血染鐘樓》線上魔典與 Discord 語音連動服務之隱私權政策。"
        : "ClockTown 鐘樓鎮《血染鐘樓》線上魔典與 Discord 語音連動服務之服務條款。",
    canonicalPath: activeTab === "privacy" ? "/privacy" : "/terms",
  });

  return (
    <div className="relative min-h-screen flex items-center justify-center p-4 sm:p-8 text-foreground">
      {/* 黑暗奇幻克蘇魯背景圖（與大廳一致） */}
      <div
        className="fixed inset-0 z-0 bg-cover bg-center bg-no-repeat blur-[1pt]"
        style={{ backgroundImage: "url('/BackgroundRoom.jpg')" }}
      />
      <div className="fixed inset-0 z-0 bg-black/45 backdrop-blur-[3px]" />

      <div className="relative z-10 w-full max-w-3xl rounded-xl border border-white/15 bg-black/75 backdrop-blur-md p-6 sm:p-8 shadow-2xl space-y-6">
        {/* 頂部標題與回主頁按鈕 */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-white/15 pb-5">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-widest text-amber-400 font-serif drop-shadow-md">
              ClockTown 鐘樓鎮
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-white/60 tracking-wider">
              《血染鐘樓》線上魔典輔助與 Discord 語音連動服務
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate("/")}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-amber-400/40 bg-amber-500/15 hover:bg-amber-500/25 px-4 py-2.5 text-sm font-bold text-amber-200 tracking-wider transition-colors duration-200 shadow-md shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            返回鐘樓鎮主頁
          </button>
        </div>

        {/* 頁籤切換 */}
        <div className="flex gap-2 border-b border-white/10 pb-3">
          <button
            type="button"
            onClick={() => setActiveTab("privacy")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold tracking-wider transition-colors duration-200 ${
              activeTab === "privacy"
                ? "bg-indigo-600/35 border border-indigo-400/50 text-indigo-100 shadow-md"
                : "bg-white/5 border border-white/10 text-white/60 hover:text-white hover:bg-white/10"
            }`}
          >
            <Shield className="w-4 h-4" />
            隱私權政策 (Privacy Policy)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("terms")}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-bold tracking-wider transition-colors duration-200 ${
              activeTab === "terms"
                ? "bg-indigo-600/35 border border-indigo-400/50 text-indigo-100 shadow-md"
                : "bg-white/5 border border-white/10 text-white/60 hover:text-white hover:bg-white/10"
            }`}
          >
            <FileText className="w-4 h-4" />
            服務條款 (Terms of Service)
          </button>
        </div>

        {/* 條文內容 */}
        {activeTab === "privacy" ? (
          <div className="space-y-5 text-sm sm:text-base text-white/80 leading-relaxed">
            <p className="text-xs text-white/45">最後更新日期：2026 年 12 月 15 日</p>

            <section className="space-y-2">
              <h2 className="text-lg font-bold text-amber-300/90 font-serif tracking-wider">
                1. 我們蒐集哪些資料
              </h2>
              <p>
                為提供《血染鐘樓》線上魔典與 Discord 語音頻道切換功能，本網站與配套 Discord 機器人（DCBot）僅在必要範圍內讀取以下資訊：
              </p>
              <ul className="list-disc list-inside space-y-1 text-white/75 pl-1">
                <li>網頁端：您自訂的玩家名稱、頭像、座位筆記（儲存於瀏覽器 localStorage）及匿名登入識別碼（Firebase Anonymous Auth）。</li>
                <li>Discord 機器人端：所在伺服器的語音頻道名稱、頻道內成員之伺服器顯示名稱（用於解析座位號碼）、Discord 使用者 ID 與頭像網址。</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-bold text-amber-300/90 font-serif tracking-wider">
                2. 我們不會蒐集的資料
              </h2>
              <p className="text-white/75">
                本服務<strong>絕不</strong>錄製、儲存或轉傳任何語音頻道音訊內容，亦不會讀取您的 Discord 私人訊息（DM）、電子郵件、密碼或與語音頻道無關的文字頻道訊息。
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-bold text-amber-300/90 font-serif tracking-wider">
                3. 資料使用與保存方式
              </h2>
              <p className="text-white/75">
                語音頻道與成員狀態僅透過 Firebase Realtime Database 即時同步至對應遊戲房間，供房內玩家檢視頻道人數及觸發語音移動。房間關閉或機器人離線後，不會保留個人語音活動紀錄；您亦可隨時清除瀏覽器 localStorage 或退出語音頻道。
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-bold text-amber-300/90 font-serif tracking-wider">
                4. 第三方服務
              </h2>
              <p className="text-white/75">
                本服務使用 Google Firebase（Realtime Database 與匿名驗證）及 Discord API 運作，相關資料傳輸受其各自之隱私權規範保護。
              </p>
            </section>
          </div>
        ) : (
          <div className="space-y-5 text-sm sm:text-base text-white/80 leading-relaxed">
            <p className="text-xs text-white/45">最後更新日期：2026 年 12 月 15 日</p>

            <section className="space-y-2">
              <h2 className="text-lg font-bold text-amber-300/90 font-serif tracking-wider">
                1. 服務性質與聲明
              </h2>
              <p className="text-white/75">
                ClockTown 鐘樓鎮與 DCBot 為社群自製之《血染鐘樓》（Blood on the Clocktower）線上魔典輔助與 Discord 語音移動工具，與 The Pandemonium Institute 或 Discord Inc. 無官方隸屬關係。
              </p>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-bold text-amber-300/90 font-serif tracking-wider">
                2. 使用規範
              </h2>
              <ul className="list-disc list-inside space-y-1 text-white/75 pl-1">
                <li>使用 Discord 語音連動功能時，請遵守 Discord 官方服務條款與所在伺服器之管理規範。</li>
                <li>請勿惡意頻繁發送移動請求、干擾他人語音連線或嘗試未經授權存取他人房間資料。</li>
                <li>伺服器管理員與說書人有權隨時將機器人移出伺服器或取消連動。</li>
              </ul>
            </section>

            <section className="space-y-2">
              <h2 className="text-lg font-bold text-amber-300/90 font-serif tracking-wider">
                3. 免責聲明
              </h2>
              <p className="text-white/75">
                本網站與機器人依「現況」免費提供，不保證服務永遠不中斷或完全無誤；因網路波動、Discord API 限制或第三方平台故障造成之連線異常，開發者不承擔相關賠償責任。
              </p>
            </section>
          </div>
        )}

        {/* 底部再次提供回主頁按鈕 */}
        <div className="pt-4 border-t border-white/10 flex justify-end">
          <button
            type="button"
            onClick={() => navigate("/")}
            className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 px-4 py-2 text-sm font-bold text-white tracking-wider transition-colors duration-200"
          >
            <ArrowLeft className="w-4 h-4" />
            前往鐘樓鎮大廳
          </button>
        </div>
      </div>
    </div>
  );
};
