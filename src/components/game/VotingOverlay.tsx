import React, { useState, useEffect, useRef } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { updateVotingState, updatePlayerVote, addVoteRecord, updateSeatStatus } from '../../services/roomService';
import { useServerTimeOffset } from '../../hooks/useServerTimeOffset';
import { formatGameTime } from '../../lib/gameTime';
import type { VotingState, SeatStatus } from '../../data/types';

interface VotingOverlayProps {
  roomId: string;
  isHost: boolean;
  votingState: VotingState;
  seatStatus: Record<number, SeatStatus>;
  seats: number[];
  getPlayerInSeat: (seatIndex: number) => any;
  userUid?: string;
  totalSeats: number;
  dayNumber?: number;
  timePhase?: 'day' | 'night';
}

export const VotingOverlay: React.FC<VotingOverlayProps> = ({
  roomId,
  isHost,
  votingState,
  seatStatus,
  seats,
  getPlayerInSeat,
  userUid,
  totalSeats,
  dayNumber = 0,
  timePhase = 'day'
}) => {
  const { phase, nominatorSeat, nomineeSeat, startTime, timePerPlayerMs, votes } = votingState;
  const safeTotalSeats = Math.max(1, totalSeats);
  const safeTimePerPlayerMs = typeof timePerPlayerMs === 'number' && timePerPlayerMs > 0 ? timePerPlayerMs : 1250;

  const serverTimeOffset = useServerTimeOffset();
  const serverOffsetRef = useRef(serverTimeOffset);
  serverOffsetRef.current = serverTimeOffset;

  const [timeSetting, setTimeSetting] = useState<number>(1250); // Default 1.25 second
  const [currentTime, setCurrentTime] = useState<number>(() => Date.now() + serverTimeOffset);
  const requestRef = useRef<number>(0);
  const finishedSubmittedRef = useRef<boolean>(false);
  // 本地收合投票面板（避免擋住座位筆記）；換新提名或切換階段時自動展開，避免錯過投票
  const [isPanelHidden, setIsPanelHidden] = useState(false);

  useEffect(() => {
    setIsPanelHidden(false);
    if (phase !== 'voting') {
      finishedSubmittedRef.current = false;
    }
  }, [nominatorSeat, nomineeSeat, phase]);

  const aliveCount = seats.filter(s => !seatStatus[s]?.isDead).length;
  const requiredVotes = Math.ceil(aliveCount / 2);

  useEffect(() => {
    if (phase === 'voting' && startTime) {
      setCurrentTime(Date.now() + serverOffsetRef.current);
      const animate = () => {
        setCurrentTime(Date.now() + serverOffsetRef.current);
        requestRef.current = requestAnimationFrame(animate);
      };
      requestRef.current = requestAnimationFrame(animate);
    }
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [phase, startTime]);

  // Compute pointer angle
  let currentAngle = 0;
  let isVotingFinished = false;
  if (phase === 'voting' && typeof startTime === 'number' && startTime > 0 && typeof nomineeSeat === 'number') {
    const elapsed = currentTime - startTime;
    const totalTime = safeTotalSeats * safeTimePerPlayerMs;
    const startAngle = ((nomineeSeat - 1) / safeTotalSeats) * 360 - 90;
    
    if (elapsed >= totalTime) {
      isVotingFinished = true;
      currentAngle = startAngle + 360;
    } else {
      let currentStep = Math.floor(elapsed / safeTimePerPlayerMs) + 1;
      if (elapsed < 0) currentStep = 0;
      currentAngle = startAngle + (currentStep / safeTotalSeats) * 360;
    }
  }

  // End voting if finished（指針掃完 → 進入 finished，等待說書人「關閉」或「標記為待處決」）
  useEffect(() => {
    if (isHost && phase === 'voting' && isVotingFinished && !finishedSubmittedRef.current) {
      finishedSubmittedRef.current = true;
      updateVotingState(roomId, { phase: 'finished' }).catch(console.error);
    }
  }, [isHost, phase, isVotingFinished, roomId]);

  const handleStartVoting = () => {
    finishedSubmittedRef.current = false;
    updateVotingState(roomId, {
      phase: 'voting',
      startTime: Date.now() + serverOffsetRef.current + 1000, // Start 1s from now in server time to sync
      timePerPlayerMs: timeSetting
    }).catch(console.error);
  };

  const saveVoteRecord = () => {
    const totalVotes = Object.values(votes || {}).filter(Boolean).length;

    // 投票正式記錄的當下，才收走「有投處決票」的死亡玩家遺言票。
    // 說書人事後仍可在座位選單手動恢復。
    Object.entries(votes || {}).forEach(([uid, v]) => {
      if (!v) return;
      const seat = seats.find(s => getPlayerInSeat(s)?.uid === uid);
      if (seat === undefined) return;
      const st = seatStatus[seat];
      if (st?.isDead && st?.hasGhostVote) {
        updateSeatStatus(roomId, seat, { hasGhostVote: false }).catch(console.error);
      }
    });

    const timeStr = formatGameTime(dayNumber, timePhase);
    const seatLabel = (seat: number | null | undefined) => {
      if (seat === null || seat === undefined) return '未知';
      const p = getPlayerInSeat(seat);
      return p?.name ? `${String(seat).padStart(2, '0')}. ${p.name}` : `${String(seat).padStart(2, '0')} 號座位`;
    };
    addVoteRecord(roomId, {
      time: timeStr,
      dayNumber,
      nominatorSeat,
      nomineeSeat,
      nominatorName: seatLabel(nominatorSeat),
      nomineeName: seatLabel(nomineeSeat),
      totalVotes,
      votes: votes || {}
    }).catch(console.error);
  };

  const handleCloseVoting = () => {
    if (phase === 'finished') {
      saveVoteRecord();
    }
    updateVotingState(roomId, {
      phase: 'idle',
      nominatorSeat: null,
      nomineeSeat: null,
      startTime: null,
      votes: {}
    }).catch(console.error);
  };

  const markPendingAction = () => {
    if (typeof nomineeSeat === 'number') {
      updateSeatStatus(roomId, nomineeSeat, { pendingExecution: true }).catch(console.error);
      handleCloseVoting();
    }
  };

  const handleRevote = () => {
    finishedSubmittedRef.current = false;
    updateVotingState(roomId, {
      phase: 'idle',
      startTime: null,
      votes: {}
    }).catch(console.error);
  };

  const userSeat = seats.find(s => getPlayerInSeat(s)?.uid === userUid);
  const myStatus = userSeat !== undefined ? seatStatus[userSeat] : undefined;
  // 死亡且無遺言票 → 不能投「處決」
  const noGhostVote = !!myStatus?.isDead && !myStatus?.hasGhostVote;

  // Calculate if player's vote is locked
  let isLocked = false;
  if (phase === 'finished') isLocked = true;
  if (phase === 'voting' && typeof startTime === 'number' && startTime > 0 && userSeat !== undefined && typeof nomineeSeat === 'number') {
    const elapsed = currentTime - startTime;
    
    // Find distance from nomineeSeat to userSeat (clockwise)
    let seatsPassed = userSeat - nomineeSeat;
    if (seatsPassed <= 0) seatsPassed += safeTotalSeats;
    if (userSeat === nomineeSeat) seatsPassed = safeTotalSeats; // Nominee is the VERY LAST person to vote!

    const timeForUser = (seatsPassed - 1) * safeTimePerPlayerMs + Math.max(safeTimePerPlayerMs * 0.5, safeTimePerPlayerMs - 500);
    if (elapsed >= timeForUser) {
      isLocked = true;
    }
  }

  const castVote = (voteToExecute: boolean) => {
    if (!userUid || isLocked) return;
    if (voteToExecute && noGhostVote) return;
    updatePlayerVote(roomId, userUid, voteToExecute);
  };

  const currentVoteCount = Object.values(votes || {}).filter(Boolean).length;

  const getSeatRadius = () => {
    const count = totalSeats;
    if (count <= 6) return 40;
    if (count <= 8) return 41.5;
    if (count <= 10) return 42.5;
    if (count <= 12) return 43.5;
    if (count <= 14) return 44.5;
    return 45;
  };

  const radius = getSeatRadius();
  const blueHeight = radius * 1.11;
  const redHeight = radius * 0.86;

  // 分隔線 + 正中間的收合按鈕。按鈕用 visible 覆寫父層 invisible，面板隱藏時仍留在原位可再按回來
  const toggleDivider = (
    <div className="relative w-full flex items-center justify-center my-5">
      <div className="w-[85%] h-[3px] bg-gradient-to-r from-transparent via-stone-300 to-transparent drop-shadow-[0_0_8px_rgba(255,255,255,0.4)]" />
      <button
        onClick={() => setIsPanelHidden(h => !h)}
        title={isPanelHidden ? '顯示投票視窗' : '隱藏投票視窗'}
        aria-label={isPanelHidden ? '顯示投票視窗' : '隱藏投票視窗'}
        className={`visible pointer-events-auto absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center bg-stone-900 border-2 ring-1 ring-black shadow-md transition-colors duration-200 ${
          isPanelHidden
            ? 'border-amber-700/80 text-amber-400 hover:text-amber-300'
            : 'border-stone-500 text-stone-300 hover:text-amber-400 hover:border-amber-800'
        }`}
      >
        {isPanelHidden ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
      </button>
    </div>
  );

  if (!phase || (phase === 'idle' && typeof nomineeSeat !== 'number') || (phase === 'selecting_nominee' && !isHost && typeof nominatorSeat !== 'number')) return null;

  return (
    <div className="absolute inset-0 z-[60] flex items-center justify-center pointer-events-none">
      
      {/* Nominator Static Pointer (Blue) */}
      {typeof nominatorSeat === 'number' && (
        <img 
          src="/assets/ui/Blue_Pointer_clean.png"
          className={`absolute left-1/2 top-1/2 w-auto max-w-none origin-[50%_20%] object-contain z-0 opacity-90 drop-shadow-md ${isPanelHidden ? 'invisible' : ''}`}
          style={{ 
            height: `${blueHeight}%`,
            transform: `translate(-50%, -20%) rotate(${(((nominatorSeat - 1) / safeTotalSeats) * 360) + 180}deg)`
          }}
          alt="pointer"
        />
      )}

      {/* Sweeping Pointer (Red) */}
      {typeof nominatorSeat === 'number' && (
        <img 
          src="/assets/ui/Red_Pointer_clean.png"
          className={`absolute left-1/2 top-1/2 w-auto max-w-none origin-[50%_20%] object-contain z-10 drop-shadow-md ${isPanelHidden ? 'invisible' : ''}`}
          style={{ 
            height: `${redHeight}%`,
            transform: `translate(-50%, -20%) rotate(${(phase === 'voting' && startTime ? currentAngle : ((((typeof nomineeSeat === 'number' ? nomineeSeat : nominatorSeat) - 1) / safeTotalSeats) * 360 - 90)) + 270}deg)`,
            transition: phase === 'voting' ? `transform ${Math.max(safeTimePerPlayerMs * 0.5, safeTimePerPlayerMs - 500)}ms ease-in-out` : 'none'
          }}
          alt="pointer"
        />
      )}

      {/* Central Panel (Transparent background) */}
      {/* 隱藏時：整個面板 invisible 保留版面（按鈕不跳動），並關掉子元素 transition，讓上下半部同時消失 */}
      <div className={`relative z-10 w-full max-w-2xl flex flex-col items-center mt-8 ${isPanelHidden ? 'invisible pointer-events-none [&_*]:!transition-none' : 'pointer-events-auto'}`}>
        {phase === 'selecting_nominee' && (
          <h2 className="text-3xl font-bold text-white mb-4 font-serif tracking-widest text-center animate-pulse drop-shadow-[0_4px_4px_rgba(0,0,0,1)]" style={{ animationDuration: '3s' }}>
            {isHost ? '請選擇被提名人...' : '等待發起提名...'}
          </h2>
        )}

        {typeof nominatorSeat === 'number' && (
          <div className="w-full flex flex-col items-center">
            
            {/* VS Header Text (Line 1) */}
            {typeof nomineeSeat === 'number' && (
              <>
                <div className="text-3xl sm:text-4xl font-bold drop-shadow-[0_4px_6px_rgba(0,0,0,1)] text-white mb-2 text-center whitespace-nowrap font-sans tracking-wide">
                  <span className="text-amber-400">{nominatorSeat}. </span>
                  <span className="text-blue-500">{getPlayerInSeat(nominatorSeat)?.name || '未知'}</span>
                  <span className="mx-5 text-white">提名</span>
                  <span className="text-amber-400">{nomineeSeat}. </span>
                  <span className="text-red-600">{getPlayerInSeat(nomineeSeat)?.name || '未知'}</span>
                </div>
                <div className="text-lg sm:text-xl font-bold drop-shadow-[0_4px_4px_rgba(0,0,0,1)] text-stone-200 mb-2 flex items-center justify-center tracking-widest font-sans w-4/5 mx-auto">
                  <span>存活人數：</span>
                  <span className="text-amber-100">{aliveCount}</span> 
                  <span className="mx-4 text-stone-300">|</span> 
                  <span>處決門檻：</span>
                  <span className="text-amber-500">{requiredVotes}</span>
                </div>
              </>
            )}

            {/* Voting Stats (Line 2) */}
            {(phase === 'voting' || phase === 'finished') && (
              <div className="text-3xl sm:text-4xl font-bold drop-shadow-[0_4px_10px_rgba(0,0,0,1)] text-white mb-2 text-center whitespace-nowrap font-sans">
                <span className="text-amber-400">{currentVoteCount}</span>
                <span className="text-stone-200 text-2xl ml-3 tracking-widest">票有效</span>
              </div>
            )}
            
            {/* Spacing and Divider（正中間為收合按鈕；選擇被提名人階段不需收合） */}
            {phase !== 'selecting_nominee' && toggleDivider}

            {/* Actions */}
            {phase === 'idle' && isHost && (
              <div className="flex flex-col gap-4 w-full items-center pointer-events-auto mt-0">
                {/* Time Setting */}
                <div className="flex bg-stone-900/90 backdrop-blur-sm rounded-sm border-2 border-stone-700 shadow-[0_8px_30px_rgba(0,0,0,0.8)] overflow-hidden ring-1 ring-black">
                  <button onClick={() => setTimeSetting(Math.max(750, timeSetting - 250))} className="px-4 py-1.5 text-stone-400 hover:text-amber-500 font-bold hover:bg-stone-800 transition-colors text-xl bg-stone-950/50 shadow-[inset_0_0_8px_rgba(0,0,0,0.6)]">-</button>
                  <div className="w-24 py-1.5 text-amber-500/90 font-mono font-bold border-x-2 border-stone-700 text-center flex items-center justify-center text-lg bg-stone-900 shadow-[inset_0_0_10px_rgba(0,0,0,0.8)] tracking-widest">
                    {(timeSetting / 1000).toFixed(2)}s
                  </div>
                  <button onClick={() => setTimeSetting(Math.min(3000, timeSetting + 250))} className="px-4 py-1.5 text-stone-400 hover:text-amber-500 font-bold hover:bg-stone-800 transition-colors text-xl bg-stone-950/50 shadow-[inset_0_0_8px_rgba(0,0,0,0.6)]">+</button>
                </div>
                
                <div className="flex gap-4">
                  {/* Start Button */}
                  <button onClick={handleStartVoting} className="px-6 py-2 bg-gradient-to-b from-stone-800 to-stone-950 hover:from-stone-700 hover:to-stone-900 text-amber-500/90 hover:text-amber-400 font-sans font-bold text-lg rounded-sm shadow-[0_6px_20px_rgba(0,0,0,0.9)] border-2 border-stone-600 transition-all duration-300 tracking-[0.2em] hover:-translate-y-0.5 ring-1 ring-black flex items-center justify-center">
                    <span className="ml-[0.2em]">開始投票</span>
                  </button>
                  
                  {/* Cancel Button */}
                  <button onClick={handleCloseVoting} className="px-6 py-2 bg-gradient-to-b from-zinc-900 to-black hover:from-zinc-800 hover:to-zinc-950 text-stone-400 hover:text-stone-300 font-sans font-bold text-lg rounded-sm shadow-[0_6px_20px_rgba(0,0,0,0.9)] border-2 border-zinc-700 transition-all duration-300 tracking-[0.2em] hover:-translate-y-0.5 ring-1 ring-black flex items-center justify-center">
                    <span className="ml-[0.2em]">關閉</span>
                  </button>
                </div>
              </div>
            )}

            {(phase === 'voting' || phase === 'idle') && !isHost && userSeat !== undefined && typeof nomineeSeat === 'number' && (
              <div className="flex gap-4 mt-2 pointer-events-auto">
                <button
                  onClick={() => castVote(true)}
                  disabled={isLocked || noGhostVote || votes?.[userUid!] === true}
                  title={noGhostVote ? '你已沒有遺言票，無法投處決' : undefined}
                  className={`w-28 py-2.5 rounded-sm font-sans font-bold text-lg tracking-[0.15em] transition-all duration-300 flex items-center justify-center border-2 ring-1 ring-black ${
                    isLocked || noGhostVote
                      ? 'bg-stone-950 text-stone-700 border-stone-800 cursor-not-allowed shadow-none'
                      : votes?.[userUid!] === true
                        ? 'bg-gradient-to-b from-red-900 to-black text-red-200 border-red-700 shadow-[0_0_20px_rgba(185,28,28,0.5)] cursor-default'
                        : 'bg-gradient-to-b from-stone-800 to-stone-950 text-stone-400 hover:text-red-400 hover:border-red-900/80 border-stone-700 hover:shadow-[0_4px_15px_rgba(153,27,27,0.5)] hover:-translate-y-0.5'
                  }`}
                >
                  <span className="ml-[0.15em]">處決！</span>
                </button>

                <button 
                  onClick={() => castVote(false)}
                  disabled={isLocked || !votes?.[userUid!]}
                  className={`w-28 py-2.5 rounded-sm font-sans font-bold text-lg tracking-[0.15em] transition-all duration-300 flex items-center justify-center border-2 ring-1 ring-black ${
                    isLocked 
                      ? 'bg-stone-950 text-stone-700 border-stone-800 cursor-not-allowed shadow-none'
                      : !votes?.[userUid!]
                        ? 'bg-gradient-to-b from-cyan-900 to-black text-cyan-200 border-cyan-700 shadow-[0_0_20px_rgba(8,145,178,0.3)] cursor-default'
                        : 'bg-gradient-to-b from-stone-800 to-stone-950 text-stone-400 hover:text-cyan-400 hover:border-cyan-900/80 border-stone-700 hover:shadow-[0_4px_15px_rgba(8,145,178,0.3)] hover:-translate-y-0.5'
                  }`}
                >
                  <span className="ml-[0.15em]">饒恕</span>
                </button>
              </div>
            )}

            {phase === 'finished' && isHost && (
              <div className="flex gap-4 mt-2 pointer-events-auto">
                <button onClick={markPendingAction} className="px-4 py-2 bg-gradient-to-b from-red-950 to-black hover:from-red-900 hover:to-red-950 text-red-500/90 hover:text-red-400 font-sans font-bold text-base rounded-sm shadow-[0_6px_20px_rgba(0,0,0,0.9)] border-2 border-red-900/50 transition-all duration-300 tracking-[0.1em] hover:-translate-y-0.5 ring-1 ring-black flex items-center justify-center">
                  <span className="ml-[0.1em]">標記為待處決</span>
                </button>
                <button onClick={handleRevote} className="px-4 py-2 bg-gradient-to-b from-stone-800 to-stone-950 hover:from-stone-700 hover:to-stone-900 text-amber-500/90 hover:text-amber-400 font-sans font-bold text-base rounded-sm shadow-[0_6px_20px_rgba(0,0,0,0.9)] border-2 border-stone-600 transition-all duration-300 tracking-[0.1em] hover:-translate-y-0.5 ring-1 ring-black flex items-center justify-center">
                  <span className="ml-[0.1em]">重新投票</span>
                </button>
                <button onClick={handleCloseVoting} className="px-4 py-2 bg-gradient-to-b from-zinc-900 to-black hover:from-zinc-800 hover:to-zinc-950 text-stone-400 hover:text-stone-300 font-sans font-bold text-base rounded-sm shadow-[0_6px_20px_rgba(0,0,0,0.9)] border-2 border-zinc-700 transition-all duration-300 tracking-[0.1em] hover:-translate-y-0.5 ring-1 ring-black flex items-center justify-center">
                  <span className="ml-[0.1em]">關閉</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
