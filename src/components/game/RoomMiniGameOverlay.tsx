import { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import {
  subscribeRpsGames,
  subscribeSecretVotes,
  submitRpsChoice,
  revealRpsGame,
  resetRpsGame,
  closeRpsGame,
  submitSecretVote,
  revealSecretVote,
  resetSecretVote,
  closeSecretVote,
  type RpsGame,
  type SecretVote,
} from '../../services/chatGameService';
import { RpsGameCard, SecretVoteCard } from './ChatMiniGameCards';

interface RoomMiniGameOverlayProps {
  roomId: string;
  userUid: string;
  isHost: boolean;
}

/**
 * 全房同步浮層（猜拳對決 / 秘密投票）：
 * - 皆不限時，所有玩家畫面自動彈出，玩家無法主動關閉但可使用與投票系統相同的隱藏鈕收合。
 * - 僅被選中的參與者可出拳或投票，非參與者仍可看到有誰能投票（投票內容保密）。
 * - 說書人按下確認公開後顯示結果，並可按「再來一次」或「結束」。
 */
export const RoomMiniGameOverlay = ({ roomId, userUid, isHost }: RoomMiniGameOverlayProps) => {
  const [rpsGames, setRpsGames] = useState<Record<string, RpsGame>>({});
  const [secretVotes, setSecretVotes] = useState<Record<string, SecretVote>>({});
  const [isHidden, setIsHidden] = useState(false);

  useEffect(() => {
    if (!roomId) return;
    const unsubRps = subscribeRpsGames(roomId, setRpsGames);
    const unsubVotes = subscribeSecretVotes(roomId, setSecretVotes);
    return () => {
      unsubRps();
      unsubVotes();
    };
  }, [roomId]);

  const activeRpsGame = Object.values(rpsGames)
    .filter((g) => !g.closed)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];

  const activeSecretVote = Object.values(secretVotes)
    .filter((v) => !v.closed)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];

  // 若同時存在，以較晚發起的為主
  const activeKind: 'rps' | 'vote' | null =
    activeRpsGame && activeSecretVote
      ? (activeRpsGame.createdAt || 0) >= (activeSecretVote.createdAt || 0)
        ? 'rps'
        : 'vote'
      : activeRpsGame
        ? 'rps'
        : activeSecretVote
          ? 'vote'
          : null;

  const activeKey =
    activeKind === 'rps' && activeRpsGame
      ? `rps:${activeRpsGame.id}:${activeRpsGame.round || 1}`
      : activeKind === 'vote' && activeSecretVote
        ? `vote:${activeSecretVote.id}:${activeSecretVote.round || 1}`
        : '';

  // 新發起或進入下一局時，自動展開（避免錯過新局）
  useEffect(() => {
    if (activeKey) {
      setIsHidden(false);
    }
  }, [activeKey]);

  if (!activeKind) return null;

  const isRps = activeKind === 'rps' && Boolean(activeRpsGame);
  const label = isRps ? '猜拳視窗' : '秘密投票視窗';

  return (
    <div
      className={`fixed inset-0 z-[90] flex flex-col items-center justify-center p-4 ${
        isHidden ? 'pointer-events-none' : 'bg-black/70 backdrop-blur-sm pointer-events-auto'
      }`}
    >
      {!isHidden && (
        <div className="w-full max-w-lg flex flex-col items-center gap-2.5">
          {isRps && activeRpsGame ? (
            <>
              {!isHost && !activeRpsGame.participants?.[userUid] && (
                <div className="px-3.5 py-1.5 rounded-lg bg-slate-900/90 border border-white/15 text-xs text-stone-300 text-center shadow">
                  你未被選為本次猜拳參與者，僅供觀戰與查看公開結果。
                </div>
              )}
              <RpsGameCard
                game={activeRpsGame}
                userUid={userUid}
                isHost={isHost}
                onSelectChoice={(choice) => submitRpsChoice(roomId, activeRpsGame.id, userUid, choice)}
                onConfirmReveal={() => revealRpsGame(roomId, activeRpsGame.id)}
                onResetRound={() => resetRpsGame(roomId, activeRpsGame.id, (activeRpsGame.round || 1) + 1)}
                onCloseGame={() => closeRpsGame(roomId, activeRpsGame.id)}
              />
            </>
          ) : activeSecretVote ? (
            <SecretVoteCard
              vote={activeSecretVote}
              userUid={userUid}
              isHost={isHost}
              onSelectTarget={(targetUid) => submitSecretVote(roomId, activeSecretVote.id, userUid, targetUid)}
              onConfirmReveal={() => revealSecretVote(roomId, activeSecretVote.id)}
              onResetRound={() => resetSecretVote(roomId, activeSecretVote.id, (activeSecretVote.round || 1) + 1)}
              onCloseVote={() => closeSecretVote(roomId, activeSecretVote.id)}
            />
          ) : null}
        </div>
      )}

      {/* 與投票系統一致的隱藏 / 顯示切換鈕（隱藏時保留分隔線，讓玩家清楚知道按鈕位置） */}
      <div className="relative w-full max-w-sm flex items-center justify-center my-4 pointer-events-none">
        <div className="w-[85%] h-[3px] bg-gradient-to-r from-transparent via-stone-300 to-transparent drop-shadow-[0_0_8px_rgba(255,255,255,0.4)]" />
        <button
          type="button"
          onClick={() => setIsHidden((h) => !h)}
          title={isHidden ? `顯示${label}` : `隱藏${label}`}
          aria-label={isHidden ? `顯示${label}` : `隱藏${label}`}
          className={`pointer-events-auto absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center bg-stone-900 border-2 ring-1 ring-black shadow-md transition-colors duration-200 ${
            isHidden
              ? 'border-amber-700/80 text-amber-400 hover:text-amber-300'
              : 'border-stone-500 text-stone-300 hover:text-amber-400 hover:border-amber-800'
          }`}
        >
          {isHidden ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
};
