import { useState, useEffect } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { createRoom, joinRoom } from "../../services/roomService";
import { subscribePublicRooms, type PublicRoom } from "../../services/roomIndexService";
import { useAuth } from "../../hooks/useAuth";
import { loginWithGoogle, logoutToAnonymous, syncGoogleUserProfile } from "../../services/firebase";
import {
  subscribeMyTownMembership,
  syncStorytellerDisplayName,
  type StorytellerTownMembership,
} from "../../services/townService";
import { UserInfoModal } from "../common/UserInfoModal";
import { GoogleSignInButton } from "../common/GoogleSignInButton";
import { generateMockRoom } from "../../lib/testUtils";
import { LobbyGuideModal, type GuideTab } from "./LobbyGuideModal";
import { scriptLogoSrc } from "../../lib/scriptAssets";
import { AvatarPicker } from "./AvatarPicker";
import { AVATAR_MAX_DATA_URL_LENGTH, AVATAR_OPTIONS, resizeImage } from "../../lib/imageResize";
import { usePageMeta } from "../../hooks/usePageMeta";

export const Lobby = () => {
  usePageMeta({
    title: "ClockTown 鐘樓鎮｜血染鐘樓線上魔典與說書人輔助工具",
    description:
      "《血染鐘樓》（Blood on the Clocktower）線上魔典與說書人輔助工具。免費即時開房、自動夜晚順序、匿名加入、支援劇本製作與遊戲覆盤，桌機與手機皆可流暢遊玩。",
    canonicalPath: "/",
  });
  const navigate = useNavigate();
  const location = useLocation();
  const { user, loading, isGoogleUser, isAdmin } = useAuth();
  const [townMembership, setTownMembership] = useState<StorytellerTownMembership | null>(null);
  const [isLoggingInGoogle, setIsLoggingInGoogle] = useState(false);
  const [isUserInfoOpen, setIsUserInfoOpen] = useState(false);
  
  const [playerName, setPlayerName] = useState(() => {
    return localStorage.getItem("botc_player_name") || "";
  });
  const [playerAvatar, setPlayerAvatar] = useState<string | null>(() => {
    return localStorage.getItem("botc_player_avatar") || null;
  });

  const [roomIdInput, setRoomIdInput] = useState("");
  const [error, setError] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [isEditingName, setIsEditingName] = useState(!playerName);
  const [publicRooms, setPublicRooms] = useState<PublicRoom[]>([]);

  // 指引視窗（遊戲介紹 / 新手技巧）
  const [guideTab, setGuideTab] = useState<GuideTab | null>(null);

  useEffect(() => {
    // 舊版上傳的頭像是 200px / 0.85 的 JPEG（約 15–25 KB），每次進房要乘上人數下載；重新壓縮一次存回本地
    if (!playerAvatar?.startsWith("data:") || playerAvatar.length <= AVATAR_MAX_DATA_URL_LENGTH) return;
    resizeImage(playerAvatar, AVATAR_OPTIONS)
      .then((smaller) => {
        localStorage.setItem("botc_player_avatar", smaller);
        setPlayerAvatar(smaller);
      })
      .catch((err) => console.error("頭像重新壓縮失敗:", err));
    // 只在進入大廳時檢查一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // 監聽大廳索引 roomIndex（只含房間摘要），死房清掃也在 service 內處理
    const unsubscribe = subscribePublicRooms(setPublicRooms);
    return () => unsubscribe();
  }, []);

  useEffect(() => {
    const unsub = subscribeMyTownMembership(
      isGoogleUser ? user?.uid : undefined,
      setTownMembership,
    );
    return () => unsub();
  }, [user?.uid, isGoogleUser]);

  const saveName = () => {
    if (!playerName.trim()) {
      setError("請輸入你的玩家名稱");
      return;
    }
    const trimmed = playerName.trim();
    localStorage.setItem("botc_player_name", trimmed);
    if (playerAvatar) {
      localStorage.setItem("botc_player_avatar", playerAvatar);
    } else {
      localStorage.removeItem("botc_player_avatar");
    }
    if (isGoogleUser && user) {
      syncGoogleUserProfile(user, trimmed).catch(console.error);
      if (townMembership) {
        syncStorytellerDisplayName(
          townMembership.townId,
          user.uid,
          trimmed,
          townMembership.role === "mayor",
        ).catch(console.error);
      }
    }
    setIsEditingName(false);
    setError("");
    
    const searchParams = new URLSearchParams(location.search);
    const returnUrl = searchParams.get('returnUrl');
    if (returnUrl) {
      navigate(returnUrl);
    }
  };

  const handleCreateRoom = async () => {
    if (!user) return;
    try {
      setIsProcessing(true);
      setError("");
      const canBindTown =
        isGoogleUser &&
        townMembership &&
        (townMembership.role === "mayor" || townMembership.role === "storyteller");
      const townInfo = canBindTown
        ? { townId: townMembership.townId, townName: townMembership.townName }
        : null;
      const newRoomId = await createRoom(user.uid, playerName, playerAvatar, townInfo);
      navigate(`/room/${newRoomId}`);
    } catch (err: any) {
      setError(err.message || "建立房間失敗");
      setIsProcessing(false);
    }
  };

  const handleGoogleLogin = async () => {
    try {
      setIsLoggingInGoogle(true);
      setError("");
      await loginWithGoogle();
    } catch (err: any) {
      setError(err.message || "Google 登入失敗");
    } finally {
      setIsLoggingInGoogle(false);
    }
  };

  const handleJoinRoom = async (targetRoomId: string) => {
    if (!user) return;
    try {
      setIsProcessing(true);
      setError("");
      const joinedRoomId = await joinRoom(targetRoomId.toUpperCase(), user.uid, playerName, playerAvatar);
      navigate(`/room/${joinedRoomId}`);
    } catch (err: any) {
      setError(err.message || "加入房間失敗");
      setIsProcessing(false);
    }
  };

  const handleMockRoom = async () => {
    try {
      setIsProcessing(true);
      await generateMockRoom();
      setIsProcessing(false);
    } catch (err: any) {
      setError(err.message || "建立測試房間失敗");
      setIsProcessing(false);
    }
  };

  if (loading) {
    return <div className="flex h-screen items-center justify-center bg-black text-muted-foreground">喚醒中...</div>;
  }

  return (
    <div className="relative min-h-screen flex items-center justify-center p-4 text-foreground">
      {/* 黑暗奇幻克蘇魯背景圖 */}
      <div 
        className="absolute inset-0 z-0 bg-cover bg-center bg-no-repeat blur-[1pt]"
        style={{ backgroundImage: "url('/BackgroundRoom.jpg')" }}
      />
      {/* 背景遮罩讓 UI 更好閱讀 */}
      <div className="absolute inset-0 z-0 bg-black/30 backdrop-blur-[2px]" />

      {/* 右上角：管理後台（僅開發者）+ 小鎮一覽圓形按鈕 + Google 官方規範登入按鈕 */}
      <div className="fixed top-4 right-4 z-20 flex items-center gap-7">
        {isAdmin && (
          <button
            type="button"
            onClick={() => navigate('/admin')}
            title="管理後台"
            aria-label="管理後台"
            className="group relative flex items-center justify-center"
          >
            <span className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-rose-400/80 bg-zinc-900/95 text-rose-200 shadow-[0_0_16px_rgba(244,63,94,0.3)] backdrop-blur-md transition-all duration-200 group-hover:scale-105 group-hover:border-rose-300 group-hover:bg-rose-950/90 group-hover:text-white">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6">
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
            </span>
            <span className="absolute top-full mt-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-rose-400/50 bg-zinc-900/95 px-2.5 py-0.5 text-xs font-bold tracking-wider text-rose-100 shadow-md">
              管理後台
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => navigate('/towns')}
          title="小鎮一覽"
          aria-label="小鎮一覽"
          className="group relative flex items-center justify-center"
        >
          <span className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-amber-400/80 bg-zinc-900/95 text-amber-200 shadow-[0_0_16px_rgba(245,158,11,0.35)] backdrop-blur-md transition-all duration-200 group-hover:scale-105 group-hover:border-amber-300 group-hover:bg-amber-900/90 group-hover:text-white">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="h-6 w-6">
              <path d="M3 21h18" />
              <path d="M5 21V9l4-3 4 3v12" />
              <path d="M13 21V11l3-2 3 2v10" />
              <path d="M8 13h2" />
              <path d="M8 17h2" />
              <path d="M16 15h1" />
            </svg>
          </span>
          <span className="absolute top-full mt-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full border border-amber-400/50 bg-zinc-900/95 px-2.5 py-0.5 text-xs font-bold tracking-wider text-amber-100 shadow-md">
            小鎮一覽
          </span>
        </button>

        {isGoogleUser && user ? (
          <div
            role="button"
            tabIndex={0}
            onClick={() => setIsUserInfoOpen(true)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setIsUserInfoOpen(true);
              }
            }}
            className="flex h-12 cursor-pointer items-center gap-3 rounded-full border-2 border-white/55 bg-[#131314]/95 py-1 pl-0 pr-3 text-xs text-[#E3E3E3] shadow-xl backdrop-blur-md transition-colors hover:border-white/80 hover:bg-[#1c1c1e]"
          >
            {user.photoURL || playerAvatar ? (
              <img
                src={user.photoURL || playerAvatar || ""}
                alt={playerName || user.displayName || "頭像"}
                className="-ml-1.5 h-13 w-13 shrink-0 rounded-full border-2 border-white/70 object-cover shadow-lg"
              />
            ) : (
              <span className="-ml-1.5 flex h-13 w-13 shrink-0 items-center justify-center rounded-full border-2 border-white/70 bg-zinc-800 text-base font-bold text-white shadow-lg">
                {(playerName || user.displayName || user.email || "G").charAt(0).toUpperCase()}
              </span>
            )}
            <div className="flex flex-col leading-tight min-w-0">
              <span className="max-w-[120px] truncate text-sm font-bold text-white">
                {playerName || user.displayName || user.email?.split("@")[0]}
              </span>
              <span className="max-w-[150px] truncate text-[11px] text-white/65">
                {user.email}
              </span>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                logoutToAnonymous();
              }}
              className="ml-1 rounded-full border border-red-400/45 bg-red-950/60 px-2.5 py-1 text-xs font-medium text-red-200 hover:bg-red-900/80 transition-colors"
            >
              登出
            </button>
          </div>
        ) : (
          <GoogleSignInButton
            onClick={handleGoogleLogin}
            disabled={isLoggingInGoogle}
            className="h-12"
          />
        )}
      </div>

      <div className="relative z-10 w-full max-w-xl space-y-8 rounded-xl border border-white/25 bg-black/60 backdrop-blur-md p-8 shadow-2xl">
        
        <div className="text-center">
          <h1 className="text-4xl font-extrabold tracking-widest text-white/90 drop-shadow-md font-serif">血染鐘樓</h1>
          <p className="mt-4 text-sm text-white/60 tracking-wider leading-relaxed">
            「霧氣籠罩著古老的鐘樓，不可名狀的恐懼正在鎮上蔓延...<br/>
            不要相信你身邊的任何人，因為惡魔可能就隱藏在你們之中。」
          </p>
        </div>

        {error && (
          <div className="rounded-md bg-destructive/20 border border-destructive/50 p-3 text-sm font-medium text-red-400 text-center shadow-inner">
            {error}
          </div>
        )}

        {isEditingName ? (
          <div className="space-y-4">
            <div className="space-y-2 text-center">
              <label className="text-sm font-medium text-white/80 tracking-widest uppercase">說出你的名字，旅人</label>
              <input
                type="text"
                autoFocus
                className="flex h-12 w-full rounded-md border border-white/35 bg-black/50 px-4 py-2 text-center text-lg text-white placeholder:text-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 transition-all"
                placeholder="輸入你在鎮上的名字"
                value={playerName}
                onChange={(e) => setPlayerName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && saveName()}
              />
            </div>
            <div className="rounded-lg border border-white/25 bg-black/30 p-4">
              <label className="mb-2 block text-sm font-medium text-white/80 tracking-widest uppercase text-center">選個頭像</label>
              <AvatarPicker value={playerAvatar} onChange={setPlayerAvatar} />
            </div>
            <button
              onClick={saveName}
              className="w-full rounded-md bg-white/10 border border-white/35 px-4 py-3 text-sm font-bold text-white hover:bg-white/20 transition-all shadow-lg"
            >
              踏入鐘樓鎮
            </button>
          </div>
        ) : (
          <div className="space-y-8">

            <div className="flex items-center justify-between rounded-lg bg-black/40 border border-white/25 p-4 shadow-inner">
              <div className="flex items-center gap-3 text-white/80">
                <div className="h-10 w-10 shrink-0 rounded-full border border-white/35 bg-black/50 overflow-hidden">
                  {playerAvatar ? (
                    <img src={playerAvatar} alt="頭像" className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-white/25">
                      <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5">
                        <circle cx="12" cy="8" r="4" />
                        <path d="M4 20c0-4.4 3.6-8 8-8s8 3.6 8 8v1H4v-1z" />
                      </svg>
                    </div>
                  )}
                </div>
                <div>
                  <span className="text-sm">目前身分：</span>
                  <span className="ml-2 font-bold text-white">{playerName || user?.displayName || "旅人"}</span>
                </div>
              </div>
              <button
                onClick={() => setIsEditingName(true)}
                className="text-sm text-white/65 hover:text-white transition-colors underline underline-offset-4"
              >
                更換身分
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <button
                onClick={() => navigate('/script-tool')}
                className="rounded-md border border-indigo-400/70 bg-indigo-950/50 py-2.5 text-[15px] font-bold text-indigo-200 hover:bg-indigo-900/60 hover:text-white transition-all shadow-md flex items-center justify-center gap-1 group"
              >
                <span>劇本工具</span>
              </button>
              <button
                onClick={() => setGuideTab("intro")}
                className="rounded-md border border-white/25 bg-black/40 py-2 text-[15px] font-medium text-white/75 hover:bg-white/10 hover:text-white transition-all"
              >
                遊戲介紹
              </button>
              <button
                onClick={() => setGuideTab("tips")}
                className="rounded-md border border-white/25 bg-black/40 py-2 text-[15px] font-medium text-white/75 hover:bg-white/10 hover:text-white transition-all"
              >
                新手技巧
              </button>
            </div>

            <div className="border-t border-white/20 pt-6 space-y-4">
              <button
                onClick={handleCreateRoom}
                disabled={isProcessing}
                className="w-full rounded-md border border-white/40 bg-white/90 px-4 py-3 text-sm font-bold text-black shadow-lg hover:bg-white transition-all disabled:opacity-50"
              >
                建立新房間
              </button>

              <div className="flex flex-nowrap items-stretch gap-2 pt-2">
                <input
                  type="text"
                  className="h-12 min-w-0 flex-1 rounded-md border border-white/35 bg-black/50 px-4 py-2 text-center text-lg uppercase tracking-widest text-white placeholder:text-white/30 placeholder:tracking-normal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 transition-all"
                  placeholder="輸入 4 碼房號"
                  maxLength={4}
                  value={roomIdInput}
                  onChange={(e) => setRoomIdInput(e.target.value)}
                  disabled={isProcessing}
                />
                <button
                  onClick={() => handleJoinRoom(roomIdInput)}
                  disabled={isProcessing || !roomIdInput.trim()}
                  className="h-12 shrink-0 whitespace-nowrap rounded-md border border-white/45 bg-white/20 px-6 text-sm font-bold text-white shadow-sm transition-all hover:bg-white/30 disabled:opacity-50"
                >
                  加入
                </button>
              </div>
            </div>

            <div className="space-y-3 pt-4">
              <div className="flex justify-between items-end">
                <h3 className="text-sm font-bold tracking-wider text-white/70">鐘樓廣場 (等待中的房間)</h3>
                
                {/* 開發測試用按鈕 */}
                {import.meta.env.DEV && (
                  <div className="flex space-x-2">
                    <button 
                      onClick={async () => {
                        setIsProcessing(true);
                        const { clearAllRooms } = await import("../../lib/testUtils");
                        await clearAllRooms();
                        setIsProcessing(false);
                      }}
                      disabled={isProcessing}
                      className="text-[10px] bg-red-900/50 text-red-200 px-2 py-1 rounded hover:bg-red-800/50 border border-red-500/30"
                    >
                      清空所有房間
                    </button>
                    <button 
                      onClick={handleMockRoom}
                      disabled={isProcessing}
                      className="text-[10px] bg-green-900/50 text-green-200 px-2 py-1 rounded hover:bg-green-800/50 border border-green-500/30"
                    >
                      + 產生假房間
                    </button>
                  </div>
                )}
              </div>

              {publicRooms.length === 0 ? (
                <div className="rounded-md border border-dashed border-white/30 bg-black/20 p-6 text-center text-sm text-white/45">
                  目前廣場上沒有聚集的人群
                </div>
              ) : (
                <ul className="space-y-2 max-h-48 overflow-y-auto pr-1">
                  {publicRooms.map(room => (
                    <li 
                      key={room.id} 
                      className="flex justify-between items-center rounded-md border border-white/25 bg-white/5 p-3 hover:bg-white/10 cursor-pointer transition-colors group relative overflow-hidden" 
                      onClick={() => handleJoinRoom(room.id)}
                    >
                      <div className="flex items-center space-x-3 z-10">
                        {room.scriptId && (
                          <img
                            src={scriptLogoSrc({ id: room.scriptId, logo: room.scriptLogo })}
                            alt="Script"
                            className="w-10 h-10 object-contain shrink-0 drop-shadow-md" 
                            onError={(e) => { e.currentTarget.style.display = 'none'; }} 
                          />
                        )}
                        <span className="text-sm font-medium text-white/90 group-hover:text-white">{room.hostName} <span className="text-white/40 font-normal">的局</span></span>
                      </div>
                      <div className="flex items-center space-x-3 z-10">
                        <span className="text-xs bg-black/50 border border-white/10 text-white/70 px-2 py-1 rounded">
                          {room.playerCount} 人
                        </span>
                        <span className="text-xs font-mono text-white/30 group-hover:text-white/60">
                          #{room.id}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

          </div>
        )}
      </div>

      <LobbyGuideModal open={guideTab} onClose={() => setGuideTab(null)} />

      <UserInfoModal
        isOpen={isUserInfoOpen && isGoogleUser}
        onClose={() => setIsUserInfoOpen(false)}
        user={user}
        isGoogleUser={isGoogleUser}
        playerName={playerName}
        playerAvatar={playerAvatar}
        townMembership={townMembership}
        onEditProfile={() => {
          setIsUserInfoOpen(false);
          setIsEditingName(true);
        }}
      />

    </div>
  );
};
