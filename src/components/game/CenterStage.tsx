import { useState, useEffect, useRef, Fragment } from "react";
import { useSeatLayout } from "../../hooks/useSeatLayout";
import { useServerTimeOffset } from "../../hooks/useServerTimeOffset";
import type { Script } from "../../data/types";
import { RoleIcon } from "../common/RoleIcon";
import { RoleSelectionModal } from "./RoleSelectionModal";
import { loadSeatRoleNotes, saveSeatRoleNotes, clearSeatRoleNotes } from "../../lib/localData";
import { updateSeatStatus, updateVotingState, removePlayerFromRoom, remindPlayer } from "../../services/roomService";
import { AlertDialog } from "../common/AlertDialog";
import { VotingOverlay } from "./VotingOverlay";
import { RoleTooltip } from "../common/RoleTooltip";
import { SeatTokenModal } from './SeatTokenModal';
import { resolveFabledRole } from "../../lib/fabled";
import type { SeatToken } from './SeatTokenModal';
import { AllRoles } from '../../data/roles';
import { scriptLogoSrc } from '../../lib/scriptAssets';
import { ScriptSpecialRulesModal } from './ScriptSpecialRulesModal';
import { SpecialRulesBadge, SpecialRulesCard } from './ScriptSpecialRulesTriggers';
import { InfoSidebar, CampStatsCard, BluffsCard, FabledCard, RoomInfoCard, RoleSlot, InfoSpacer } from './info-panel/InfoPanels';
import type { InfoTab, HoveredRole } from './info-panel/InfoPanels';

interface CenterStageProps {
  seats: number[];
  getPlayerInSeat: (seatIndex: number) => any;
  handleTakeSeat: (seatIndex: number) => void;
  handleLeaveSeat: () => void;
  userUid: string | undefined;
  script: Script | undefined;
  bluffs: (string | null)[];
  canSeeBluffs: boolean;
  distribution: number[];
  roomId: string;
  onLeaveRoom: () => void;
  onOpenScriptModal: () => void;
  fabled?: string[];
  customFabledRule?: string;
  hostPlayer?: any;
  privateNotes?: Record<number, string>;
  isHost?: boolean;
  isReplayActive?: boolean;
  seatStatus?: Record<number, import('../../data/types').SeatStatus>;
  votingState?: import('../../data/types').VotingState;
  dayNumber?: number;
  timePhase?: 'day' | 'night';
  seatTokens?: Record<number, SeatToken[]>;
  highlightedSeats?: number[];
  replayActorSeat?: number | null;
  replayTargetSeats?: number[];
  replayEventType?: string;
}

export const CenterStage = ({ 
  seats, 
  getPlayerInSeat, 
  handleTakeSeat, 
  handleLeaveSeat, 
  userUid, 
  script,
  bluffs = [null, null, null],
  canSeeBluffs,
  distribution,
  onLeaveRoom,
  onOpenScriptModal,
  roomId,
  fabled = [],
  customFabledRule = '',
  hostPlayer,
  privateNotes,
  isHost = false,
  isReplayActive = false,
  seatStatus = {},
  votingState,
  dayNumber = 0,
  timePhase = 'day',
  seatTokens = {},
  highlightedSeats = [],
  replayActorSeat = null,
  replayTargetSeats = [],
  replayEventType
}: CenterStageProps) => {
  // 局勢紀錄：座位只閃爍外框、不顯示「目標」文字標籤
  const isSituationReplay = replayEventType === 'SITUATION_LOG';

  const [modalOpen, setModalOpen] = useState(false);
  const [targetSeat, setTargetSeat] = useState<number | null>(null);
  const [seatRoleNotes, setSeatRoleNotes] = useState<Record<number, string>>({});

  const [removeTarget, setRemoveTarget] = useState<{ seat: number; uid: string; name: string } | null>(null);

  const [tokenModalOpen, setTokenModalOpen] = useState(false);
  const [tokenTargetSeat, setTokenTargetSeat] = useState<number | null>(null);
  // 窄屏：惡魔偽裝 / 傳奇 / 房間 合併為分頁視窗
  const [infoTab, setInfoTab] = useState<InfoTab>('bluffs');
  // hover 座位或其筆記時，將該座位的筆記層級提高、壓過其他座位的筆記
  const [hoverSeat, setHoverSeat] = useState<number | null>(null);
  const [isSpecialRulesOpen, setSpecialRulesOpen] = useState(false);

  const handleSaveSeatToken = async (token: SeatToken) => {
    if (tokenTargetSeat === null || !userUid || !roomId) return;
    try {
      const currentTokens = (seatTokens || {})[tokenTargetSeat] || [];
      if (currentTokens.length >= 3) return;
      const newTokens = [...currentTokens, token];
      const { update } = await import("firebase/database");
      const { nref } = await import("../../services/firebase");
      await update(nref(), { [`rooms/${roomId}/private/seatTokens/${userUid}/${tokenTargetSeat}`]: newTokens });
    } catch (e) { console.error(e); }
  };

  const handleRemoveSeatToken = async (seatIdx: number, tokenId: string) => {
    // 復盤時顯示的是說書人快照，唯讀；否則會把快照標記寫進自己的筆記
    if (!userUid || !roomId || isReplayActive) return;
    try {
      const currentTokens = (seatTokens || {})[seatIdx] || [];
      const newTokens = currentTokens.filter(t => t.id !== tokenId);
      const { update } = await import("firebase/database");
      const { nref } = await import("../../services/firebase");
      await update(nref(), { [`rooms/${roomId}/private/seatTokens/${userUid}/${seatIdx}`]: newTokens });
    } catch (e) { console.error(e); }
  };

  const toggleDead = (seatIndex: number) => {
    const isCurrentlyDead = seatStatus[seatIndex]?.isDead || false;
    updateSeatStatus(roomId, seatIndex, {
      isDead: !isCurrentlyDead,
      hasGhostVote: !isCurrentlyDead, // Automatically give ghost vote when they die, remove when resurrected
      // 標記死亡時一併清掉該座位的「待處決」標記（若有）
      ...(!isCurrentlyDead ? { pendingExecution: false } : {}),
    });
    setActiveDropdownSeat(null);
  };

  const togglePendingExecution = (seatIndex: number) => {
    const isCurrentlyPending = seatStatus[seatIndex]?.pendingExecution || false;
    updateSeatStatus(roomId, seatIndex, { pendingExecution: !isCurrentlyPending });
    setActiveDropdownSeat(null);
  };

  const initiateNominationAction = (seatIndex: number) => {
    updateVotingState(roomId, {
      phase: 'selecting_nominee',
      nominatorSeat: seatIndex,
      nomineeSeat: null,
      startTime: null,
      votes: {}
    });
    setActiveDropdownSeat(null);
  };

  const selectNomineeAction = (seatIndex: number) => {
    if (votingState?.phase === 'selecting_nominee') {
      updateVotingState(roomId, {
        phase: 'idle', // Host will see "Start Voting" next
        nomineeSeat: seatIndex
      });
      // 提名的廣場公告與復盤強調都在投票結束（addVoteRecord）處理，以便帶入票數
    }
  };

  useEffect(() => {
    const handleClear = () => {
      setSeatRoleNotes({});
      if (userUid && roomId) {
        clearSeatRoleNotes(roomId, userUid);
      }
    };
    window.addEventListener('clear-local-notes', handleClear);
    return () => window.removeEventListener('clear-local-notes', handleClear);
  }, [userUid]);

  useEffect(() => {
    if (!userUid || !roomId) return;
    const saved = loadSeatRoleNotes(roomId, userUid);
    setSeatRoleNotes(saved);
  }, [roomId, userUid]);

  useEffect(() => {
    // privateNotes 只在「說書人的舞台筆記」或「復盤快照角色」時才會傳入；
    // 一般玩家的座位筆記純本地（localStorage），不進 Firebase。
    if (privateNotes === undefined) {
      // 復盤結束等情況：回到本地筆記
      if (roomId && userUid) setSeatRoleNotes(loadSeatRoleNotes(roomId, userUid));
      return;
    }
    setSeatRoleNotes(prev => {
      const next = privateNotes || {};
      return JSON.stringify(prev) === JSON.stringify(next) ? prev : next;
    });
    // 只有說書人自己的舞台筆記需要回寫本地備份；復盤快照不污染玩家本地筆記
    if (roomId && userUid && isHost && !isReplayActive) {
      saveSeatRoleNotes(roomId, userUid, privateNotes || {});
    }
  }, [privateNotes, roomId, userUid, isHost, isReplayActive]);




  const handleModalSelect = async (roleId: string | null) => {
    if (targetSeat === null) return;
    const newNotes = { ...seatRoleNotes };
    if (roleId) {
      newNotes[targetSeat] = roleId;
    } else {
      delete newNotes[targetSeat];
    }
    setSeatRoleNotes(newNotes);
    if (userUid) {
      saveSeatRoleNotes(roomId, userUid, newNotes);
      // 只有說書人的舞台筆記寫入 Firebase（供旋轉角色 / 完整配置匯出入使用）；
      // 一般玩家的座位筆記只留在本地端。
      if (isHost) {
        const { update } = await import("firebase/database");
        const { nref } = await import("../../services/firebase");
        await update(nref(), { [`rooms/${roomId}/private/notes/${userUid}/${targetSeat}`]: roleId || null });
      }
    }
    setModalOpen(false);
  };

    const [activeDropdownSeat, setActiveDropdownSeat] = useState<number | null>(null);
  const [hoveredRoleTooltip, setHoveredRoleTooltip] = useState<HoveredRole | null>(null);

  useEffect(() => {
    const handleGlobalClick = () => setActiveDropdownSeat(null);
    window.addEventListener('click', handleGlobalClick);
    return () => window.removeEventListener('click', handleGlobalClick);
  }, []);

  useEffect(() => {
    if (!userUid) return;
      }, [userUid]);

  const totalSeats = seats.length;

  // 處決投票指針掃過時的座位光暈：指到誰、誰藍光；指針掃過鎖定後、改黑光
  const serverTimeOffset = useServerTimeOffset();
  const serverOffsetRef = useRef(serverTimeOffset);
  serverOffsetRef.current = serverTimeOffset;
  const [voteTick, setVoteTick] = useState(() => Date.now() + serverTimeOffset);
  useEffect(() => {
    if (votingState?.phase !== 'voting' || !votingState?.startTime) return;
    setVoteTick(Date.now() + serverOffsetRef.current);
    let raf = 0;
    const tick = () => { setVoteTick(Date.now() + serverOffsetRef.current); raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [votingState?.phase, votingState?.startTime]);

  const getSeatVoteGlow = (seatIndex: number): 'active' | 'locked' | 'nominee' | null => {
    if (!votingState || typeof votingState.nomineeSeat !== 'number') return null;
    const { phase, nomineeSeat, startTime, timePerPlayerMs } = votingState;
    const safeTimePerPlayerMs = typeof timePerPlayerMs === 'number' && timePerPlayerMs > 0 ? timePerPlayerMs : 1250;
    const safeTotalSeats = Math.max(1, totalSeats);
    const isNominee = seatIndex === nomineeSeat;
    if (phase === 'finished') return 'locked';
    if (phase !== 'voting' || !startTime) {
      // 提名成立、投票尚未開始：被提名人先保持紅色光暈提示
      return isNominee ? 'nominee' : null;
    }
    // 跟 VotingOverlay 的 isLocked 算法一致：從被提名人開始往後數，被提名人自己最後一個投
    let seatsPassed = seatIndex - nomineeSeat;
    if (seatsPassed <= 0) seatsPassed += safeTotalSeats;
    if (isNominee) seatsPassed = safeTotalSeats;
    const elapsed = voteTick - startTime;
    const transitionMs = Math.max(safeTimePerPlayerMs * 0.5, safeTimePerPlayerMs - 500);
    const lockTime = (seatsPassed - 1) * safeTimePerPlayerMs + transitionMs;
    if (elapsed >= lockTime) return 'locked';
    const currentStep = Math.max(0, Math.floor(elapsed / safeTimePerPlayerMs) + 1);
    if (seatsPassed === currentStep) return 'active';
    // 被提名人輪到他投票前，持續保持紅色光暈；輪到他時上面已經回傳 'active'（藍色）
    return isNominee ? 'nominee' : null;
  };

  const { boardWrapRef, boardPx, seatPx, seatCfg, tokenBaseSeatPx, badgePx, getSeatStyle } = useSeatLayout(totalSeats);

  // 玩家頭像徽章：直接跟座位大小掛勾，比例取自「12 人局」量出來覺得剛好的頭像/座位比（約 0.55）；
  // 人少、座位變大時頭像跟著等比放大（解決少人局太小的問題），人多、座位變小時也跟著等比縮小
  const avatarPx = Math.max(20, seatPx * 0.55);
  const avatarOffsetPx = avatarPx * (11 / 39); // 貼在座位外角、露出來的量跟頭像大小同比例

  return (
    <div className="flex-1 flex flex-col relative overflow-hidden h-full">
      
      <SpecialRulesBadge script={script} onOpen={() => setSpecialRulesOpen(true)} />

      <InfoSidebar
        activeTab={infoTab}
        onTabChange={setInfoTab}
        stats={
          <CampStatsCard
            distribution={distribution}
            totalPlayers={seats.length}
            alivePlayers={seats.length - seats.filter(s => seatStatus[s]?.isDead).length}
            deathVotes={seats.filter(s => seatStatus[s]?.isDead && seatStatus[s]?.hasGhostVote).length}
          />
        }
      >
        <BluffsCard activeTab={infoTab}>
          {[0, 1, 2].map(i => {
            const roleId = bluffs[i];
            const role = roleId ? script?.roles.find(r => r.id === roleId) : null;
            return canSeeBluffs ? (
              <RoleSlot key={i} variant="bluff" role={role} onHoverRole={setHoveredRoleTooltip} />
            ) : (
              <RoleSlot
                key={i}
                variant="bluff"
                role={null}
                onHoverRole={setHoveredRoleTooltip}
                emptyContent={<span className="text-white text-4xl font-black leading-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)] group-hover:scale-110 transition-transform">?</span>}
              />
            );
          })}
        </BluffsCard>

        <FabledCard
          slots={fabled.map(fId => resolveFabledRole(fId, customFabledRule))}
          onHoverRole={setHoveredRoleTooltip}
          activeTab={infoTab}
          hideOnDesktopWhenEmpty
        />

        <InfoSpacer />

        <RoomInfoCard roomId={roomId} script={script} onOpenScriptModal={onOpenScriptModal} onLeaveRoom={onLeaveRoom} activeTab={infoTab} />
      </InfoSidebar>

      {/* 座位區：外框量測可用區，內接正方形當圓桌 */}
      <div ref={boardWrapRef} className="absolute left-0 right-0 top-[82px] bottom-[150px] lg:left-0 lg:right-[17rem] 2xl:right-[19rem] lg:top-2 lg:bottom-1 flex items-center justify-center pointer-events-none">
        <div
          className="relative flex items-center justify-center pointer-events-none"
          style={{ width: `${boardPx}px`, height: `${boardPx}px` }}
        >
          {/* 中央劇本圖示 */}
          {script?.id && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-0 opacity-80">
              <img 
                src={scriptLogoSrc(script)} 
                alt="Script Logo" 
                className="w-1/3 h-1/3 object-contain drop-shadow-2xl mix-blend-screen"
                onError={(e) => { e.currentTarget.style.display = 'none'; }} 
              />
            </div>
          )}
          
          {/* Seats and Voting Overlay Wrapper */}
          <div className="absolute inset-0 z-10">
            {votingState && (
              <VotingOverlay 
                roomId={roomId}
                isHost={isHost}
                votingState={votingState}
                seatStatus={seatStatus}
                seats={seats}
                getPlayerInSeat={getPlayerInSeat}
                userUid={userUid}
                totalSeats={totalSeats}
                dayNumber={dayNumber}
                timePhase={timePhase}
              />
            )}

            {seats.map((seatIndex) => {
            const style = getSeatStyle(seatIndex);
                        
            const angleDeg = ((seatIndex - 1) / totalSeats) * 360 - 90;
            const angleRad = (angleDeg * Math.PI) / 180;
              const { radius } = seatCfg;
              const x = 50 + radius * Math.cos(angleRad);
              const y = 50 + radius * Math.sin(angleRad);
            
            let tooltipClass = "top-[110%] mt-2 ";
            if (y > 75) tooltipClass = "bottom-[110%] mb-2 ";
            
            if (x < 25) tooltipClass += "left-0";
            else if (x > 75) tooltipClass += "right-0";
            else tooltipClass += "left-1/2 -translate-x-1/2";

            const isDead = seatStatus[seatIndex]?.isDead || false;
            const hasGhostVote = seatStatus[seatIndex]?.hasGhostVote || false;
            const pendingExecution = seatStatus[seatIndex]?.pendingExecution || false;
            const voteGlow = getSeatVoteGlow(seatIndex);
            const isHighlighted = highlightedSeats?.includes(seatIndex);
            const isReplayActor = replayActorSeat === seatIndex;
            const isReplayTarget = replayTargetSeats?.includes(seatIndex);
            // 復盤中有座位被強調時，其餘座位淡化為 60% 透明度
            const dimForReplay = (highlightedSeats?.length ?? 0) > 0 && !isHighlighted;
            // 被強調座位的標籤文字：依事件類型而定
            let highlightLabel: string | null = null;
            if (isHighlighted && !isSituationReplay && (isReplayActor || isReplayTarget)) {
              if (replayEventType === 'DEATH_TOGGLE') highlightLabel = '死亡';
              else if (replayEventType === 'VOTE_RESULT') highlightLabel = isReplayActor ? '被提名者' : '提名者';
              else highlightLabel = isReplayActor ? '行動者' : '目標';
            }
            
            // In CenterStage, we show guesses from seatRoleNotes
            const playerInSeat = getPlayerInSeat(seatIndex);
            const guessedRoleId = seatRoleNotes[seatIndex] || ((isHost || playerInSeat?.uid === userUid) && playerInSeat?.roleId ? playerInSeat.roleId : null) || null;
            const guessedRole = guessedRoleId ? Object.values(AllRoles).find(r => r.id === guessedRoleId) : null;
            const isEvil = guessedRole?.type === "demon" || guessedRole?.type === "minion";

            return (
              <div
                key={seatIndex}
                className={`absolute group transition-opacity duration-300 ${isHighlighted ? 'z-[60]' : 'z-10'} ${dimForReplay ? 'opacity-60' : ''}`}
                style={style}
                onMouseEnter={() => setHoverSeat(seatIndex)}
                onMouseLeave={() => setHoverSeat(null)}
              >
                {/* Seat Highlighting Badge（局勢紀錄不顯示文字，只留外框閃爍） */}
                {highlightLabel && (
                  <div className={`absolute -top-7 left-1/2 -translate-x-1/2 text-white text-[15px] font-bold px-2.5 py-0.5 rounded-full shadow-lg border border-white/40 whitespace-nowrap animate-bounce z-40 ${isReplayActor ? 'bg-red-600' : 'bg-sky-600'}`}>
                    {highlightLabel}
                  </div>
                )}

                {/* 復盤強調外框：呼吸效果只套在這個外框，不影響座位角色本身 */}
                {isHighlighted && (
                  <div className={`absolute inset-0 rounded-full ring-4 ring-offset-4 ring-offset-black animate-breathe pointer-events-none z-30 ${isReplayActor ? 'ring-red-500 shadow-[0_0_25px_rgba(239,68,68,0.9)]' : 'ring-sky-400 shadow-[0_0_25px_rgba(56,189,248,0.9)]'}`} />
                )}

                {/* 處決投票指針掃過的座位光暈：指到誰誰藍光、掃過鎖定後改黑光；被提名人在輪到他之前保持紅光。
                    外圍用多層漸層柔化、往外延伸得更遠一點，做出光芒往外散開的感覺，中心到座位邊緣仍保持透明不蓋住座位內部 */}
                {voteGlow && (() => {
                  const rgb = voteGlow === 'active' ? '96,165,250' : voteGlow === 'nominee' ? '239,68,68' : '0,0,0';
                  const ringClass = voteGlow === 'active' ? 'ring-blue-400' : voteGlow === 'nominee' ? 'ring-red-500' : 'ring-neutral-900';
                  return (
                    <>
                      <div
                        className="absolute rounded-full pointer-events-none z-[29] blur-md transition-colors duration-300"
                        style={{
                          inset: '-25%',
                          // 中心到約 62%（座位邊緣）保持透明；62%~100% 分好幾段漸層淡出，外圍透明度降低、收斂範圍但保留一點漸層感
                          background: `radial-gradient(circle, transparent 0%, transparent 62%, rgba(${rgb},0.5) 75%, rgba(${rgb},0.15) 90%, rgba(${rgb},0) 100%)`
                        }}
                      />
                      <div
                        className={`absolute inset-0 rounded-full ring-4 pointer-events-none z-30 transition-colors duration-300 ${ringClass}`}
                        style={{ boxShadow: `0 0 25px rgba(${rgb},1)` }}
                      />
                    </>
                  );
                })()}

                {/* 玩家頭像：貼在座位「外側」的上角（左半圓貼左上、右半圓貼右上），層級比座位本身高；
                    避免疊到座位「內側」（靠圓心那一側）可能放置的筆記標記；大小固定（跟座位人數無關），統一棕色外框 */}
                {playerInSeat && (
                  <div
                    className="absolute rounded-full overflow-hidden pointer-events-none z-40"
                    style={{
                      width: avatarPx,
                      height: avatarPx,
                      top: -avatarOffsetPx,
                      // 外框用 inset box-shadow 畫在圖片內側（往內縮 1px），蓋住縮圖邊緣可能殘留的一絲透明留白
                      boxShadow: 'inset 0 0 0 1.5px #8b5a2b, 0 0 8px rgba(120,53,15,0.6)',
                      ...(x > 50 ? { right: -avatarOffsetPx } : { left: -avatarOffsetPx }),
                    }}
                  >
                    {playerInSeat.avatarUrl ? (
                      <img src={playerInSeat.avatarUrl} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-stone-800">
                        <svg viewBox="0 0 24 24" fill="currentColor" className="w-[70%] h-[70%] text-white/30">
                          <circle cx="12" cy="8" r="4" />
                          <path d="M4 20c0-4.4 3.6-8 8-8s8 3.6 8 8v1H4v-1z" />
                        </svg>
                      </div>
                    )}
                  </div>
                )}

                <div
                  onMouseEnter={(e) => { if (guessedRole) { const rect = e.currentTarget.getBoundingClientRect(); setHoveredRoleTooltip({ role: guessedRole, x: rect.left + rect.width / 2, y: rect.bottom }); } }} onMouseLeave={() => setHoveredRoleTooltip(null)}
                  className={`relative w-full h-full rounded-full border-4 flex items-center justify-center shadow-lg transition-transform overflow-hidden cursor-pointer pointer-events-auto ${
                    guessedRole
                      ? (isEvil ? 'border-red-900/80 bg-black/90' : 'border-blue-900/80 bg-black/90')
                      : 'border-amber-600/80 bg-black/80 hover:border-amber-400 shadow-[0_0_12px_rgba(217,119,6,0.3)]'
                  }`}
                  onClick={() => {
                    if (isHost && votingState?.phase === 'selecting_nominee') {
                      selectNomineeAction(seatIndex);
                      return;
                    }
                    if (isReplayActive) return; // 復盤快照唯讀
                    setTargetSeat(seatIndex);
                    setModalOpen(true);
                  }}
                >
                  {guessedRole ? (
                    <div className="w-full h-full relative flex flex-col items-center justify-start bg-[radial-gradient(circle_at_center,_#f4e5c5_0%,_#dcb37b_100%)]">
                        <div className="w-full h-[70%] relative mt-2">
                          <RoleIcon icon={guessedRole.icon} className="w-full h-full object-contain" />
                        </div>
                        <div className="absolute inset-0 pointer-events-none">
                          <svg viewBox="0 0 100 100" className="w-full h-full overflow-visible drop-shadow-md">
                            <path id={`curve-${seatIndex}`} d="M 15 78 A 43 43 0 0 0 85 78" fill="transparent" />
                            <text fill="rgba(80,50,20,0.9)" fontSize="16" fontWeight="bold" textAnchor="middle" letterSpacing="3">
                              <textPath href={`#curve-${seatIndex}`} startOffset="50%">
                                {guessedRole.name}
                              </textPath>
                            </text>
                          </svg>
                        </div>
                    </div>
                  ) : (
                    <div className="w-full h-full relative flex flex-col items-center justify-center bg-[radial-gradient(circle_at_center,_#f4e5c5_0%,_#dcb37b_100%)]">
                      <span className="text-[#503214]/30 font-bold leading-none" style={{ fontSize: `${seatPx * 0.38}px` }}>{seatIndex}</span>
                    </div>
                  )}
                  
                  {isDead && (
                    <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none">
                      <img src="/assets/ui/DeathMark.png" className="absolute top-[-12%] w-[110%] h-auto object-contain opacity-95 drop-shadow-[0_4px_10px_rgba(0,0,0,0.9)] z-10" alt="Dead" />
                    </div>
                  )}
                </div>

                {isDead && hasGhostVote && (
                  <div className="absolute -bottom-[5%] -right-[5%] w-[31%] h-[31%] flex items-center justify-center z-20 pointer-events-none">
                    <img src="/assets/ui/DeathVote.png" className="w-full h-full object-contain drop-shadow-[0_4px_6px_rgba(0,0,0,0.8)]" alt="Ghost Vote" />
                  </div>
                )}

                {pendingExecution && (
                  <div className="absolute inset-0 flex items-center justify-center z-[900] pointer-events-none opacity-80">
                    <img src="/assets/ui/WaitExecute.png" className="w-[70%] h-[70%] object-contain" alt="Pending Execution" />
                  </div>
                )}

                {votingState?.votes?.[playerInSeat?.uid] === true && (
                  <div className="absolute inset-0 flex items-center justify-center z-[999] pointer-events-none">
                    <img 
                      src="/assets/ui/Execute.png" 
                      className="w-[90%] h-[90%] object-contain" 
                      alt="Voted Execute" 
                      style={{ filter: 'brightness(0) saturate(100%) invert(17%) sepia(45%) saturate(3000%) hue-rotate(345deg) brightness(75%) contrast(95%)' }}
                    />
                  </div>
                )}
              </div>
            );
          })}

            {/* Tokens */}
            {seats.map((seatIndex) => {
              const { radius } = seatCfg;
              const size = seatPx;
              const tokenSize = tokenBaseSeatPx * 0.5;
              const angleDeg = ((seatIndex - 1) / totalSeats) * 360 - 90;
              const angleRad = (angleDeg * Math.PI) / 180;

              const currentTokens = (seatTokens || {})[seatIndex] || [];
              const elements: React.ReactNode[] = [];
              const seatRadiusPx = size / 2;
              const tokenRadiusPx = tokenSize / 2;
              const tokz = hoverSeat === seatIndex ? 'z-40' : 'z-20';
              const tokHover = { onMouseEnter: () => setHoverSeat(seatIndex), onMouseLeave: () => setHoverSeat(null) };

              const getPosition = (i: number) => {
                const distPx = seatRadiusPx + 5 + tokenRadiusPx + (i * (tokenSize + 1));
                const baseX = 50 + radius * Math.cos(angleRad);
                const baseY = 50 + radius * Math.sin(angleRad);
                const offsetX = distPx * Math.cos(angleRad);
                const offsetY = distPx * Math.sin(angleRad);
                return { left: `calc(${baseX}% - ${offsetX}px)`, top: `calc(${baseY}% - ${offsetY}px)` };
              };

              for(let i = 0; i < currentTokens.length; i++) {
                const pos = getPosition(i);
                elements.push(
                  <div
                    key={`token-${seatIndex}-${currentTokens[i].id}`}
                    onClick={(e) => { e.stopPropagation(); handleRemoveSeatToken(seatIndex, currentTokens[i].id); }}
                    {...tokHover}
                    className={`absolute rounded-full bg-slate-800 border-2 border-slate-500 shadow-[0_2px_6px_rgba(0,0,0,0.6)] flex items-center justify-center cursor-pointer hover:bg-red-900/90 hover:border-red-500 hover:text-white transition-all ${tokz} pointer-events-auto group/token overflow-hidden`}
                    style={{ left: pos.left, top: pos.top, width: `${tokenSize}px`, height: `${tokenSize}px`, transform: 'translate(-50%, -50%)' }}
                    title={currentTokens[i].text || currentTokens[i].content || "移除標記"}
                  >
                    {currentTokens[i].type === 'image' && currentTokens[i].image ? (
                      <div className="relative w-full h-full flex flex-col items-center justify-center group-hover/token:opacity-0 transition-opacity">
                        <img src={currentTokens[i].image} alt={currentTokens[i].text} className="w-[85%] h-[85%] object-contain -mt-[16%]" />
                        <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full pointer-events-none drop-shadow-md">
                          <path id={`cs-curve-${seatIndex}-${i}`} d="M 12 55 A 38 38 0 0 0 88 55" fill="transparent" />
                          <text className="fill-amber-200 font-bold tracking-[4px]" style={{ fontSize: '21px', filter: 'drop-shadow(0px 2px 2px rgba(0,0,0,0.8))' }}>
                            <textPath href={`#cs-curve-${seatIndex}-${i}`} startOffset="50%" textAnchor="middle">
                              {currentTokens[i].text}
                            </textPath>
                          </text>
                        </svg>
                      </div>
                    ) : (
                      <div className="w-full h-full flex items-center justify-center group-hover/token:hidden absolute inset-0 px-[2px]">
                        <span className="text-center font-semibold w-[94%] break-all" style={{ fontSize: `${Math.max(7, Math.round(tokenSize * 0.17 * 10) / 10)}px`, color: '#ffffff', textShadow: '0 1px 2px rgba(0,0,0,0.9)', lineHeight: '1.0', letterSpacing: '-0.05em' }}>
                          {currentTokens[i].content}
                        </span>
                      </div>
                    )}
                    <span className="absolute inset-0 hidden group-hover/token:flex items-center justify-center font-bold text-white bg-transparent rounded-full" style={{ fontSize: `${tokenSize * 0.4}px` }}>X</span>
                  </div>
                );
              }
              if (currentTokens.length < 3 && !isReplayActive) {
                const pos = getPosition(currentTokens.length);
                elements.push(
                  <div
                    key={`plus-${seatIndex}`}
                    onClick={(e) => { e.stopPropagation(); setTokenTargetSeat(seatIndex); setTokenModalOpen(true); }}
                    {...tokHover}
                    className={`absolute rounded-full bg-slate-800 border-2 border-slate-500 border-solid flex items-center justify-center text-slate-500 font-bold cursor-pointer hover:bg-indigo-600 hover:border-indigo-400 hover:text-white hover:scale-110 shadow-[0_2px_6px_rgba(0,0,0,0.6)] opacity-50 hover:opacity-100 transition-all ${tokz} pointer-events-auto`}
                    style={{ left: pos.left, top: pos.top, width: `${tokenSize}px`, height: `${tokenSize}px`, transform: 'translate(-50%, -50%)' }}
                    title="新增筆記標記"
                  >
                    <svg className="w-1/2 h-1/2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="3">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                    </svg>
                  </div>
                );
              }
              return <Fragment key={`cs-tokens-${seatIndex}`}>{elements}</Fragment>;
            })}

            {/* Night Order Badges */}
            {(() => {
              const firstWeights = new Set<number>();
              const otherWeights = new Set<number>();
              seats.forEach(i => {
                const p = getPlayerInSeat(i);
                const rId = seatRoleNotes[i] || ((isHost || p?.uid === userUid) && p?.roleId ? p.roleId : null) || null;
                if (rId) {
                  const r = Object.values(AllRoles).find(x => x.id === rId);
                  if (r && r.firstNight && r.firstNight > 0) firstWeights.add(r.firstNight);
                  if (r && r.otherNight && r.otherNight > 0) otherWeights.add(r.otherNight);
                }
              });
              const sortedFirst = Array.from(firstWeights).sort((a, b) => a - b);
              const sortedOther = Array.from(otherWeights).sort((a, b) => a - b);

              return seats.map((seatIndex) => {
                const playerInSeat = getPlayerInSeat(seatIndex);
                const guessedRoleId = seatRoleNotes[seatIndex] || ((isHost || playerInSeat?.uid === userUid) && playerInSeat?.roleId ? playerInSeat.roleId : null) || null;
                const guessedRole = guessedRoleId ? Object.values(AllRoles).find(r => r.id === guessedRoleId) : null;
                if (!guessedRole) return null;

                const firstNum = guessedRole.firstNight && guessedRole.firstNight > 0 ? sortedFirst.indexOf(guessedRole.firstNight) + 1 : null;
                const otherNum = guessedRole.otherNight && guessedRole.otherNight > 0 ? sortedOther.indexOf(guessedRole.otherNight) + 1 : null;

              if (!firstNum && !otherNum) return null;

              const style = getSeatStyle(seatIndex);
              const badgeStyle = { width: `${badgePx}px`, height: `${badgePx}px`, fontSize: `${badgePx * 0.55}px` };

              return (
                <div
                  key={`badge-${seatIndex}`}
                  className="absolute pointer-events-none z-30"
                  style={style}
                >
                  {firstNum && (
                    <div className="absolute left-[-10px] top-1/2 -translate-y-1/2 rounded-full bg-blue-900 border-2 border-blue-400 text-blue-100 flex items-center justify-center font-bold shadow-xl" style={badgeStyle}>
                      {firstNum}
                    </div>
                  )}
                  {otherNum && (
                    <div className="absolute right-[-10px] top-1/2 -translate-y-1/2 rounded-full bg-red-900 border-2 border-red-400 text-red-100 flex items-center justify-center font-bold shadow-xl" style={badgeStyle}>
                      {otherNum}
                    </div>
                  )}
                </div>
              );
            }); })()}

          {/* Render seat text independently so it stays on top of all circles */}
          {seats.map((seatIndex) => {
            const player = getPlayerInSeat(seatIndex);
            const style = getSeatStyle(seatIndex);
            const dimName = (highlightedSeats?.length ?? 0) > 0 && !highlightedSeats?.includes(seatIndex);

            return (
              <div
                key={`text-${seatIndex}`}
                className={`absolute pointer-events-none transition-opacity duration-300 ${activeDropdownSeat === seatIndex ? 'z-[1000]' : 'z-50'} ${dimName ? 'opacity-60' : ''}`}
                style={style}
              >
                <div
                  className="absolute left-1/2 -translate-x-1/2 w-max flex flex-col items-center justify-center pointer-events-auto"
                  style={{ top: `calc(100% + ${Math.max(1, seatPx * 0.04)}px)`, fontSize: `${Math.max(11, Math.min(20, seatPx * 0.15))}px` }}
                >
                  <div
                    className={`cursor-pointer font-bold bg-black/80 px-2 py-0.5 rounded-md max-w-[38vw] lg:max-w-none truncate border shadow-[0_0_10px_rgba(0,0,0,1)] hover:bg-black transition-colors ${
                      player && player.uid === userUid
                        ? 'border-emerald-500 text-emerald-100 shadow-[0_0_15px_rgba(16,185,129,0.5)]'
                        : player
                          ? 'border-sky-500 text-sky-100 shadow-[0_0_15px_rgba(56,189,248,0.5)]'
                          : 'border-white/30 text-white hover:border-white/50'
                    }`}
                    onClick={(e) => { e.stopPropagation(); setActiveDropdownSeat(activeDropdownSeat === seatIndex ? null : seatIndex); }}
                  >
                    <span className="text-amber-400 mr-1 tracking-wider">{seatIndex}.</span>
                    <span className="text-gray-100">{player ? player.name : '空座位'}</span>
                    {player && player.uid === userUid && (
                      <span
                        className="text-emerald-400 font-bold ml-1"
                        style={{ fontSize: `${Math.max(11, Math.min(20, seatPx * 0.15)) - 2 * (96 / 72)}px` }}
                      >
                        (我)
                      </span>
                    )}
                  </div>
                  
                  {activeDropdownSeat === seatIndex && (
                    <div className={`absolute ${parseInt(style.top as string) > 50 ? 'bottom-full mb-1' : 'top-full mt-1'} w-32 bg-slate-900 border border-slate-600 rounded-md shadow-xl overflow-hidden z-[100]`}>
                      {isHost ? (
                        <>
                          <button 
                            onClick={(e) => { e.stopPropagation(); toggleDead(seatIndex); }}
                            className="w-full px-4 py-2 text-white hover:bg-slate-800 text-sm font-bold text-center transition-colors border-b border-white/10"
                          >
                            {seatStatus[seatIndex]?.isDead ? '取消標記死亡' : '標記死亡'}
                          </button>
                          <button 
                            onClick={(e) => { e.stopPropagation(); togglePendingExecution(seatIndex); }}
                            className="w-full px-4 py-2 text-red-400 hover:bg-slate-800 text-sm font-bold text-center transition-colors border-b border-white/10"
                          >
                            {seatStatus[seatIndex]?.pendingExecution ? '取消待處決' : '標記待處決'}
                          </button>
                          {seatStatus[seatIndex]?.isDead && (
                            <button 
                              onClick={(e) => { e.stopPropagation(); updateSeatStatus(roomId, seatIndex, { hasGhostVote: !seatStatus[seatIndex]?.hasGhostVote }); setActiveDropdownSeat(null); }}
                              className="w-full px-4 py-2 text-gray-300 hover:bg-slate-800 text-sm font-bold text-center transition-colors border-b border-white/10"
                            >
                              {seatStatus[seatIndex]?.hasGhostVote ? '移除遺言票' : '給予遺言票'}
                            </button>
                          )}
                          <button
                            onClick={(e) => { e.stopPropagation(); initiateNominationAction(seatIndex); }}
                            className="w-full px-4 py-2 text-blue-400 hover:bg-slate-800 text-sm font-bold text-center transition-colors border-none"
                          >
                            發起提名
                          </button>
                          {player && player.uid !== userUid && (
                            <button
                              onClick={(e) => { e.stopPropagation(); remindPlayer(roomId, player.uid); setActiveDropdownSeat(null); }}
                              className="w-full px-4 py-2 text-amber-400 hover:bg-slate-800 text-sm font-bold text-center transition-colors border-t border-white/10"
                            >
                              提醒玩家
                            </button>
                          )}
                          {player && player.uid !== userUid && (
                            <button
                              onClick={(e) => { e.stopPropagation(); setRemoveTarget({ seat: seatIndex, uid: player.uid, name: player.name }); setActiveDropdownSeat(null); }}
                              className="w-full px-4 py-2 text-red-500 hover:bg-red-900/40 text-sm font-bold text-center transition-colors border-t border-white/10"
                            >
                              移除玩家
                            </button>
                          )}
                          {player && player.uid === userUid ? (
                            <button
                              onClick={(e) => { e.stopPropagation(); handleLeaveSeat(); setActiveDropdownSeat(null); }}
                              className="w-full px-4 py-2 text-amber-300 hover:bg-amber-900/30 hover:text-amber-200 text-sm font-bold text-center transition-colors border-t border-white/10"
                            >
                              說書人起身
                            </button>
                          ) : !player ? (
                            <button
                              onClick={(e) => { e.stopPropagation(); handleTakeSeat(seatIndex); setActiveDropdownSeat(null); }}
                              className="w-full px-4 py-2 text-purple-300 hover:bg-purple-900/40 hover:text-purple-200 text-sm font-bold text-center transition-colors border-t border-white/10"
                            >
                              說書人入座
                            </button>
                          ) : null}
                        </>
                      ) : (
                        player && player.uid === userUid ? (
                          <button 
                            onClick={(e) => { e.stopPropagation(); handleLeaveSeat(); setActiveDropdownSeat(null); }}
                            className="w-full px-4 py-2 text-red-400 hover:bg-red-900/30 hover:text-red-300 text-sm font-bold text-center transition-colors border-none"
                          >
                            起身
                          </button>
                        ) : !player ? (
                          <button 
                            onClick={(e) => { e.stopPropagation(); handleTakeSeat(seatIndex); setActiveDropdownSeat(null); }}
                            className="w-full px-4 py-2 text-blue-400 hover:bg-blue-900/30 hover:text-blue-300 text-sm font-bold text-center transition-colors border-none"
                          >
                            坐下
                          </button>
                        ) : (
                          <button disabled className="w-full px-4 py-2 text-gray-500 bg-gray-800 text-sm font-bold text-center cursor-not-allowed border-none">
                            已入座
                          </button>
                        )
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          </div> {/* End of Moonlight Wrapper */}
        </div>
      </div>

      {/* 左下角說書人資訊 */}
      <div className="absolute left-0.5 bottom-7 lg:left-[36px] lg:bottom-[1px] z-20 w-[220px] pointer-events-none lg:pb-6 hidden lg:flex flex-col justify-end gap-3">
        <SpecialRulesCard script={script} onOpen={() => setSpecialRulesOpen(true)} />
        <div className="bg-stone-800/80 border-2 border-white/40 rounded-xl p-3 shadow-lg pointer-events-auto backdrop-blur-md flex w-full space-x-3 items-center shrink-0">
           <div className="w-12 h-12 rounded-full border-2 border-blue-400/50 shadow-md flex items-center justify-center bg-blue-900/40 shrink-0">
             <span className="text-xl font-serif text-blue-200">GM</span>
           </div>
           <div className="flex flex-col items-start overflow-hidden w-full">
             <span className="text-base text-[#d7b87c] font-bold tracking-widest uppercase">說書人</span>
             <span className="text-base font-bold text-white truncate w-full">{hostPlayer?.name || "未知"}</span>
           </div>
        </div>
      </div>

      <RoleTooltip hoveredRole={hoveredRoleTooltip} />
      <ScriptSpecialRulesModal
        isOpen={isSpecialRulesOpen}
        onClose={() => setSpecialRulesOpen(false)}
        script={script}
      />
      <RoleSelectionModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSelect={handleModalSelect}
        script={script || null}
        noOverlay={true}
      />
      <SeatTokenModal
        isOpen={tokenModalOpen}
        onClose={() => setTokenModalOpen(false)}
        onSave={handleSaveSeatToken}
        script={script}
      />
      <AlertDialog
        isOpen={removeTarget !== null}
        onClose={() => setRemoveTarget(null)}
        onConfirm={() => { if (removeTarget) removePlayerFromRoom(roomId, removeTarget.uid); }}
        message={removeTarget ? `確定要將「${removeTarget.seat}. ${removeTarget.name}」移出房間嗎？此動作無法復原。` : ''}
        confirmText="移除玩家"
      />
    </div>
  );
};
