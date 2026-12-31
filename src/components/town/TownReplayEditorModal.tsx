import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { get } from "firebase/database";
import { nref } from "../../services/firebase";
import { AllRoles } from "../../data/roles";
import { AllScripts } from "../../data/scripts";
import type { Script } from "../../data/types";
import { ScriptSelectionModal } from "../game/ScriptSelectionModal";
import {
  subscribeTown,
  toDateInputValue,
  updateTownCustomTags,
  type Town,
  type TownReplayPlayerSummary,
  type TownStoryteller,
} from "../../services/townService";

export interface TownReplayEditorSubmitData {
  title: string;
  winner: "good" | "evil" | null;
  note: string;
  battleReportText: string;
  tags: string[];
  playersSummary: TownReplayPlayerSummary[];
  scriptOverride?: { scriptId?: string; scriptName?: string };
  playedDate: string;
  storytellerOverride?: { uid: string; name: string };
}

export interface TownReplayEditorModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: "save_and_replay" | "edit_existing" | "manual_create";
  townId?: string | null;
  storytellerUid?: string;
  initialStorytellerUid?: string;
  initialStorytellerName?: string;
  initialTitle: string;
  initialPlayedDate?: string;
  initialWinner: "good" | "evil" | null;
  initialNote?: string;
  initialBattleReportText?: string;
  initialTags?: string[];
  initialSeats: TownReplayPlayerSummary[];
  initialScript?: Script;
  onSubmit: (data: TownReplayEditorSubmitData) => Promise<void>;
}

const getRoleTypeColorClass = (roleId?: string) => {
  const type = roleId ? AllRoles[roleId]?.type : undefined;
  if (type === "townsfolk") return "text-blue-300";
  if (type === "outsider") return "text-blue-200";
  if (type === "minion") return "text-red-400";
  if (type === "demon") return "text-red-500";
  if (type === "traveler") return "text-purple-300";
  return "text-zinc-200";
};

export const TownReplayEditorModal = ({
  isOpen,
  onClose,
  mode,
  townId,
  storytellerUid,
  initialStorytellerUid,
  initialStorytellerName,
  initialTitle,
  initialPlayedDate,
  initialWinner,
  initialNote = "",
  initialBattleReportText = "",
  initialTags = [],
  initialSeats,
  initialScript,
  onSubmit,
}: TownReplayEditorModalProps) => {
  const [title, setTitle] = useState(initialTitle);
  const [playedDate, setPlayedDate] = useState(initialPlayedDate || toDateInputValue());
  const [winner, setWinner] = useState<"good" | "evil" | "none">(
    initialWinner || "none",
  );
  const [note, setNote] = useState(initialNote);
  const [battleReportText, setBattleReportText] = useState(initialBattleReportText);
  const [selectedTags, setSelectedTags] = useState<string[]>(initialTags);
  const [seatSummaries, setSeatSummaries] = useState<TownReplayPlayerSummary[]>(initialSeats);
  const [selectedScript, setSelectedScript] = useState<Script | undefined>(initialScript);
  const [selectedStorytellerUid, setSelectedStorytellerUid] = useState(
    initialStorytellerUid || storytellerUid || "",
  );
  const [customStorytellerName, setCustomStorytellerName] = useState("");

  const [townObj, setTownObj] = useState<Town | null>(null);
  const [townAvailableTags, setTownAvailableTags] = useState<string[]>([]);
  const [townMembersList, setTownMembersList] = useState<TownStoryteller[]>([]);
  const [isAddingTownTag, setIsAddingTownTag] = useState(false);
  const [customTagInput, setCustomTagInput] = useState("");
  const [isEditingBattleReport, setIsEditingBattleReport] = useState(false);
  const [selectingMemberSeatIdx, setSelectingMemberSeatIdx] = useState<number | null>(null);
  const [memberSearchQuery, setMemberSearchQuery] = useState("");
  const [isScriptSelectOpen, setIsScriptSelectOpen] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      setTitle(initialTitle);
      setPlayedDate(initialPlayedDate || toDateInputValue());
      setWinner(initialWinner || "none");
      setNote(initialNote);
      setBattleReportText(initialBattleReportText);
      setSelectedTags(initialTags);
      setSeatSummaries(initialSeats);
      setSelectedScript(initialScript);
      setSelectedStorytellerUid(initialStorytellerUid || storytellerUid || "");
      setCustomStorytellerName("");
      setIsAddingTownTag(false);
      setCustomTagInput("");
      setIsEditingBattleReport(false);
      setSelectingMemberSeatIdx(null);
      setIsScriptSelectOpen(false);
      setErrorMsg(null);
    }
    wasOpenRef.current = isOpen;
  }, [
    isOpen,
    initialTitle,
    initialPlayedDate,
    initialWinner,
    initialNote,
    initialBattleReportText,
    initialTags,
    initialSeats,
    initialScript,
    initialStorytellerUid,
    storytellerUid,
  ]);

  useEffect(() => {
    if (!isOpen || !townId) {
      setTownObj(null);
      setTownAvailableTags([]);
      setTownMembersList([]);
      return;
    }
    const unsub = subscribeTown(townId, (town) => {
      setTownObj(town);
      setTownAvailableTags(town?.customTags || []);
    });
    get(nref(`townStorytellers/${townId}`))
      .then((snap) => {
        const val = (snap.val() || {}) as Record<string, TownStoryteller>;
        setTownMembersList(Object.values(val));
      })
      .catch((e) => console.error("讀取小鎮成員失敗:", e));
    return () => unsub();
  }, [isOpen, townId]);

  if (!isOpen) return null;

  const isTownMayor = Boolean(
    townObj && storytellerUid && townObj.mayorUid === storytellerUid,
  );
  const hasTownContext = Boolean(townId && (storytellerUid || mode === "edit_existing"));

  const submitButtonLabel =
    mode === "edit_existing"
      ? "儲存變更"
      : mode === "manual_create"
        ? "新增戰報"
        : townId && storytellerUid
          ? "儲存&復盤"
          : "復盤";

  return (
    <>
      {createPortal(
        <div
          onClick={(e) => e.stopPropagation()}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2.5 sm:p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[92vh] sm:max-h-[90vh] overflow-y-auto rounded-xl border border-amber-200/30 bg-zinc-900 p-4 sm:p-6 text-white shadow-2xl space-y-4"
          >
            <div className="space-y-4 text-sm">
              <div className="grid gap-4 sm:grid-cols-[1fr_160px_1fr]">
                <div>
                  <label className="mb-1.5 block text-sm font-bold text-amber-200/90">
                    對局標題
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full rounded-md border border-white/20 bg-black/60 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-bold text-amber-200/90">
                    對局日期
                  </label>
                  <input
                    type="date"
                    value={playedDate}
                    onChange={(e) => setPlayedDate(e.target.value)}
                    className="w-full rounded-md border border-white/20 bg-black/60 px-3 py-2 text-white [color-scheme:dark]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-sm font-bold text-amber-200/90">
                    劇本
                  </label>
                  <button
                    type="button"
                    onClick={() => setIsScriptSelectOpen(true)}
                    className="flex w-full items-center justify-between rounded-md border border-white/20 bg-black/60 px-3 py-2 text-left text-white hover:border-amber-300/60 hover:bg-black/80 transition-colors"
                  >
                    <span className="truncate font-medium">
                      {selectedScript?.name || "選擇劇本"}
                    </span>
                    <span className="ml-2 shrink-0 text-xs text-amber-200/80">
                      更換劇本
                    </span>
                  </button>
                </div>
              </div>

              {hasTownContext && isTownMayor && (
                <div>
                  <label className="mb-1.5 block text-sm font-bold text-amber-200/90">
                    本場說書人（預設為建立者；僅鎮長可強制指定）
                  </label>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <select
                      value={selectedStorytellerUid}
                      onChange={(e) => setSelectedStorytellerUid(e.target.value)}
                      className="w-full rounded-md border border-white/20 bg-zinc-900 px-3 py-2 text-sm text-white"
                    >
                      {selectedStorytellerUid &&
                        selectedStorytellerUid !== "__custom__" &&
                        !townMembersList.some((m) => m.uid === selectedStorytellerUid) && (
                          <option value={selectedStorytellerUid}>
                            {initialStorytellerName || "原說書人"}
                          </option>
                        )}
                      {townMembersList.map((m) => (
                        <option key={m.uid} value={m.uid}>
                          {m.name}（
                          {m.role === "mayor"
                            ? "鎮長"
                            : m.role === "storyteller"
                              ? "說書人"
                              : "鎮民"}
                          ）
                        </option>
                      ))}
                      <option value="__custom__">自訂輸入說書人名稱...</option>
                    </select>
                    {selectedStorytellerUid === "__custom__" && (
                      <input
                        type="text"
                        value={customStorytellerName}
                        onChange={(e) => setCustomStorytellerName(e.target.value)}
                        placeholder="輸入說書人名稱..."
                        className="w-full rounded-md border border-amber-400/40 bg-black/60 px-3 py-2 text-sm text-white placeholder:text-white/35"
                      />
                    )}
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-sm font-bold text-amber-200/90">
                  勝利陣營
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setWinner("good")}
                    className={`rounded-md border py-2 text-xs font-bold ${
                      winner === "good"
                        ? "border-blue-400 bg-blue-900/70 text-blue-100"
                        : "border-white/15 bg-black/40 text-white/60"
                    }`}
                  >
                    善良陣營
                  </button>
                  <button
                    type="button"
                    onClick={() => setWinner("evil")}
                    className={`rounded-md border py-2 text-xs font-bold ${
                      winner === "evil"
                        ? "border-red-700 bg-red-950 text-red-200"
                        : "border-white/15 bg-black/40 text-white/60"
                    }`}
                  >
                    邪惡陣營
                  </button>
                  <button
                    type="button"
                    onClick={() => setWinner("none")}
                    className={`rounded-md border py-2 text-xs font-bold ${
                      winner === "none"
                        ? "border-white/40 bg-white/15 text-white"
                        : "border-white/15 bg-black/40 text-white/60"
                    }`}
                  >
                    未定
                  </button>
                </div>
              </div>

              {hasTownContext && (
                <>
                  {(seatSummaries.length > 0 || mode === "manual_create" || mode === "edit_existing") && (
                    <div>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <label className="block text-sm font-bold text-amber-200/90">
                            玩家座位紀錄
                          </label>
                          <span className="text-xs text-zinc-400">
                            （{seatSummaries.length} 人）
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={seatSummaries.length <= 1}
                              onClick={() =>
                                setSeatSummaries((prev) =>
                                  prev.length > 1 ? prev.slice(0, -1) : prev,
                                )
                              }
                              title="減少一個座位"
                              className="flex h-6 w-6 items-center justify-center rounded border border-white/20 bg-zinc-800 text-xs font-bold text-zinc-200 hover:bg-zinc-700 disabled:opacity-35"
                            >
                              -
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setSeatSummaries((prev) => [
                                  ...prev,
                                  {
                                    seat: prev.length + 1,
                                    name: "",
                                    finalAlignment: "good",
                                    isTownMember: false,
                                  },
                                ])
                              }
                              title="增加一個座位"
                              className="flex h-6 w-6 items-center justify-center rounded border border-amber-400/40 bg-amber-950/50 text-xs font-bold text-amber-200 hover:bg-amber-900/60"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>
                      <div className="max-h-72 sm:max-h-60 overflow-y-auto rounded-lg border border-white/15 bg-black/40 p-2.5 sm:p-3 space-y-2.5 sm:space-y-2">
                        <div className="hidden sm:grid sm:grid-cols-[44px_minmax(130px,1fr)_minmax(140px,1fr)_80px_92px] items-center gap-2 border-b border-white/10 pb-2 text-xs font-bold text-zinc-300">
                          <span className="text-center">座位</span>
                          <span className="text-center">玩家名稱</span>
                          <span className="text-center">初始角色</span>
                          <span className="text-center">結算陣營</span>
                          <span className="text-center">小鎮身分</span>
                        </div>
                        {seatSummaries.map((s, idx) => {
                          const scriptRoleList = (
                            selectedScript?.roles || Object.values(AllRoles)
                          ).filter((r) => r.type !== "fabled" && r.type !== "loric");
                          const isCustomRole = Boolean(s.customRoleName !== undefined);
                          const roleSelectValue = isCustomRole
                            ? "__custom__"
                            : s.roleId || "";
                          return (
                            <div
                              key={s.seat ?? idx}
                              className="space-y-1.5 rounded-lg border border-white/10 bg-white/[0.03] p-2 sm:rounded-none sm:border-0 sm:bg-transparent sm:p-0"
                            >
                              <div className="grid grid-cols-12 sm:grid-cols-[44px_minmax(130px,1fr)_minmax(140px,1fr)_80px_92px] items-center gap-1.5 sm:gap-2 text-xs">
                                <span className="col-span-2 sm:col-span-1 text-center font-bold text-amber-200/90">
                                  {s.seat}號
                                </span>
                                <input
                                  type="text"
                                  value={s.name}
                                  placeholder="玩家名稱..."
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setSeatSummaries((prev) =>
                                      prev.map((item, i) =>
                                        i === idx ? { ...item, name: val } : item,
                                      ),
                                    );
                                  }}
                                  className="col-span-10 sm:col-span-1 w-full min-w-0 rounded border border-white/15 bg-black/60 px-2.5 py-1.5 text-white"
                                />

                                <select
                                  value={roleSelectValue}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setSeatSummaries((prev) =>
                                      prev.map((item, i) => {
                                        if (i !== idx) return item;
                                        if (val === "__custom__") {
                                          const { roleId: _r, ...rest } = item;
                                          return {
                                            ...rest,
                                            customRoleName: item.customRoleName || "",
                                          };
                                        }
                                        const { customRoleName: _c, roleId: _r, ...rest } = item;
                                        return val ? { ...rest, roleId: val } : rest;
                                      }),
                                    );
                                  }}
                                  className={`col-span-5 sm:col-span-1 w-full min-w-0 rounded border border-white/15 bg-zinc-900 px-2 py-1.5 text-xs font-bold ${getRoleTypeColorClass(s.roleId)}`}
                                >
                                  <option value="" className="text-zinc-400">
                                    未分配
                                  </option>
                                  {scriptRoleList.map((r) => (
                                    <option
                                      key={r.id}
                                      value={r.id}
                                      className={getRoleTypeColorClass(r.id)}
                                    >
                                      {r.name}
                                    </option>
                                  ))}
                                  <option value="__custom__" className="text-amber-200">
                                    自訂輸入...
                                  </option>
                                </select>

                                <select
                                  value={s.finalAlignment || "good"}
                                  onChange={(e) => {
                                    const val = e.target.value as "good" | "evil";
                                    setSeatSummaries((prev) =>
                                      prev.map((item, i) =>
                                        i === idx
                                          ? { ...item, finalAlignment: val }
                                          : item,
                                      ),
                                    );
                                  }}
                                  className={`col-span-3 sm:col-span-1 w-full rounded border border-white/15 bg-zinc-900 px-1.5 sm:px-2 py-1.5 text-center text-xs font-bold ${
                                    s.finalAlignment === "evil"
                                      ? "text-red-500"
                                      : "text-blue-300"
                                  }`}
                                >
                                  <option value="good" className="text-blue-300">
                                    善良
                                  </option>
                                  <option value="evil" className="text-red-500">
                                    邪惡
                                  </option>
                                </select>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setMemberSearchQuery("");
                                    setSelectingMemberSeatIdx(idx);
                                  }}
                                  className={`col-span-4 sm:col-span-1 w-full rounded px-2 py-1.5 text-xs font-bold border transition-colors ${
                                    s.isTownMember
                                      ? "border-emerald-400/50 bg-emerald-950/60 text-emerald-200 hover:bg-emerald-900/70"
                                      : "border-white/25 bg-white/10 text-white/80 hover:bg-white/20"
                                  }`}
                                >
                                  {s.isTownMember ? "小鎮成員" : "訪客"}
                                </button>
                              </div>
                              {isCustomRole && (
                                <div className="sm:pl-[52px]">
                                  <input
                                    type="text"
                                    value={s.customRoleName || ""}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setSeatSummaries((prev) =>
                                        prev.map((item, i) =>
                                          i === idx
                                            ? { ...item, customRoleName: val }
                                            : item,
                                        ),
                                      );
                                    }}
                                    placeholder="輸入自訂角色名稱..."
                                    className="w-full rounded border border-amber-400/40 bg-black/60 px-2.5 py-1 text-xs text-amber-100"
                                  />
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* 戰報 & 標籤 */}
                  <div className="space-y-2">
                    <label className="block text-sm font-bold text-amber-200/90">
                      戰報 &amp; 標籤
                    </label>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setIsEditingBattleReport((v) => !v)}
                        className="h-8 shrink-0 rounded-md border border-indigo-400/50 bg-indigo-950/60 px-3 text-xs font-bold text-indigo-100 hover:bg-indigo-900/70 transition-colors flex items-center"
                      >
                        {isEditingBattleReport ? "收起戰報" : "編輯戰報"}
                      </button>

                      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
                        {townAvailableTags.map((tag) => {
                          const active = selectedTags.includes(tag);
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() =>
                                setSelectedTags((prev) =>
                                  prev.includes(tag)
                                    ? prev.filter((t) => t !== tag)
                                    : [...prev, tag],
                                )
                              }
                              className={`h-7 rounded-full border px-2.5 text-xs flex items-center transition-colors ${
                                active
                                  ? "border-indigo-400 bg-indigo-600 text-white"
                                  : "border-white/15 bg-white/5 text-white/70 hover:bg-white/10"
                              }`}
                            >
                              {active ? "✓ " : ""}#{tag}
                            </button>
                          );
                        })}
                        {isTownMayor && (
                          <button
                            type="button"
                            onClick={() => setIsAddingTownTag((v) => !v)}
                            title="新增小鎮標籤"
                            className="flex h-7 w-7 items-center justify-center rounded-full border border-amber-400/50 bg-amber-950/60 text-xs font-bold text-amber-200 hover:bg-amber-900/70"
                          >
                            +
                          </button>
                        )}
                      </div>
                    </div>
                    {isTownMayor && isAddingTownTag && (
                      <div className="mt-2 flex gap-2">
                        <input
                          type="text"
                          maxLength={20}
                          value={customTagInput}
                          onChange={(e) => setCustomTagInput(e.target.value)}
                          placeholder="輸入新標籤..."
                          className="min-w-0 flex-1 rounded-md border border-white/20 bg-black/60 px-2.5 py-1.5 text-xs text-white placeholder:text-white/30"
                        />
                        <button
                          type="button"
                          disabled={!customTagInput.trim()}
                          onClick={async () => {
                            const t = customTagInput.trim();
                            if (!t || !townId) return;
                            await updateTownCustomTags(townId, [
                              ...townAvailableTags,
                              t,
                            ]);
                            if (!selectedTags.includes(t)) {
                              setSelectedTags((prev) => [...prev, t]);
                            }
                            setCustomTagInput("");
                            setIsAddingTownTag(false);
                          }}
                          className="shrink-0 rounded-md bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-40"
                        >
                          加入
                        </button>
                      </div>
                    )}
                  </div>

                  {isEditingBattleReport && (
                    <div>
                      <label className="mb-1.5 block text-sm font-bold text-amber-200/90">
                        戰報內容編輯（僅儲存至小鎮戰報，不影響場內原紀錄）
                      </label>
                      <textarea
                        rows={6}
                        value={battleReportText}
                        onChange={(e) => setBattleReportText(e.target.value)}
                        className="w-full rounded-md border border-white/20 bg-black/70 px-3 py-2 text-xs text-zinc-100 font-mono"
                      />
                    </div>
                  )}

                  <div>
                    <label className="mb-1.5 block text-sm font-bold text-amber-200/90">
                      備註
                    </label>
                    <textarea
                      rows={2}
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="輸入補充備註..."
                      className="w-full rounded-md border border-white/20 bg-black/60 px-3 py-2 text-white placeholder:text-white/30"
                    />
                  </div>
                </>
              )}

              {errorMsg && <p className="text-xs text-red-300">{errorMsg}</p>}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-md border border-white/15 px-4 py-2 text-xs text-white/70 hover:bg-white/10"
              >
                取消
              </button>
              <button
                type="button"
                disabled={isBusy || (hasTownContext && !title.trim())}
                onClick={async () => {
                  try {
                    setIsBusy(true);
                    setErrorMsg(null);
                    const matchedStoryteller = isTownMayor
                      ? townMembersList.find((m) => m.uid === selectedStorytellerUid)
                      : undefined;
                    const customOverride =
                      isTownMayor &&
                      selectedStorytellerUid === "__custom__" &&
                      customStorytellerName.trim()
                        ? {
                            uid: initialStorytellerUid || storytellerUid || "",
                            name: customStorytellerName.trim(),
                          }
                        : undefined;
                    const storytellerOverride =
                      customOverride ||
                      (matchedStoryteller
                        ? {
                            uid: matchedStoryteller.uid,
                            name: matchedStoryteller.name,
                          }
                        : undefined);
                    await onSubmit({
                      title,
                      winner: winner === "none" ? null : winner,
                      note,
                      battleReportText,
                      tags: selectedTags,
                      playersSummary: seatSummaries,
                      playedDate,
                      ...(storytellerOverride ? { storytellerOverride } : {}),
                      scriptOverride: selectedScript
                        ? {
                            scriptId: selectedScript.id,
                            scriptName: selectedScript.name,
                          }
                        : undefined,
                    });
                    onClose();
                  } catch (err: unknown) {
                    setErrorMsg(
                      err instanceof Error ? err.message : "儲存失敗",
                    );
                  } finally {
                    setIsBusy(false);
                  }
                }}
                className="rounded-md bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-500 disabled:opacity-50"
              >
                {isBusy ? "儲存中..." : submitButtonLabel}
              </button>
            </div>
          </div>

          {selectingMemberSeatIdx !== null && (
            <div
              onClick={() => setSelectingMemberSeatIdx(null)}
              className="fixed inset-0 z-[110] flex items-center justify-center bg-black/70 p-4"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-sm rounded-xl border border-amber-200/40 bg-zinc-800 p-5 text-white shadow-2xl space-y-3"
              >
                <div className="text-sm font-bold text-amber-200/90">
                  指定 {seatSummaries[selectingMemberSeatIdx]?.seat}號 玩家身分
                </div>
                <input
                  type="text"
                  value={memberSearchQuery}
                  onChange={(e) => setMemberSearchQuery(e.target.value)}
                  placeholder="搜尋小鎮成員名稱..."
                  className="w-full rounded-lg border border-white/20 bg-black/60 px-3 py-1.5 text-xs text-white placeholder:text-white/35 focus:outline-none focus:ring-1 focus:ring-amber-300/60"
                />
                <div className="max-h-56 overflow-y-auto space-y-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const targetIdx = selectingMemberSeatIdx;
                      setSeatSummaries((prev) =>
                        prev.map((item, i) => {
                          if (i !== targetIdx) return item;
                          const { uid: _u, ...rest } = item;
                          return { ...rest, isTownMember: false };
                        }),
                      );
                      setSelectingMemberSeatIdx(null);
                    }}
                    className="w-full rounded-lg border border-white/20 bg-zinc-900 px-3 py-2 text-left text-xs font-bold text-zinc-200 hover:bg-white/10"
                  >
                    維持為訪客
                  </button>
                  {townMembersList
                    .filter(
                      (m) =>
                        !memberSearchQuery.trim() ||
                        m.name
                          .toLowerCase()
                          .includes(memberSearchQuery.trim().toLowerCase()),
                    )
                    .map((m) => (
                      <button
                        key={m.uid}
                        type="button"
                        onClick={() => {
                          const targetIdx = selectingMemberSeatIdx;
                          setSeatSummaries((prev) =>
                            prev.map((item, i) =>
                              i === targetIdx
                                ? {
                                    ...item,
                                    uid: m.uid,
                                    name: m.name,
                                    isTownMember: true,
                                  }
                                : item,
                            ),
                          );
                          setSelectingMemberSeatIdx(null);
                        }}
                        className="flex w-full items-center justify-between rounded-lg border border-emerald-400/25 bg-emerald-950/35 px-3 py-2 text-left text-xs hover:bg-emerald-900/50"
                      >
                        <span className="font-bold text-white">{m.name}</span>
                        <span className="text-[10px] text-emerald-300">
                          {m.role === "mayor"
                            ? "鎮長"
                            : m.role === "storyteller"
                              ? "說書人"
                              : "鎮民"}
                        </span>
                      </button>
                    ))}
                </div>
                <button
                  type="button"
                  onClick={() => setSelectingMemberSeatIdx(null)}
                  className="w-full rounded-md border border-white/20 bg-zinc-950 py-2 text-xs font-bold text-zinc-200 hover:bg-black transition-colors"
                >
                  關閉
                </button>
              </div>
            </div>
          )}
        </div>,
        document.body,
      )}

      <ScriptSelectionModal
        isOpen={isScriptSelectOpen}
        onClose={() => setIsScriptSelectOpen(false)}
        currentScriptId={selectedScript?.id || "trouble_brewing"}
        onSelect={(scriptId) => {
          const found = AllScripts[scriptId];
          if (found) setSelectedScript(found);
          setIsScriptSelectOpen(false);
        }}
        onUploadScript={(uploaded) => {
          setSelectedScript(uploaded);
          setIsScriptSelectOpen(false);
        }}
      />
    </>
  );
};
