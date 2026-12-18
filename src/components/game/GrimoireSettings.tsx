import React, { useState, useEffect } from "react";
import { updateRoomScript, updateSeatCount, setCustomScript, updateDistribution, applySetupToRoom, updateRoomSettings, distributeRoles, rotateGrimoireRoles, shuffleGrimoireRoles, fillMockPlayers, clearMockPlayers, startBlindDraw } from "../../services/roomService";
import { AlertDialog } from "../common/AlertDialog";
import { ScriptSelectionModal } from "./ScriptSelectionModal";
import { AllScripts } from "../../data/scripts";
import { AllRoles } from "../../data/roles";
import { countBoardDistribution, compareDistribution } from "../../lib/boardDistribution";
import type { DistributionComparison } from "../../lib/boardDistribution";
import { DistributeConfirmDialog } from "./DistributeConfirmDialog";
import type { Script } from "../../data/types";



interface GrimoireSettingsProps {
  roomId: string;
  scriptId: string;
  seatCount: number;
  script: Script | undefined;
  bluffs: (string | null)[];
  distribution: number[];
  grimoireState: any;
  fabled?: string[];
  hostId?: string | null;
  hostGrimoireTokens?: Record<number, any> | null;
  customScript: any;
  activeScriptId: string | null;
  activeSetupId: string | null;
  setActiveScriptId: (id: string | null) => void;
  isViewingList: boolean;
  setIsViewingList: (val: boolean) => void;
  settings: any;
  players: any[];
  rolesDistributed?: boolean;
}

export const GrimoireSettings = ({ 
  roomId, 
  scriptId, 
  seatCount, 
  script, 
  bluffs, 
  distribution,
  grimoireState,
  fabled = [],
  hostId = null,
  hostGrimoireTokens = null,
  customScript,
  activeScriptId,
  activeSetupId,
  setActiveScriptId,
  isViewingList,
  setIsViewingList,
  settings,
  players,
  rolesDistributed = false
}: GrimoireSettingsProps) => {
  // 角色已分配後鎖定會影響排版的操作，避免說書人誤觸；按「收回角色」後解除
  const locked = rolesDistributed;
  const lockedBtn = "disabled:opacity-40 disabled:cursor-not-allowed";
  const [localScripts, setLocalScripts] = useState<any[]>([]);
  const [newScriptName, setNewScriptName] = useState("");
  const [addError, setAddError] = useState<string | null>(null);
  const [isScriptSelectionOpen, setScriptSelectionOpen] = useState(false);
  const [missingSeatAlert, setMissingSeatAlert] = useState<string | null>(null);
  // 分配／盲抽前的確認視窗：列出版面與設置數量，不符時醒目提醒（不阻止操作，只要求說書人再按一次確定）
  const [distributeConfirm, setDistributeConfirm] = useState<DistributionComparison | null>(null);
  const [confirmMode, setConfirmMode] = useState<'distribute' | 'blindDraw'>('distribute');

  const openDistributeCheck = (mode: 'distribute' | 'blindDraw') => {
    // 檢查是否有空位
    const missingSeats: number[] = [];
    for (let i = 1; i <= seatCount; i++) {
      if (!players.find(p => p.seat === i)) {
        missingSeats.push(i);
      }
    }

    if (missingSeats.length > 0) {
      const actionLabel = mode === 'blindDraw' ? '開始盲抽' : '分配角色';
      setMissingSeatAlert(`無法${actionLabel}：第 ${missingSeats.join('、')} 號座位目前沒有玩家坐下。請確保所有座位都有玩家。`);
      return;
    }

    // 一律跳出確認視窗，列出版面與設置數量；按下確定後才真正執行
    const board = countBoardDistribution(grimoireState || {}, seatCount, (roleId) => script?.roles.find(r => r.id === roleId) ?? AllRoles[roleId]);
    setConfirmMode(mode);
    setDistributeConfirm(compareDistribution(board, distribution || []));
  };

  const performDistribute = async () => {
    const playersDict: Record<string, any> = {};
    players.forEach(p => playersDict[p.uid] = p);
    await distributeRoles(roomId, playersDict, grimoireState || {}, bluffs, script, safeSettings);
    setMissingSeatAlert("分配完成！已將角色與資訊發送給所有玩家。"); // Using the same alert just to show success, but maybe without cancel? Wait, AlertDialog has confirm button.
  };

  const performBlindDraw = async () => {
    await startBlindDraw(roomId, seatCount, grimoireState || {});
  };
  const [t, o, m, d, v = 0] = distribution || [0, 0, 0, 0, 0];
  const rawSettings = settings || {};
  const privateMsgMode: 'none' | 'adjacent' | 'all' =
    rawSettings.privateMsgMode ?? (rawSettings.allCanMsg ? 'all' : rawSettings.adjacentCanMsg ? 'adjacent' : 'none');
  const safeSettings = {
    evilKnowsEachOther: rawSettings.evilKnowsEachOther ?? true,
    evilCanMsg: rawSettings.evilCanMsg ?? false,
    demonKnowsBluffs: rawSettings.demonKnowsBluffs ?? true,
    minionKnowsBluffs: rawSettings.minionKnowsBluffs ?? true,
    privateMsgMode,
  };

  useEffect(() => {
    const saved = localStorage.getItem('botc_local_scripts');
    if (saved) {
      try { setLocalScripts(JSON.parse(saved)); } catch (e) {}
    }
  }, []);

  useEffect(() => {
    // Only auto-save if the current script is active AND Firebase has fully synced it
    if (!activeScriptId || activeScriptId !== activeSetupId) return;
    const nextData = JSON.stringify({ scriptId, seatCount, distribution, bluffs, grimoire: grimoireState, customScript, settings: safeSettings, fabled, grimoireTokens: hostGrimoireTokens || {} });
    setLocalScripts(prev => {
      const target = prev.find(s => s.id === activeScriptId);
      // 內容未變就不要重新設定 state，避免上游傳入不穩定參考造成無限 re-render
      if (!target || JSON.stringify(target.data) === nextData) return prev;
      const updated = prev.map(s => s.id === activeScriptId ? { ...s, data: JSON.parse(nextData) } : s);
      localStorage.setItem('botc_local_scripts', JSON.stringify(updated));
      return updated;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scriptId, seatCount, distribution, bluffs, grimoireState, customScript, settings, fabled, hostGrimoireTokens, activeScriptId, activeSetupId]);

  const handleAddScript = () => {
    const name = newScriptName.trim();
    if (!name) {
      setAddError("請先輸入劇本名稱");
      return;
    }
    if (localScripts.some(s => s.name === name)) {
      setAddError("已有同名劇本，請換一個名稱");
      return;
    }
    setAddError(null);
    const newScript = {
      id: Date.now().toString(),
      name,
      data: {
        scriptId: 'trouble_brewing',
        seatCount: 12,
        distribution: [7,2,2,1],
        bluffs: [null,null,null],
        grimoire: {},
        customScript: null,
        settings: { evilKnowsEachOther: true, evilCanMsg: false, allCanMsg: false, adjacentCanMsg: false },
        fabled: [],
        grimoireTokens: {}
      }
    };
    setLocalScripts(prev => {
      const updated = [...prev, newScript];
      localStorage.setItem('botc_local_scripts', JSON.stringify(updated));
      return updated;
    });
    setNewScriptName("");
  };

  const handleDeleteScript = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = localScripts.filter(s => s.id !== id);
    setLocalScripts(updated);
    localStorage.setItem('botc_local_scripts', JSON.stringify(updated));
    if (activeScriptId === id) setActiveScriptId(null);
  };

  const handleSelectScript = async (s: any) => {
    setActiveScriptId(s.id);
    setIsViewingList(false);
    await applySetupToRoom(roomId, s.data, s.id, hostId || undefined);
  };

  const getDistribution = (count: number) => {
    if (count < 5) return [count, 0, 0, 0, 0];
    const rules: Record<number, number[]> = {
      5: [3, 0, 1, 1], 6: [3, 1, 1, 1], 7: [5, 0, 1, 1], 8: [5, 1, 1, 1], 9: [5, 2, 1, 1],
      10: [7, 0, 2, 1], 11: [7, 1, 2, 1], 12: [7, 2, 2, 1], 13: [9, 0, 3, 1], 14: [9, 1, 3, 1], 15: [9, 2, 3, 1]
    };
    if (count > 15) return [...rules[15], count - 15];
    return [...rules[count], 0];
  };

  const handleScriptTypeChange = async (newScriptId: string) => {
    await updateRoomScript(roomId, newScriptId);
  };

  const handleUploadCustomScript = async (uploaded: Script) => {
    // setCustomScript 內部會一併把 public/scriptId 設為 "custom"
    await setCustomScript(roomId, uploaded);
    setScriptSelectionOpen(false);
    setMissingSeatAlert(`已載入自訂劇本「${uploaded.name}」（共 ${uploaded.roles.length} 個角色，完全採用檔案內容）。`);
  };

  const handleSeatCountChange = async (delta: number) => {
    const newCount = Math.max(5, Math.min(20, seatCount + delta));
    if (newCount !== seatCount) {
      await updateSeatCount(roomId, newCount);
      await updateDistribution(roomId, getDistribution(newCount));
    }
  };

  const handleDistChange = async (index: number, delta: number) => {
    const newDist = [t, o, m, d, v];
    newDist[index] = Math.max(0, newDist[index] + delta);
    const newCount = newDist.reduce((a, b) => a + b, 0);
    await updateDistribution(roomId, newDist);
    if (newCount !== seatCount) {
      await updateSeatCount(roomId, newCount);
    }
  };

  type BoolSettingKey = 'evilKnowsEachOther' | 'evilCanMsg' | 'demonKnowsBluffs' | 'minionKnowsBluffs';
  const handleSettingToggle = async (key: BoolSettingKey) => {
    await updateRoomSettings(roomId, { ...safeSettings, [key]: !safeSettings[key] });
  };
  const handleMsgModeChange = async (mode: 'none' | 'adjacent' | 'all') => {
    await updateRoomSettings(roomId, { ...safeSettings, privateMsgMode: mode });
  };

  // 匯出「完整遊戲配置」：劇本、座位角色與說書人標記（鐘樓真相）、偽裝、傳奇、陣營配置、遊戲設定。
  // 目的與「劇本列表」的角色定義匯入不同 —— 換一台電腦匯入即可直接開局。
  const handleExportScript = () => {
    const scriptName = scriptId === 'custom'
      ? (customScript?.name || '自訂劇本')
      : (AllScripts[scriptId]?.name || scriptId || 'setup');
    const setup = {
      __type: 'botc_full_setup',
      version: 1,
      exportedAt: new Date().toISOString(),
      scriptId,
      scriptName,
      customScript: scriptId === 'custom' ? (customScript ?? null) : null,
      seatCount,
      distribution,
      settings: safeSettings,
      bluffs: bluffs ?? [null, null, null],
      fabled: fabled ?? [],
      grimoire: grimoireState ?? {},
      grimoireTokens: hostGrimoireTokens ?? {},
    };
    const blob = new Blob([JSON.stringify(setup, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const safeName = String(scriptName).replace(/[^\w一-龥-]+/g, '_').slice(0, 40) || 'setup';
    a.download = `botc_setup_${safeName}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportScript = (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const json = JSON.parse(evt.target?.result as string);

        // 完整遊戲配置（本面板匯出的格式；缺欄位時以預設值補齊，仍可正常運作）
        const looksLikeSetup = json && !Array.isArray(json.roles) && (
          json.__type === 'botc_full_setup' ||
          json.grimoire !== undefined ||
          json.distribution !== undefined ||
          json.bluffs !== undefined
        );

        if (looksLikeSetup) {
          const importedSeatCount = Number(json.seatCount) > 0 ? Number(json.seatCount) : (seatCount || 12);
          const setup = {
            scriptId: json.scriptId || 'trouble_brewing',
            seatCount: importedSeatCount,
            distribution: Array.isArray(json.distribution) ? json.distribution : getDistribution(importedSeatCount),
            customScript: json.customScript ?? null,
            settings: json.settings || safeSettings,
            bluffs: Array.isArray(json.bluffs) ? json.bluffs : [null, null, null],
            fabled: Array.isArray(json.fabled) ? json.fabled : [],
            grimoire: json.grimoire && typeof json.grimoire === 'object' ? json.grimoire : {},
            grimoireTokens: json.grimoireTokens && typeof json.grimoireTokens === 'object' ? json.grimoireTokens : {},
          };

          const newEntry = {
            id: Date.now().toString(),
            name: json.scriptName ? `${json.scriptName}（匯入）` : `匯入配置 ${new Date().toLocaleString()}`,
            data: { ...setup, grimoire: setup.grimoire, customScript: setup.customScript },
          };
          setLocalScripts(prev => {
            const updated = [...prev, newEntry];
            localStorage.setItem('botc_local_scripts', JSON.stringify(updated));
            return updated;
          });
          setActiveScriptId(newEntry.id);
          setIsViewingList(false);
          await applySetupToRoom(roomId, setup, newEntry.id, hostId || undefined);
          setMissingSeatAlert(
            `已匯入完整遊戲配置${json.scriptName ? `「${json.scriptName}」` : ''}：座位角色、說書人標記、偽裝、傳奇、陣營與遊戲設定皆已套用，可直接開局。`,
          );
          input.value = "";
          return;
        }

        // 舊行為：自訂角色定義劇本檔（含 id 與 roles）
        if (json.id && Array.isArray(json.roles)) {
          await setCustomScript(roomId, json);
          handleScriptTypeChange("custom");
        } else {
          alert("無效的檔案格式：既非完整遊戲配置，也非自訂角色劇本。");
        }
      } catch (err) { alert("JSON 解析失敗"); }
      input.value = "";
    };
    reader.readAsText(file);
  };

  if (isViewingList || !activeScriptId) {
    return (
      <div className="flex-1 flex flex-col h-full bg-transparent rounded-b-xl rounded-tr-xl border-2 border-white/10 shadow-lg overflow-hidden">
        <div className="p-4 border-b border-white/20 bg-white/5 shrink-0">
          <h2 className="text-base font-bold text-white/80 uppercase tracking-widest">選擇劇本</h2>
        </div>
        <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-4">
          <div>
            <div className="flex space-x-2">
              <input
                value={newScriptName}
                onChange={e => { setNewScriptName(e.target.value); if (addError) setAddError(null); }}
                onKeyDown={e => { if (e.key === 'Enter') handleAddScript(); }}
                placeholder="自訂新劇本名稱..."
                className={`flex-1 bg-white/5 border rounded px-2 py-1 text-base text-white focus:outline-none ${addError ? 'border-red-500/70 focus:border-red-500' : 'border-white/30 focus:border-primary/50'}`}
              />
              <button onClick={handleAddScript} className="px-3 bg-blue-600/80 hover:bg-blue-500 rounded text-base text-white font-bold transition-colors">新增</button>
            </div>
            {addError && <p className="mt-1.5 text-sm text-red-400">{addError}</p>}
          </div>

          <div className="space-y-2">
            {localScripts.map(s => {
              const baseScript = AllScripts[s.data?.scriptId];
              const baseName = baseScript ? baseScript.name : '未知劇本 Unknown';
              return (
              <div 
                key={s.id} 
                onClick={() => handleSelectScript(s)} 
                className="p-3 bg-white/5 hover:bg-white/10 border border-white/20 rounded-lg cursor-pointer flex justify-between items-center group transition-colors"
              >
                <div className="flex flex-col min-w-0 pr-2">
                  <span className="text-white/90 font-bold tracking-wide text-base truncate">{s.name}</span>
                  <div className="flex space-x-2 mt-1">
                    <span className="text-xs bg-purple-900/50 border border-purple-500/30 text-purple-200 px-2 py-0.5 rounded truncate">{baseName}</span>
                    <span className="text-xs bg-blue-900/50 border border-blue-500/30 text-blue-200 px-2 py-0.5 rounded shrink-0">{s.data?.seatCount || 0}人</span>
                  </div>
                </div>
                <button 
                  onClick={(e) => handleDeleteScript(s.id, e)} 
                  className="bg-red-500/20 text-red-400 hover:bg-red-500 hover:text-white px-3 py-1 rounded text-base font-bold transition-all shadow-md shrink-0"
                  title="刪除"
                >刪除</button>
              </div>
            );})}
            {localScripts.length === 0 && (
              <p className="text-base text-white/40 text-center py-6 border border-dashed border-white/10 rounded-lg">
                尚無自訂劇本，請先新增。
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  const renderSettingsBlock = () => {
    const boolItems: { key: BoolSettingKey; label: string }[] = [
      { key: 'evilKnowsEachOther', label: '邪惡相認' },
      { key: 'evilCanMsg', label: '邪惡私訊' },
      { key: 'demonKnowsBluffs', label: '惡魔得知偽裝' },
      { key: 'minionKnowsBluffs', label: '爪牙得知偽裝' },
    ];
    const msgModes: { value: 'none' | 'adjacent' | 'all'; label: string }[] = [
      { value: 'none', label: '禁止私訊' },
      { value: 'adjacent', label: '鄰近玩家' },
      { value: 'all', label: '所有玩家' },
    ];
    return (
    <div className={`bg-slate-900/50 border border-slate-600 rounded-lg p-3 space-y-3 mt-4 shadow-md ${locked ? 'opacity-50 pointer-events-none' : ''}`}>
      <h3 className="text-base font-bold text-slate-300 border-b border-slate-700 pb-2">遊戲設定</h3>
      <div className="grid grid-cols-2 gap-3">
        {boolItems.map(setting => (
          <div
            key={setting.key}
            className="flex items-center space-x-3 cursor-pointer group"
            onClick={() => handleSettingToggle(setting.key)}
          >
            <div className={`w-5 h-5 flex items-center justify-center rounded border transition-colors shadow-sm shrink-0 ${safeSettings[setting.key] ? 'bg-yellow-500 border-yellow-400 text-black' : 'bg-slate-800 border-slate-600 text-transparent group-hover:border-slate-400'}`}>
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" /></svg>
            </div>
            <span className={`text-base font-medium transition-colors ${safeSettings[setting.key] ? 'text-white' : 'text-slate-400 group-hover:text-slate-300'}`}>{setting.label}</span>
          </div>
        ))}
      </div>

      <div className="pt-2 border-t border-slate-700">
        <div className="text-base font-bold text-slate-300 mb-2">玩家私訊範圍</div>
        <div className="grid grid-cols-2 gap-x-3 gap-y-2">
          {msgModes.map(mode => (
            <div
              key={mode.value}
              className="flex items-center space-x-3 cursor-pointer group"
              onClick={() => handleMsgModeChange(mode.value)}
            >
              <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center transition-colors shadow-sm shrink-0 ${safeSettings.privateMsgMode === mode.value ? 'border-yellow-400' : 'border-slate-600 group-hover:border-slate-400'}`}>
                {safeSettings.privateMsgMode === mode.value && <div className="w-2.5 h-2.5 rounded-full bg-yellow-500" />}
              </div>
              <span className={`text-base font-medium transition-colors ${safeSettings.privateMsgMode === mode.value ? 'text-white' : 'text-slate-400 group-hover:text-slate-300'}`}>{mode.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
    );
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-transparent overflow-hidden">
      
      <div className="flex-1 overflow-y-auto custom-scrollbar p-4 space-y-6 relative">

        <div className="flex justify-between items-center bg-slate-900/50 p-3 rounded-lg border border-slate-600 shadow-sm">
          <span className="text-base font-bold text-slate-300">劇本名稱</span>
          <input 
            value={localScripts.find(s => s.id === activeScriptId)?.name || ''} 
            onChange={e => {
              const name = e.target.value;
              setLocalScripts(prev => prev.map(s => s.id === activeScriptId ? { ...s, name } : s));
            }}
            className="bg-slate-950 border border-slate-600 rounded px-2 py-1 text-base font-bold text-yellow-400 focus:outline-none focus:border-yellow-500 max-w-[200px]"
          />
        </div>

        <div className="space-y-4">
          <div className="flex justify-between items-center bg-slate-900/50 p-3 rounded-lg border border-slate-600 shadow-sm relative">
            <span className="text-base font-bold text-slate-300 pr-4 shrink-0">劇本種類</span>
            <div className="relative w-full max-w-[180px]">
              <button
                onClick={() => setScriptSelectionOpen(true)}
                disabled={locked}
                className={`bg-slate-950 border border-slate-600 hover:border-slate-400 rounded px-3 py-1.5 text-base font-bold text-white w-full flex justify-between items-center transition-colors ${lockedBtn}`}
              >
                <span className="truncate">{scriptId === 'custom' ? (customScript?.name || '自訂劇本') : (AllScripts[scriptId]?.name || "未知劇本")}</span>
                <svg className="w-4 h-4 ml-2 text-slate-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" /></svg>
              </button>

              <ScriptSelectionModal
                isOpen={isScriptSelectionOpen}
                onClose={() => setScriptSelectionOpen(false)}
                currentScriptId={scriptId}
                onSelect={(id) => { handleScriptTypeChange(id); setScriptSelectionOpen(false); }}
                onUploadScript={handleUploadCustomScript}
              />
            </div>
          </div>
          
          <div className="flex justify-between items-center bg-slate-900/50 p-3 rounded-lg border border-slate-600 shadow-sm">
            <span className="text-base font-bold text-slate-300">總座位數量</span>
            <div className="flex items-center space-x-4">
              <button onClick={() => handleSeatCountChange(-1)} disabled={locked} className={`w-8 h-8 flex items-center justify-center bg-slate-700 hover:bg-slate-600 border border-slate-500 rounded text-xl font-bold text-white shadow-md transition-colors ${lockedBtn}`}>-</button>
              <span className="text-lg font-bold text-white w-6 text-center">{seatCount}</span>
              <button onClick={() => handleSeatCountChange(1)} disabled={locked} className={`w-8 h-8 flex items-center justify-center bg-slate-700 hover:bg-slate-600 border border-slate-500 rounded text-xl font-bold text-white shadow-md transition-colors ${lockedBtn}`}>+</button>
            </div>
          </div>
        </div>

        <div className="flex space-x-3 pb-4 border-b border-slate-700">
          <label className={`flex-1 text-center bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-bold text-base py-2 rounded-lg cursor-pointer transition-colors shadow-md ${locked ? 'opacity-40 pointer-events-none' : ''}`}>
            匯入配置
            <input type="file" accept=".json" onChange={handleImportScript} disabled={locked} className="hidden" />
          </label>
          <button onClick={handleExportScript} className="flex-1 bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 font-bold text-base py-2 rounded-lg transition-colors shadow-md">
            匯出配置
          </button>
        </div>

        <div className="bg-slate-900/50 border border-slate-600 rounded-lg p-3 space-y-4 shadow-md">
          <h3 className="text-base font-bold text-slate-300 border-b border-slate-700 pb-2 flex justify-between">
            <span>陣營配置</span>
            <span className="text-sm text-slate-400 font-normal mt-0.5">總和將自動更新座位</span>
          </h3>
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: '村民', count: t, idx: 0, color: 'text-blue-300', bg: 'bg-blue-900/20', border: 'border-blue-900/50' },
              { label: '外來者', count: o, idx: 1, color: 'text-blue-300', bg: 'bg-blue-900/20', border: 'border-blue-900/50' },
              { label: '爪牙', count: m, idx: 2, color: 'text-red-400', bg: 'bg-red-900/20', border: 'border-red-900/50' },
              { label: '惡魔', count: d, idx: 3, color: 'text-red-400', bg: 'bg-red-900/20', border: 'border-red-900/50' },
              { label: '旅行者', count: v, idx: 4, color: 'text-purple-400', bg: 'bg-purple-900/20', border: 'border-purple-900/50' }
            ].map(item => (
              <div key={item.idx} className={`flex flex-col items-center justify-center p-3 rounded-lg border ${item.bg} ${item.border}`}>
                <div className={`text-base font-bold ${item.color} mb-3 tracking-widest`}>{item.label}</div>
                <div className="flex items-center space-x-4">
                  <button onClick={() => handleDistChange(item.idx, -1)} disabled={locked} className={`w-7 h-7 flex items-center justify-center bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded text-base font-bold text-white shadow-md transition-colors ${lockedBtn}`}>-</button>
                  <span className="text-base font-bold text-white w-4 text-center">{item.count}</span>
                  <button onClick={() => handleDistChange(item.idx, 1)} disabled={locked} className={`w-7 h-7 flex items-center justify-center bg-slate-800 hover:bg-slate-700 border border-slate-600 rounded text-base font-bold text-white shadow-md transition-colors ${lockedBtn}`}>+</button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {renderSettingsBlock()}

        <div className="grid grid-cols-3 gap-2 mt-4">
          <button
            onClick={() => rotateGrimoireRoles(roomId, grimoireState || {}, seatCount, 'cw', { hostId, tokens: hostGrimoireTokens })}
            disabled={locked}
            title="將所有座位角色與標記順時針旋轉一格"
            className={`bg-emerald-700/80 hover:bg-emerald-600 text-white font-bold text-xs sm:text-sm py-2.5 px-2 rounded-lg shadow-lg border border-emerald-500/50 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${lockedBtn}`}
          >
            <span>順時針</span>
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v1m6 11h2m-6 0h-1.5m1.5 0a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 12a8 8 0 018-8 8 8 0 018 8 8 8 0 01-8 8 8 8 0 01-8-8z" /></svg>
          </button>

          <button
            onClick={() => rotateGrimoireRoles(roomId, grimoireState || {}, seatCount, 'ccw', { hostId, tokens: hostGrimoireTokens })}
            disabled={locked}
            title="將所有座位角色與標記逆時針旋轉一格"
            className={`bg-emerald-700/80 hover:bg-emerald-600 text-white font-bold text-xs sm:text-sm py-2.5 px-2 rounded-lg shadow-lg border border-emerald-500/50 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${lockedBtn}`}
          >
            <svg className="w-4 h-4 shrink-0 -scale-x-100" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v1m6 11h2m-6 0h-1.5m1.5 0a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 12a8 8 0 018-8 8 8 0 018 8 8 8 0 01-8 8 8 8 0 01-8-8z" /></svg>
            <span>逆時針</span>
          </button>

          <button
            onClick={() => shuffleGrimoireRoles(roomId, grimoireState || {}, seatCount, { hostId, tokens: hostGrimoireTokens })}
            disabled={locked}
            title="隨機打亂所有座位上的角色與標記"
            className={`bg-emerald-700/80 hover:bg-emerald-600 text-white font-bold text-xs sm:text-sm py-2.5 px-2 rounded-lg shadow-lg border border-emerald-500/50 transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap ${lockedBtn}`}
          >
            <span>隨機座位</span>
            <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
          </button>
        </div>

        {locked && (
          <p className="mt-4 text-sm text-amber-300/90 bg-amber-900/20 border border-amber-700/40 rounded-lg px-3 py-2 text-center">
            角色已分配，排版相關操作已鎖定。按「收回角色」即可解除。
          </p>
        )}

        <div className="flex space-x-2 sm:space-x-3 mt-2">
          <button
            onClick={() => openDistributeCheck('distribute')}
            disabled={locked}
            className={`flex-1 bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 rounded-lg shadow-lg border border-blue-400 transition-transform hover:scale-[1.02] text-sm sm:text-base whitespace-nowrap ${lockedBtn}`}
          >
            分配角色
          </button>

          <button
            onClick={() => openDistributeCheck('blindDraw')}
            disabled={locked}
            className={`flex-1 bg-amber-600 hover:bg-amber-500 text-white font-bold py-3 rounded-lg shadow-lg border border-amber-400/80 transition-transform hover:scale-[1.02] text-sm sm:text-base whitespace-nowrap ${lockedBtn}`}
          >
            盲抽角色
          </button>

          <button 
            onClick={async () => {
              const playersDict: Record<string, any> = {};
              players.forEach(p => playersDict[p.uid] = p);
              const { recallRoles } = await import('../../services/roomService');
              await recallRoles(roomId, playersDict);
              setMissingSeatAlert("已收回所有玩家角色。");
            }}
            className="flex-1 bg-red-900/80 hover:bg-red-800 text-white font-bold py-3 rounded-lg shadow-lg border border-red-500/50 transition-colors text-sm sm:text-base whitespace-nowrap"
          >
            收回角色
          </button>
        </div>

        {/* 假人測試工具 */}
        <div className="flex space-x-3 pt-2 border-t border-slate-700/70">
          <button
            type="button"
            onClick={async () => {
              const added = await fillMockPlayers(roomId, seatCount, players);
              if (added > 0) {
                setMissingSeatAlert(`已於空座位填入 ${added} 位測試假人，可直接按「分配角色」測試完整流程。`);
              } else {
                setMissingSeatAlert("所有座位皆已有玩家，無需填入假人。");
              }
            }}
            className="flex-1 bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 font-bold py-2 rounded-lg border border-amber-500/30 text-sm transition-colors shadow"
          >
            假人測試
          </button>
          {players.some((p) => p.uid?.startsWith('mock-') || p.isMock) && (
            <button
              type="button"
              onClick={async () => {
                const removed = await clearMockPlayers(roomId, players);
                setMissingSeatAlert(`已清除 ${removed} 位測試假人。`);
              }}
              className="px-4 bg-red-500/15 hover:bg-red-500/25 text-red-300 font-bold py-2 rounded-lg border border-red-500/30 text-sm transition-colors shadow"
            >
              清除假人
            </button>
          )}
        </div>

      </div>
      <AlertDialog 
        isOpen={!!missingSeatAlert} 
        onClose={() => setMissingSeatAlert(null)} 
        onConfirm={() => setMissingSeatAlert(null)} 
        message={missingSeatAlert || ""} 
      />
      <DistributeConfirmDialog
        comparison={distributeConfirm}
        mode={confirmMode}
        onClose={() => setDistributeConfirm(null)}
        onConfirm={confirmMode === 'blindDraw' ? performBlindDraw : performDistribute}
      />
    </div>
  );
};
