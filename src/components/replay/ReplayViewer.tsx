import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  SkipBack,
  SkipForward,
} from 'lucide-react';
import { getGameReplay, type GameReplay, type ReplayEvent } from '../../services/replayService';
import { AllRoles } from '../../data/roles';
import { RoleIcon } from '../common/RoleIcon';
import { formatGameTime } from '../../lib/gameTime';
import { usePageMeta } from '../../hooks/usePageMeta';

export const ReplayViewer: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  usePageMeta({
    title: id ? `遊戲覆盤 ${id}｜ClockTown 鐘樓鎮` : '遊戲覆盤｜ClockTown 鐘樓鎮',
    description: '《血染鐘樓》對局事件與魔典盤面重播檢視器。',
    robots: 'noindex, nofollow',
  });

  const [replay, setReplay] = useState<GameReplay | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [isMobileViewport, setIsMobileViewport] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 640,
  );

  useEffect(() => {
    const onResize = () => setIsMobileViewport(window.innerWidth < 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    getGameReplay(id)
      .then((data) => {
        setReplay(data);
        setLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setLoading(false);
      });
  }, [id]);

  if (loading) {
    return (
      <div className="flex h-screen items-center justify-center bg-zinc-950 text-base text-zinc-300">
        載入遊戲復盤紀錄中...
      </div>
    );
  }

  if (!replay || replay.timeline.length === 0) {
    return (
      <div className="flex flex-col h-screen items-center justify-center bg-zinc-950 text-zinc-200 space-y-4 p-6 text-center">
        <div className="text-2xl font-bold text-amber-200">此對局尚未有足夠的復盤事件紀錄</div>
        <p className="text-base text-zinc-400">
          當說書人分配角色、進行投票與推進日夜時，系統會自動生成詳細的復盤時間軸。
        </p>
        <button
          onClick={() => navigate(replay?.townId ? `/town/${replay.townId}` : '/')}
          className="px-6 py-2.5 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-lg text-base transition-colors"
        >
          {replay?.townId ? '返回小鎮' : '返回大廳'}
        </button>
      </div>
    );
  }

  const currentEvent: ReplayEvent = replay.timeline[currentStepIndex] || replay.timeline[0];
  const snapshot = currentEvent.snapshot || { seatRoles: {}, seatStatus: {}, seatTokens: {} };

  const summaryList = replay.playersSummary || [];
  const maxSummarySeat = summaryList.reduce(
    (max, p) => (typeof p.seat === 'number' && p.seat > max ? p.seat : max),
    0,
  );
  const maxPlayerSeat = Object.values(replay.players || {}).reduce(
    (max, p) => (typeof p?.seat === 'number' && p.seat > max ? p.seat : max),
    0,
  );
  const totalSeats = Math.max(
    1,
    replay.seatCount || 0,
    maxSummarySeat,
    maxPlayerSeat,
  );

  const seats = Array.from({ length: totalSeats }, (_, i) => i + 1);

  const getSeatConfig = () => {
    const count = totalSeats;
    const scale = isMobileViewport ? 0.62 : 1;
    if (count <= 6) return { size: Math.round(136 * scale), radius: 39 };
    if (count <= 8) return { size: Math.round(126 * scale), radius: 40.5 };
    if (count <= 10) return { size: Math.round(116 * scale), radius: 42 };
    if (count <= 12) return { size: Math.round(106 * scale), radius: 43 };
    if (count <= 14) return { size: Math.round(96 * scale), radius: 44 };
    return { size: Math.round(86 * scale), radius: 45 };
  };

  const getSeatStyle = (seatIndex: number) => {
    const angleDeg = ((seatIndex - 1) / totalSeats) * 360 - 90;
    const angleRad = (angleDeg * Math.PI) / 180;
    const { size, radius } = getSeatConfig();
    const x = 50 + radius * Math.cos(angleRad);
    const y = 50 + radius * Math.sin(angleRad);
    return {
      left: `${x}%`,
      top: `${y}%`,
      transform: 'translate(-50%, -50%)',
      width: `${size}px`,
      height: `${size}px`,
    };
  };

  const getPlayerInSeat = (seatIndex: number) => {
    const fromSummary = summaryList.find((p) => p.seat === seatIndex);
    if (fromSummary) return fromSummary;
    return Object.values(replay.players || {}).find((p) => p.seat === seatIndex);
  };

  return (
    <div className="min-h-screen lg:h-screen bg-zinc-950 text-zinc-100 flex flex-col relative lg:overflow-hidden font-sans">
      <div
        className="absolute inset-0 z-0 bg-cover bg-center bg-no-repeat opacity-35 pointer-events-none"
        style={{ backgroundImage: "url('/BackgroundRoom.jpg')" }}
      />
      <div className="absolute inset-0 z-0 bg-black/80" />

      {/* Top Header */}
      <header className="relative z-10 bg-zinc-900/95 border-b border-amber-200/25 px-3.5 sm:px-5 py-3 sm:py-3.5 flex flex-wrap items-center justify-between gap-3 sm:gap-4 shadow-xl">
        <div className="flex flex-wrap items-center gap-4">
          <button
            onClick={() => navigate(replay.townId ? `/town/${replay.townId}` : '/')}
            className="flex items-center gap-2 px-4 py-2 bg-zinc-800 hover:bg-amber-900/60 border-2 border-amber-300/60 rounded-lg text-sm font-bold text-amber-100 transition-colors shadow"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{replay.townId ? '返回小鎮' : '返回大廳'}</span>
          </button>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-bold text-amber-200 tracking-wider">
              {replay.title || '鐘樓遊戲復盤'}
            </h1>
            {replay.scriptName && (
              <span className="text-sm px-3 py-0.5 bg-zinc-800 text-zinc-200 border border-white/20 rounded-full font-bold">
                {replay.scriptName}
              </span>
            )}
            <span className="text-sm px-3 py-0.5 bg-amber-950/80 text-amber-200 border border-amber-400/40 rounded-full font-bold">
              {totalSeats} 人局
            </span>
          </div>
        </div>

        <div className="text-right">
          <div className="text-sm text-amber-300 font-bold">
            {formatGameTime(currentEvent.dayNumber ?? 0, currentEvent.timePhase || 'day')}
          </div>
          <div className="text-sm text-zinc-300 font-bold">
            進度：{currentStepIndex + 1} / {replay.timeline.length}
          </div>
        </div>
      </header>

      {/* Main Body */}
      <div className="relative z-10 flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-4 p-2.5 sm:p-4 min-h-0 lg:overflow-hidden">
        {/* Left/Center: Circular Board */}
        <div className="lg:col-span-8 min-h-0 flex flex-col bg-zinc-800/90 border border-amber-200/25 rounded-2xl overflow-hidden shadow-2xl relative p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2 z-20">
            <div className="flex items-center gap-2 bg-zinc-900/90 border border-white/20 px-3.5 py-1.5 rounded-lg">
              <span
                className={`w-3 h-3 rounded-full ${
                  currentEvent.timePhase === 'night'
                    ? 'bg-indigo-400 shadow-[0_0_8px_rgba(129,140,248,1)]'
                    : 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,1)]'
                }`}
              />
              <span className="text-sm sm:text-base font-bold tracking-wider text-white">
                {formatGameTime(currentEvent.dayNumber ?? 0, currentEvent.timePhase || 'day')}（
                {currentEvent.timePhase === 'night' ? '黑夜階段' : '白天階段'}）
              </span>
            </div>

            <div className="flex items-center gap-3 bg-zinc-900/85 border border-white/15 px-3 py-1.5 rounded-lg text-xs font-bold">
              <span className="flex items-center gap-1.5 text-blue-300">
                <span className="w-3 h-3 rounded-full border-2 border-blue-400 inline-block" />
                行動者
              </span>
              <span className="flex items-center gap-1.5 text-red-300">
                <span className="w-3 h-3 rounded-full border-2 border-red-500 inline-block" />
                目標 / 焦點
              </span>
            </div>
          </div>

          {/* Board Arena */}
          <div className="flex-1 flex items-center justify-center relative min-h-[340px] sm:min-h-[440px]">
            <div className="relative w-full h-full max-w-[70vh] max-h-[70vh] aspect-square flex items-center justify-center">
              {seats.map((seatIndex) => {
                const style = getSeatStyle(seatIndex);
                const player = getPlayerInSeat(seatIndex);
                const roleId = snapshot.seatRoles?.[seatIndex] || player?.roleId;
                const role = roleId
                  ? Object.values(AllRoles).find((r) => r.id === roleId) || {
                      id: roleId,
                      name: roleId,
                      icon: `/icons/${roleId}.png`,
                      type: 'townsfolk',
                    }
                  : null;
                const isDead = snapshot.seatStatus?.[seatIndex]?.isDead || false;
                const hasGhostVote = snapshot.seatStatus?.[seatIndex]?.hasGhostVote || false;
                const isEvil = role?.type === 'demon' || role?.type === 'minion';

                const actorSeatNum = Number(currentEvent.actorSeat);
                const isActor =
                  currentEvent.actorSeat !== undefined &&
                  currentEvent.actorSeat !== null &&
                  currentEvent.actorSeat !== '' &&
                  Number.isFinite(actorSeatNum) &&
                  actorSeatNum === seatIndex;
                const isTarget =
                  !isActor &&
                  ((currentEvent.targetSeats || []).map(Number).includes(seatIndex) ||
                    (currentEvent.highlightedSeats || []).map(Number).includes(seatIndex));

                const circleBorderClass = isActor
                  ? 'border-blue-400 ring-4 ring-blue-400 shadow-[0_0_22px_rgba(96,165,250,0.9)] scale-105 bg-black'
                  : isTarget
                    ? 'border-red-500 ring-4 ring-red-500 shadow-[0_0_22px_rgba(239,68,68,0.9)] scale-105 bg-black'
                    : role
                      ? isEvil
                        ? 'border-red-800 bg-black'
                        : 'border-blue-800 bg-black'
                      : 'border-zinc-600 bg-zinc-900/80';

                return (
                  <div
                    key={`replay-seat-${seatIndex}`}
                    className="absolute z-10 transition-all duration-300"
                    style={style}
                  >
                    <div
                      className={`relative w-full h-full rounded-full border-4 flex items-center justify-center shadow-lg transition-all overflow-hidden ${circleBorderClass}`}
                    >
                      {role ? (
                        <div className="w-full h-full relative flex flex-col items-center justify-start bg-[radial-gradient(circle_at_center,_#f4e5c5_0%,_#dcb37b_100%)]">
                          <div className="w-full h-[70%] relative mt-2">
                            <RoleIcon icon={role.icon} className="w-full h-full object-contain" />
                          </div>
                          <div className="absolute inset-0 pointer-events-none">
                            <svg viewBox="0 0 100 100" className="w-full h-full overflow-visible drop-shadow-md">
                              <path
                                id={`replay-curve-${seatIndex}`}
                                d="M 15 78 A 43 43 0 0 0 85 78"
                                fill="transparent"
                              />
                              <text
                                fill="rgba(80,50,20,0.92)"
                                fontSize="16"
                                fontWeight="bold"
                                textAnchor="middle"
                                letterSpacing="3"
                              >
                                <textPath href={`#replay-curve-${seatIndex}`} startOffset="50%">
                                  {role.name}
                                </textPath>
                              </text>
                            </svg>
                          </div>
                        </div>
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-zinc-400 font-bold text-2xl">
                          {seatIndex}
                        </div>
                      )}

                      {isDead && (
                        <div className="absolute inset-0 flex items-center justify-center z-10 pointer-events-none">
                          <img
                            src="/assets/ui/DeathMark.png"
                            className="absolute top-[-12%] w-[110%] h-auto object-contain opacity-95 drop-shadow-[0_4px_10px_rgba(0,0,0,0.9)] z-10"
                            alt="Dead"
                          />
                        </div>
                      )}
                    </div>

                    {isDead && hasGhostVote && (
                      <div className="absolute -bottom-[5%] -right-[5%] w-[31%] h-[31%] flex items-center justify-center z-20 pointer-events-none">
                        <img
                          src="/assets/ui/DeathVote.png"
                          className="w-full h-full object-contain drop-shadow-[0_4px_6px_rgba(0,0,0,0.8)]"
                          alt="Ghost Vote"
                        />
                      </div>
                    )}

                    <div className="absolute -bottom-8 left-1/2 -translate-x-1/2 w-max text-center z-30 pointer-events-none">
                      <div
                        className={`font-bold px-2.5 py-0.5 rounded text-sm whitespace-nowrap border shadow text-white ${
                          isTarget
                            ? 'bg-red-950/95 border-red-400'
                            : isActor
                              ? 'bg-blue-950/95 border-blue-400'
                              : 'bg-zinc-900/95 border-white/25'
                        }`}
                      >
                        <span className="text-amber-300 mr-1">{seatIndex}號</span>
                        <span>{player ? player.name : '空座'}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Bottom Timeline Controls */}
          <div className="bg-zinc-900/90 border border-white/15 rounded-xl p-4 space-y-3 mt-auto shrink-0">
            <div className="flex items-center gap-3">
              <span className="text-sm font-bold text-zinc-300">1</span>
              <input
                type="range"
                min={0}
                max={replay.timeline.length - 1}
                value={currentStepIndex}
                onChange={(e) => {
                  setCurrentStepIndex(Number(e.target.value));
                }}
                className="flex-1 cursor-pointer accent-amber-500"
              />
              <span className="text-sm font-bold text-zinc-300">{replay.timeline.length}</span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2.5">
              <button
                onClick={() => setCurrentStepIndex(0)}
                className="flex items-center gap-1 px-3.5 py-2 bg-zinc-800 hover:bg-zinc-700 border border-white/15 rounded-lg text-sm font-bold transition-colors"
                title="回到起點"
              >
                <SkipBack className="w-4 h-4" />
                <span>起點</span>
              </button>
              <button
                onClick={() => setCurrentStepIndex((p) => Math.max(0, p - 1))}
                disabled={currentStepIndex <= 0}
                className="flex items-center gap-1 px-4 py-2 bg-zinc-800 hover:bg-zinc-700 border border-white/15 disabled:opacity-35 rounded-lg text-sm font-bold transition-colors"
              >
                <ChevronLeft className="w-4 h-4" />
                <span>上一步</span>
              </button>
              <button
                onClick={() => setCurrentStepIndex((p) => Math.min(replay.timeline.length - 1, p + 1))}
                disabled={currentStepIndex >= replay.timeline.length - 1}
                className="flex items-center gap-1 px-4 py-2 bg-zinc-800 hover:bg-zinc-700 border border-white/15 disabled:opacity-35 rounded-lg text-sm font-bold transition-colors"
              >
                <span>下一步</span>
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => setCurrentStepIndex(replay.timeline.length - 1)}
                className="flex items-center gap-1 px-3.5 py-2 bg-zinc-800 hover:bg-zinc-700 border border-white/15 rounded-lg text-sm font-bold transition-colors"
                title="跳至結尾"
              >
                <span>結尾</span>
                <SkipForward className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Right: Chronological Event Log Stream */}
        <div className="lg:col-span-4 min-h-0 max-h-[55vh] lg:max-h-none flex flex-col bg-zinc-800/90 border border-amber-200/25 rounded-2xl overflow-hidden shadow-2xl">
          <div className="p-5 bg-zinc-900/80 border-b border-white/15 shrink-0 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold px-2.5 py-0.5 rounded bg-amber-600/80 text-white uppercase tracking-wider">
                {currentEvent.type}
              </span>
              <span className="text-xs text-zinc-400">
                {new Date(currentEvent.timestamp).toLocaleTimeString('zh-TW')}
              </span>
            </div>
            <h3 className="text-lg font-bold text-amber-200 tracking-wide">
              {currentEvent.title}
            </h3>
            <p className="text-sm text-zinc-200 leading-relaxed bg-black/45 p-3 rounded-lg border border-white/15">
              {currentEvent.description}
            </p>
          </div>

          <div className="flex-1 overflow-y-auto p-4 custom-scrollbar space-y-2.5">
            <h4 className="text-sm font-bold text-amber-200/90 tracking-wider mb-2 px-1">
              完整事件時間軸
            </h4>

            {replay.timeline.map((ev, idx) => {
              const isCurrent = idx === currentStepIndex;
              return (
                <div
                  key={`event-${idx}`}
                  onClick={() => setCurrentStepIndex(idx)}
                  className={`p-3 rounded-xl border transition-all cursor-pointer text-left ${
                    isCurrent
                      ? 'bg-amber-950/60 border-amber-400/70 shadow-md translate-x-1'
                      : 'bg-zinc-900/70 border-white/15 hover:bg-zinc-900 hover:border-white/30'
                  }`}
                >
                  <div className="flex items-center justify-between text-sm mb-1">
                    <span className={`font-bold ${isCurrent ? 'text-amber-200' : 'text-zinc-100'}`}>
                      #{idx + 1} {ev.title}
                    </span>
                    <span className="text-xs text-zinc-400">
                      {formatGameTime(ev.dayNumber ?? 0, ev.timePhase || 'day')}
                    </span>
                  </div>
                  <p className="text-sm text-zinc-300 line-clamp-2 leading-relaxed">
                    {ev.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
