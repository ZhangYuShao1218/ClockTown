import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { ADMIN_EMAIL } from "../../services/firebase";
import {
  subscribeMyTownMembership,
  subscribeTowns,
  type StorytellerTownMembership,
  type Town,
} from "../../services/townService";
import { usePageMeta } from "../../hooks/usePageMeta";
import { TownDetailModal } from "./TownDetail";

export const TownsDirectory = () => {
  usePageMeta({
    title: "小鎮戰績與戰報｜ClockTown 鐘樓鎮",
    description: "查看各血染鐘樓小鎮的對局戰績、覆盤戰報，或以 Google 帳號申請成為小鎮說書人。",
    canonicalPath: "/towns",
  });

  const navigate = useNavigate();
  const { user, loading, isGoogleUser, isAdmin } = useAuth();
  const [towns, setTowns] = useState<Town[]>([]);
  const [membership, setMembership] = useState<StorytellerTownMembership | null>(null);
  const [selectedTownId, setSelectedTownId] = useState<string | null>(null);

  useEffect(() => {
    const unsubTowns = subscribeTowns(setTowns);
    return () => unsubTowns();
  }, []);

  useEffect(() => {
    const unsubMember = subscribeMyTownMembership(
      isGoogleUser ? user?.uid : undefined,
      setMembership,
    );
    return () => unsubMember();
  }, [user?.uid, isGoogleUser]);

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-black text-white/60">
        載入小鎮名錄中...
      </div>
    );
  }

  return (
    <div
      onClick={() => navigate("/")}
      className="relative min-h-screen flex flex-col text-zinc-100 p-4 sm:p-8 cursor-pointer"
    >
      <div
        className="fixed inset-0 z-0 bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: "url('/BackgroundRoom.jpg')" }}
      />
      <div className="fixed inset-0 z-0 bg-black/70" />

      <div className="relative z-10 mx-auto w-full max-w-4xl flex-1 space-y-6">
        <div
          onClick={(e) => e.stopPropagation()}
          className="cursor-default flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200/30 bg-zinc-800/90 p-4 sm:p-6 backdrop-blur-md shadow-2xl"
        >
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold font-serif tracking-wider text-amber-100">
              小鎮一覽
            </h1>
          </div>

          <button
            type="button"
            onClick={() => navigate("/")}
            className="shrink-0 rounded-lg border-2 border-amber-300/60 bg-zinc-900/90 px-4 py-2 text-sm font-bold text-amber-100 shadow-md hover:bg-amber-900/60 hover:border-amber-200 transition-colors"
          >
            ← 返回鐘樓大廳
          </button>
        </div>

        <div className="space-y-3">
          {towns.length === 0 ? (
            <div
              onClick={(e) => e.stopPropagation()}
              className="cursor-default rounded-xl border border-dashed border-white/25 bg-zinc-800/75 p-10 text-center text-zinc-300"
            >
              目前尚未建立任何小鎮。
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2">
              {towns.map((town) => (
                <div
                  key={town.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedTownId(town.id);
                  }}
                  className="group cursor-pointer rounded-xl border border-white/20 bg-zinc-800/90 p-4 sm:p-5 backdrop-blur-md transition-all hover:border-amber-300/50 hover:bg-zinc-800 shadow-lg"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {town.icon && (
                        town.icon.startsWith("data:") || town.icon.startsWith("http") ? (
                          <img
                            src={town.icon}
                            alt={town.name}
                            className="h-9 w-9 shrink-0 rounded-lg border border-amber-300/40 object-cover"
                          />
                        ) : (
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-300/40 bg-zinc-900 text-lg">
                            {town.icon}
                          </span>
                        )
                      )}
                      <h2 className="truncate text-xl font-bold text-amber-300 group-hover:text-amber-200 transition-colors">
                        {town.name}
                      </h2>
                    </div>
                    <span className="shrink-0 rounded-md border-2 border-sky-400/75 bg-sky-950/70 px-2.5 py-0.5 text-sm font-bold text-sky-200">
                      {town.passcodeHash ? "需密碼" : "公開"}
                    </span>
                  </div>
                  {town.description && (
                    <p className="mt-2.5 text-base text-zinc-200 line-clamp-2">{town.description}</p>
                  )}
                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/15 pt-3 text-sm">
                    <span className="min-w-0 truncate font-semibold text-emerald-400">
                      {town.storytellersPublic === false && membership?.townId !== town.id && !isAdmin
                        ? "說書人名單：不公開"
                        : `鎮長：${town.mayorName}`}
                    </span>
                    <span className="shrink-0 font-bold text-amber-300 group-hover:translate-x-0.5 transition-transform">
                      進入查看 →
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div
        onClick={(e) => e.stopPropagation()}
        className="cursor-default relative z-10 mx-auto w-full max-w-4xl mt-8 rounded-xl border border-amber-200/25 bg-zinc-800/90 p-4 text-center text-xs text-zinc-300 backdrop-blur-md shadow-lg"
      >
        小鎮僅由平台管理者主動建立，不開放自行新增。如欲申請成立新的小鎮，請來信聯繫：{" "}
        <a
          href={`mailto:${ADMIN_EMAIL}?subject=${encodeURIComponent("ClockTown 申請成立小鎮")}`}
          className="font-bold text-amber-300 hover:underline"
        >
          {ADMIN_EMAIL}
        </a>
      </div>

      {selectedTownId && (
        <TownDetailModal
          townId={selectedTownId}
          onClose={() => setSelectedTownId(null)}
          backLabel="← 返回小鎮一覽"
        />
      )}
    </div>
  );
};
