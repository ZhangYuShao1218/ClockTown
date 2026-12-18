import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Eye, HelpCircle, MoonStar, Sparkles, X } from 'lucide-react';
import type { BlindDrawCardSecret, BlindDrawState, Script } from '../../data/types';
import { AllRoles } from '../../data/roles';
import { scriptLogoSrc } from '../../lib/scriptAssets';
import { RoleIcon } from '../common/RoleIcon';
import {
  cancelBlindDraw,
  finalizeBlindDraw,
  pickBlindDrawCard,
  revealBlindDrawRolesToPlayers,
  selectBlindDrawStarter,
  subscribeBlindDrawSecret,
  subscribeMyBlindDrawRole,
} from '../../services/roomService';

interface BlindDrawOverlayProps {
  roomId: string;
  userUid: string;
  isHost: boolean;
  blindDraw: BlindDrawState;
  players: Record<string, any>;
  script: Script | undefined;
  grimoireState: Record<number, any> | undefined;
  bluffs: (string | null)[];
  settings: any;
  hostId: string | null;
  hostGrimoireTokens: Record<number, any> | null;
}

/**
 * 全房同步的「盲抽角色」儀式介面：
 * - 卡片背面採用哥德式塔羅模板，中央嵌入當前劇本圖片，左上角標示卡片編號。
 * - 僅說書人端透過 private/blindDrawSecret 知道每張卡對應的角色。
 * - 玩家抽選後卡片翻轉至正面：僅說書人與抽卡本人可看見真實角色，其餘玩家顯示 ???。
 * - 全員抽完後，由說書人端自動將抽到的角色與對應排版筆記（grimoireTokens）轉移至各玩家座位並正式分配角色。
 */
export const BlindDrawOverlay = ({
  roomId,
  userUid,
  isHost,
  blindDraw,
  players,
  script,
  grimoireState,
  bluffs,
  settings,
  hostId,
  hostGrimoireTokens,
}: BlindDrawOverlayProps) => {
  const [secretMap, setSecretMap] = useState<Record<number, BlindDrawCardSecret> | null>(null);
  const [myDrawnRoleId, setMyDrawnRoleId] = useState<string | null>(null);
  const [logoLoadError, setLogoLoadError] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const finalizingRef = useRef(false);
  const revealedUidsRef = useRef<Set<string>>(new Set());

  const logoSrc = scriptLogoSrc(script);

  useEffect(() => {
    setLogoLoadError(false);
  }, [logoSrc]);

  // 只有說書人訂閱卡片真實角色對照表；一般玩家永遠不會下載此節點
  useEffect(() => {
    if (!isHost || !roomId) {
      setSecretMap(null);
      return;
    }
    const unsub = subscribeBlindDrawSecret(roomId, setSecretMap);
    return () => unsub();
  }, [isHost, roomId]);

  // 每位玩家只訂閱自己抽到的角色（由說書人寫入 private/blindDrawRevealed/{userUid}）
  useEffect(() => {
    if (!roomId || !userUid) {
      setMyDrawnRoleId(null);
      return;
    }
    const unsub = subscribeMyBlindDrawRole(roomId, userUid, setMyDrawnRoleId);
    return () => unsub();
  }, [roomId, userUid]);

  const seatPlayerMap = useMemo(() => {
    const map: Record<number, { uid: string; name: string }> = {};
    Object.entries(players || {}).forEach(([uid, p]) => {
      if (p?.seat) {
        map[Number(p.seat)] = {
          uid,
          name: p.name || `玩家 ${p.seat}`,
        };
      }
    });
    return map;
  }, [players]);

  const mySeat = useMemo(() => {
    const me = players?.[userUid];
    return me?.seat ? Number(me.seat) : null;
  }, [players, userUid]);

  useEffect(() => {
    finalizingRef.current = false;
    revealedUidsRef.current.clear();
  }, [blindDraw.startedAt]);

  const seatCount = blindDraw.seatCount || 0;
  const picks = useMemo(() => blindDraw.picks || {}, [blindDraw.picks]);
  const cardOwners = useMemo(() => blindDraw.cardOwners || {}, [blindDraw.cardOwners]);
  const pickedCount = Object.keys(picks).length;

  const currentTurnSeat = blindDraw.currentTurnSeat;
  const currentTurnPlayer = currentTurnSeat ? seatPlayerMap[currentTurnSeat] : undefined;

  // 只有輪到目前座位的本人可以點擊尚未被抽走的卡片
  const canPickNow =
    !isBusy &&
    blindDraw.status === 'drawing' &&
    currentTurnSeat !== null &&
    mySeat !== null &&
    mySeat === currentTurnSeat;

  // 說書人端監聽已抽走的卡片，將對應角色寫入該抽卡玩家專屬的 private/blindDrawRevealed/{uid}
  useEffect(() => {
    if (!isHost || !secretMap || !roomId) return;
    const pending: Record<string, string | null> = {};
    Object.entries(cardOwners).forEach(([cardNumStr, ownerSeat]) => {
      const cardNum = Number(cardNumStr);
      const ownerUid = seatPlayerMap[Number(ownerSeat)]?.uid;
      if (!ownerUid || revealedUidsRef.current.has(ownerUid)) return;
      const roleId = secretMap[cardNum]?.roleId ?? null;
      pending[ownerUid] = roleId;
      revealedUidsRef.current.add(ownerUid);
    });
    if (Object.keys(pending).length > 0) {
      void revealBlindDrawRolesToPlayers(roomId, pending);
    }
  }, [isHost, secretMap, cardOwners, seatPlayerMap, roomId]);

  const rawSettings = settings || {};
  const privateMsgMode: 'none' | 'adjacent' | 'all' =
    rawSettings.privateMsgMode ?? (rawSettings.allCanMsg ? 'all' : rawSettings.adjacentCanMsg ? 'adjacent' : 'none');
  const safeSettings = useMemo(
    () => ({
      evilKnowsEachOther: rawSettings.evilKnowsEachOther ?? true,
      evilCanMsg: rawSettings.evilCanMsg ?? false,
      demonKnowsBluffs: rawSettings.demonKnowsBluffs ?? true,
      minionKnowsBluffs: rawSettings.minionKnowsBluffs ?? true,
      privateMsgMode,
    }),
    [rawSettings.evilKnowsEachOther, rawSettings.evilCanMsg, rawSettings.demonKnowsBluffs, rawSettings.minionKnowsBluffs, privateMsgMode],
  );

  const runFinalize = async () => {
    if (!isHost || !secretMap || finalizingRef.current) return;
    finalizingRef.current = true;
    try {
      await finalizeBlindDraw(
        roomId,
        players,
        grimoireState || {},
        blindDraw,
        secretMap,
        bluffs,
        script,
        safeSettings,
        hostId,
        hostGrimoireTokens,
      );
    } catch (err) {
      console.error('盲抽完成分配失敗:', err);
      finalizingRef.current = false;
    }
  };

  // 全員抽完後（保留約 1.5 秒讓最後一位玩家看見翻牌結果），由說書人端自動完成轉移與分配
  useEffect(() => {
    if (!isHost || !secretMap) return;
    const allPicked = seatCount > 0 && pickedCount >= seatCount;
    if ((blindDraw.status === 'finalizing' || allPicked) && !finalizingRef.current) {
      const timer = window.setTimeout(() => {
        void runFinalize();
      }, 1500);
      return () => window.clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isHost, secretMap, blindDraw.status, pickedCount, seatCount]);

  const handleSelectStarter = async (seat: number) => {
    if (!isHost || isBusy || blindDraw.status !== 'selecting_starter') return;
    setIsBusy(true);
    try {
      await selectBlindDrawStarter(roomId, seat);
    } finally {
      setIsBusy(false);
    }
  };

  const handlePickCard = async (cardNumber: number) => {
    if (!canPickNow || currentTurnSeat === null || cardOwners[cardNumber]) return;
    setIsBusy(true);
    try {
      await pickBlindDrawCard(roomId, currentTurnSeat, cardNumber);
    } finally {
      setIsBusy(false);
    }
  };

  const handleCancel = async () => {
    if (!isHost || isBusy) return;
    setIsBusy(true);
    try {
      await cancelBlindDraw(roomId);
    } finally {
      setIsBusy(false);
    }
  };

  const resolveRole = (roleId: string | null | undefined) => {
    if (!roleId) return null;
    return script?.roles.find((r) => r.id === roleId) ?? AllRoles[roleId] ?? null;
  };

  return (
    <div className="fixed inset-0 z-[95] flex flex-col items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-md pointer-events-auto">
      <div className="w-full max-w-5xl max-h-[92vh] flex flex-col rounded-2xl border border-amber-500/30 bg-gradient-to-b from-slate-900/95 via-slate-950/95 to-black/95 shadow-[0_0_50px_rgba(0,0,0,0.85)] overflow-hidden">
        {/* 頂部標題與說書人控制列 */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 border-b border-white/10 bg-black/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-300 shadow-inner">
              <Sparkles className="w-5 h-5" />
            </div>
            <h2 className="text-lg sm:text-xl font-bold tracking-wider text-amber-100">
              盲抽角色
            </h2>
          </div>

          {isHost && (
            <div className="flex items-center gap-2">
              {(blindDraw.status === 'finalizing' || (pickedCount >= seatCount && seatCount > 0)) && (
                <button
                  type="button"
                  onClick={() => void runFinalize()}
                  className="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-500 text-white border border-emerald-400/60 transition-colors"
                >
                  完成並分配角色
                </button>
              )}

              <button
                type="button"
                onClick={handleCancel}
                disabled={isBusy}
                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-red-950/70 hover:bg-red-900/80 text-red-200 border border-red-500/40 transition-colors flex items-center gap-1"
              >
                <X className="w-3.5 h-3.5" />
                <span>取消盲抽</span>
              </button>
            </div>
          )}
        </div>

        {/* 狀態提示橫幅 */}
        <div className="px-4 sm:px-6 py-3 border-b border-white/10 bg-slate-900/60 text-center">
          {blindDraw.status === 'selecting_starter' && (
            <p className="text-sm sm:text-base font-bold text-amber-200 tracking-wide">
              {isHost
                ? '請點擊下方任一座位號碼，指定由該座位開始順時鐘抽選'
                : '等待說書人指定起始抽選的座位號碼...'}
            </p>
          )}

          {blindDraw.status === 'drawing' && currentTurnSeat !== null && (
            <p
              className={`text-base sm:text-lg font-bold tracking-wide text-slate-200 ${
                mySeat === currentTurnSeat ? 'animate-pulse' : ''
              }`}
            >
              第 <span className="text-amber-300 font-black">{currentTurnSeat}</span> 號座位（
              <span className="text-cyan-300 font-black">{currentTurnPlayer?.name || '玩家'}</span>
              ），請抽選卡片
            </p>
          )}

          {(blindDraw.status === 'finalizing' || (pickedCount >= seatCount && seatCount > 0)) && (
            <p className="text-sm sm:text-base font-bold text-emerald-300 tracking-wide">
              全體抽選完成！正在將角色與排版筆記轉移並分配給各位玩家...
            </p>
          )}
        </div>

        {/* 內容捲動區：座位順序列 + 卡片網格 */}
        <div className="flex-1 overflow-y-auto custom-scrollbar p-4 sm:p-6 space-y-6">
          {/* 座位列 */}
          <div>
            <div className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <span>
                {blindDraw.status === 'selecting_starter'
                  ? '座位列表（說書人點擊指定起始號碼）'
                  : '順時鐘抽選順序'}
              </span>
              <div className="flex items-center gap-3">
                {blindDraw.starterSeat && (
                  <span className="text-amber-300/90">
                    起始座位：{blindDraw.starterSeat} 號
                  </span>
                )}
                <span className="text-slate-300">
                  已抽選 {pickedCount} / {seatCount} 位玩家
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
              {Array.from({ length: seatCount }, (_, idx) => idx + 1).map((seat) => {
                const player = seatPlayerMap[seat];
                const pickedCard = picks[seat];
                const isTurn = blindDraw.status === 'drawing' && currentTurnSeat === seat;
                const isStarter = blindDraw.starterSeat === seat;
                const isSelectableStarter = isHost && blindDraw.status === 'selecting_starter';

                return (
                  <button
                    key={seat}
                    type="button"
                    disabled={!isSelectableStarter || isBusy}
                    onClick={() => void handleSelectStarter(seat)}
                    className={`relative flex flex-col items-start px-2.5 py-2 rounded-lg border text-left transition-all duration-200 ${
                      isTurn
                        ? 'bg-amber-500/20 border-amber-400 shadow-[0_0_15px_rgba(245,158,11,0.35)]'
                        : pickedCard
                          ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-100'
                          : isSelectableStarter
                            ? 'bg-slate-800/80 border-slate-600 hover:border-amber-400 hover:bg-amber-500/15 cursor-pointer'
                            : 'bg-slate-900/70 border-white/10 text-slate-300 cursor-default'
                    }`}
                  >
                    <div className="w-full flex items-center justify-between gap-1">
                      <span className="text-xs font-extrabold text-amber-300">{seat} 號</span>
                      {isStarter && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/25 text-amber-200 border border-amber-400/40 font-bold">
                          起
                        </span>
                      )}
                      {pickedCard && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/25 text-emerald-200 border border-emerald-400/40 font-bold flex items-center gap-0.5">
                          <Check className="w-2.5 h-2.5" />#{pickedCard}
                        </span>
                      )}
                    </div>
                    <span className="text-xs truncate w-full mt-0.5 text-slate-200">
                      {player?.name || '空位'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 抽選順序與角色卡片分隔線 */}
          <div className="border-t border-amber-500/25" />

          {/* 盲抽卡片區 */}
          <div>
            <div className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-3 flex items-center justify-between">
              <span>角色卡片</span>
              {isHost && (
                <span className="text-amber-300/90 flex items-center gap-1">
                  <Eye className="w-3.5 h-3.5" />
                  僅說書人與抽卡本人可見真實角色
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
              {Array.from({ length: seatCount }, (_, idx) => idx + 1).map((cardNum) => {
                const ownerSeat = cardOwners[cardNum];
                const ownerPlayer = ownerSeat ? seatPlayerMap[ownerSeat] : undefined;
                const isClaimed = ownerSeat !== undefined && ownerSeat !== null;
                const clickable = !isClaimed && canPickNow;
                const isMyPickedCard = isClaimed && mySeat !== null && Number(ownerSeat) === mySeat;

                const secret = isHost ? secretMap?.[cardNum] : undefined;
                const visibleRoleId = isHost
                  ? secret?.roleId
                  : isMyPickedCard
                    ? myDrawnRoleId
                    : null;
                const canSeeRealRole = isHost || isMyPickedCard;
                const role = canSeeRealRole ? resolveRole(visibleRoleId) : null;
                const isEvilRole = role?.type === 'demon' || role?.type === 'minion';

                return (
                  <button
                    key={cardNum}
                    type="button"
                    disabled={!clickable}
                    onClick={() => void handlePickCard(cardNum)}
                    className={`group relative h-[220px] sm:h-[245px] w-full [perspective:1000px] ${
                      clickable ? 'cursor-pointer' : 'cursor-default'
                    }`}
                  >
                    <div
                      className={`relative w-full h-full transition-transform duration-500 ease-out [transform-style:preserve-3d] ${
                        isClaimed
                          ? '[transform:rotateY(180deg)]'
                          : clickable
                            ? 'group-hover:-translate-y-1.5'
                            : ''
                      }`}
                    >
                      {/* 卡背（未抽選：手繪克蘇魯模板 + 中央劇本文字圖片放大至 85%，無外框底板） */}
                      <div
                        className={`absolute inset-0 [backface-visibility:hidden] flex flex-col items-center justify-between p-2.5 sm:p-3 rounded-xl overflow-hidden shadow-lg transition-shadow duration-200 ${
                          clickable
                            ? 'group-hover:shadow-[0_0_38px_rgba(251,191,36,0.8)]'
                            : ''
                        }`}
                      >
                        <img
                          src="/imgs/blind-draw-card-back.jpg"
                          alt=""
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 w-full h-full object-cover"
                        />
                        <div className="pointer-events-none absolute inset-0 bg-black/25" />

                        {/* 左上角卡片編號（放大） */}
                        <div className="w-full flex items-center justify-start z-10">
                          <span className="px-2.5 py-0.5 rounded-md bg-black/75 border border-amber-400/50 text-base sm:text-lg font-black text-amber-300 tracking-wider shadow">
                            #{cardNum}
                          </span>
                        </div>

                        {/* 中央劇本圖片（無底板、寬度約 85%） */}
                        <div className="relative flex items-center justify-center flex-1 w-full z-10">
                          {!logoLoadError ? (
                            <img
                              src={logoSrc}
                              alt={script?.name || '劇本圖示'}
                              onError={() => setLogoLoadError(true)}
                              className="w-[85%] max-h-[120px] sm:max-h-[135px] object-contain drop-shadow-[0_4px_14px_rgba(0,0,0,0.9)] transition-transform duration-200 group-hover:scale-105"
                            />
                          ) : (
                            <MoonStar className="w-16 h-16 text-amber-300/90 drop-shadow-[0_4px_12px_rgba(0,0,0,0.9)]" />
                          )}
                        </div>

                        {/* 僅說書人可見的底部分配預覽 */}
                        <div className="w-full z-10 min-h-[28px] flex items-center justify-center">
                          {isHost && secret && (
                            <div
                              className={`w-full flex items-center justify-center gap-1.5 px-2 py-1 rounded-md border text-xs font-bold backdrop-blur-sm ${
                                role
                                  ? isEvilRole
                                    ? 'bg-red-950/85 border-red-500/50 text-red-200'
                                    : 'bg-blue-950/85 border-blue-500/50 text-blue-200'
                                  : 'bg-slate-900/85 border-slate-600 text-slate-300'
                              }`}
                            >
                              {role ? (
                                <>
                                  <RoleIcon icon={role.icon} className="w-5 h-5 text-sm shrink-0" />
                                  <span className="truncate">{role.name}</span>
                                </>
                              ) : (
                                <span>空位</span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* 卡面正面（抽選後翻轉顯示：手繪克蘇魯模板，無外框底板；僅說書人與本人看到真實角色，依陣營顯示光暈） */}
                      <div
                        className={`absolute inset-0 [backface-visibility:hidden] [transform:rotateY(180deg)] flex flex-col items-center justify-between p-2.5 sm:p-3 rounded-xl overflow-hidden transition-shadow duration-300 ${
                          canSeeRealRole && role
                            ? isEvilRole
                              ? 'shadow-[0_0_34px_rgba(239,68,68,0.7)]'
                              : 'shadow-[0_0_34px_rgba(59,130,246,0.7)]'
                            : 'shadow-xl'
                        }`}
                      >
                        <img
                          src="/imgs/blind-draw-card-front.jpg"
                          alt=""
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 w-full h-full object-cover"
                        />
                        <div
                          className={`pointer-events-none absolute inset-0 ${
                            canSeeRealRole && role
                              ? isEvilRole
                                ? 'bg-red-950/35'
                                : 'bg-blue-950/35'
                              : 'bg-black/30'
                          }`}
                        />

                        {/* 頂部編號（放大）與抽走座位 */}
                        <div className="w-full flex items-center justify-between z-10">
                          <span className="px-2.5 py-0.5 rounded-md bg-black/75 border border-amber-400/45 text-base sm:text-lg font-black text-amber-300 shadow">
                            #{cardNum}
                          </span>
                          {isClaimed && (
                            <span className="text-xs font-bold px-2 py-0.5 rounded bg-emerald-950/85 text-emerald-200 border border-emerald-500/50 shadow">
                              {ownerSeat} 號
                            </span>
                          )}
                        </div>

                        {/* 中央角色顯示（無底板、再放大 Icon 與文字）或 ??? */}
                        <div className="flex flex-col items-center justify-center flex-1 gap-2 z-10">
                          {canSeeRealRole ? (
                            role ? (
                              <>
                                <RoleIcon
                                  icon={role.icon}
                                  className="w-24 h-24 sm:w-28 sm:h-28 text-6xl sm:text-7xl drop-shadow-[0_4px_14px_rgba(0,0,0,0.9)]"
                                />
                                <span
                                  className={`text-lg sm:text-xl font-black tracking-wider text-center drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] ${
                                    isEvilRole ? 'text-red-200' : 'text-blue-200'
                                  }`}
                                >
                                  {role.name}
                                </span>
                              </>
                            ) : (
                              <span className="text-sm font-bold text-slate-300">載入中...</span>
                            )
                          ) : (
                            <>
                              <HelpCircle className="w-16 h-16 text-slate-300 drop-shadow-[0_4px_12px_rgba(0,0,0,0.9)]" />
                              <span className="text-2xl font-black tracking-widest text-slate-200 drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
                                ???
                              </span>
                            </>
                          )}
                        </div>

                        {/* 底部抽走玩家名稱 */}
                        <div className="w-full z-10">
                          <div className="text-xs text-center font-bold text-slate-200 truncate bg-black/65 rounded px-2 py-1 border border-white/15">
                            {ownerPlayer?.name || (isClaimed ? `${ownerSeat} 號玩家` : '')}
                          </div>
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
