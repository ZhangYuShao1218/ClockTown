import { useState, useMemo, useEffect } from "react";
import { Modal } from "../common/Modal";

export interface ChannelPlayerOption {
  uid: string;
  name: string;
  seat?: number | null;
  isAlive?: boolean;
}

interface CreateChannelModalProps {
  isOpen: boolean;
  onClose: () => void;
  players: ChannelPlayerOption[];
  hostUid?: string;
  onCreate: (name: string, selectedUids: string[], memberSummary: string) => Promise<void>;
}

const formatPlayerLabel = (p: ChannelPlayerOption): string =>
  p.seat != null ? `${p.seat}號 ${p.name || '未命名玩家'}` : `旁觀者 ${p.name || '未命名玩家'}`;

export const CreateChannelModal = ({
  isOpen,
  onClose,
  players,
  hostUid,
  onCreate,
}: CreateChannelModalProps) => {
  const [channelName, setChannelName] = useState("");
  const [selectedUids, setSelectedUids] = useState<string[]>([]);
  const [isCreating, setIsCreating] = useState(false);

  // 每次開啟重置表單狀態
  useEffect(() => {
    if (isOpen) {
      setChannelName("");
      setSelectedUids([]);
      setIsCreating(false);
    }
  }, [isOpen]);

  const sortedPlayers = useMemo(() => {
    const candidates = players.filter((p) => p.uid && p.uid !== hostUid);
    return [...candidates].sort((a, b) => {
      const aHasSeat = a.seat != null;
      const bHasSeat = b.seat != null;
      if (aHasSeat && bHasSeat) return (a.seat as number) - (b.seat as number);
      if (aHasSeat) return -1;
      if (bHasSeat) return 1;
      return (a.name || "").localeCompare(b.name || "", "zh-Hant");
    });
  }, [players, hostUid]);

  const toggleUid = (uid: string) => {
    setSelectedUids((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  };

  const selectAll = () => {
    setSelectedUids(sortedPlayers.map((p) => p.uid));
  };

  const clearAll = () => {
    setSelectedUids([]);
  };

  const selectedPlayers = useMemo(
    () => sortedPlayers.filter((p) => selectedUids.includes(p.uid)),
    [sortedPlayers, selectedUids]
  );

  const defaultName = useMemo(() => {
    if (selectedPlayers.length === 0) return "";
    const labels = selectedPlayers.slice(0, 3).map((p) =>
      p.seat != null ? `${p.seat}號` : p.name
    );
    return selectedPlayers.length > 3
      ? `${labels.join("、")} 等${selectedPlayers.length}人`
      : labels.join("、");
  }, [selectedPlayers]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedUids.length === 0 || isCreating) return;

    const finalName = channelName.trim() || defaultName || "秘密頻道";
    const memberSummary = selectedPlayers.map(formatPlayerLabel).join("、");

    try {
      setIsCreating(true);
      await onCreate(finalName, selectedUids, memberSummary);
      onClose();
    } catch (err) {
      console.error("建立聊天頻道失敗:", err);
      alert("建立聊天頻道失敗，請稍後再試。");
    } finally {
      setIsCreating(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="建立聊天頻道"
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-xs font-bold text-amber-300/90 tracking-wider mb-1.5">
            頻道名稱（選填）
          </label>
          <input
            type="text"
            value={channelName}
            onChange={(e) => setChannelName(e.target.value)}
            maxLength={32}
            placeholder={defaultName ? `預設：${defaultName}` : "例如：雙胞胎頻道、私密會議"}
            className="w-full bg-slate-950/80 border border-white/15 rounded-lg px-3 py-2 text-sm text-white placeholder-white/30 focus:outline-none focus:border-amber-400/70 transition-colors duration-200"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-bold text-amber-300/90 tracking-wider">
              選擇參與玩家（已選 {selectedUids.length} 人）
            </span>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={selectAll}
                disabled={sortedPlayers.length === 0}
                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 transition-colors duration-200 disabled:opacity-40"
              >
                全選
              </button>
              <button
                type="button"
                onClick={clearAll}
                disabled={selectedUids.length === 0}
                className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-white/10 transition-colors duration-200 disabled:opacity-40"
              >
                清除
              </button>
            </div>
          </div>

          {sortedPlayers.length === 0 ? (
            <div className="py-6 text-center text-sm text-white/40 bg-black/30 rounded-lg border border-white/10">
              目前房間內沒有其他玩家
            </div>
          ) : (
            <div className="max-h-60 overflow-y-auto custom-scrollbar grid grid-cols-1 sm:grid-cols-2 gap-2 p-2 bg-black/30 rounded-lg border border-white/10">
              {sortedPlayers.map((player) => {
                const isSelected = selectedUids.includes(player.uid);
                return (
                  <button
                    key={player.uid}
                    type="button"
                    onClick={() => toggleUid(player.uid)}
                    className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-left transition-colors duration-200 ${
                      isSelected
                        ? "bg-amber-600/25 border-amber-400/70 text-amber-100 shadow-sm"
                        : "bg-slate-800/70 hover:bg-slate-800 border-white/10 text-slate-200"
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors duration-200 ${
                        isSelected
                          ? "bg-amber-500 border-amber-400 text-slate-950"
                          : "bg-slate-950 border-white/25"
                      }`}
                    >
                      {isSelected && (
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </span>
                    <span className="truncate text-sm font-medium">
                      {player.seat != null ? (
                        <>
                          <span className="text-amber-300 font-bold mr-1">{player.seat}.</span>
                          {player.name}
                        </>
                      ) : (
                        <span className="text-slate-300">旁觀者 - {player.name}</span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2 border-t border-white/10">
          <button
            type="button"
            onClick={onClose}
            disabled={isCreating}
            className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-bold border border-white/10 transition-colors duration-200"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={selectedUids.length === 0 || isCreating}
            className="px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:bg-amber-900/40 disabled:text-white/40 text-slate-950 text-sm font-bold shadow-md transition-colors duration-200"
          >
            {isCreating ? "建立中..." : "建立頻道"}
          </button>
        </div>
      </form>
    </Modal>
  );
};
