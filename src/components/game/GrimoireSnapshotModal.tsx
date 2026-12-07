import { useState } from 'react';
import { Modal } from '../common/Modal';
import { RoleIcon } from '../common/RoleIcon';
import { GrimoireTomeIcon } from '../common/CthulhuIcons';
import { findRoleByNameOrId } from '../../lib/battleReportUtils';
import type { Script } from '../../data/types';

export interface GrimoireSnapshotToken {
  text?: string;
  image?: string;
  type?: string;
  roleId?: string;
}

export interface GrimoireSnapshotSeat {
  seat: number;
  playerName?: string;
  isAlive: boolean;
  hasGhostVote?: boolean;
  roleId?: string | null;
  roleName?: string;
  roleTeam?: string;
  tokens?: GrimoireSnapshotToken[];
}

export interface GrimoireSnapshot {
  capturedAt: number;
  gameTimeLabel: string;
  scriptName: string;
  seatCount: number;
  seats: GrimoireSnapshotSeat[];
  bluffs: { roleId?: string | null; roleName?: string }[];
  battleReport: string;
}

interface GrimoireSnapshotModalProps {
  isOpen: boolean;
  onClose: () => void;
  snapshot: GrimoireSnapshot | null;
  script?: Script;
}

const getTeamBorderClass = (team?: string): string => {
  switch (team) {
    case 'townsfolk':
    case 'outsider':
      return 'border-sky-500/40 bg-sky-950/20';
    case 'minion':
    case 'demon':
      return 'border-rose-500/45 bg-rose-950/25';
    case 'traveler':
      return 'border-purple-500/45 bg-purple-950/20';
    default:
      return 'border-white/15 bg-black/40';
  }
};

const getTeamTextClass = (team?: string): string => {
  switch (team) {
    case 'townsfolk':
      return 'text-sky-300';
    case 'outsider':
      return 'text-cyan-300';
    case 'minion':
      return 'text-orange-300';
    case 'demon':
      return 'text-rose-400';
    case 'traveler':
      return 'text-purple-300';
    default:
      return 'text-stone-300';
  }
};

/**
 * 唯讀魔典快照檢視視窗（供間諜等角色查看說書人傳送的當前魔典與詳細文字戰報）
 */
export const GrimoireSnapshotModal = ({
  isOpen,
  onClose,
  snapshot,
  script,
}: GrimoireSnapshotModalProps) => {
  const [activeTab, setActiveTab] = useState<'grimoire' | 'report'>('grimoire');
  const [copied, setCopied] = useState(false);

  if (!snapshot) return null;

  const seats = Array.isArray(snapshot.seats) ? snapshot.seats : [];
  const bluffs = Array.isArray(snapshot.bluffs) ? snapshot.bluffs : [];

  const capturedTimeStr = new Date(snapshot.capturedAt).toLocaleTimeString('zh-TW', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const handleCopyReport = async () => {
    try {
      await navigator.clipboard.writeText(snapshot.battleReport);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="max-w-4xl"
      fullBleedOnMobile
      bodyPad="p-4 sm:p-6"
      title={
        <div className="flex items-center gap-2.5 flex-wrap">
          <GrimoireTomeIcon className="w-5 h-5 text-amber-400 shrink-0" />
          <span className="text-amber-300 font-bold">魔典</span>
          <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-400/30 text-amber-200 text-xs font-bold">
            {snapshot.gameTimeLabel}
          </span>
          <span className="text-xs text-stone-400 font-normal">
            {snapshot.scriptName} · {capturedTimeStr}
          </span>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {/* 分頁切換 */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-2">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('grimoire')}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-bold transition-colors ${
                activeTab === 'grimoire'
                  ? 'bg-amber-600/80 text-white border border-amber-400/50 shadow-sm'
                  : 'bg-black/40 text-stone-400 border border-white/10 hover:text-white'
              }`}
            >
              當前魔典
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('report')}
              className={`px-3.5 py-1.5 rounded-lg text-sm font-bold transition-colors ${
                activeTab === 'report'
                  ? 'bg-amber-600/80 text-white border border-amber-400/50 shadow-sm'
                  : 'bg-black/40 text-stone-400 border border-white/10 hover:text-white'
              }`}
            >
              詳細記錄
            </button>
          </div>
          {activeTab === 'report' && (
            <button
              type="button"
              onClick={handleCopyReport}
              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-stone-800 hover:bg-stone-700 border border-white/15 text-amber-200 transition-colors"
            >
              {copied ? '✓ 已複製' : '複製戰報'}
            </button>
          )}
        </div>

        {activeTab === 'grimoire' ? (
          <div className="space-y-4">
            {/* 座位魔典網格 */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {seats.map((seatItem) => {
                const role = seatItem.roleId ? findRoleByNameOrId(seatItem.roleId, script) : undefined;
                const roleName = seatItem.roleName || role?.name || '未分配';
                const roleTeam = seatItem.roleTeam || role?.type;
                const tokens = seatItem.tokens || [];

                return (
                  <div
                    key={seatItem.seat}
                    className={`rounded-xl border p-2.5 flex flex-col gap-2 transition-colors ${getTeamBorderClass(roleTeam)} ${
                      !seatItem.isAlive ? 'opacity-75' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="px-1.5 py-0.5 rounded bg-black/60 border border-white/15 text-amber-300 font-mono text-xs font-bold">
                        {seatItem.seat}號
                      </span>
                      <div className="flex items-center gap-1">
                        {!seatItem.isAlive && (
                          <span className="px-1.5 py-0.5 rounded bg-stone-800/90 border border-stone-600/60 text-stone-300 text-[10px] font-bold">
                            死亡
                          </span>
                        )}
                        {!seatItem.isAlive && seatItem.hasGhostVote && (
                          <span className="px-1.5 py-0.5 rounded bg-indigo-950/90 border border-indigo-400/50 text-indigo-200 text-[10px] font-bold">
                            幽靈票
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 min-w-0">
                      {role ? (
                        <RoleIcon
                          icon={role.icon}
                          className={`w-10 h-10 shrink-0 ${!seatItem.isAlive ? 'grayscale opacity-75' : ''}`}
                        />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-black/50 border border-white/10 flex items-center justify-center text-stone-500 text-xs shrink-0">
                          ?
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className={`text-sm font-bold truncate ${getTeamTextClass(roleTeam)}`}>
                          {roleName}
                        </div>
                        <div className="text-xs text-stone-400 truncate">
                          {seatItem.playerName || '空座位'}
                        </div>
                      </div>
                    </div>

                    {tokens.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1 border-t border-white/10">
                        {tokens.map((tok, idx) => (
                          <span
                            key={idx}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-black/60 border border-amber-500/30 text-amber-200 text-[11px] leading-tight"
                          >
                            {tok.image && (
                              <img src={tok.image} alt="" className="w-3.5 h-3.5 object-contain shrink-0" />
                            )}
                            <span className="truncate max-w-[110px]">{tok.text || '標記'}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* 惡魔偽裝 */}
            {bluffs.length > 0 && (
              <div className="rounded-xl border border-rose-500/30 bg-rose-950/20 p-3">
                <div className="text-xs font-bold text-rose-300 mb-2 tracking-wider">惡魔偽裝</div>
                <div className="flex flex-wrap gap-2">
                  {bluffs.map((b, idx) => {
                    const role = b.roleId ? findRoleByNameOrId(b.roleId, script) : undefined;
                    return (
                      <div
                        key={idx}
                        className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-black/50 border border-white/10"
                      >
                        {role && <RoleIcon icon={role.icon} className="w-6 h-6 shrink-0" />}
                        <span className="text-xs font-bold text-stone-200">
                          {b.roleName || role?.name || '未指定'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="rounded-xl border border-amber-500/25 bg-black/60 p-4 max-h-[60vh] overflow-y-auto custom-scrollbar">
            <pre className="text-xs sm:text-sm text-stone-200 whitespace-pre-wrap break-words font-sans leading-relaxed">
              {snapshot.battleReport || '（尚無戰報紀錄）'}
            </pre>
          </div>
        )}
      </div>
    </Modal>
  );
};
