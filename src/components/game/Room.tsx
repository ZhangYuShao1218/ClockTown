import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useRoomIndexSync } from "../../hooks/useRoomIndexSync";
import { useGameState } from "../../hooks/useGameState";
import { useAuth } from "../../hooks/useAuth";
import { leaveRoom, setPlayerSeat } from "../../services/roomService";
import { CenterStage } from "./CenterStage";
import { Grimoire } from "./Grimoire";
import { GrimoireSettings } from "./GrimoireSettings";
import { ScriptInfoModal } from "./ScriptInfoModal";
import { RoleInfoModal } from "./RoleInfoModal";
import { TravelerFabledModal } from "./TravelerFabledModal";
import { NightOrderModal } from "./NightOrderModal";
import { VoteHistoryModal } from "./VoteHistoryModal";
import { DiscordChannelModal } from "./DiscordChannelModal";
import { TownDetailModal } from "../town/TownDetail";
import { UserInfoModal } from "../common/UserInfoModal";
import {
  subscribeMyTownMembership,
  subscribeTown,
  type StorytellerTownMembership,
  type Town,
} from "../../services/townService";
import { ScriptSelectionModal } from "./ScriptSelectionModal";
import { Chat } from "./Chat";
import { RoomMiniGameOverlay } from "./RoomMiniGameOverlay";
import { BlindDrawOverlay } from "./BlindDrawOverlay";
import { GameTimelineLogger } from "./GameTimelineLogger";
import { PhaseTimer } from "./PhaseTimer";
import { playNightBell, playDawnRooster, isSoundMuted, setSoundMuted } from "../../lib/soundEffects";
import { Headphones } from "lucide-react";
import { BellSoundOnIcon, BellSoundOffIcon } from "../common/CthulhuIcons";
import { AlertDialog } from "../common/AlertDialog";
import { AllScripts } from "../../data/scripts";
import type { Script } from "../../data/types";
import { stopRoomReplay, stepRoomReplay } from "../../services/replayService";
import { toRtdbArray } from "../../lib/utils";
import { usePageMeta } from "../../hooks/usePageMeta";

// 穩定參考：避免每次 render 產生新陣列，觸發子元件無限 re-render
const DEFAULT_DISTRIBUTION = [7, 2, 2, 1];
const DEFAULT_BLUFFS = [null, null, null];
const DEFAULT_FABLED = [null, null, null];
// 暫時隱藏 DC 語音頻道按鈕（保留相關程式以便日後恢復）
const SHOW_DISCORD_CHANNEL_BUTTON = false;

export const Room = () => {
  const { id } = useParams<{ id: string }>();
  usePageMeta({
    title: id ? `房間 ${id}｜ClockTown 鐘樓鎮` : "遊戲房｜ClockTown 鐘樓鎮",
    description: "《血染鐘樓》即時線上魔典遊戲房間。",
    robots: "noindex, nofollow",
  });
  const navigate = useNavigate();
  const { user } = useAuth();
  const isGoogleUser = Boolean(user && !user.isAnonymous);
  const { gameState, loading, error } = useGameState(id, user?.uid);

  const [activeTab, setActiveTab] = useState<'stage' | 'truth'>('stage');
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
    const [isScriptModalOpen, setScriptModalOpen] = useState(false);
  const [activeScriptId, setActiveScriptId] = useState<string | null>(null);
  const [isViewingList, setIsViewingList] = useState(false);
  const [isTopMenuOpen, setIsTopMenuOpen] = useState(false);
  const testBlur = 0;
  const testFilterOpacity = 50;
  const testFilterColor = '#A14B12';
  const testBlendMode = 'overlay';
  const [topMenuTab, setTopMenuTab] = useState<'info' | 'settings'>('info');
  
  const [isRoleInfoOpen, setRoleInfoOpen] = useState(false);
  const [isTravelerFabledOpen, setTravelerFabledOpen] = useState(false);
  const [isScriptOverviewOpen, setIsScriptOverviewOpen] = useState(false);
  const [overviewScriptId, setOverviewScriptId] = useState<string | null>(null);
  const [isNightOrderOpen, setNightOrderOpen] = useState(false);
  const [isVoteHistoryOpen, setVoteHistoryOpen] = useState(false);
  const [isDiscordModalOpen, setDiscordModalOpen] = useState(false);
  const [isTownModalOpen, setIsTownModalOpen] = useState(false);
  const [openedTownId, setOpenedTownId] = useState<string | null>(null);
  const [isUserInfoOpen, setIsUserInfoOpen] = useState(false);
  const [myTownMembership, setMyTownMembership] = useState<StorytellerTownMembership | null>(null);
  const [hostTownMembership, setHostTownMembership] = useState<StorytellerTownMembership | null>(null);
  const [hostTown, setHostTown] = useState<Town | null>(null);
  const [totalUnreadCount, setTotalUnreadCount] = useState(0);
  const [isClearDataAlertOpen, setClearDataAlertOpen] = useState(false);
  const [hostDrawerTab, setHostDrawerTab] = useState<'chat' | 'controls'>('chat');
  const [soundMuted, setSoundMutedState] = useState(() => isSoundMuted());
  const prevTimePhaseRef = useRef<'day' | 'night' | null>(null);

  const myPlayerRaw = user && gameState?.players ? gameState.players[user.uid] : null;
  const isHostRaw = gameState?.public?.hostId === user?.uid;

  useEffect(() => {
    const unsub = subscribeMyTownMembership(
      isGoogleUser ? user?.uid : undefined,
      setMyTownMembership,
    );
    return () => unsub();
  }, [user?.uid, isGoogleUser]);

  useEffect(() => {
    const hostUid = gameState?.public?.hostId as string | undefined;
    const unsub = subscribeMyTownMembership(hostUid, setHostTownMembership);
    return () => unsub();
  }, [gameState?.public?.hostId]);

  const hostStorytellerTown =
    hostTownMembership &&
    (hostTownMembership.role === "mayor" || hostTownMembership.role === "storyteller")
      ? hostTownMembership
      : null;

  useEffect(() => {
    if (!hostStorytellerTown?.townId) {
      setHostTown(null);
      return;
    }
    const unsub = subscribeTown(hostStorytellerTown.townId, setHostTown);
    return () => unsub();
  }, [hostStorytellerTown?.townId]);
  useRoomIndexSync(id, gameState, isHostRaw);
  const previousRoleRef = useRef<string | undefined | null>(undefined);
  const isInitialLoad = useRef(true);
  const [roleAlert, setRoleAlert] = useState<string | null>(null);
  const previousReminderRef = useRef<number | undefined | null>(undefined);
  const isReminderInitialLoad = useRef(true);
  const [reminderAlert, setReminderAlert] = useState(false);

  const replayMode = gameState?.public?.replayMode;
  const isReplayActive = !!replayMode?.isActive;
  const replaySnapshot = replayMode?.snapshot;

  useEffect(() => {
    if (loading) return; // Wait for Firebase data to load initially
    
    if (isInitialLoad.current) {
      isInitialLoad.current = false;
      previousRoleRef.current = myPlayerRaw?.roleId;
      return;
    }

    if (myPlayerRaw?.roleId && myPlayerRaw.roleId !== previousRoleRef.current && !isHostRaw) {
       setRoleAlert(`你已收到遊戲角色！\n\n請至「說書人」私訊頻道查看詳細資訊。`);
    }
    previousRoleRef.current = myPlayerRaw?.roleId;
  }, [myPlayerRaw?.roleId, isHostRaw, loading]);

  // 說書人「提醒玩家」：每次 reminderAt 變動（即使數值不同也一定是新的一次點擊）就跳出提示，
  // 用獨立的 initial-load ref，避免跟上面角色提示的 isInitialLoad 搶用同一個旗標
  useEffect(() => {
    if (loading) return;

    if (isReminderInitialLoad.current) {
      isReminderInitialLoad.current = false;
      previousReminderRef.current = myPlayerRaw?.reminderAt;
      return;
    }

    if (myPlayerRaw?.reminderAt && myPlayerRaw.reminderAt !== previousReminderRef.current) {
      setReminderAlert(true);
    }
    previousReminderRef.current = myPlayerRaw?.reminderAt;
  }, [myPlayerRaw?.reminderAt, loading]);

  useEffect(() => {
    const hasName = !!localStorage.getItem("botc_player_name");
    if (!hasName && id) {
      navigate(`/?returnUrl=/room/${id}`);
    }
  }, [navigate, id]);

  useEffect(() => {
    if (gameState?.public?.activeSetupId && !activeScriptId) {
      setActiveScriptId(gameState?.public?.activeSetupId);
    }
  }, [gameState?.public?.activeSetupId]);

  const hasJoinedRef = useRef(false);
  const roomAliveRef = useRef(false);
  roomAliveRef.current = !!gameState;

  useEffect(() => {
    if (!user || !id || !gameState || hasJoinedRef.current) return;

    const name = localStorage.getItem("botc_player_name");
    if (!name) return;
    const avatarUrl = localStorage.getItem("botc_player_avatar");

    const existing = gameState.players?.[user.uid];
    // 尚未加入，或 entry 名字缺失 / 與本機名字不符 → 呼叫 joinRoom（會補寫名字，idempotent）
    if (!existing || !existing.name || existing.name !== name) {
      hasJoinedRef.current = true;
      import("../../services/roomService").then(({ joinRoom }) => {
        joinRoom(id, user.uid, name, avatarUrl).catch(console.error);
      });
    } else {
      hasJoinedRef.current = true;
    }
  }, [id, user, gameState]);

  useEffect(() => {
    if (!user || !id) return;

    let cancelled = false;
    let cancelOnDisconnect: (() => void) | null = null;
    let markOffline: (() => void) | null = null;
    import("firebase/database").then(({ onDisconnect, update }) => {
      import("../../services/firebase").then(({ nref }) => {
        if (cancelled) return;
        const playerOnlineRef = nref(`rooms/${id}/players/${user.uid}/isOnline`);
        update(nref(), { [`rooms/${id}/players/${user.uid}/isOnline`]: true });
        const handler = onDisconnect(playerOnlineRef);
        handler.set(false);
        cancelOnDisconnect = () => { handler.cancel().catch(() => {}); };
        markOffline = () => { update(nref(), { [`rooms/${id}/players/${user.uid}/isOnline`]: false }).catch(() => {}); };
      });
    });
    // 離開房間頁時取消斷線處理：否則房間被刪除後連線一斷，會在已刪除的房間路徑下重建 players/{uid}/isOnline 殘骸
    // 改為離開頁面時自行標記離線，但房間已被刪除就不寫（同樣避免重建殘骸）
    return () => {
      cancelled = true;
      cancelOnDisconnect?.();
      if (roomAliveRef.current) markOffline?.();
    };
  }, [id, user]);

  // 晝夜切換時播放音效：進入黑夜敲鐘、進入白天雞鳴（跳過初次進房載入與復盤模式）
  const rawTimePhase: 'day' | 'night' = gameState?.public?.timePhase || (gameState?.public?.isNight ? 'night' : 'day');
  const hasPublicState = !!gameState?.public;
  useEffect(() => {
    if (loading || !hasPublicState) return;
    if (prevTimePhaseRef.current === null) {
      prevTimePhaseRef.current = rawTimePhase;
      return;
    }
    if (!isReplayActive && rawTimePhase !== prevTimePhaseRef.current) {
      if (rawTimePhase === 'night') {
        playNightBell();
      } else {
        playDawnRooster();
      }
    }
    prevTimePhaseRef.current = rawTimePhase;
  }, [rawTimePhase, loading, isReplayActive, hasPublicState]);

  if (loading) {
    return <div className="flex h-screen items-center justify-center text-white/50 bg-black">讀取房間中...</div>;
  }

  if (error || !gameState) {
    return (
      <div className="flex flex-col h-screen items-center justify-center bg-black">
        <AlertDialog
          isOpen={true}
          message={error || "房間不存在"}
          confirmText="返回大廳"
          onConfirm={() => navigate("/")}
          onClose={() => navigate("/")}
        />
      </div>
    );
  }

  const isHost = gameState?.public?.hostId === user?.uid;
  const players = gameState?.players || {};
  const hostPlayer = players[gameState?.public?.hostId];

  // Derived state
  const currentScript = gameState?.public?.scriptId === 'custom'
    ? (gameState?.public?.customScript as Script | undefined)
    : (gameState?.public?.scriptId ? Object.values(AllScripts).find(s => s.id === gameState?.public?.scriptId) : undefined);
  const seatCount = gameState?.public?.seatCount || 10;
  const seats = Array.from({ length: seatCount }, (_, i) => i + 1);
  // 正規化 RTDB 讀回來的資料：陣列中間的 index 被寫 null 刪除後，RTDB 可能回傳「洞洞物件」而不是真陣列，
  // 沒有值時仍用穩定參考（DEFAULT_*）避免每次 render 產生新陣列觸發無限迴圈
  const bluffs = gameState?.private?.bluffs ? toRtdbArray<string>(gameState.private.bluffs, 3, null) : DEFAULT_BLUFFS;
  const fabled = gameState?.public?.fabled ? toRtdbArray<string>(gameState.public.fabled, 3, null) : DEFAULT_FABLED;
  const customFabledRule: string = gameState?.public?.customFabledRule || '';
  
  const myPlayer = user ? players[user.uid] : null;
  const myRoleInfo = myPlayer?.roleId ? currentScript?.roles.find(r => r.id === myPlayer.roleId) : null;
  const isEvil = myRoleInfo?.type === 'demon' || myRoleInfo?.type === 'minion';
  const canSeeBluffs = isHost
    || (myRoleInfo?.type === 'demon' && gameState?.public?.settings?.demonKnowsBluffs !== false)
    || (myRoleInfo?.type === 'minion' && gameState?.public?.settings?.minionKnowsBluffs !== false);

  const getPlayerInSeat = (seatIndex: number) => {
    const entry = Object.entries(players).find(([_, p]: [string, any]) => p.seat === seatIndex);
    if (!entry) return undefined;
    return { uid: entry[0], ...(entry[1] || {}) };
  };

  const handleTakeSeat = async (seatIndex: number) => {
    if (!user) return;
    // 保險：確保 player entry 帶名字（避免只寫 seat 造成座位空白）
    const name = localStorage.getItem("botc_player_name");
    if (name && (!players[user.uid] || !players[user.uid].name)) {
      const avatarUrl = localStorage.getItem("botc_player_avatar");
      const { joinRoom } = await import("../../services/roomService");
      await joinRoom(id!, user.uid, name, avatarUrl).catch(console.error);
    }
    await setPlayerSeat(id!, user.uid, seatIndex);
  };

  const handleLeaveSeat = async () => {
    if (!user) return;
    await setPlayerSeat(id!, user.uid, null);
  };

  const handleLeave = async () => {
    if (user) await leaveRoom(id!, user.uid);
    navigate('/');
  };

  const dayNumber = gameState?.public?.dayNumber ?? 0;
  const timePhase: 'day' | 'night' = gameState?.public?.timePhase || (gameState?.public?.isNight ? 'night' : 'day');
  const currentDayNumber = isReplayActive ? (replayMode?.dayNumber ?? 0) : dayNumber;
  const currentTimePhase = isReplayActive ? (replayMode?.timePhase || 'day') : timePhase;
  const currentIsNight = currentTimePhase === 'night';

  const replayGrimoireState = replaySnapshot?.seatRoles ? Object.fromEntries(
    Object.entries(replaySnapshot.seatRoles).map(([s, roleId]) => [s, { roleId }])
  ) : undefined;

  return (
    <div className="flex flex-col h-screen p-0 bg-black overflow-hidden relative">
      {/* Background Image - Day (Always present as fallback) */}
      <div 
        className="absolute inset-0 z-0 bg-cover bg-center bg-no-repeat opacity-60 mix-blend-luminosity pointer-events-none"
        style={{ backgroundImage: "url('/BackgroundDay.jpg')" }}
      />
      {/* Background Image - Night (Fades in over the day image if the file exists) */}
      <div 
        className={`absolute inset-0 z-0 bg-cover bg-center bg-no-repeat pointer-events-none transition-opacity duration-[3000ms] ease-in-out ${
          currentIsNight ? 'opacity-80' : 'opacity-0'
        }`}
        style={{ backgroundImage: "url('/BackgroundNight.jpg')" }}
      />
      
      {/* 淺灰藍濾鏡 (僅作用於背景圖，黑夜時顯示) */}
      <div 
        className={`absolute inset-0 z-0 pointer-events-none transition-opacity duration-[3000ms] ease-in-out ${
          currentIsNight ? 'opacity-100' : 'opacity-0'
        }`}
        style={{
          backgroundColor: testFilterColor,
          opacity: currentIsNight ? (testFilterOpacity / 100) : 0,
          mixBlendMode: testBlendMode as any
        }}
      />

      {/* 測試用模糊層 */}
      <div 
        className="absolute inset-0 z-0 bg-transparent pointer-events-none transition-all duration-300"
        style={{ backdropFilter: `blur(${testBlur}px)` }}
      />

      {/* 全場同步復盤提示 (所有人可見) */}
      {isReplayActive && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 z-40 flex flex-col items-center gap-2 animate-in fade-in slide-in-from-top-2 pointer-events-auto">
          <div className="bg-black/85 border border-red-500/60 text-white px-4 py-1.5 rounded-full shadow-2xl backdrop-blur-md flex items-center gap-2.5">
            <div className="flex items-center gap-2">
              <span className="relative flex h-3 w-3">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-red-600"></span>
              </span>
              <span className="font-bold text-white text-sm tracking-wider">
                復盤中 ({(replayMode?.currentStepIndex ?? 0) + 1}/{replayMode?.totalSteps ?? 0})
              </span>
            </div>
            {isHost && (
              <button
                onClick={() => stopRoomReplay(id!)}
                className="ml-1 px-2.5 py-0.5 bg-red-900/80 hover:bg-red-800 border border-red-500/50 text-red-200 hover:text-white font-bold rounded-full text-xs transition-colors shadow"
              >
                結束復盤
              </button>
            )}
          </div>
          {isHost && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => stepRoomReplay(id!, -1, replayMode?.currentStepIndex ?? 0)}
                disabled={(replayMode?.currentStepIndex ?? 0) <= 0}
                className="px-4 py-1.5 bg-black/80 hover:bg-black border border-white/20 text-white/90 hover:text-white font-bold rounded-full text-xs tracking-wider transition-colors shadow disabled:opacity-30 disabled:cursor-not-allowed"
              >
                上一步
              </button>
              <button
                onClick={() => stepRoomReplay(id!, 1, replayMode?.currentStepIndex ?? 0)}
                disabled={(replayMode?.currentStepIndex ?? 0) >= (replayMode?.totalSteps ?? 1) - 1}
                className="px-4 py-1.5 bg-black/80 hover:bg-black border border-white/20 text-white/90 hover:text-white font-bold rounded-full text-xs tracking-wider transition-colors shadow disabled:opacity-30 disabled:cursor-not-allowed"
              >
                下一步
              </button>
            </div>
          )}
        </div>
      )}

      {/* 復盤事件文字（置中對齊座位區，與 CenterStage/Grimoire 的圓桌容器同一個定位框） */}
      {isReplayActive && (replayMode?.eventTitle || replayMode?.eventDescription) && (() => {
        // 投票結果：座位號碼（如「07.」「02 號」）用藍色，與玩家名字做區隔
        const colorizeSeats = replayMode?.eventType === 'VOTE_RESULT';
        const renderText = (text: string) =>
          colorizeSeats
            ? text.split(/(\d{1,2}\s*[.．]|\d{1,2}\s*號)/g).map((part, i) =>
                /^\d{1,2}\s*([.．]|號)$/.test(part)
                  ? <span key={i} className="text-sky-400 font-bold">{part}</span>
                  : part,
              )
            : text;
        return (
        <div className="absolute z-40 left-0 right-0 top-[82px] bottom-[150px] lg:right-[17rem] 2xl:right-[19rem] lg:top-2 lg:bottom-1 flex items-center justify-center pointer-events-none px-4">
          <div className="w-max max-w-[75vw] bg-black/85 border-2 border-amber-500/50 rounded-2xl shadow-2xl backdrop-blur-md px-[15px] py-4 text-center animate-in fade-in zoom-in-95">
            <div className="text-xl font-bold text-amber-400 leading-snug whitespace-pre-line">
              {renderText(replayMode?.eventTitle || '')}
            </div>
            {replayMode?.eventDescription && replayMode.eventDescription !== replayMode.eventTitle && (
              <div className="mt-1.5 text-lg text-white/85 whitespace-pre-line">
                {renderText(replayMode.eventDescription)}
              </div>
            )}
          </div>
        </div>
        );
      })()}

      {/* Top Left Nav（窄屏擠到選單鈕右邊） */}
      <div className="absolute top-2.5 left-[68px] lg:top-4 lg:left-[36px] z-50 flex items-stretch gap-2 pointer-events-auto">
        <div className="flex space-x-1 bg-black/60 p-1 rounded-lg border border-white/20 backdrop-blur-md">
          <button 
            onClick={() => setActiveTab('stage')} 
            className={`px-2 py-1 lg:px-4 lg:py-1.5 rounded-md font-bold tracking-wider lg:tracking-widest transition-colors text-sm lg:text-lg ${activeTab === 'stage' ? 'bg-white/20 text-white shadow-md' : 'text-white/80 bg-white/5 hover:text-white hover:bg-white/20'}`}
          >
            舞台中央
          </button>
          {isHost && currentScript && (
            <button 
              onClick={() => setActiveTab('truth')} 
              className={`px-2 py-1 lg:px-4 lg:py-1.5 rounded-md font-bold tracking-wider lg:tracking-widest transition-colors text-sm lg:text-lg ${activeTab === 'truth' ? 'bg-red-900/80 text-red-100 shadow-md' : 'text-red-300/80 bg-red-900/20 hover:text-red-100 hover:bg-red-900/40'}`}
            >
              劇本排版
            </button>
          )}
        </div>
        <button
          onClick={() => {
            const next = !soundMuted;
            setSoundMuted(next);
            setSoundMutedState(next);
          }}
          className="self-stretch px-3 lg:px-3.5 bg-black/60 hover:bg-black/80 border border-white/20 rounded-lg text-amber-200/85 hover:text-amber-100 text-sm backdrop-blur-md transition-colors shadow-md flex items-center justify-center"
          title={soundMuted ? '已靜音（點擊開啟晝夜音效）' : '晝夜音效已開啟（點擊靜音）'}
        >
          {soundMuted ? <BellSoundOffIcon className="w-6 h-6" /> : <BellSoundOnIcon className="w-6 h-6" />}
        </button>
        {SHOW_DISCORD_CHANNEL_BUTTON && (
          <button
            onClick={() => setDiscordModalOpen((prev) => !prev)}
            className={`self-stretch px-3 lg:px-3.5 border rounded-lg text-sm backdrop-blur-md transition-colors shadow-md flex items-center justify-center ${
              isDiscordModalOpen
                ? "bg-indigo-600/80 hover:bg-indigo-600 border-indigo-400/70 text-white"
                : "bg-black/60 hover:bg-black/80 border-white/20 text-indigo-300 hover:text-indigo-200"
            }`}
            title="開啟／關閉 Discord 語音頻道視窗"
          >
            <Headphones className="w-6 h-6" />
          </button>
        )}
        {hostStorytellerTown && (
          <button
            onClick={() => {
              setOpenedTownId(hostStorytellerTown.townId);
              setIsTownModalOpen(true);
            }}
            className="self-stretch px-3 lg:px-4 bg-black/60 hover:bg-amber-950/75 border border-amber-400/45 rounded-lg text-amber-200 hover:text-amber-100 text-sm lg:text-base font-bold backdrop-blur-md transition-colors shadow-md flex items-center gap-1.5"
            title={`前往「${hostStorytellerTown.townName}」`}
          >
            {hostTown?.icon ? (
              hostTown.icon.startsWith("data:") || hostTown.icon.startsWith("http") ? (
                <img
                  src={hostTown.icon}
                  alt={hostStorytellerTown.townName}
                  className="w-5 h-5 lg:w-6 lg:h-6 rounded object-cover shrink-0"
                />
              ) : (
                <span className="text-base lg:text-lg leading-none shrink-0">{hostTown.icon}</span>
              )
            ) : (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5 lg:w-6 lg:h-6 shrink-0">
                <path d="M3 21h18" />
                <path d="M5 21V9l4-3 4 3v12" />
                <path d="M13 21V11l3-2 3 2v10" />
              </svg>
            )}
            <span className="hidden sm:inline">{hostStorytellerTown.townName}</span>
          </button>
        )}
      </div>

      {/* Top Center Phase Timer */}
      <PhaseTimer
        roomId={id!}
        timer={gameState?.public?.timer || null}
        isHost={isHost}
        isReplayActive={isReplayActive}
      />

      {/* 獨立選單按鈕：窄屏在左上角、桌機在右欄左側 */}
      <div className="absolute left-2.5 top-2.5 lg:left-auto lg:right-[313px] lg:top-4 z-40 pointer-events-auto flex flex-col items-start lg:items-end">
        <button 
          onClick={() => {
            if (!isTopMenuOpen) {
              setTopMenuTab('info');
            }
            setIsTopMenuOpen(!isTopMenuOpen);
          }}
          className="w-[52px] h-[52px] bg-black/70 border-2 border-white/30 rounded-full flex items-center justify-center text-white shadow-lg backdrop-blur-md hover:bg-white/20 transition-all hover:border-white/50 hover:scale-105"
        >
          <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
        </button>
        
        {/* 下拉選單：窄屏往右展開、桌機往左展開（避免跑出畫面） */}
        <div className={`absolute top-full left-0 right-auto lg:left-auto lg:right-0 pt-2 transition-all duration-200 transform origin-top-left lg:origin-top-right ${isTopMenuOpen ? 'opacity-100 visible scale-100' : 'opacity-0 invisible scale-95 pointer-events-none'}`}>
          <div className="bg-black/95 border border-white/20 rounded-lg shadow-2xl backdrop-blur-md flex flex-col w-40 overflow-hidden relative z-50">
            {/* 分頁標籤 */}
            <div className="flex border-b border-white/20">
              <button 
                onClick={() => setTopMenuTab('info')}
                className={`flex-1 py-2 flex justify-center items-center transition-colors ${topMenuTab === 'info' ? 'bg-white/10 text-white' : 'text-white/40 hover:text-white/80 hover:bg-white/5'}`}
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              </button>
              <button 
                onClick={() => setTopMenuTab('settings')}
                className={`flex-1 py-2 flex justify-center items-center transition-colors ${topMenuTab === 'settings' ? 'bg-white/10 text-white' : 'text-white/40 hover:text-white/80 hover:bg-white/5'}`}
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
              </button>
            </div>
            
            {/* 分頁內容 */}
            <div className="flex flex-col">
              {topMenuTab === 'info' ? (
                <>
                  <button onClick={() => { setRoleInfoOpen(true); setIsTopMenuOpen(false); }} className="px-4 py-2.5 text-white/80 hover:bg-blue-500/30 hover:text-blue-200 text-center font-bold tracking-widest text-sm border-b border-white/10 transition-colors">角色資訊</button>
                  <button onClick={() => { setNightOrderOpen(true); setIsTopMenuOpen(false); }} className="px-4 py-2.5 text-white/80 hover:bg-blue-500/30 hover:text-blue-200 text-center font-bold tracking-widest text-sm border-b border-white/10 transition-colors">角色順序表</button>
                  <button onClick={() => { setVoteHistoryOpen(true); setIsTopMenuOpen(false); }} className="px-4 py-2.5 text-white/80 hover:bg-blue-500/30 hover:text-blue-200 text-center font-bold tracking-widest text-sm transition-colors border-b border-white/10">投票紀錄</button>
                  <button onClick={() => { setTravelerFabledOpen(true); setIsTopMenuOpen(false); }} className="px-4 py-2.5 text-white/80 hover:bg-purple-500/30 hover:text-purple-200 text-center font-bold tracking-widest text-sm border-b border-white/10 transition-colors">額外角色</button>
                  <button onClick={() => { setIsScriptOverviewOpen(true); setIsTopMenuOpen(false); }} className="px-4 py-2.5 text-white/80 hover:bg-emerald-500/30 hover:text-emerald-200 text-center font-bold tracking-widest text-sm border-b border-white/10 transition-colors">劇本一覽</button>
                  {activeTab !== "truth" && (
                    <button onClick={() => { setClearDataAlertOpen(true); setIsTopMenuOpen(false); }} className="px-4 py-2.5 text-red-400 hover:bg-red-500/30 hover:text-red-200 text-center font-bold tracking-widest text-sm transition-colors">清空資料</button>
                  )}
                </>
              ) : (
                <>
                  <a href="/script-tool" target="_blank" rel="noopener noreferrer" className="block px-4 py-2.5 text-sky-100 hover:bg-purple-950/60 hover:text-purple-100 text-center font-bold tracking-widest text-sm border-b border-white/10 transition-colors">劇本工具</a>
                  <a href="https://wiki.bloodontheclocktower.com/Main_Page" target="_blank" rel="noopener noreferrer" className="block px-4 py-2.5 text-sky-100 hover:bg-blue-950/60 hover:text-blue-200 text-center font-bold tracking-widest text-sm border-b border-white/10 transition-colors">官方WIKI</a>
                  <a href="https://clocktower.gstonegames.com/script_tool/" target="_blank" rel="noopener noreferrer" className="block px-4 py-2.5 text-sky-100 hover:bg-blue-950/60 hover:text-blue-200 text-center font-bold tracking-widest text-sm border-b border-white/10 transition-colors">官方劇本工具</a>
                  <a href="https://wiki.biligame.com/jbzlbwgwjcygf/%E5%89%A7%E6%9C%AC%E6%A3%80%E7%B4%A2" target="_blank" rel="noopener noreferrer" className="block px-4 py-2.5 text-sky-100 hover:bg-blue-950/60 hover:text-blue-200 text-center font-bold tracking-widest text-sm border-b border-white/10 transition-colors">社群劇本</a>
                  <a href="https://anispace.zhangyushao.dev/" target="_blank" rel="noopener noreferrer" className="block px-4 py-2.5 text-amber-400 hover:bg-amber-950/60 hover:text-amber-200 text-center font-bold tracking-widest text-sm transition-colors">AniSpace</a>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
      
      {/* 點擊外部關閉選單的背景層 */}
      {isTopMenuOpen && (
        <div className="fixed inset-0 z-30 pointer-events-auto" onClick={() => setIsTopMenuOpen(false)}></div>
      )}

      {/* Main Board Area (100% full screen) */}
      <div className="absolute inset-0 z-10 overflow-hidden">
        {activeTab === 'stage' ? (
          <CenterStage 
            roomId={id!}
            
            seats={seats}
            getPlayerInSeat={getPlayerInSeat}
            handleTakeSeat={handleTakeSeat}
            handleLeaveSeat={handleLeaveSeat}
            userUid={user?.uid}
            script={currentScript}
            bluffs={bluffs}
            canSeeBluffs={canSeeBluffs}
            distribution={gameState?.public?.distribution || [7,2,2,1]}
            onLeaveRoom={handleLeave}
            onOpenScriptModal={() => setIsScriptOverviewOpen(true)}
            fabled={fabled as string[]}
            customFabledRule={customFabledRule}
            hostPlayer={hostPlayer}
            privateNotes={isReplayActive ? (replaySnapshot?.seatRoles || {}) : (isHost && user ? gameState?.private?.notes?.[user.uid] : undefined)}
            isReplayActive={isReplayActive}
            seatTokens={isReplayActive ? (replaySnapshot?.seatTokens || {}) : (user ? gameState?.private?.seatTokens?.[user.uid] : undefined)}
            isHost={isHost}
            seatStatus={isReplayActive ? (replaySnapshot?.seatStatus || {}) : (gameState?.public?.seatStatus || {})}
            votingState={gameState?.public?.votingState}
            dayNumber={currentDayNumber}
            timePhase={currentTimePhase}
            highlightedSeats={replayMode?.highlightedSeats || []}
            replayActorSeat={replayMode?.actorSeat ?? null}
            replayTargetSeats={replayMode?.targetSeats || []}
            replayEventType={replayMode?.eventType}
          />
        ) : (
          isHost ? (
            currentScript ? (
              <Grimoire 
                roomId={id!}
                seatCount={seatCount}
                script={currentScript}
                
                grimoireState={isReplayActive ? replayGrimoireState : gameState.private?.grimoire}
                isReplayActive={isReplayActive}
                bluffs={bluffs}
                distribution={gameState?.public?.distribution || DEFAULT_DISTRIBUTION}
                seats={seats}
                getPlayerInSeat={getPlayerInSeat}
                fabled={fabled as string[]}
                customFabledRule={customFabledRule}
                onLeaveRoom={handleLeave}
                onOpenScriptModal={() => setIsScriptOverviewOpen(true)}
                hostPlayer={hostPlayer}
                seatStatus={isReplayActive ? (replaySnapshot?.seatStatus || {}) : (gameState?.public?.seatStatus || {})}
                userUid={user?.uid}
                seatTokens={isReplayActive ? (replaySnapshot?.seatTokens || {}) : (user ? gameState?.private?.grimoireTokens?.[user.uid] : undefined)}
                highlightedSeats={replayMode?.highlightedSeats || []}
                replayActorSeat={replayMode?.actorSeat ?? null}
                replayTargetSeats={replayMode?.targetSeats || []}
                replayEventType={replayMode?.eventType}
              />
            ) : (
              <div className="flex-1 flex items-center justify-center text-white/50 h-full"><p>真相仍在迷霧之中...</p></div>
            )
          ) : (
            <div className="flex-1 flex items-center justify-center text-white/50 h-full"><p>僅說書人可見</p></div>
          )
        )}
      </div>

      {/* Drawer：桌機從左側滑入；窄屏從下方滑入（樣式一致） */}
      <div className={`fixed z-50 bg-slate-800 border-slate-600 shadow-[0_-10px_30px_rgba(0,0,0,0.9)] sm:shadow-[10px_0_30px_rgba(0,0,0,0.9)] transform transition-transform duration-300 ease-in-out flex flex-col
        inset-x-0 bottom-0 h-[72vh] border-t-2 rounded-t-2xl
        sm:inset-x-auto sm:inset-y-0 sm:left-0 sm:h-auto sm:w-96 sm:border-t-0 sm:border-r-2 sm:rounded-none
        ${isDrawerOpen ? 'translate-y-0 sm:translate-x-0' : 'translate-y-[calc(100%-21px)] sm:translate-y-0 sm:-translate-x-[calc(100%-20px)]'}`}>

        {/* Toggle Bookmark Button attached to drawer（窄屏黏在 sheet 左上角） */}
        <div className="absolute z-50 pointer-events-auto left-4 bottom-full sm:left-full sm:bottom-auto sm:top-1/2 sm:-translate-y-1/2">
          <button
            onClick={() => setIsDrawerOpen(!isDrawerOpen)}
            className="px-4 py-1.5 sm:px-[10px] sm:py-4 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-t-xl sm:rounded-t-none sm:rounded-r-xl border-2 border-b-0 sm:border-b-2 sm:border-l-0 border-slate-600 shadow-[0_-10px_20px_rgba(0,0,0,0.8)] sm:shadow-[10px_0_20px_rgba(0,0,0,0.8)] transition-all flex flex-row sm:flex-col items-center justify-center cursor-pointer gap-2 sm:gap-0"
          >
              <div className="relative">
                <span className="sm:mb-2 text-lg">☰</span>
                {totalUnreadCount > 0 && (
                  <div className="absolute -top-[32px] -right-[28px] text-amber-400 animate-pulse drop-shadow-[0_0_8px_rgba(251,191,36,0.9)] z-10">
                    <svg className="w-7 h-7 drop-shadow-[0_0_8px_rgba(251,191,36,0.9)]" fill="currentColor" viewBox="0 0 20 20"><path d="M18 5v8a2 2 0 01-2 2h-5l-5 4v-4H4a2 2 0 01-2-2V5a2 2 0 012-2h12a2 2 0 012 2zM7 8H5v2h2V8zm2 0h2v2H9V8zm6 0h-2v2h2V8z" /></svg>
                  </div>
                )}
              </div>
              <div className="flex flex-row sm:flex-col items-center gap-0.5 sm:gap-1 text-base sm:text-lg tracking-widest font-serif sm:mt-2">
              {(isHost && activeTab === "truth" ? "說書人面版" : "遊戲訊息").split('').map((char, i) => (
                <span key={i} className="leading-none">{char}</span>
              ))}
            </div>
          </button>
        </div>

        <div className="flex justify-between items-center p-4 border-b border-white/10 bg-black/40">
          {isHost && activeTab === 'truth' ? (
            <>
              <h2 className="text-lg font-bold text-white tracking-widest">
                說書人面版
              </h2>
              {activeScriptId && !isViewingList && (
                <button
                  onClick={() => setIsViewingList(true)}
                  disabled={!!gameState?.public?.rolesDistributed}
                  className="bg-slate-800 hover:bg-slate-700 border border-slate-500 text-white px-3 py-1.5 rounded-lg shadow-md transition-colors text-sm font-bold flex items-center disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <svg className="w-4 h-4 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
                  劇本列表
                </button>
              )}
            </>
          ) : (
            <button
              type="button"
              onClick={() => setIsUserInfoOpen(true)}
              title="點擊查看玩家資訊與戰績"
              className="group flex w-full items-center gap-2.5 rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-left transition-all duration-200 hover:border-amber-300/60 hover:bg-amber-950/40 shadow-sm cursor-pointer"
            >
              <span className="h-9 w-9 shrink-0 rounded-full border-2 border-amber-300/60 bg-zinc-800 overflow-hidden flex items-center justify-center shadow">
                {(isGoogleUser ? user?.photoURL : null) || myPlayerRaw?.avatarUrl || localStorage.getItem('botc_player_avatar') ? (
                  <img
                    src={(isGoogleUser ? user?.photoURL : null) || myPlayerRaw?.avatarUrl || localStorage.getItem('botc_player_avatar') || ''}
                    alt="玩家頭像"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <svg viewBox="0 0 24 24" fill="currentColor" className="h-5 w-5 text-amber-200">
                    <circle cx="12" cy="8" r="4" />
                    <path d="M4 20c0-4.4 3.6-8 8-8s8 3.6 8 8v1H4v-1z" />
                  </svg>
                )}
              </span>
              <span className="min-w-0 flex-1 truncate text-base font-bold tracking-wider">
                <span className="text-amber-400 group-hover:text-amber-300 transition-colors">
                  {myPlayer?.name || localStorage.getItem('botc_player_name') || user?.displayName || '未知玩家'}
                </span>
                <span className="text-white/90 group-hover:text-white transition-colors"> - 玩家面板</span>
              </span>
            </button>
          )}
        </div>
        <div className="flex-1 overflow-y-auto custom-scrollbar p-0 min-h-0">
          {/* 說書人面板與訊息面板都常駐掛載，切換舞台中央／鐘樓真相只切換顯示，避免 Chat 重新掛載使已讀訊息重新變未讀 */}
          {isHost && (
            <div className={`h-full ${activeTab === 'truth' ? '' : 'hidden'}`}>
            <GrimoireSettings
              roomId={id!}
              seatCount={seatCount}
              scriptId={gameState?.public?.scriptId}
              
              script={currentScript}
              bluffs={bluffs}
              distribution={gameState?.public?.distribution || DEFAULT_DISTRIBUTION}
              grimoireState={gameState.private?.grimoire}
              fabled={fabled as string[]}
              hostId={gameState?.public?.hostId || null}
              hostGrimoireTokens={gameState?.private?.grimoireTokens?.[gameState?.public?.hostId] || null}
              customScript={gameState?.public?.customScript}
              activeScriptId={activeScriptId}
              activeSetupId={gameState?.public?.activeSetupId || null}
              setActiveScriptId={setActiveScriptId}
              isViewingList={isViewingList}
              setIsViewingList={setIsViewingList}
              settings={gameState?.public?.settings}
              rolesDistributed={!!gameState?.public?.rolesDistributed}
              players={Object.entries(players).map(([uid_str, p]: [string, any]) => ({ uid: uid_str, ...(p || {}) }))}
            />
            </div>
          )}
          <div className={`flex flex-col h-full ${activeTab === 'truth' && isHost ? 'hidden' : ''}`}>
              {isHost && (
                <div className="flex border-b border-white/10 shrink-0 bg-black/40">
                  <button 
                    onClick={() => setHostDrawerTab('chat')}
                    className={`flex-1 py-3 text-sm font-bold tracking-widest transition-colors ${hostDrawerTab === 'chat' ? 'bg-white/10 text-white border-b-2 border-cyan-500' : 'text-white/40 hover:bg-white/5 hover:text-white/80'}`}
                  >
                    遊戲訊息
                  </button>
                  <button 
                    onClick={() => setHostDrawerTab('controls')}
                    className={`flex-1 py-3 text-sm font-bold tracking-widest transition-colors ${hostDrawerTab === 'controls' ? 'bg-white/10 text-white border-b-2 border-amber-500' : 'text-white/40 hover:bg-white/5 hover:text-white/80'}`}
                  >
                    遊戲進程
                  </button>
                </div>
              )}

              {/* 聊天與遊戲進程兩個面板都常駐掛載，切換頁籤只改變顯示，避免 Chat 重新掛載導致已讀訊息重新變未讀 */}
              <div className={`flex flex-col flex-1 min-h-0 ${(!isHost || hostDrawerTab === 'chat') ? '' : 'hidden'}`}>
                  <div className="mb-4 p-4 bg-white/5 border-b border-white/10 shrink-0">
                    {!isHost && !myRoleInfo && (
                      <h3 className="text-base font-bold text-white/50 mb-3 border-b border-white/10 pb-2">你的角色</h3>
                    )}
                    {isHost ? (
                      <div className="flex flex-col">
                        <div className="flex justify-between items-end mb-3 pb-2 border-b border-white/10">
                          <span className="text-xl font-bold text-yellow-500">說書人</span>
                          <span className="text-base text-white/40">陣營：???</span>
                        </div>
                        <div className="flex items-center space-x-4">
                          <div className="w-16 h-16 rounded-full border-2 border-yellow-500/80 shadow-[0_0_10px_rgba(234,179,8,0.3)] flex items-center justify-center bg-[radial-gradient(circle_at_center,_#f4e5c5_0%,_#dcb37b_100%)] overflow-hidden shrink-0">
                            <img src={`/icons/storyteller.png`} alt="說書人" className="w-full h-full object-contain scale-[1.15]" onError={(e) => { e.currentTarget.style.display = 'none'; e.currentTarget.nextElementSibling?.classList.remove('hidden'); }} />
                            <span className="hidden text-[#503214]/40 text-2xl font-bold">?</span>
                          </div>
                          <div className="flex-1 p-2 bg-black/40 rounded border border-white/10 text-sm text-yellow-100/80 leading-relaxed">
                            你是說書人，掌控全域。
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col">
                        {myRoleInfo && (
                          <div className="flex justify-between items-end mb-3 pb-2 border-b border-white/10">
                            <span className={`text-xl font-bold flex items-center gap-1.5 ${isEvil ? 'text-red-400' : 'text-blue-300'}`}>
                              {myRoleInfo.name}
                              {myRoleInfo.isOverridden && <img src="/assets/ui/SpecialDramaRule.png" className="w-[30px] h-[30px] object-contain shrink-0" alt="本劇本限定調整" title="本劇本限定調整" />}
                            </span>
                            <span className={`text-base font-medium ${isEvil ? 'text-red-400/80' : 'text-blue-300/80'}`}>
                              陣營：{isEvil ? '邪惡' : '善良'}
                            </span>
                          </div>
                        )}
                        <div className="flex items-center space-x-4">
                          <div className={`w-16 h-16 rounded-full border-2 flex items-center justify-center bg-[radial-gradient(circle_at_center,_#f4e5c5_0%,_#dcb37b_100%)] shadow-lg overflow-hidden shrink-0 ${myRoleInfo ? (isEvil ? 'border-red-500/80 shadow-[0_0_10px_rgba(239,68,68,0.3)]' : 'border-blue-500/80 shadow-[0_0_10px_rgba(59,130,246,0.3)]') : 'border-white/20'}`}>
                            {myRoleInfo ? (
                               <img src={myRoleInfo.icon || `/icons/${myRoleInfo.id}.png`} alt={myRoleInfo.name} className="w-full h-full object-contain scale-[1.15]" onError={(e) => { e.currentTarget.style.display = 'none'; e.currentTarget.nextElementSibling?.classList.remove('hidden'); }} />
                            ) : null}
                            <span className={`${myRoleInfo ? 'hidden' : ''} text-[#503214]/40 text-2xl font-bold`}>?</span>
                          </div>
                          <div className="flex flex-col flex-1 justify-center">
                            {!myRoleInfo && (
                              <>
                                <span className="text-xl font-bold text-white/50">尚未分配</span>
                                <span className="text-base text-white/30 mt-1 capitalize">等待說書人</span>
                              </>
                            )}
                            {myRoleInfo && (
                              <div className="mt-1 p-2 bg-black/40 rounded border border-white/10 text-sm text-yellow-100/80 leading-relaxed">
                                {myRoleInfo.ability}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="flex-1 min-h-0 border-t border-white/10 overflow-hidden shadow-inner">
                    <Chat roomId={id!} userUid={user?.uid!} userName={myPlayerRaw?.name || localStorage.getItem("botc_player_name") || 'Unknown'} isHost={isHost} players={Object.entries(players).map(([uid_str, p]: [string, any]) => ({ uid: uid_str, ...p }))} hostPlayer={{ uid: gameState?.public?.hostId, ...hostPlayer }} isEvil={isEvil} settings={gameState?.public?.settings} seatCount={gameState?.public?.seatCount} script={currentScript} grimoireState={gameState.private?.grimoire} grimoireTokens={gameState.private?.grimoireTokens?.[gameState?.public?.hostId]} bluffs={bluffs} dayNumber={dayNumber} timePhase={timePhase} voteHistory={Array.isArray(gameState?.public?.voteHistory) ? gameState.public.voteHistory.filter(Boolean) : Object.values(gameState?.public?.voteHistory || {}).filter(Boolean)} onUnreadCountChange={setTotalUnreadCount} isVisible={isDrawerOpen && !(activeTab === 'truth' && isHost) && (!isHost || hostDrawerTab === 'chat')} />
                  </div>
              </div>
              {isHost && (
                <div className={`flex-1 min-h-0 ${hostDrawerTab === 'controls' ? '' : 'hidden'}`}>
                  <GameTimelineLogger
                    roomId={id!}
                    dayNumber={dayNumber}
                    timePhase={timePhase}
                    seats={seats}
                    players={Object.entries(players).map(([uid_str, p]: [string, any]) => ({ uid: uid_str, ...p }))}
                    grimoireState={gameState.private?.grimoire}
                    grimoireTokens={gameState.private?.grimoireTokens?.[gameState?.public?.hostId]}
                    voteHistory={Array.isArray(gameState?.public?.voteHistory) ? gameState.public.voteHistory.filter(Boolean) : Object.values(gameState?.public?.voteHistory || {}).filter(Boolean)}
                    script={currentScript}
                    bluffs={bluffs}
                    isReplayActive={isReplayActive}
                    replayMode={replayMode}
                    townId={gameState?.public?.townId}
                    townName={gameState?.public?.townName}
                    storytellerUid={user && !user.isAnonymous ? user.uid : undefined}
                    storytellerName={myPlayerRaw?.name || hostPlayer?.name || '說書人'}
                  />
                </div>
              )}
          </div>
        </div>
      </div>



      <ScriptInfoModal isOpen={isScriptModalOpen} onClose={() => setScriptModalOpen(false)} script={currentScript} />

      {isTownModalOpen && (openedTownId || hostStorytellerTown?.townId) && (
        <TownDetailModal
          townId={(openedTownId || hostStorytellerTown?.townId)!}
          onClose={() => {
            setIsTownModalOpen(false);
            setOpenedTownId(null);
          }}
          backLabel="← 返回房間"
        />
      )}

      <UserInfoModal
        isOpen={isUserInfoOpen}
        onClose={() => setIsUserInfoOpen(false)}
        user={user}
        isGoogleUser={isGoogleUser}
        playerName={myPlayer?.name || localStorage.getItem('botc_player_name') || user?.displayName || ''}
        playerAvatar={myPlayerRaw?.avatarUrl || localStorage.getItem('botc_player_avatar') || null}
        townMembership={myTownMembership}
        onOpenTown={(targetTownId) => {
          setOpenedTownId(targetTownId);
          setIsTownModalOpen(true);
        }}
      />
      
      {isRoleInfoOpen && currentScript && (
        <RoleInfoModal 
          isOpen={isRoleInfoOpen}
          onClose={() => { setRoleInfoOpen(false); setOverviewScriptId(null); }}
          script={overviewScriptId ? AllScripts[overviewScriptId] : currentScript}
        />
      )}
      
      {isNightOrderOpen && currentScript && (
        <NightOrderModal 
          isOpen={isNightOrderOpen}
          onClose={() => setNightOrderOpen(false)}
          script={currentScript}
        />
      )}

      <VoteHistoryModal
        roomId={id!}
        isOpen={isVoteHistoryOpen}
        onClose={() => setVoteHistoryOpen(false)}
        getPlayerInSeat={getPlayerInSeat}
        userUid={user?.uid}
        isHost={isHost}
      />

      <DiscordChannelModal
        roomId={id!}
        isHost={isHost}
        mySeat={typeof myPlayerRaw?.seat === "number" ? myPlayerRaw.seat : null}
        seatCount={seatCount}
        isOpen={isDiscordModalOpen}
        onClose={() => setDiscordModalOpen(false)}
      />

      <AlertDialog 
        isOpen={isClearDataAlertOpen} 
        onClose={() => setClearDataAlertOpen(false)} 
        onConfirm={() => window.dispatchEvent(new CustomEvent('clear-local-notes'))} 
        message="確定要清空所有自行標記的角色與筆記嗎？" 
      />

      <AlertDialog
        isOpen={!!roleAlert}
        onClose={() => setRoleAlert(null)}
        onConfirm={() => setRoleAlert(null)}
        message={roleAlert || ""}
      />

      <AlertDialog
        isOpen={reminderAlert}
        onClose={() => setReminderAlert(false)}
        onConfirm={() => setReminderAlert(false)}
        message="說書人找你，請查看私訊"
      />

      {isTravelerFabledOpen && currentScript && (
        <TravelerFabledModal 
          isOpen={isTravelerFabledOpen} 
          onClose={() => setTravelerFabledOpen(false)} 
          script={currentScript} 
        />
      )}

      <ScriptSelectionModal 
        isOpen={isScriptOverviewOpen} 
        onClose={() => setIsScriptOverviewOpen(false)} 
        currentScriptId={gameState?.public?.currentScript || 'trouble_brewing'} 
        readOnly={true} 
        onViewRoleInfo={(id) => {
          setOverviewScriptId(id);
          setRoleInfoOpen(true);
        }}
      />

      {id && user?.uid && (
        <RoomMiniGameOverlay roomId={id} userUid={user.uid} isHost={isHost} />
      )}

      {id && user?.uid && gameState?.public?.blindDraw && (
        <BlindDrawOverlay
          roomId={id}
          userUid={user.uid}
          isHost={isHost}
          blindDraw={gameState.public.blindDraw}
          players={players}
          script={currentScript}
          grimoireState={gameState.private?.grimoire}
          bluffs={bluffs}
          settings={gameState.public?.settings}
          hostId={gameState.public?.hostId || null}
          hostGrimoireTokens={gameState.private?.grimoireTokens?.[gameState.public?.hostId] || null}
        />
      )}
    </div>
  );
};
