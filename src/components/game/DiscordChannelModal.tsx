import React, { useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  Crown,
  Filter,
  Headphones,
  Loader2,
  RefreshCw,
  Settings2,
  Unlink,
  Users,
  Volume2,
} from "lucide-react";
import { useDiscordChannels } from "../../hooks/useDiscordChannels";
import { Modal } from "../common/Modal";

interface DiscordChannelModalProps {
  roomId: string;
  isHost: boolean;
  mySeat: number | null;
  seatCount: number;
  isOpen: boolean;
  onClose: () => void;
}

export const DiscordChannelModal: React.FC<DiscordChannelModalProps> = ({
  roomId,
  isHost,
  mySeat,
  seatCount,
  isOpen,
  onClose,
}) => {
  const {
    binding,
    selectedGuild,
    channels,
    availableChannels,
    allMembers,
    storytellerDiscordId,
    seatMap,
    isSyncing,
    isMoving,
    movingChannelId,
    feedback,
    clearFeedback,
    selectStorytellerDiscordId,
    updateSeatMapping,
    toggleAllowedChannel,
    resetAllowedChannels,
    unbindDiscord,
    refreshChannels,
    moveToChannel,
    moveAllToChannel,
    getChannelMembers,
    findMyCurrentChannelId,
  } = useDiscordChannels({
    roomId,
    isHost,
    mySeat,
    isOpen,
  });

  const [activeHostPanel, setActiveHostPanel] = useState<"none" | "mapping" | "filter">("none");
  const [copiedCmd, setCopiedCmd] = useState(false);

  if (!isOpen) return null;

  const myCurrentChannelId = findMyCurrentChannelId();
  const storytellerMember = allMembers.find((m) => m.id === storytellerDiscordId) || null;
  const bindCommand = `/clocktown bind ${roomId}`;

  const findAutoMatchedMember = (seatNum: number) =>
    allMembers.find((m) => m.seatNumber === seatNum) || null;

  const handleCopyCommand = () => {
    void navigator.clipboard.writeText(bindCommand).then(() => {
      setCopiedCmd(true);
      window.setTimeout(() => setCopiedCmd(false), 2000);
    });
  };

  const allowedSet =
    Array.isArray(binding?.allowedChannelIds) && binding.allowedChannelIds.length > 0
      ? new Set(binding.allowedChannelIds)
      : null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2 text-indigo-300 drop-shadow-[0_4px_8px_rgba(0,0,0,0.9)]">
          <Headphones className="w-5 h-5 text-indigo-400 shrink-0" />
          <span>DC 語音頻道</span>
        </span>
      }
      maxWidth="max-w-[92vw] sm:max-w-[360px]"
      bodyPad="p-3.5 sm:p-4"
      positionClass="items-start justify-center pt-14 lg:items-start lg:justify-end lg:pt-16 lg:pr-4"
      noOverlay={true}
      draggable={true}
      resizable={true}
      minimizable={true}
      closeOnBackdropClick={false}
      showCloseButton={true}
      contentClass="bg-slate-950/92 border-indigo-500/40"
    >
      <div className="flex flex-col flex-1 min-h-0 max-h-[68vh] sm:max-h-[70vh] gap-2.5 text-sm">
        {!binding ? (
          /* 尚未透過 DC 指令綁定房間 */
          <div className="bg-black/50 border border-white/15 rounded-lg p-4 space-y-3 text-xs leading-relaxed">
            <div className="flex items-center gap-2 text-amber-300 font-bold text-sm">
              <Headphones className="w-4 h-4 shrink-0" />
              <span>尚未綁定 Discord 語音頻道</span>
            </div>
            <p className="text-white/75">
              請在 Discord 伺服器輸入斜線指令（先打 <code className="text-indigo-300">/clocktown</code> 點選 <code className="text-indigo-300">bind</code>，再填入房間代碼）：
            </p>
            <div className="flex items-center gap-2 bg-slate-900 border border-indigo-400/40 rounded-lg px-2.5 py-2">
              <code className="flex-1 font-mono text-indigo-200 select-all truncate">
                {bindCommand}
              </code>
              <button
                type="button"
                onClick={handleCopyCommand}
                className="px-2 py-1 rounded bg-indigo-500/25 hover:bg-indigo-500/40 border border-indigo-400/40 text-indigo-100 flex items-center gap-1 shrink-0 transition-colors"
              >
                {copiedCmd ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedCmd ? "已複製" : "複製"}</span>
              </button>
            </div>
            <div className="bg-white/5 border border-white/10 rounded-lg p-2.5 space-y-1.5 text-[11px] text-white/75">
              <div className="font-bold text-amber-200/90">📌 說書人如何只綁定特定「語音分類」？</div>
              <div>
                <span className="text-indigo-300 font-semibold">方法 1（自動）：</span>
                直接在該遊戲分類底下的文字頻道輸入指令，系統會自動綁定該分類的所有語音房。
              </div>
              <div>
                <span className="text-indigo-300 font-semibold">方法 2（手動指定）：</span>
                打指令時多點選 <code className="text-indigo-200">category</code> 參數，從清單選擇要綁定的語音分類名稱。
              </div>
              <div className="text-white/50">
                ※ 綁定後也可在視窗內用「頻道篩選」勾選只顯示哪些私聊房。
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* 伺服器連線狀態與操作列 */}
            <div className="flex flex-col gap-2 bg-black/45 border border-white/10 rounded-lg p-2.5 shrink-0">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2 h-2 rounded-full shrink-0 bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]" />
                  <span className="text-xs font-semibold text-white/85 truncate">
                    {selectedGuild?.name || "已綁定 Discord"}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={isSyncing}
                    onClick={() => void refreshChannels()}
                    title="立即向 Discord 同步最新頻道與成員位置"
                    className="px-2 py-1 rounded bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-400/40 text-indigo-200 text-xs flex items-center gap-1 transition-colors disabled:opacity-40"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin" : ""}`} />
                    <span>同步</span>
                  </button>
                  {isHost && (
                    <button
                      type="button"
                      onClick={() => void unbindDiscord()}
                      title="解除此房間的 Discord 綁定"
                      className="p-1 rounded bg-rose-500/15 hover:bg-rose-500/30 border border-rose-400/30 text-rose-200 transition-colors"
                    >
                      <Unlink className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* 身份對應列 */}
              {isHost ? (
                <div className="flex flex-col gap-1.5 pt-1.5 border-t border-white/10">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-amber-300/90 flex items-center gap-1 shrink-0">
                      <Crown className="w-3.5 h-3.5" />
                      說書人 DC：
                    </span>
                    <select
                      value={storytellerDiscordId || ""}
                      onChange={(e) => void selectStorytellerDiscordId(e.target.value || null)}
                      className="flex-1 min-w-0 bg-slate-900/90 border border-white/20 rounded px-2 py-1 text-xs text-white/90 focus:outline-none focus:border-amber-400"
                    >
                      <option value="">請點選您的 DC 名稱...</option>
                      {allMembers.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.displayName}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center justify-between gap-1.5">
                    {storytellerMember ? (
                      <span className="text-[11px] text-emerald-300/80 flex items-center gap-1 truncate">
                        <Check className="w-3 h-3 shrink-0" />
                        <span className="truncate">{storytellerMember.displayName}</span>
                      </span>
                    ) : (
                      <span className="text-[11px] text-white/45 truncate">管理對應與私聊房</span>
                    )}

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setActiveHostPanel((p) => (p === "filter" ? "none" : "filter"))
                        }
                        className={`text-[11px] px-2 py-0.5 rounded border flex items-center gap-1 transition-colors ${
                          activeHostPanel === "filter"
                            ? "bg-indigo-500/30 border-indigo-400/50 text-indigo-100"
                            : "bg-white/5 hover:bg-white/15 border-white/15 text-white/80"
                        }`}
                      >
                        <Filter className="w-3 h-3" />
                        <span>頻道篩選</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setActiveHostPanel((p) => (p === "mapping" ? "none" : "mapping"))
                        }
                        className={`text-[11px] px-2 py-0.5 rounded border flex items-center gap-1 transition-colors ${
                          activeHostPanel === "mapping"
                            ? "bg-amber-500/30 border-amber-400/50 text-amber-100"
                            : "bg-white/5 hover:bg-white/15 border-white/15 text-white/80"
                        }`}
                      >
                        <Settings2 className="w-3 h-3" />
                        <span>座位</span>
                        {activeHostPanel === "mapping" ? (
                          <ChevronUp className="w-3 h-3" />
                        ) : (
                          <ChevronDown className="w-3 h-3" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-white/10 text-xs">
                  <span className="text-white/60">目前對應座位：</span>
                  {mySeat !== null ? (
                    <span className="px-2 py-0.5 rounded bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 font-bold tracking-wider">
                      {String(mySeat).padStart(2, "0")} 號
                    </span>
                  ) : (
                    <span className="text-amber-300/80">尚未入座（請先入座）</span>
                  )}
                </div>
              )}
            </div>

            {/* 說書人：頻道顯示篩選（只勾選作為私聊/遊戲用的頻道） */}
            {isHost && activeHostPanel === "filter" && (
              <div className="bg-black/55 border border-indigo-500/30 rounded-lg p-2.5 space-y-1.5 max-h-44 overflow-y-auto custom-scrollbar shrink-0">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-[11px] text-indigo-200/85 font-semibold">
                    勾選要開放給本房間的語音頻道
                  </span>
                  {allowedSet && (
                    <button
                      type="button"
                      onClick={() => void resetAllowedChannels()}
                      className="text-[10px] text-amber-300 hover:underline"
                    >
                      全選重設
                    </button>
                  )}
                </div>
                {availableChannels.length === 0 ? (
                  <div className="text-xs text-white/50 py-2">請先點擊「同步」載入頻道清單</div>
                ) : (
                  availableChannels.map((ch) => {
                    const checked = !allowedSet || allowedSet.has(ch.id);
                    return (
                      <label
                        key={ch.id}
                        className="flex items-center gap-2 text-xs text-white/85 cursor-pointer py-0.5 hover:text-white"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => void toggleAllowedChannel(ch.id)}
                          className="accent-indigo-500 rounded"
                        />
                        <span className="truncate">{ch.name}</span>
                        {ch.parentName && (
                          <span className="text-[10px] text-white/40 truncate ml-auto">
                            {ch.parentName}
                          </span>
                        )}
                      </label>
                    );
                  })
                )}
              </div>
            )}

            {/* 說書人：管理網頁座位 ↔ DC 成員對應 */}
            {isHost && activeHostPanel === "mapping" && (
              <div className="bg-black/55 border border-amber-500/30 rounded-lg p-2.5 space-y-1.5 max-h-44 overflow-y-auto custom-scrollbar shrink-0">
                <div className="text-[11px] text-amber-200/80 font-semibold mb-1">
                  指定座位對應 DC 成員（留空則自動匹配開頭 01～20 暱稱）
                </div>
                {Array.from({ length: seatCount }, (_, idx) => idx + 1).map((seatNum) => {
                  const manualId = seatMap[String(seatNum)] || "";
                  const autoMember = findAutoMatchedMember(seatNum);
                  return (
                    <div key={seatNum} className="flex items-center gap-2 text-xs">
                      <span className="w-9 shrink-0 font-mono font-bold text-indigo-300">
                        {String(seatNum).padStart(2, "0")} 號
                      </span>
                      <select
                        value={manualId}
                        onChange={(e) => void updateSeatMapping(seatNum, e.target.value || null)}
                        className="flex-1 min-w-0 bg-slate-900 border border-white/15 rounded px-2 py-1 text-xs text-white/90 focus:outline-none focus:border-amber-400"
                      >
                        <option value="">
                          {autoMember
                            ? `自動：${autoMember.displayName}`
                            : "未對應（自動偵測 01~20）"}
                        </option>
                        {allMembers.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.displayName}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </div>
            )}

            {/* 回饋訊息 */}
            {feedback && (
              <div
                onClick={clearFeedback}
                className={`px-2.5 py-1.5 rounded-lg border text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors shrink-0 ${
                  feedback.type === "success"
                    ? "bg-emerald-950/70 border-emerald-500/40 text-emerald-200"
                    : "bg-rose-950/70 border-rose-500/40 text-rose-200"
                }`}
              >
                <span>{feedback.text}</span>
                <span className="text-[10px] opacity-60 shrink-0">點擊關閉</span>
              </div>
            )}

            {/* 語音頻道列表 */}
            <div className="flex-1 overflow-y-auto custom-scrollbar pr-1 space-y-1.5 min-h-[120px]">
              {isSyncing && channels.length === 0 ? (
                <div className="text-center text-white/60 py-8 text-xs flex flex-col items-center gap-2">
                  <Loader2 className="w-5 h-5 animate-spin text-indigo-400" />
                  <span>正在從 Discord 同步語音頻道與玩家位置...</span>
                </div>
              ) : channels.length === 0 ? (
                <div className="text-center text-white/50 py-8 text-xs">
                  尚未載入語音頻道，請點擊上方「同步」按鈕。
                </div>
              ) : (
                channels.map((channel) => {
                  const members = getChannelMembers(channel);
                  const isCurrent = myCurrentChannelId === channel.id;
                  const isThisMoving = movingChannelId === channel.id;

                  return (
                    <div
                      key={channel.id}
                      className={`rounded-lg border transition-colors duration-200 ${
                        isCurrent
                          ? "bg-indigo-950/60 border-indigo-400/60 shadow-md"
                          : "bg-white/5 border-white/10 hover:border-indigo-400/40 hover:bg-white/10"
                      }`}
                    >
                      <div className="flex items-center gap-1.5 p-2">
                        <button
                          type="button"
                          disabled={isMoving}
                          onClick={() => void moveToChannel(channel.id)}
                          className="flex-1 min-w-0 flex items-center justify-between gap-2 text-left disabled:opacity-60"
                          title="點擊切換至此語音頻道（會順手同步全場位置）"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {isThisMoving ? (
                              <Loader2 className="w-4 h-4 text-indigo-300 animate-spin shrink-0" />
                            ) : (
                              <Volume2
                                className={`w-4 h-4 shrink-0 ${
                                  isCurrent ? "text-indigo-300" : "text-white/50"
                                }`}
                              />
                            )}
                            <span
                              className={`font-semibold truncate ${
                                isCurrent ? "text-indigo-100" : "text-white/90"
                              }`}
                            >
                              {channel.name}
                            </span>
                          </div>
                          <span
                            className={`text-xs px-1.5 py-0.5 rounded shrink-0 font-sans ${
                              channel.userLimit &&
                              channel.userLimit > 0 &&
                              members.length >= channel.userLimit
                                ? "bg-amber-500/20 text-amber-200 border border-amber-400/30"
                                : "bg-black/40 text-white/60"
                            }`}
                            title={
                              channel.userLimit && channel.userLimit > 0
                                ? `目前 ${members.length} 人 / 上限 ${channel.userLimit} 人`
                                : `目前 ${members.length} 人（無人數上限）`
                            }
                          >
                            {channel.userLimit && channel.userLimit > 0
                              ? `${members.length}/${channel.userLimit}`
                              : members.length}
                          </span>
                        </button>

                        {isHost && (
                          <button
                            type="button"
                            disabled={isMoving}
                            onClick={() => void moveAllToChannel(channel.id)}
                            title="將所有已對應玩家拉進此頻道"
                            className="px-2 py-1 rounded bg-amber-500/15 hover:bg-amber-500/30 border border-amber-400/30 text-amber-200 text-[11px] font-bold flex items-center gap-1 shrink-0 transition-colors disabled:opacity-40"
                          >
                            <Users className="w-3 h-3" />
                            召集
                          </button>
                        )}
                      </div>

                      {members.length > 0 && (
                        <div className="px-2.5 pb-2 pt-0.5 flex flex-wrap gap-1">
                          {members.map((m) => (
                            <span
                              key={m.id}
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] border ${
                                m.id === storytellerDiscordId
                                  ? "bg-amber-500/20 border-amber-400/40 text-amber-200"
                                  : m.seatNumber !== null && m.seatNumber === mySeat
                                    ? "bg-indigo-500/25 border-indigo-400/50 text-indigo-100 font-bold"
                                    : "bg-black/40 border-white/10 text-white/75"
                              }`}
                            >
                              {m.seatNumber !== null && (
                                <span className="font-mono text-[10px] text-indigo-300 font-bold">
                                  {String(m.seatNumber).padStart(2, "0")}
                                </span>
                              )}
                              <span className="truncate max-w-[110px]">{m.displayName}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>
    </Modal>
  );
};
