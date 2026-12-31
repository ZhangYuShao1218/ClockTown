import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { ADMIN_EMAIL, loginWithGoogle, syncGoogleUserProfile } from "../../services/firebase";
import {
  createTown,
  deleteTown,
  subscribeTowns,
  subscribeUserProfiles,
  type Town,
  type UserProfile,
} from "../../services/townService";
import { usePageMeta } from "../../hooks/usePageMeta";

export const AdminTowns = () => {
  usePageMeta({
    title: "平台管理者後台｜ClockTown 鐘樓鎮",
    description: "建立與管理血染鐘樓小鎮。",
    robots: "noindex, nofollow",
  });

  const navigate = useNavigate();
  const { user, loading, isGoogleUser, isAdmin } = useAuth();

  const [towns, setTowns] = useState<Town[]>([]);
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [townName, setTownName] = useState("");
  const [townDesc, setTownDesc] = useState("");
  const [userSearch, setUserSearch] = useState("");
  const [selectedUid, setSelectedUid] = useState("");

  // 備用：若鎮長還沒點過登入，管理者也可手動填入 UID/Email/名稱
  const [manualMode, setManualMode] = useState(false);
  const [manualUid, setManualUid] = useState("");
  const [manualEmail, setManualEmail] = useState("");
  const [manualName, setManualName] = useState("");

  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    if (!isAdmin || !user) return;
    syncGoogleUserProfile(user).catch((err) => {
      setMsg({
        type: "err",
        text: `寫入使用者資料失敗（請確認已發布最新版 database.rules.json 至 Firebase）：${err?.message || err}`,
      });
    });
    const unsubTowns = subscribeTowns(setTowns, (err) => {
      setMsg({
        type: "err",
        text: `讀取小鎮失敗（請確認已發布最新版 database.rules.json）：${err.message}`,
      });
    });
    const unsubProfiles = subscribeUserProfiles(setProfiles, (err) => {
      setMsg({
        type: "err",
        text: `讀取使用者名單失敗（請確認已發布最新版 database.rules.json 至 Firebase）：${err.message}`,
      });
    });
    return () => {
      unsubTowns();
      unsubProfiles();
    };
  }, [isAdmin, user]);

  const mergedProfiles = useMemo(() => {
    if (!user || !user.email) return profiles;
    const hasSelf = profiles.some((p) => p.uid === user.uid);
    if (hasSelf) return profiles;
    const selfProfile: UserProfile = {
      uid: user.uid,
      email: user.email.toLowerCase(),
      displayName:
        localStorage.getItem("botc_player_name")?.trim() ||
        user.displayName ||
        user.email.split("@")[0] ||
        "管理者",
      photoURL: user.photoURL || null,
      updatedAt: Date.now(),
    };
    return [selfProfile, ...profiles];
  }, [profiles, user]);

  const filteredProfiles = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return mergedProfiles;
    return mergedProfiles.filter(
      (p) =>
        p.email.toLowerCase().includes(q) ||
        p.displayName.toLowerCase().includes(q) ||
        p.uid.toLowerCase().includes(q),
    );
  }, [mergedProfiles, userSearch]);

  const handleCreateTown = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg(null);
    let mayorProfile: UserProfile | undefined;

    if (manualMode) {
      if (!manualUid.trim() || !manualEmail.trim() || !manualName.trim()) {
        setMsg({ type: "err", text: "請完整填寫鎮長 UID、Email 與名稱。" });
        return;
      }
      mayorProfile = {
        uid: manualUid.trim(),
        email: manualEmail.trim().toLowerCase(),
        displayName: manualName.trim(),
        updatedAt: Date.now(),
      };
    } else {
      mayorProfile = mergedProfiles.find((p) => p.uid === selectedUid);
      if (!mayorProfile) {
        setMsg({ type: "err", text: "請先從列表中選擇一位鎮長帳號。" });
        return;
      }
    }

    try {
      setIsBusy(true);
      await createTown({
        name: townName,
        description: townDesc,
        mayorProfile,
      });
      setTownName("");
      setTownDesc("");
      setSelectedUid("");
      setManualUid("");
      setManualEmail("");
      setManualName("");
      setMsg({ type: "ok", text: "小鎮已建立並指定鎮長！" });
    } catch (err: unknown) {
      setMsg({
        type: "err",
        text: err instanceof Error ? err.message : "建立小鎮失敗",
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleDeleteTown = async (town: Town) => {
    if (!window.confirm(`確定要刪除小鎮「${town.name}」？此操作將清除該小鎮所有戰報與說書人綁定。`)) {
      return;
    }
    try {
      setIsBusy(true);
      await deleteTown(town.id);
      setMsg({ type: "ok", text: `已刪除小鎮「${town.name}」。` });
    } catch (err: unknown) {
      setMsg({
        type: "err",
        text: err instanceof Error ? err.message : "刪除失敗",
      });
    } finally {
      setIsBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-black text-white/60">
        驗證權限中...
      </div>
    );
  }

  if (!isGoogleUser || !isAdmin) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-4 bg-black p-6 text-center text-white">
        <h1 className="text-2xl font-bold text-amber-200">管理者專屬後台</h1>
        <p className="text-sm text-white/60">
          僅限系統管理者（{ADMIN_EMAIL}）登入後存取。
          {isGoogleUser && user?.email ? ` 目前登入帳號：${user.email}` : ""}
        </p>
        <div className="flex gap-3">
          {!isGoogleUser && (
            <button
              onClick={() => loginWithGoogle().catch(console.error)}
              className="rounded-md bg-white/90 px-4 py-2 text-sm font-bold text-black hover:bg-white"
            >
              Google 登入
            </button>
          )}
          <button
            onClick={() => navigate("/towns")}
            className="rounded-md border border-white/20 px-4 py-2 text-sm text-white/80 hover:bg-white/10"
          >
            返回小鎮名錄
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen text-white p-4 sm:p-8">
      <div
        className="fixed inset-0 z-0 bg-cover bg-center bg-no-repeat blur-[1pt]"
        style={{ backgroundImage: "url('/BackgroundRoom.jpg')" }}
      />
      <div className="fixed inset-0 z-0 bg-black/80 backdrop-blur-sm" />

      <div className="relative z-10 mx-auto max-w-4xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-500/30 bg-black/60 p-4 sm:p-6 backdrop-blur-md">
          <div>
            <button
              onClick={() => navigate("/towns")}
              className="mb-2 text-xs text-white/50 hover:text-white"
            >
              ← 返回小鎮名錄
            </button>
            <h1 className="text-2xl font-bold font-serif text-amber-200">
              小鎮管理者後台
            </h1>
            <p className="text-xs text-white/55">登入管理者：{user?.email}</p>
          </div>
        </div>

        {msg && (
          <div
            className={`rounded-lg border p-3 text-sm ${
              msg.type === "ok"
                ? "border-emerald-500/40 bg-emerald-950/50 text-emerald-200"
                : "border-red-500/40 bg-red-950/50 text-red-200"
            }`}
          >
            {msg.text}
          </div>
        )}

        {/* Create Town Form */}
        <form
          onSubmit={handleCreateTown}
          className="rounded-xl border border-white/10 bg-black/60 p-4 sm:p-6 backdrop-blur-md space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-white">建立新小鎮並指定鎮長</h2>
            <button
              type="button"
              onClick={() => setManualMode((v) => !v)}
              className="text-xs text-amber-300 hover:underline"
            >
              {manualMode ? "改從已登入名單選擇" : "手動輸入鎮長 UID"}
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <input
              type="text"
              required
              value={townName}
              onChange={(e) => setTownName(e.target.value)}
              placeholder="小鎮名稱（例：台北鐘樓大團）"
              className="rounded-md border border-white/20 bg-black/60 px-3 py-2 text-sm text-white placeholder:text-white/30"
            />
            <input
              type="text"
              value={townDesc}
              onChange={(e) => setTownDesc(e.target.value)}
              placeholder="小鎮簡介（選填）"
              className="rounded-md border border-white/20 bg-black/60 px-3 py-2 text-sm text-white placeholder:text-white/30"
            />
          </div>

          {!manualMode ? (
            <div className="space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <label className="text-xs font-bold text-white/70">
                  選擇鎮長（請鎮長先用 Google 登入一次即會出現在此名單）
                </label>
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="搜尋 Email 或名稱..."
                  className="w-full sm:w-auto rounded-md border border-white/15 bg-black/60 px-2.5 py-1.5 sm:py-1 text-xs text-white placeholder:text-white/30"
                />
              </div>
              <div className="max-h-48 overflow-y-auto rounded-lg border border-white/10 bg-black/40 divide-y divide-white/5">
                {filteredProfiles.length === 0 ? (
                  <div className="p-4 text-center text-xs text-white/40">
                    尚無符合的使用者紀錄
                  </div>
                ) : (
                  filteredProfiles.map((p) => (
                    <label
                      key={p.uid}
                      className={`flex cursor-pointer items-center justify-between gap-2 p-3 text-sm transition-colors ${
                        selectedUid === p.uid ? "bg-amber-600/25" : "hover:bg-white/5"
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <input
                          type="radio"
                          name="mayorUid"
                          checked={selectedUid === p.uid}
                          onChange={() => setSelectedUid(p.uid)}
                          className="shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="truncate font-bold text-white">{p.displayName}</div>
                          <div className="truncate text-xs text-white/50">{p.email}</div>
                        </div>
                      </div>
                      <span className="hidden sm:inline shrink-0 font-mono text-[10px] text-white/35">{p.uid}</span>
                    </label>
                  ))
                )}
              </div>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={manualUid}
                onChange={(e) => setManualUid(e.target.value)}
                placeholder="鎮長 Firebase UID"
                className="rounded-md border border-white/20 bg-black/60 px-3 py-2 text-sm text-white placeholder:text-white/30"
              />
              <input
                type="email"
                value={manualEmail}
                onChange={(e) => setManualEmail(e.target.value)}
                placeholder="鎮長 Google Email"
                className="rounded-md border border-white/20 bg-black/60 px-3 py-2 text-sm text-white placeholder:text-white/30"
              />
              <input
                type="text"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
                placeholder="鎮長顯示名稱"
                className="rounded-md border border-white/20 bg-black/60 px-3 py-2 text-sm text-white placeholder:text-white/30"
              />
            </div>
          )}

          <button
            type="submit"
            disabled={isBusy}
            className="w-full rounded-md bg-amber-600 py-2.5 text-sm font-bold text-white hover:bg-amber-500 transition-colors disabled:opacity-50"
          >
            建立小鎮
          </button>
        </form>

        {/* Existing Towns */}
        <div className="rounded-xl border border-white/10 bg-black/60 p-4 sm:p-6 backdrop-blur-md space-y-3">
          <h2 className="text-lg font-bold text-white">現有小鎮 ({towns.length})</h2>
          {towns.length === 0 ? (
            <p className="text-sm text-white/40">尚未建立任何小鎮。</p>
          ) : (
            <div className="space-y-2">
              {towns.map((t) => (
                <div
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/5 p-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-white">{t.name}</div>
                    <div className="break-all text-xs text-white/55">
                      鎮長：{t.mayorName} ({t.mayorEmail}) • ID: {t.id}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => navigate(`/town/${t.id}`)}
                      className="rounded bg-white/15 px-3 py-1.5 text-xs text-white hover:bg-white/25"
                    >
                      查看
                    </button>
                    <button
                      onClick={() => handleDeleteTown(t)}
                      disabled={isBusy}
                      className="rounded bg-red-900/70 px-3 py-1.5 text-xs text-red-200 hover:bg-red-800"
                    >
                      刪除
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
