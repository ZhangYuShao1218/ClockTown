import { useState, useEffect } from 'react';
import { Modal } from '../common/Modal';
import {
  RockIcon,
  PaperIcon,
  ScissorsIcon,
  SecretVoteIcon,
} from '../common/CthulhuIcons';
import type {
  ChatParticipantMeta,
  RpsChoice,
  RpsGame,
  SecretVote,
} from '../../services/chatGameService';

interface PlayerOption {
  uid: string;
  name: string;
  seat?: number | null;
}

export interface CheckboxOption {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  tooltip?: string;
}

interface ChatPlayerSelectModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description: string;
  confirmLabel: string;
  players: PlayerOption[];
  minSelect?: number;
  maxSelect?: number;
  checkboxOption?: CheckboxOption;
  checkboxOptions?: CheckboxOption[];
  onConfirm: (selected: ChatParticipantMeta[]) => Promise<void> | void;
}

export const ChatPlayerSelectModal = ({
  isOpen,
  onClose,
  title,
  description,
  confirmLabel,
  players,
  minSelect = 2,
  maxSelect,
  checkboxOption,
  checkboxOptions,
  onConfirm,
}: ChatPlayerSelectModalProps) => {
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const sortedPlayers = [...players].sort((a, b) => (a.seat ?? 999) - (b.seat ?? 999));

  useEffect(() => {
    if (isOpen) {
      setSelectedUids(
        maxSelect !== undefined
          ? []
          : sortedPlayers.filter((p) => p.seat != null).map((p) => p.uid)
      );
      setSubmitting(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, maxSelect]);

  const toggleUid = (uid: string) => {
    setSelectedUids((prev) => {
      if (prev.includes(uid)) return prev.filter((id) => id !== uid);
      if (maxSelect !== undefined && prev.length >= maxSelect) return prev;
      return [...prev, uid];
    });
  };

  const isSelectionValid =
    selectedUids.length >= minSelect &&
    (maxSelect === undefined || selectedUids.length <= maxSelect);

  const handleConfirm = async () => {
    if (!isSelectionValid || submitting) return;
    try {
      setSubmitting(true);
      const selected = sortedPlayers
        .filter((p) => selectedUids.includes(p.uid))
        .map((p) => ({ uid: p.uid, name: p.name || '未命名玩家', seat: p.seat ?? null }));
      await onConfirm(selected);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => !submitting && onClose()}
      maxWidth="max-w-md"
      bodyPad="px-5 pt-4 pb-3"
      showCloseButton
      title={<span className="text-amber-300 font-bold">{title}</span>}
    >
      <div className="space-y-3">
        <p className="text-xs text-stone-300 leading-relaxed">{description}</p>

        <div className="flex items-center justify-between text-xs">
          <span className="text-stone-400">
            已選擇 <strong className="text-amber-300">{selectedUids.length}</strong> 位玩家
            {maxSelect !== undefined && minSelect === maxSelect
              ? `（必須選擇 ${minSelect} 位）`
              : maxSelect !== undefined
                ? `（${minSelect}~${maxSelect} 位）`
                : `（至少 ${minSelect} 位）`}
          </span>
          <div className="flex gap-2">
            {maxSelect === undefined && (
              <button
                type="button"
                onClick={() => setSelectedUids(sortedPlayers.filter((p) => p.seat != null).map((p) => p.uid))}
                className="px-2 py-1 rounded bg-white/10 hover:bg-white/15 text-stone-200 transition-colors"
              >
                全選入座
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelectedUids([])}
              className="px-2 py-1 rounded bg-white/5 hover:bg-white/15 text-stone-400 hover:text-stone-200 transition-colors"
            >
              清除
            </button>
          </div>
        </div>

        <div className="space-y-1.5 max-h-64 overflow-y-auto custom-scrollbar pr-1">
          {sortedPlayers.map((p) => {
            const checked = selectedUids.includes(p.uid);
            const atLimit = !checked && maxSelect !== undefined && selectedUids.length >= maxSelect;
            return (
              <button
                key={p.uid}
                type="button"
                disabled={atLimit}
                onClick={() => toggleUid(p.uid)}
                className={`w-full text-left px-3 py-2 rounded-lg border text-sm flex items-center justify-between transition-colors ${
                  checked
                    ? 'bg-amber-600/25 border-amber-400 text-white'
                    : atLimit
                      ? 'bg-black/25 border-white/5 text-stone-500 cursor-not-allowed opacity-50'
                      : 'bg-black/40 border-white/10 text-stone-300 hover:bg-white/10'
                }`}
              >
                <span className="font-bold truncate">
                  {p.seat != null ? `${p.seat}號 ` : '旁觀者 '}
                  {p.name || '未命名玩家'}
                </span>
                <span
                  className={`w-5 h-5 rounded border flex items-center justify-center text-xs shrink-0 ${
                    checked
                      ? 'bg-amber-500 border-amber-300 text-black font-bold'
                      : 'border-white/25 text-transparent'
                  }`}
                >
                  ✓
                </span>
              </button>
            );
          })}
        </div>

        {(() => {
          const optionsList = checkboxOptions ?? (checkboxOption ? [checkboxOption] : []);
          if (optionsList.length === 0) return null;
          return (
            <div className="pt-1 flex flex-wrap items-center gap-2">
              {optionsList.map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  disabled={opt.disabled}
                  title={opt.tooltip}
                  onClick={() => {
                    if (!opt.disabled) opt.onChange(!opt.checked);
                  }}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors group ${
                    opt.disabled
                      ? 'bg-stone-900/50 border-white/10 text-stone-500 cursor-not-allowed opacity-55'
                      : opt.checked
                        ? 'bg-indigo-950/70 border-indigo-400/70 text-indigo-100 cursor-pointer'
                        : 'bg-indigo-950/30 border-indigo-400/30 text-indigo-200/80 hover:bg-indigo-950/50 hover:text-indigo-100 cursor-pointer'
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded border flex items-center justify-center text-[10px] shrink-0 transition-colors ${
                      opt.disabled
                        ? 'bg-stone-900 border-white/15 text-transparent'
                        : opt.checked
                          ? 'bg-indigo-500 border-indigo-300 text-white font-bold shadow-sm'
                          : 'bg-slate-900 border-indigo-400/40 text-transparent group-hover:border-indigo-300/70'
                    }`}
                  >
                    ✓
                  </span>
                  <span>{opt.label}</span>
                </button>
              ))}
            </div>
          );
        })()}

        <div className="flex justify-center pt-3 border-t border-white/10">
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!isSelectionValid || submitting}
            className="px-6 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:bg-amber-900/40 disabled:text-white/40 text-white text-sm font-bold transition-colors"
          >
            {submitting ? '發起中...' : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
};

const RPS_OPTIONS: { key: RpsChoice; label: string; Icon: React.FC<{ className?: string }> }[] = [
  { key: 'scissors', label: '剪刀', Icon: ScissorsIcon },
  { key: 'rock', label: '石頭', Icon: RockIcon },
  { key: 'paper', label: '布', Icon: PaperIcon },
];

const formatParticipantLabel = (p: ChatParticipantMeta) =>
  p.seat != null ? `${p.seat}號 ${p.name}` : p.name;

function resolveRpsDuel(
  p1: ChatParticipantMeta,
  c1: RpsChoice | undefined,
  p2: ChatParticipantMeta,
  c2: RpsChoice | undefined
): { winnerUid: string | null; text: string; tone: 'win' | 'draw' | 'none' } {
  if (!c1 && !c2) return { winnerUid: null, text: '雙方皆未出拳', tone: 'none' };
  if (c1 && !c2) return { winnerUid: p1.uid, text: `${formatParticipantLabel(p1)} 獲勝！`, tone: 'win' };
  if (!c1 && c2) return { winnerUid: p2.uid, text: `${formatParticipantLabel(p2)} 獲勝！`, tone: 'win' };
  if (c1 === c2) return { winnerUid: null, text: '平手！', tone: 'draw' };
  const p1Wins =
    (c1 === 'rock' && c2 === 'scissors') ||
    (c1 === 'scissors' && c2 === 'paper') ||
    (c1 === 'paper' && c2 === 'rock');
  const winner = p1Wins ? p1 : p2;
  return { winnerUid: winner.uid, text: `${formatParticipantLabel(winner)} 獲勝！`, tone: 'win' };
}

interface RpsGameCardProps {
  game: RpsGame;
  userUid: string;
  isHost?: boolean;
  compact?: boolean;
  onSelectChoice: (choice: RpsChoice) => void;
  onConfirmReveal?: () => void;
  onResetRound?: () => void;
  onCloseGame?: () => void;
}

export const RpsGameCard = ({
  game,
  userUid,
  isHost = false,
  compact = false,
  onSelectChoice,
  onConfirmReveal,
  onResetRound,
  onCloseGame,
}: RpsGameCardProps) => {
  const participants = Object.values(game.participants || {}).sort(
    (a, b) => (a.seat ?? 999) - (b.seat ?? 999)
  );
  const choices = game.choices || {};
  const isRevealed = Boolean(game.revealed);
  const isParticipant = Boolean(game.participants?.[userUid]);
  const myChoice = choices[userUid];
  const submittedCount = participants.filter((p) => Boolean(choices[p.uid])).length;
  const round = game.round || 1;

  if (compact) {
    const p1 = participants[0];
    const p2 = participants[1];
    const duel = p1 && p2 ? resolveRpsDuel(p1, choices[p1.uid], p2, choices[p2.uid]) : null;
    return (
      <div className="max-w-[85%] rounded-2xl px-3.5 py-2.5 border bg-slate-900/90 border-amber-500/45 shadow-md space-y-2 text-xs">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-amber-300 font-bold text-sm">
            <ScissorsIcon className="w-4 h-4 shrink-0" />
            <span>猜拳對決</span>
          </div>
          <span
            className={`px-2 py-0.5 rounded-full text-[11px] font-bold border shrink-0 ${
              isRevealed
                ? 'bg-emerald-950/80 border-emerald-400/50 text-emerald-300'
                : 'bg-amber-950/80 border-amber-400/50 text-amber-200'
            }`}
          >
            {isRevealed ? '已公開' : `出拳中 (${submittedCount}/${participants.length})`}
          </span>
        </div>

        <div className="border-t border-white/10 pt-1.5 space-y-1">
          {participants.map((p) => {
            const c = choices[p.uid];
            const opt = isRevealed ? RPS_OPTIONS.find((o) => o.key === c) : undefined;
            return (
              <div key={p.uid} className="flex items-center justify-between gap-3">
                <span className="text-stone-200 font-bold truncate">{formatParticipantLabel(p)}</span>
                {isRevealed ? (
                  opt ? (
                    <span className="inline-flex items-center gap-1 text-amber-300 font-bold shrink-0">
                      <opt.Icon className="w-3.5 h-3.5" />
                      <span>{opt.label}</span>
                    </span>
                  ) : (
                    <span className="text-stone-500 shrink-0">未出拳</span>
                  )
                ) : (
                  <span className={c ? 'text-amber-300/90 shrink-0' : 'text-stone-500 shrink-0'}>
                    {c ? '已出拳' : '尚未出拳'}
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {isRevealed && duel && (
          <div
            className={`border-t border-white/10 pt-1.5 text-center font-bold ${
              duel.tone === 'win'
                ? 'text-emerald-300'
                : duel.tone === 'draw'
                  ? 'text-amber-200'
                  : 'text-stone-400'
            }`}
          >
            {duel.text}
          </div>
        )}
      </div>
    );
  }

  const renderDuelBoxes = (
    p1: ChatParticipantMeta,
    p2: ChatParticipantMeta,
    winnerUid: string | null,
    showEmptyLabel: string,
    revealChoices: boolean
  ) => {
    const renderSide = (player: ChatParticipantMeta) => {
      const c = choices[player.uid];
      const canSeeChoice = revealChoices || isHost || player.uid === userUid;
      const opt = canSeeChoice ? RPS_OPTIONS.find((o) => o.key === c) : undefined;
      const hasSubmitted = Boolean(c);
      const isWinner = winnerUid === player.uid;
      const isLoser = winnerUid !== null && winnerUid !== player.uid;
      const statusLabel = opt
        ? opt.label
        : !canSeeChoice && hasSubmitted
          ? '已出拳'
          : showEmptyLabel;

      return (
        <div
          className={`flex-1 min-w-0 rounded-xl border p-3.5 flex flex-col items-center gap-2 transition-all ${
            isWinner
              ? 'bg-emerald-950/50 border-emerald-400/60 shadow-[0_0_16px_rgba(16,185,129,0.28)]'
              : isLoser
                ? 'bg-black/35 border-white/10 opacity-70'
                : 'bg-black/45 border-white/15'
          }`}
        >
          <span className="text-sm font-bold text-stone-200 truncate w-full text-center" title={formatParticipantLabel(player)}>
            {formatParticipantLabel(player)}
          </span>
          <div
            className={`w-24 h-24 rounded-full border-2 flex items-center justify-center ${
              opt
                ? isWinner
                  ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                  : 'bg-amber-500/15 border-amber-400/50 text-amber-300'
                : !canSeeChoice && hasSubmitted
                  ? 'bg-amber-500/10 border-amber-400/40 text-amber-300'
                  : 'bg-black/50 border-white/10 text-stone-500'
            }`}
          >
            {opt ? (
              <opt.Icon className="w-12 h-12" />
            ) : !canSeeChoice && hasSubmitted ? (
              <span className="text-2xl font-bold">✓</span>
            ) : (
              <span className="text-3xl font-bold">?</span>
            )}
          </div>
          <span
            className={`text-sm font-bold ${
              opt
                ? isWinner
                  ? 'text-emerald-300'
                  : 'text-amber-200'
                : !canSeeChoice && hasSubmitted
                  ? 'text-amber-300/90'
                  : 'text-stone-500'
            }`}
          >
            {statusLabel}
          </span>
        </div>
      );
    };

    return (
      <div className="flex items-stretch gap-3">
        {renderSide(p1)}
        <div className="flex items-center justify-center shrink-0">
          <span className="text-sm font-black tracking-widest text-amber-400/80">VS</span>
        </div>
        {renderSide(p2)}
      </div>
    );
  };

  return (
    <div className="w-full sm:w-[480px] max-w-full rounded-2xl px-6 py-5 border bg-slate-900/95 border-amber-500/45 shadow-2xl space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-amber-300 font-bold text-base">
          <ScissorsIcon className="w-5 h-5 shrink-0" />
          <span>猜拳對決{round > 1 ? ` · 第 ${round} 局` : ''}</span>
        </div>
        <span
          className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${
            isRevealed
              ? 'bg-emerald-950/80 border-emerald-400/50 text-emerald-300'
              : 'bg-amber-950/80 border-amber-400/50 text-amber-200'
          }`}
        >
          {isRevealed ? '已公開' : `出拳中 (${submittedCount}/${participants.length})`}
        </span>
      </div>

      {!isRevealed ? (
        <div className="space-y-3 pt-2 border-t border-white/10">
          {participants.length === 2 &&
            renderDuelBoxes(participants[0], participants[1], null, '尚未出拳', false)}

          {/* 參與玩家選擇出拳 */}
          {isParticipant && (
            <div className="grid grid-cols-3 gap-3 pt-1">
              {RPS_OPTIONS.map(({ key, label, Icon }) => {
                const selected = myChoice === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onSelectChoice(key)}
                    className={`py-4 px-3 rounded-xl border flex flex-col items-center gap-2 text-sm font-bold transition-all ${
                      selected
                        ? 'bg-amber-300/35 border-amber-300 text-amber-50 shadow-md scale-[1.03]'
                        : 'bg-amber-100/15 border-amber-300/35 text-amber-100 hover:bg-amber-200/25 hover:border-amber-300/70'
                    }`}
                  >
                    <Icon className="w-10 h-10" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* 說書人確認公開按鈕 */}
          {isHost && onConfirmReveal && (
            <div className="flex justify-center pt-1">
              <button
                type="button"
                onClick={onConfirmReveal}
                className="px-6 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-sm font-bold shadow transition-colors"
              >
                確認公開
              </button>
            </div>
          )}

          {!isHost && !isParticipant && (
            <div className="text-xs text-stone-400 text-center">
              等待雙方出拳與說書人確認…
            </div>
          )}
        </div>
      ) : participants.length === 2 ? (
        (() => {
          const [p1, p2] = participants;
          const duel = resolveRpsDuel(p1, choices[p1.uid], p2, choices[p2.uid]);

          return (
            <div className="space-y-3 pt-2 border-t border-white/10">
              {renderDuelBoxes(p1, p2, duel.winnerUid, '未出拳', true)}
              <div
                className={`w-full py-2.5 px-3 rounded-xl border text-center text-base font-bold ${
                  duel.tone === 'win'
                    ? 'bg-emerald-950/70 border-emerald-400/50 text-emerald-200'
                    : duel.tone === 'draw'
                      ? 'bg-amber-950/70 border-amber-400/50 text-amber-200'
                      : 'bg-black/50 border-white/10 text-stone-400'
                }`}
              >
                {duel.text}
              </div>
              {isHost && (onResetRound || onCloseGame) && (
                <div className="flex items-center justify-center gap-3 pt-1">
                  {onResetRound && (
                    <button
                      type="button"
                      onClick={onResetRound}
                      className="min-w-[112px] px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 text-white text-sm font-bold transition-colors"
                    >
                      再來一次
                    </button>
                  )}
                  {onCloseGame && (
                    <button
                      type="button"
                      onClick={onCloseGame}
                      className="min-w-[112px] px-5 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 border border-white/15 text-stone-200 text-sm font-bold transition-colors"
                    >
                      結束猜拳
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })()
      ) : (
        <div className="space-y-1.5 pt-1 border-t border-white/10">
          {participants.map((p) => {
            const c = choices[p.uid];
            const opt = RPS_OPTIONS.find((o) => o.key === c);
            return (
              <div
                key={p.uid}
                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-black/45 border border-white/10 text-xs"
              >
                <span className="text-stone-200 font-bold truncate">
                  {formatParticipantLabel(p)}
                </span>
                {opt ? (
                  <span className="inline-flex items-center gap-1.5 text-amber-300 font-bold shrink-0">
                    <opt.Icon className="w-4 h-4" />
                    <span>{opt.label}</span>
                  </span>
                ) : (
                  <span className="text-stone-500 shrink-0">未出拳</span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface SecretVoteCardProps {
  vote: SecretVote;
  userUid: string;
  isHost?: boolean;
  compact?: boolean;
  onSelectTarget: (targetUid: string) => void;
  onConfirmReveal?: () => void;
  onResetRound?: () => void;
  onCloseVote?: () => void;
}

export const SecretVoteCard = ({
  vote,
  userUid,
  isHost = false,
  compact = false,
  onSelectTarget,
  onConfirmReveal,
  onResetRound,
  onCloseVote,
}: SecretVoteCardProps) => {
  const participants = Object.values(vote.participants || {}).sort(
    (a, b) => (a.seat ?? 999) - (b.seat ?? 999)
  );
  const candidatesMap = vote.candidates || vote.participants || {};
  const candidates = Object.values(candidatesMap).sort(
    (a, b) => (a.seat ?? 999) - (b.seat ?? 999)
  );
  const votesMap = vote.votes || {};
  const isRevealed = Boolean(vote.revealed);
  const showTally = vote.showTally !== false;
  const showBallots = showTally && Boolean(vote.showBallots);
  const canViewTally = showTally || isHost || vote.hostUid === userUid;
  const isParticipant = Boolean(vote.participants?.[userUid]);
  const myTargetUid = votesMap[userUid];
  const votedCount = participants.filter((p) => Boolean(votesMap[p.uid])).length;
  const round = vote.round || 1;

  const tally = new Map<string, number>();
  if (isRevealed) {
    participants.forEach((p) => {
      const target = votesMap[p.uid];
      if (target) {
        tally.set(target, (tally.get(target) || 0) + 1);
      }
    });
  }

  return (
    <div
      className={
        compact
          ? 'max-w-[85%] rounded-2xl px-3.5 py-2.5 border bg-slate-900/90 border-indigo-400/45 shadow-md space-y-2 text-xs'
          : 'w-full sm:w-[440px] max-w-full rounded-2xl px-5 py-4 border bg-slate-900/95 border-indigo-400/45 shadow-2xl space-y-3.5'
      }
    >
      <div className="flex items-center justify-between gap-2">
        <div className={`flex items-center gap-1.5 text-indigo-300 font-bold ${compact ? 'text-sm' : 'text-base'}`}>
          <SecretVoteIcon className={compact ? 'w-4 h-4 shrink-0' : 'w-5 h-5 shrink-0'} />
          <span>秘密投票{round > 1 ? ` · 第 ${round} 局` : ''}</span>
        </div>
        <span
          className={`px-2.5 py-0.5 rounded-full text-xs font-bold border shrink-0 ${
            isRevealed
              ? 'bg-emerald-950/80 border-emerald-400/50 text-emerald-300'
              : 'bg-indigo-950/80 border-indigo-400/50 text-indigo-200'
          }`}
        >
          {isRevealed ? '已公開' : `投票中 (${votedCount}/${participants.length})`}
        </span>
      </div>

      {!isRevealed ? (
        <div className="space-y-3 pt-2 border-t border-white/10">
          {/* 所有人都看得到誰能投票（非投票者不可點擊；投票對象為全場玩家） */}
          {compact ? (
            <div className="space-y-1">
              {participants.map((p) => {
                const hasVoted = Boolean(votesMap[p.uid]);
                return (
                  <div key={p.uid} className="flex items-center justify-between gap-3">
                    <span className="text-stone-200 font-bold truncate">{formatParticipantLabel(p)}</span>
                    <span className={hasVoted ? 'text-indigo-300/90 shrink-0' : 'text-stone-500 shrink-0'}>
                      {hasVoted ? '已投票' : '未投票'}
                    </span>
                  </div>
                );
              })}
            </div>
          ) : (
            <>
              <div className="text-xs text-stone-300">
                {isParticipant ? '請選擇你要秘密投票的對象（全場玩家）：' : '本次可投票玩家（投票內容保密中）：'}
              </div>
              {isParticipant ? (
                <div className="grid grid-cols-2 gap-2 max-h-56 overflow-y-auto custom-scrollbar pr-0.5">
                  {candidates.map((candidate) => {
                    const selected = myTargetUid === candidate.uid;
                    return (
                      <button
                        key={candidate.uid}
                        type="button"
                        onClick={() => onSelectTarget(candidate.uid)}
                        className={`px-3 py-2 rounded-xl border text-xs font-bold truncate text-left transition-colors ${
                          selected
                            ? 'bg-indigo-600/45 border-indigo-400 text-white shadow'
                            : 'bg-black/45 border-white/15 text-stone-200 hover:bg-white/10 hover:border-indigo-400/50'
                        }`}
                        title={formatParticipantLabel(candidate)}
                      >
                        {formatParticipantLabel(candidate)}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2 max-h-56 overflow-y-auto custom-scrollbar pr-0.5">
                  {participants.map((voter) => {
                    const hasVoted = Boolean(votesMap[voter.uid]);
                    return (
                      <div
                        key={voter.uid}
                        className="px-3 py-2 rounded-xl border bg-black/40 border-white/10 text-xs flex items-center justify-between gap-1.5"
                        title={formatParticipantLabel(voter)}
                      >
                        <span className="text-stone-200 font-bold truncate">
                          {formatParticipantLabel(voter)}
                        </span>
                        <span className={`text-[11px] shrink-0 ${hasVoted ? 'text-indigo-300' : 'text-stone-500'}`}>
                          {hasVoted ? '✓' : '…'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {isParticipant && myTargetUid && (
                <div className="text-xs text-indigo-200/90 text-center">
                  已秘密投票（{formatParticipantLabel(candidatesMap[myTargetUid] || { uid: myTargetUid, name: '未知' })}），公開前可更改
                </div>
              )}

              {isHost && onConfirmReveal && (
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={onConfirmReveal}
                    className="px-6 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold shadow transition-colors"
                  >
                    確認公開
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      ) : (
        <div className="space-y-2.5 pt-2 border-t border-white/10">
          {canViewTally ? (
            tally.size > 0 && (
              <div className="space-y-1.5">
                {!showTally && (
                  <div className="text-[11px] text-amber-300/90 font-bold">
                    僅說書人可見得票數（玩家端已隱藏）
                  </div>
                )}
                <div className="flex flex-wrap gap-1.5">
                  {[...tally.entries()]
                    .sort((a, b) => b[1] - a[1])
                    .map(([targetUid, count]) => {
                      const target = candidatesMap[targetUid];
                      return (
                        <span
                          key={targetUid}
                          className="px-2 py-0.5 rounded bg-indigo-950/80 border border-indigo-400/40 text-indigo-200 text-[11px] font-bold"
                        >
                          {target ? formatParticipantLabel(target) : targetUid}：{count} 票
                        </span>
                      );
                    })}
                </div>
              </div>
            )
          ) : (
            <div className="px-2.5 py-1.5 rounded-lg bg-indigo-950/40 border border-indigo-400/25 text-indigo-200/80 text-[11px] text-center font-bold">
              得票數不公開（僅說書人可見）
            </div>
          )}
          <div className="space-y-1">
            {participants.map((p) => {
              const targetUid = votesMap[p.uid];
              const target = targetUid ? candidatesMap[targetUid] : undefined;
              return (
                <div
                  key={p.uid}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-black/45 border border-white/10 text-xs"
                >
                  <span className="text-stone-200 font-bold truncate">
                    {formatParticipantLabel(p)}
                  </span>
                  <span className="text-stone-400 shrink-0">➔</span>
                  {showBallots ? (
                    <span className={`font-bold truncate ${target ? 'text-indigo-300' : 'text-stone-500'}`}>
                      {target ? formatParticipantLabel(target) : '未投票'}
                    </span>
                  ) : (
                    <span className="font-bold text-stone-400 shrink-0">不公開</span>
                  )}
                </div>
              );
            })}
          </div>
          {!compact && isHost && (onResetRound || onCloseVote) && (
            <div className="flex items-center justify-center gap-3 pt-1">
              {onResetRound && (
                <button
                  type="button"
                  onClick={onResetRound}
                  className="min-w-[112px] px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-bold transition-colors"
                >
                  再來一次
                </button>
              )}
              {onCloseVote && (
                <button
                  type="button"
                  onClick={onCloseVote}
                  className="min-w-[112px] px-5 py-2 rounded-xl bg-stone-800 hover:bg-stone-700 border border-white/15 text-stone-200 text-sm font-bold transition-colors"
                >
                  結束投票
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
