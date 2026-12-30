import React, { useEffect, useState } from 'react';
import { useGameState } from '../../hooks/useGameState';
import { subscribeSecretVotes, type ChatParticipantMeta, type SecretVote } from '../../services/chatGameService';
import { SecretVoteIcon } from '../common/CthulhuIcons';
import { Modal } from '../common/Modal';

interface VoteHistoryModalProps {
  roomId: string;
  isOpen: boolean;
  onClose: () => void;
  getPlayerInSeat: (seatIndex: number) => any;
  userUid?: string;
  isHost?: boolean;
}

const renderSeatAndName = (p: ChatParticipantMeta) => (
  <>
    {p.seat != null && <span className="text-amber-300 mr-1">{p.seat}號</span>}
    <span className="text-stone-100">{p.name}</span>
  </>
);

export const VoteHistoryModal: React.FC<VoteHistoryModalProps> = ({
  roomId,
  isOpen,
  onClose,
  getPlayerInSeat,
  userUid = '',
  isHost = false,
}) => {
  const { gameState } = useGameState(roomId);
  const [secretVotes, setSecretVotes] = useState<Record<string, SecretVote>>({});

  useEffect(() => {
    if (!roomId || !isOpen) return;
    const unsub = subscribeSecretVotes(roomId, setSecretVotes);
    return () => unsub();
  }, [roomId, isOpen]);

  if (!isOpen) return null;

  const rawHistory = gameState?.public?.voteHistory;
  const history: any[] = Array.isArray(rawHistory)
    ? rawHistory.filter(Boolean)
    : rawHistory && typeof rawHistory === 'object'
      ? Object.values(rawHistory).filter(Boolean)
      : [];

  const revealedSecretVotes = Object.values(secretVotes)
    .filter((v) => Boolean(v.revealed))
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));

  return (
    <Modal 
      isOpen={isOpen} 
      onClose={onClose} 
      title={<span className="text-amber-500 drop-shadow-[0_4px_8px_rgba(0,0,0,0.9)] [text-shadow:_1px_2px_4px_rgba(0,0,0,0.8)]">投票紀錄</span>} 
      maxWidth="max-w-[95vw] sm:max-w-3xl"
      bodyPad="p-4 sm:p-5"
      noOverlay={true}
      draggable={true}
      resizable={true}
      closeOnBackdropClick={false}
      showCloseButton={true}
    >
      <div className="flex flex-col flex-1 min-h-0 max-h-full text-lg">
        <div className="flex-1 overflow-y-auto custom-scrollbar pr-1">
          {history.length === 0 && revealedSecretVotes.length === 0 ? (
            <div className="text-center text-white font-serif py-10 tracking-widest text-lg">目前尚無投票紀錄</div>
          ) : (
            <div className="flex flex-col">
              {/* Header（桌機表格用，僅在有一般投票紀錄時顯示欄位標題） */}
              {history.length > 0 && (
                <div className="hidden sm:grid grid-cols-5 gap-2 border-b-2 border-white/20 pb-3 mb-2 text-amber-200/80 text-lg font-bold text-center tracking-widest uppercase drop-shadow-[0_4px_8px_rgba(0,0,0,0.9)] [text-shadow:_1px_2px_4px_rgba(0,0,0,0.8)]">
                  <div>提名人</div>
                  <div>被提名人</div>
                  <div>有效票數</div>
                  <div>處決玩家</div>
                  <div>時間</div>
                </div>
              )}

              {/* Rows */}
              <div className="flex flex-col gap-1.5 sm:gap-1">
                {history.map((record: any, idx: number) => {
                  const nominatorName = getPlayerInSeat(record.nominatorSeat)?.name || '未知';
                  const nomineeName = getPlayerInSeat(record.nomineeSeat)?.name || '未知';

                  const seatCount = gameState?.public?.seatCount || 12;
                  const allSeats = Array.from({ length: seatCount }, (_, i) => i + 1);
                  const supporterSeats = Object.entries(record.votes || {})
                    .filter(([_, voted]) => voted)
                    .map(([uid, _]) => allSeats.find(s => getPlayerInSeat(s)?.uid === uid))
                    .filter(s => s !== undefined)
                    .sort((a, b) => (a as number) - (b as number));

                  const isSuccess = record.totalVotes > (seatCount / 2);
                  const supStr = supporterSeats.length > 0 ? supporterSeats.join(', ') : '-';
                  const cardBg = isSuccess ? 'bg-rose-900/20 border-rose-900/50 text-rose-100/90' : 'bg-white/5 border-white/10 text-white/80';

                  return (
                    <div key={idx} className={`rounded-lg border transition-colors ${cardBg}`}>
                      {/* 桌機：表格列 */}
                      <div className="hidden sm:grid grid-cols-5 gap-2 items-center p-3 text-center">
                        <div className="font-bold truncate text-blue-300 [text-shadow:_1px_2px_4px_rgba(0,0,0,0.8)]" title={nominatorName}>
                          <span className="text-white text-base font-bold mr-1.5 font-sans">{record.nominatorSeat}.</span>{nominatorName}
                        </div>
                        <div className="font-bold truncate text-red-400 [text-shadow:_1px_2px_4px_rgba(0,0,0,0.8)]" title={nomineeName}>
                          <span className="text-white text-base font-bold mr-1.5 font-sans">{record.nomineeSeat}.</span>{nomineeName}
                        </div>
                        <div className={`font-sans text-2xl font-bold ${isSuccess ? 'text-red-400' : 'text-blue-300'}`}>{record.totalVotes}</div>
                        <div className="text-base px-2 py-1 bg-black/40 rounded border border-white/10 min-h-[2rem] flex items-center justify-center break-all font-sans text-white font-bold tracking-wider">{supStr}</div>
                        <div className="text-base font-sans tracking-widest">{record.time || '-'}</div>
                      </div>

                      {/* 手機：卡片 */}
                      <div className="sm:hidden p-2.5 text-sm">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5 min-w-0 font-bold">
                            <span className="text-blue-300 truncate"><span className="text-white/70 font-sans">{record.nominatorSeat}.</span>{nominatorName}</span>
                            <span className="text-white/40 shrink-0">→</span>
                            <span className="text-red-400 truncate"><span className="text-white/70 font-sans">{record.nomineeSeat}.</span>{nomineeName}</span>
                          </div>
                          <span className="text-xs text-white/45 font-sans shrink-0">{record.time || '-'}</span>
                        </div>
                        <div className="flex items-center gap-2 mt-1.5 text-xs">
                          <span className="shrink-0">有效票 <b className={`font-sans text-lg ${isSuccess ? 'text-red-400' : 'text-blue-300'}`}>{record.totalVotes}</b></span>
                          <span className="min-w-0 flex-1 text-white/70 font-sans tracking-wide truncate">處決票：{supStr}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}

                {revealedSecretVotes.map((vote) => {
                  const participants = Object.values(vote.participants || {}).sort(
                    (a, b) => (a.seat ?? 999) - (b.seat ?? 999)
                  );
                  const candidatesMap = vote.candidates || vote.participants || {};
                  const votesMap = vote.votes || {};
                  const isStoryteller = isHost || vote.hostUid === userUid;
                  const showTally = vote.showTally !== false;
                  const showBallots = showTally && Boolean(vote.showBallots);
                  const canViewTally = showTally || isStoryteller;

                  const tally = new Map<string, number>();
                  participants.forEach((p) => {
                    const target = votesMap[p.uid];
                    if (target) {
                      tally.set(target, (tally.get(target) || 0) + 1);
                    }
                  });

                  const timeLabel = vote.createdAt
                    ? new Date(vote.createdAt).toLocaleTimeString('zh-TW', {
                        hour: '2-digit',
                        minute: '2-digit',
                        hour12: false,
                      })
                    : '-';

                  return (
                    <div
                      key={`secret-${vote.id}`}
                      className="rounded-lg border bg-indigo-950/45 border-indigo-400/45 text-indigo-100 p-3 space-y-2 transition-colors"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-indigo-900/75 border border-indigo-400/50 text-indigo-200 text-sm font-bold">
                            <SecretVoteIcon className="w-4 h-4 shrink-0" />
                            <span>秘密投票</span>
                          </span>
                          <span className="text-sm text-indigo-200/80 font-sans">
                            投票者 {participants.length} 人 · 候選人 {Object.keys(candidatesMap).length} 人
                          </span>
                          {!showTally && isStoryteller && (
                            <span className="text-xs px-2 py-0.5 rounded bg-amber-950/70 border border-amber-400/40 text-amber-300 font-bold">
                              僅說書人可見得票
                            </span>
                          )}
                        </div>
                        <span className="text-sm text-indigo-200/70 font-sans tracking-wider shrink-0">
                          {timeLabel}
                        </span>
                      </div>

                      {canViewTally ? (
                        tally.size > 0 ? (
                          <div className="flex flex-wrap gap-1.5">
                            {[...tally.entries()]
                              .sort((a, b) => b[1] - a[1])
                              .map(([targetUid, count]) => {
                                const target = candidatesMap[targetUid];
                                return (
                                  <span
                                    key={targetUid}
                                    className="px-2.5 py-1 rounded bg-indigo-950/85 border border-indigo-400/40 text-sm font-bold"
                                  >
                                    {target ? renderSeatAndName(target) : <span className="text-stone-200">{targetUid}</span>}
                                    <span className="text-indigo-300 ml-1.5">：{count} 票</span>
                                  </span>
                                );
                              })}
                          </div>
                        ) : (
                          <div className="text-sm text-indigo-200/70">無人投票</div>
                        )
                      ) : (
                        <div className="text-sm text-indigo-200/80 font-bold">
                          得票數不公開（僅說書人可見）
                        </div>
                      )}

                      {showBallots ? (
                        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-indigo-400/20">
                          {participants.map((p) => {
                            const targetUid = votesMap[p.uid];
                            const target = targetUid ? candidatesMap[targetUid] : undefined;
                            return (
                              <span
                                key={p.uid}
                                className="px-2 py-0.5 rounded bg-black/40 border border-white/10 text-sm font-bold inline-flex items-center gap-1"
                              >
                                {renderSeatAndName(p)}
                                <span className="text-stone-400">➔</span>
                                {target ? (
                                  renderSeatAndName(target)
                                ) : (
                                  <span className="text-stone-500">未投票</span>
                                )}
                              </span>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="text-xs text-indigo-200/60">票型：不公開</div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
