import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { loginWithGoogle } from "../../services/firebase";
import {
  applyToTown,
  approveTownApplication,
  computeMemberStats,
  createManualTownReplay,
  deleteTownReplay,
  findMemberEntryInReplay,
  formatReplayDate,
  parseDateInputToTimestamp,
  PASSCODE_MAX_LENGTH,
  rejectTownApplication,
  removeTownStoryteller,
  renameTownMember,
  subscribeMyTownApplication,
  subscribeMyTownMembership,
  subscribeTown,
  subscribeTownApplications,
  subscribeTownReplays,
  subscribeTownSecretPasscode,
  subscribeTownStorytellers,
  toDateInputValue,
  updateTownCustomTags,
  updateTownIcon,
  updateTownInfo,
  updateTownMemberAvatar,
  updateTownMemberRole,
  updateTownPasscode,
  updateTownReplay,
  updateTownSettings,
  verifyTownPasscode,
  type StorytellerTownMembership,
  type Town,
  type TownApplication,
  type TownReplaySummary,
  type TownStoryteller,
} from "../../services/townService";
import { AllRoles } from "../../data/roles";
import { AllScripts } from "../../data/scripts";
import { usePageMeta } from "../../hooks/usePageMeta";
import { GoogleSignInButton } from "../common/GoogleSignInButton";
import { AVATAR_OPTIONS, readFileAsDataUrl, resizeImage } from "../../lib/imageResize";
import { parseBattleReportText, type ParsedBattleReport } from "../../lib/battleReportParser";
import { TownReplayEditorModal } from "./TownReplayEditorModal";

const unlockStorageKey = (townId: string) => `botc_town_unlocked_${townId}`;

const isLocalhostEnv =
  typeof window !== "undefined" &&
  (window.location.hostname === "localhost" || window.location.hostname === "127.0.0.1");

const MOCK_LOCAL_VILLAGERS: TownStoryteller[] = [
  { uid: "mock-v1", name: "測試鎮民甲", email: "v1@local.test", role: "villager", joinedAt: 1700000001000 },
  { uid: "mock-v2", name: "測試鎮民乙", email: "v2@local.test", role: "villager", joinedAt: 1700000002000 },
  { uid: "mock-v3", name: "測試鎮民丙", email: "v3@local.test", role: "villager", joinedAt: 1700000003000 },
  { uid: "mock-v4", name: "測試鎮民丁", email: "v4@local.test", role: "villager", joinedAt: 1700000004000 },
  { uid: "mock-v5", name: "測試鎮民戊", email: "v5@local.test", role: "villager", joinedAt: 1700000005000 },
];

const getMockLocalReplays = (townId: string): TownReplaySummary[] => [
  {
    replayId: "mock-r1",
    roomId: "mock-room-1",
    townId,
    title: "測試場一：災禍降臨",
    scriptId: "trouble_brewing",
    scriptName: "暗流湧動",
    winner: "good",
    playerCount: 7,
    storytellerUid: "mock-st",
    storytellerName: "測試說書人",
    note: "本地測試戰報",
    tags: ["測試"],
    createdAt: 1735500000000,
    endedAt: 1735500000000,
    hasReplay: false,
    playersSummary: [
      { seat: 1, uid: "mock-v1", name: "測試鎮民甲", roleId: "washerwoman", finalAlignment: "good", isTownMember: true },
      { seat: 2, uid: "mock-v2", name: "測試鎮民乙", roleId: "empath", finalAlignment: "good", isTownMember: true },
      { seat: 3, uid: "mock-v3", name: "測試鎮民丙", roleId: "imp", finalAlignment: "evil", isTownMember: true },
    ],
  },
  {
    replayId: "mock-r2",
    roomId: "mock-room-2",
    townId,
    title: "測試場二：暗夜迷霧",
    scriptId: "sects_and_violets",
    scriptName: "夢殞春宵",
    winner: "evil",
    playerCount: 9,
    storytellerUid: "mock-st",
    storytellerName: "測試說書人",
    tags: ["測試", "進階"],
    createdAt: 1735400000000,
    endedAt: 1735400000000,
    hasReplay: false,
    playersSummary: [
      { seat: 1, uid: "mock-v4", name: "測試鎮民丁", roleId: "clockmaker", finalAlignment: "good", isTownMember: true },
      { seat: 2, uid: "mock-v5", name: "測試鎮民戊", roleId: "fang_gu", finalAlignment: "evil", isTownMember: true },
    ],
  },
  {
    replayId: "mock-r3",
    roomId: "mock-room-3",
    townId,
    title: "測試場三：血月之夜",
    scriptId: "bad_moon_rising",
    scriptName: "黯月初升",
    winner: "good",
    playerCount: 8,
    storytellerUid: "mock-st",
    storytellerName: "測試說書人",
    createdAt: 1735300000000,
    endedAt: 1735300000000,
    hasReplay: false,
    playersSummary: [
      { seat: 1, uid: "mock-v1", name: "測試鎮民甲", roleId: "grandmother", finalAlignment: "good", isTownMember: true },
      { seat: 2, uid: "mock-v3", name: "測試鎮民丙", roleId: "pukka", finalAlignment: "evil", isTownMember: true },
    ],
  },
];

export interface TownDetailModalProps {
  townId: string;
  onClose: () => void;
  backLabel?: string;
}

export const TownDetailModal = ({
  townId,
  onClose,
  backLabel = "← 返回",
}: TownDetailModalProps) => {
  const navigate = useNavigate();
  const { user, loading, isGoogleUser, isAdmin } = useAuth();

  const [town, setTown] = useState<Town | null>(null);
  const [townLoaded, setTownLoaded] = useState(false);
  const [storytellers, setStorytellers] = useState<TownStoryteller[]>([]);
  const [replays, setReplays] = useState<TownReplaySummary[]>([]);
  const [applications, setApplications] = useState<TownApplication[]>([]);
  const [myApplication, setMyApplication] = useState<TownApplication | null>(null);
  const [myMembership, setMyMembership] = useState<StorytellerTownMembership | null>(null);

  const [passcodeInput, setPasscodeInput] = useState("");
  const [unlockedHash, setUnlockedHash] = useState<string>(() =>
    townId ? localStorage.getItem(unlockStorageKey(townId)) || "" : "",
  );
  const [passcodeError, setPasscodeError] = useState("");

  const [applyMessage, setApplyMessage] = useState("");
  const [isLoginPromptOpen, setIsLoginPromptOpen] = useState(false);
  const [isJoinModalOpen, setIsJoinModalOpen] = useState(false);
  const [actionMsg, setActionMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  // Mayor settings state
  const [isMayorPanelOpen, setIsMayorPanelOpen] = useState(false);
  const [newPasscode, setNewPasscode] = useState("");
  const [editTownName, setEditTownName] = useState("");
  const [editTownDesc, setEditTownDesc] = useState("");
  const [newTagInput, setNewTagInput] = useState("");

  // Filter & per-replay tag / view / edit state
  const [searchQuery, setSearchQuery] = useState("");
  const [winnerFilter, setWinnerFilter] = useState<"all" | "good" | "evil">("all");
  const [tagFilter, setTagFilter] = useState<string>("all");
  const [viewingReplay, setViewingReplay] = useState<TownReplaySummary | null>(null);
  const [editingReplay, setEditingReplay] = useState<TownReplaySummary | null>(null);
  const [isPasteImportOpen, setIsPasteImportOpen] = useState(false);
  const [pasteReportInput, setPasteReportInput] = useState("");
  const [manualDraft, setManualDraft] = useState<ParsedBattleReport | null>(null);
  const [selectedMember, setSelectedMember] = useState<TownStoryteller | null>(null);
  const [isMyTownProfileOpen, setIsMyTownProfileOpen] = useState(false);
  const [myTownNameInput, setMyTownNameInput] = useState("");
  const [mayorRenameTargetUid, setMayorRenameTargetUid] = useState("");
  const [mayorRenameInput, setMayorRenameInput] = useState("");
  const [mayorSyncReplays, setMayorSyncReplays] = useState(true);
  const [activeSectionTab, setActiveSectionTab] = useState<"replays" | "members">("replays");
  const [memberListSearch, setMemberListSearch] = useState("");
  const [memberRoleFilter, setMemberRoleFilter] = useState<"all" | "staff" | "villager">("all");
  const [expandedReplayPlayers, setExpandedReplayPlayers] = useState<Record<string, boolean>>({});

  usePageMeta({
    title: town ? `${town.name}｜ClockTown 小鎮戰績` : "小鎮戰績｜ClockTown 鐘樓鎮",
    description: "查看血染鐘樓小鎮戰績統計與對局覆盤戰報。",
    robots: "noindex, nofollow",
  });

  useEffect(() => {
    if (!townId) return;
    setTownLoaded(false);
    const unsubTown = subscribeTown(townId, (t) => {
      setTown(t);
      setTownLoaded(true);
      if (t) {
        setEditTownName(t.name);
        setEditTownDesc(t.description || "");
      }
    });
    const unsubSt = subscribeTownStorytellers(townId, (list) => {
      if (!isLocalhostEnv) {
        setStorytellers(list);
        return;
      }
      const existingUids = new Set(list.map((m) => m.uid));
      setStorytellers([...list, ...MOCK_LOCAL_VILLAGERS.filter((m) => !existingUids.has(m.uid))]);
    });
    const unsubReplays = subscribeTownReplays(townId, (list) => {
      if (!isLocalhostEnv) {
        setReplays(list);
        return;
      }
      const existingIds = new Set(list.map((r) => r.replayId));
      setReplays([
        ...list,
        ...getMockLocalReplays(townId).filter((r) => !existingIds.has(r.replayId)),
      ]);
    });
    return () => {
      unsubTown();
      unsubSt();
      unsubReplays();
    };
  }, [townId]);

  useEffect(() => {
    if (!townId) return;
    const unsubMember = subscribeMyTownMembership(
      isGoogleUser ? user?.uid : undefined,
      setMyMembership,
    );
    const unsubMyApp = subscribeMyTownApplication(
      townId,
      isGoogleUser ? user?.uid : undefined,
      setMyApplication,
    );
    return () => {
      unsubMember();
      unsubMyApp();
    };
  }, [townId, user?.uid, isGoogleUser]);

  const isMayor = Boolean(isGoogleUser && town && user?.uid === town.mayorUid);
  const isTownMember = Boolean(
    isGoogleUser && townId && myMembership?.townId === townId,
  );
  const canManageTown = isMayor;
  const canRecordManualReplay = Boolean(
    isMayor ||
      (isTownMember &&
        (myMembership?.role === "storyteller" || myMembership?.role === "mayor")),
  );
  const myTownProfile = useMemo(
    () => (user?.uid ? storytellers.find((m) => m.uid === user.uid) || null : null),
    [storytellers, user?.uid],
  );

  useEffect(() => {
    if (myTownProfile?.name) {
      setMyTownNameInput(myTownProfile.name);
    }
  }, [myTownProfile?.name]);

  useEffect(() => {
    if (!townId || !canManageTown) {
      setApplications([]);
      return;
    }
    const unsubApps = subscribeTownApplications(townId, setApplications);
    const unsubSecret = subscribeTownSecretPasscode(townId, (saved) => {
      setNewPasscode(saved);
    });
    return () => {
      unsubApps();
      unsubSecret();
    };
  }, [townId, canManageTown]);

  const isUnlocked = Boolean(
    town &&
      (!town.passcodeHash ||
        isTownMember ||
        isAdmin ||
        unlockedHash === town.passcodeHash),
  );

  const showStorytellers = Boolean(
    town && (town.storytellersPublic !== false || isTownMember),
  );
  const showMembers = Boolean(
    town && (town.membersPublic !== false || isTownMember),
  );
  const showStats = Boolean(
    town && (town.statsPublic !== false || isTownMember),
  );

  const visibleMembers = useMemo(() => {
    return storytellers.filter((m) => {
      if (m.role === "mayor" || m.role === "storyteller") return showStorytellers;
      return showMembers;
    });
  }, [storytellers, showStorytellers, showMembers]);

  const filteredVisibleMembers = useMemo(() => {
    const q = memberListSearch.trim().toLowerCase();
    const roleRank = (role: TownStoryteller["role"]) =>
      role === "mayor" ? 0 : role === "storyteller" ? 1 : 2;
    return visibleMembers
      .filter((m) => {
        if (memberRoleFilter === "staff" && m.role === "villager") return false;
        if (memberRoleFilter === "villager" && m.role !== "villager") return false;
        if (q && !m.name.toLowerCase().includes(q)) return false;
        return true;
      })
      .sort((a, b) => roleRank(a.role) - roleRank(b.role));
  }, [visibleMembers, memberListSearch, memberRoleFilter]);

  const storytellerCount = useMemo(
    () => storytellers.filter((m) => m.role === "mayor" || m.role === "storyteller").length,
    [storytellers],
  );

  const townCustomTags = useMemo(() => town?.customTags || [], [town?.customTags]);

  const allAvailableTags = useMemo(() => {
    const set = new Set<string>(townCustomTags);
    replays.forEach((r) => (r.tags || []).forEach((t) => set.add(t)));
    return Array.from(set);
  }, [townCustomTags, replays]);

  const filteredReplays = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return replays.filter((r) => {
      if (winnerFilter !== "all" && r.winner !== winnerFilter) return false;
      if (tagFilter !== "all" && !(r.tags || []).includes(tagFilter)) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        (r.scriptName || "").toLowerCase().includes(q) ||
        r.storytellerName.toLowerCase().includes(q) ||
        (r.tags || []).some((t) => t.toLowerCase().includes(q)) ||
        r.playersSummary.some((p) => p.name.toLowerCase().includes(q))
      );
    });
  }, [replays, searchQuery, winnerFilter, tagFilter]);

  const stats = useMemo(() => {
    const base = tagFilter === "all" ? replays : replays.filter((r) => (r.tags || []).includes(tagFilter));
    const total = base.length;
    const goodWins = base.filter((r) => r.winner === "good").length;
    const evilWins = base.filter((r) => r.winner === "evil").length;
    const decided = goodWins + evilWins;
    return {
      total,
      goodWins,
      evilWins,
      goodRate: decided > 0 ? Math.round((goodWins / decided) * 100) : 0,
      evilRate: decided > 0 ? Math.round((evilWins / decided) * 100) : 0,
    };
  }, [replays, tagFilter]);

  const pendingApps = useMemo(
    () => applications.filter((a) => a.status === "pending"),
    [applications],
  );

  const selectedMemberStats = useMemo(() => {
    if (!selectedMember) return null;
    return computeMemberStats(replays, selectedMember.uid, [selectedMember.name]);
  }, [replays, selectedMember]);

  const selectedMemberRecentReplays = useMemo(() => {
    if (!selectedMember) return [];
    return replays
      .filter((r) => Boolean(findMemberEntryInReplay(r, selectedMember.uid, [selectedMember.name])))
      .slice(0, 5);
  }, [replays, selectedMember]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!town || !townId) return;
    setPasscodeError("");
    const ok = await verifyTownPasscode(town, passcodeInput);
    if (!ok) {
      setPasscodeError("密碼錯誤，請向小鎮鎮長或說書人確認。");
      return;
    }
    localStorage.setItem(unlockStorageKey(townId), town.passcodeHash);
    setUnlockedHash(town.passcodeHash);
  };

  const handleJoinTownClick = async () => {
    if (!town) return;
    if (!isGoogleUser || !user) {
      setIsLoginPromptOpen(true);
      return;
    }
    if (town.requireJoinApproval === false) {
      try {
        setIsBusy(true);
        setActionMsg(null);
        const preferredGameId =
          localStorage.getItem("botc_player_name")?.trim() ||
          user.displayName ||
          user.email?.split("@")[0] ||
          "旅人";
        await applyToTown(
          town.id,
          {
            uid: user.uid,
            name: preferredGameId,
            email: user.email || "",
            avatarUrl: user.photoURL,
          },
          "",
          "villager",
        );
        setActionMsg({ type: "ok", text: "已直接加入小鎮成為鎮民！" });
      } catch (err: unknown) {
        setActionMsg({
          type: "err",
          text: err instanceof Error ? err.message : "加入失敗",
        });
      } finally {
        setIsBusy(false);
      }
      return;
    }
    setIsJoinModalOpen(true);
  };

  const handleLoginThenJoin = async () => {
    if (!town) return;
    try {
      setIsBusy(true);
      const loggedInUser = await loginWithGoogle();
      setIsLoginPromptOpen(false);
      if (town.requireJoinApproval === false) {
        const preferredGameId =
          localStorage.getItem("botc_player_name")?.trim() ||
          loggedInUser.displayName ||
          loggedInUser.email?.split("@")[0] ||
          "旅人";
        await applyToTown(
          town.id,
          {
            uid: loggedInUser.uid,
            name: preferredGameId,
            email: loggedInUser.email || "",
            avatarUrl: loggedInUser.photoURL,
          },
          "",
          "villager",
        );
        setActionMsg({ type: "ok", text: "已登入並直接加入小鎮成為鎮民！" });
      } else {
        setIsJoinModalOpen(true);
      }
    } catch (err: unknown) {
      setActionMsg({
        type: "err",
        text: err instanceof Error ? err.message : "登入或加入失敗",
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleUploadTownIcon = async (file: File) => {
    if (!town) return;
    try {
      setIsBusy(true);
      const raw = await readFileAsDataUrl(file);
      const resized = await resizeImage(raw, AVATAR_OPTIONS);
      await updateTownIcon(town.id, resized);
      setActionMsg({ type: "ok", text: "已更新小鎮 Icon。" });
    } catch (err: unknown) {
      setActionMsg({
        type: "err",
        text: err instanceof Error ? err.message : "上傳小鎮 Icon 失敗",
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleSelectTownIcon = async (icon: string) => {
    if (!town) return;
    try {
      setIsBusy(true);
      await updateTownIcon(town.id, icon);
      setActionMsg({ type: "ok", text: icon ? "已更新小鎮 Icon。" : "已清除小鎮 Icon。" });
    } catch (err: unknown) {
      setActionMsg({
        type: "err",
        text: err instanceof Error ? err.message : "更新小鎮 Icon 失敗",
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!townId || !user || !isGoogleUser) return;
    try {
      setIsBusy(true);
      setActionMsg(null);
      const preferredGameId =
        localStorage.getItem("botc_player_name")?.trim() ||
        user.displayName ||
        user.email?.split("@")[0] ||
        "說書人";
      const result = await applyToTown(
        townId,
        {
          uid: user.uid,
          name: preferredGameId,
          email: user.email || "",
          avatarUrl: user.photoURL,
        },
        applyMessage,
        "villager",
      );
      setApplyMessage("");
      setActionMsg({
        type: "ok",
        text: result.autoJoined
          ? "已直接加入小鎮成為鎮民！"
          : "已送出加入申請，請等待鎮長審核。",
      });
    } catch (err: unknown) {
      setActionMsg({
        type: "err",
        text: err instanceof Error ? err.message : "申請失敗",
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleApprove = async (app: TownApplication) => {
    if (!town) return;
    try {
      setIsBusy(true);
      setActionMsg(null);
      await approveTownApplication(town.id, town.name, app);
      const roleText = app.requestedRole === "villager" ? "鎮民" : "說書人";
      setActionMsg({ type: "ok", text: `已批准 ${app.name} 加入小鎮（${roleText}）。` });
    } catch (err: unknown) {
      setActionMsg({
        type: "err",
        text: err instanceof Error ? err.message : "批准失敗",
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleReject = async (app: TownApplication) => {
    if (!town) return;
    try {
      setIsBusy(true);
      await rejectTownApplication(town.id, app.uid);
      setActionMsg({ type: "ok", text: `已拒絕 ${app.name} 的申請。` });
    } catch (err: unknown) {
      setActionMsg({
        type: "err",
        text: err instanceof Error ? err.message : "操作失敗",
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleRemoveStoryteller = async (st: TownStoryteller) => {
    if (!town) return;
    if (!window.confirm(`確定要移除說書人「${st.name}」嗎？`)) return;
    try {
      setIsBusy(true);
      await removeTownStoryteller(town.id, st.uid);
      setActionMsg({ type: "ok", text: `已移除說書人 ${st.name}。` });
    } catch (err: unknown) {
      setActionMsg({
        type: "err",
        text: err instanceof Error ? err.message : "移除失敗",
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleSavePasscode = async (clear = false) => {
    if (!town) return;
    try {
      setIsBusy(true);
      setActionMsg(null);
      const val = clear ? "" : newPasscode;
      await updateTownPasscode(town.id, val);
      if (clear) setNewPasscode("");
      setActionMsg({
        type: "ok",
        text: val.trim() ? "已更新小鎮戰報密碼。" : "已清除密碼，目前此小鎮戰報為公開檢視。",
      });
    } catch (err: unknown) {
      setActionMsg({
        type: "err",
        text: err instanceof Error ? err.message : "更新密碼失敗",
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleSaveTownInfo = async () => {
    if (!town) return;
    try {
      setIsBusy(true);
      await updateTownInfo(town.id, editTownName, editTownDesc);
      setActionMsg({ type: "ok", text: "已更新小鎮資訊。" });
    } catch (err: unknown) {
      setActionMsg({
        type: "err",
        text: err instanceof Error ? err.message : "更新失敗",
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleDeleteReplay = async (replay: TownReplaySummary) => {
    if (!town) return;
    if (!window.confirm(`確定要永久刪除戰報「${replay.title}」嗎？`)) return;
    try {
      setIsBusy(true);
      await deleteTownReplay(town.id, replay.replayId);
      setActionMsg({ type: "ok", text: "已刪除戰報。" });
    } catch (err: unknown) {
      setActionMsg({
        type: "err",
        text: err instanceof Error ? err.message : "刪除失敗",
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleToggleSetting = async (
    key: "storytellersPublic" | "membersPublic" | "statsPublic" | "requireJoinApproval",
    currentValue: boolean,
  ) => {
    if (!town) return;
    try {
      setIsBusy(true);
      await updateTownSettings(town.id, { [key]: !currentValue });
    } catch (err: unknown) {
      setActionMsg({
        type: "err",
        text: err instanceof Error ? err.message : "更新設定失敗",
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleChangeMemberRole = async (
    m: TownStoryteller,
    nextRole: "storyteller" | "villager",
  ) => {
    if (!town || m.role === "mayor" || m.role === nextRole) return;
    try {
      setIsBusy(true);
      await updateTownMemberRole(town.id, m.uid, nextRole);
      setActionMsg({
        type: "ok",
        text: `已將 ${m.name} 變更為「${nextRole === "storyteller" ? "說書人" : "鎮民"}」。`,
      });
    } catch (err: unknown) {
      setActionMsg({
        type: "err",
        text: err instanceof Error ? err.message : "變更身分失敗",
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleAddTownTag = async () => {
    if (!town || !newTagInput.trim()) return;
    try {
      setIsBusy(true);
      await updateTownCustomTags(town.id, [...townCustomTags, newTagInput.trim()]);
      setNewTagInput("");
    } catch (err: unknown) {
      setActionMsg({
        type: "err",
        text: err instanceof Error ? err.message : "新增標籤失敗",
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleRemoveTownTag = async (tagToRemove: string) => {
    if (!town) return;
    try {
      setIsBusy(true);
      await updateTownCustomTags(
        town.id,
        townCustomTags.filter((t) => t !== tagToRemove),
      );
    } catch (err: unknown) {
      setActionMsg({
        type: "err",
        text: err instanceof Error ? err.message : "移除標籤失敗",
      });
    } finally {
      setIsBusy(false);
    }
  };

  if (loading || !townLoaded) {
    return (
      <div
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="rounded-2xl border-2 border-amber-200/35 bg-zinc-800/95 px-8 py-6 text-zinc-200 shadow-2xl"
        >
          載入小鎮資料中...
        </div>
      </div>
    );
  }

  if (!town) {
    return (
      <div
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="flex flex-col items-center gap-4 rounded-2xl border-2 border-amber-200/35 bg-zinc-800/95 p-8 text-zinc-100 shadow-2xl"
        >
          <div className="text-xl font-bold">找不到這個小鎮</div>
          <button
            onClick={onClose}
            className="rounded-lg border-2 border-amber-300/60 bg-zinc-900/90 px-5 py-2 text-sm font-bold text-amber-100 hover:bg-amber-900/60 transition-colors"
          >
            {backLabel}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={(e) => {
        e.stopPropagation();
        onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-2 sm:p-6 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-5xl max-h-[92vh] sm:max-h-[90vh] overflow-y-auto rounded-2xl border-2 border-amber-200/35 bg-zinc-800/95 p-3.5 sm:p-6 text-zinc-100 shadow-2xl space-y-4 sm:space-y-5"
      >
        {/* Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 sm:gap-4 rounded-xl border border-white/20 bg-zinc-900/75 p-4 sm:p-5 shadow-lg">
          <div className="flex min-w-0 flex-1 items-start gap-3">
            {town.icon && (
              town.icon.startsWith("data:") || town.icon.startsWith("http") ? (
                <img
                  src={town.icon}
                  alt={town.name}
                  className="h-12 w-12 sm:h-14 sm:w-14 shrink-0 rounded-xl border border-amber-300/45 object-cover shadow-md"
                />
              ) : (
                <div className="flex h-12 w-12 sm:h-14 sm:w-14 shrink-0 items-center justify-center rounded-xl border border-amber-300/45 bg-zinc-800 text-2xl sm:text-3xl shadow-md">
                  {town.icon}
                </div>
              )
            )}
            <div className="min-w-0 flex-1">
              <h1 className="text-xl sm:text-3xl font-bold font-serif tracking-wider text-amber-200 break-words">
                {town.name}
              </h1>
              {town.description && (
                <p className="mt-1 sm:mt-1.5 text-sm sm:text-base text-zinc-200 break-words">{town.description}</p>
              )}
              <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm font-medium text-amber-100/85">
                <span>{showStorytellers ? `鎮長：${town.mayorName}` : "鎮長：不公開"}</span>
                <span>•</span>
                <span>{showStorytellers ? `說書人：${storytellerCount} 位` : "說書人：不公開"}</span>
                <span>•</span>
                <span>{town.passcodeHash ? "遊戲紀錄：需密碼" : "遊戲紀錄：公開"}</span>
              </div>
            </div>
          </div>

          <div className="flex w-full sm:w-auto flex-wrap items-center justify-end gap-2 sm:gap-2.5">
            {!isTownMember && !myMembership && (
              myApplication?.status === "pending" ? (
                <span className="rounded-lg border border-amber-400/50 bg-amber-950/60 px-3 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-bold text-amber-200">
                  申請審核中
                </span>
              ) : (
                <button
                  type="button"
                  onClick={handleJoinTownClick}
                  disabled={isBusy}
                  className="rounded-lg border border-emerald-400/60 bg-emerald-700/85 px-3 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-bold text-white shadow-md hover:bg-emerald-600 transition-colors disabled:opacity-50"
                >
                  加入小鎮
                </button>
              )
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border-2 border-amber-300/60 bg-zinc-800 px-3.5 sm:px-5 py-1.5 sm:py-2 text-xs sm:text-sm font-bold text-amber-100 shadow-md hover:bg-amber-900/60 hover:border-amber-200 transition-colors"
            >
              {backLabel}
            </button>
          </div>
        </div>

        {actionMsg && (
          <div
            className={`rounded-lg border p-3 text-sm ${
              actionMsg.type === "ok"
                ? "border-emerald-500/40 bg-emerald-950/50 text-emerald-200"
                : "border-red-500/40 bg-red-950/50 text-red-200"
            }`}
          >
            {actionMsg.text}
          </div>
        )}

        {/* My Town Profile (Town Nickname & Avatar, decoupled from in-game name) */}
        {isTownMember && myTownProfile && (
          <div className="rounded-xl border border-white/20 bg-zinc-900/75 overflow-hidden">
            <button
              type="button"
              onClick={() => setIsMyTownProfileOpen((v) => !v)}
              className="flex w-full items-center justify-between gap-2 px-4 sm:px-6 py-3.5 text-left hover:bg-white/5 transition-colors"
            >
              <div className="flex min-w-0 items-center gap-3">
                {myTownProfile.avatarUrl ? (
                  <img
                    src={myTownProfile.avatarUrl}
                    alt={myTownProfile.name}
                    className="h-8 w-8 shrink-0 rounded-full border border-amber-300/50 object-cover"
                  />
                ) : (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-amber-300/40 bg-zinc-800 text-xs font-bold text-amber-200">
                    {(myTownProfile.name || "成").slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-white">我的城鎮檔案</h2>
                  <p className="truncate text-xs text-zinc-400">
                    城鎮暱稱：{myTownProfile.name}
                  </p>
                </div>
              </div>
              <span className="shrink-0 whitespace-nowrap text-xs font-bold text-amber-200/80">
                {isMyTownProfileOpen ? "▲ 收起" : "▼ 編輯"}
              </span>
            </button>

            {isMyTownProfileOpen && (
              <div className="border-t border-white/15 p-4 sm:p-6 grid gap-5 sm:gap-6 md:grid-cols-2">
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const trimmed = myTownNameInput.trim();
                    if (!trimmed) return;
                    try {
                      setIsBusy(true);
                      await renameTownMember(town.id, myTownProfile.uid, trimmed, {
                        isMayorMember: isMayor,
                      });
                      setActionMsg({ type: "ok", text: `已更新城鎮暱稱為「${trimmed}」。` });
                    } catch (err: unknown) {
                      const msg = err instanceof Error ? err.message : "更新城鎮暱稱失敗";
                      setActionMsg({ type: "err", text: msg });
                    } finally {
                      setIsBusy(false);
                    }
                  }}
                  className="space-y-2"
                >
                  <label className="block text-sm font-bold text-amber-200/90">
                    城鎮暱稱
                  </label>
                  <p className="text-xs text-zinc-400">
                    僅顯示於本小鎮成員名單與戰報，不會更改你在遊戲房間內的暱稱。
                  </p>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={myTownNameInput}
                      onChange={(e) => setMyTownNameInput(e.target.value)}
                      placeholder="輸入城鎮暱稱..."
                      className="min-w-0 flex-1 rounded-md border border-white/20 bg-black/60 px-3 py-2 text-sm text-white"
                    />
                    <button
                      type="submit"
                      disabled={isBusy || !myTownNameInput.trim()}
                      className="shrink-0 rounded-md bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-500 disabled:opacity-50"
                    >
                      儲存
                    </button>
                  </div>
                </form>

                <div className="space-y-2">
                  <label className="block text-sm font-bold text-amber-200/90">
                    城鎮照片
                  </label>
                  <p className="text-xs text-zinc-400">
                    顯示於本小鎮成員名單與個人戰績面板（不影響遊戲內頭像）。
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    {myTownProfile.avatarUrl ? (
                      <img
                        src={myTownProfile.avatarUrl}
                        alt={myTownProfile.name}
                        className="h-12 w-12 rounded-full border-2 border-amber-300/60 object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-white/20 bg-zinc-800 text-base font-bold text-zinc-300">
                        {(myTownProfile.name || "成").slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <label className="cursor-pointer rounded-md border border-amber-400/50 bg-amber-950/60 px-3 py-2 text-xs font-bold text-amber-200 hover:bg-amber-900/70 transition-colors">
                      上傳照片
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (!file) return;
                          try {
                            setIsBusy(true);
                            const raw = await readFileAsDataUrl(file);
                            const compressed = await resizeImage(raw, AVATAR_OPTIONS);
                            await updateTownMemberAvatar(town.id, myTownProfile.uid, compressed);
                            setActionMsg({ type: "ok", text: "已更新城鎮照片。" });
                          } catch (err: unknown) {
                            const msg = err instanceof Error ? err.message : "上傳城鎮照片失敗";
                            setActionMsg({ type: "err", text: msg });
                          } finally {
                            setIsBusy(false);
                          }
                        }}
                      />
                    </label>
                    {myTownProfile.avatarUrl && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={async () => {
                          try {
                            setIsBusy(true);
                            await updateTownMemberAvatar(town.id, myTownProfile.uid, null);
                            setActionMsg({ type: "ok", text: "已移除城鎮照片。" });
                          } catch (err: unknown) {
                            const msg = err instanceof Error ? err.message : "移除城鎮照片失敗";
                            setActionMsg({ type: "err", text: msg });
                          } finally {
                            setIsBusy(false);
                          }
                        }}
                        className="rounded-md border border-white/20 bg-white/10 px-3 py-2 text-xs text-zinc-200 hover:bg-white/20 disabled:opacity-50"
                      >
                        移除
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Mayor Management Panel (Only Mayor, Collapsible) */}
        {canManageTown && (
          <div className="rounded-xl border border-amber-500/35 bg-amber-950/25 backdrop-blur-md overflow-hidden">
            <button
              type="button"
              onClick={() => setIsMayorPanelOpen((v) => !v)}
              className="flex w-full items-center justify-between gap-2 px-4 sm:px-6 py-4 text-left hover:bg-amber-950/35 transition-colors"
            >
              <div className="flex items-center gap-2 sm:gap-3">
                <h2 className="text-base sm:text-lg font-bold text-amber-200">鎮長管理面板</h2>
                {pendingApps.length > 0 && (
                  <span className="rounded-full bg-amber-500 px-2.5 py-0.5 text-xs font-bold text-black">
                    {pendingApps.length} 待審核
                  </span>
                )}
              </div>
              <span className="shrink-0 text-xs font-bold text-amber-200/80">
                {isMayorPanelOpen ? "▲ 收起" : "▼ 展開"}
              </span>
            </button>

            {isMayorPanelOpen && (
              <div className="border-t border-amber-500/20 p-4 sm:p-6 space-y-6">
                {/* Pending Applications */}
                <div className="space-y-3">
                  <h3 className="text-sm font-bold text-white/90">
                    入鎮申請 ({pendingApps.length})
                  </h3>
                  {pendingApps.length === 0 ? (
                    <div className="rounded-lg border border-dashed border-white/15 bg-black/30 p-4 text-xs text-white/45">
                      目前沒有待審核的申請。
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {pendingApps.map((app) => (
                        <div
                          key={app.uid}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-black/50 p-3"
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-white">
                              <span>{app.name}</span>
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${
                                  app.requestedRole === "villager"
                                    ? "bg-emerald-500/25 text-emerald-200"
                                    : "bg-indigo-500/25 text-indigo-200"
                                }`}
                              >
                                {app.requestedRole === "villager" ? "鎮民" : "說書人"}
                              </span>
                              <span className="break-all text-xs font-normal text-white/50">({app.email})</span>
                            </div>
                            {app.message && (
                              <p className="text-xs text-white/70">備註：{app.message}</p>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleApprove(app)}
                              disabled={isBusy}
                              className="rounded bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
                            >
                              批准
                            </button>
                            <button
                              onClick={() => handleReject(app)}
                              disabled={isBusy}
                              className="rounded bg-red-900/70 px-3 py-1.5 text-xs font-bold text-red-200 hover:bg-red-800 disabled:opacity-50"
                            >
                              拒絕
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Town Settings: Row 1 (Info + Icon), Row 2 (Settings + Tags), Row 3 (Passcode) */}
                <div className="grid gap-6 md:grid-cols-2 border-t border-amber-500/20 pt-4">
                  <div className="space-y-2">
                    <label className="block text-sm font-bold text-white/85">
                      小鎮名稱與簡介
                    </label>
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                      <input
                        type="text"
                        value={editTownName}
                        onChange={(e) => setEditTownName(e.target.value)}
                        placeholder="小鎮名稱"
                        className="w-full sm:w-2/5 min-w-0 rounded-md border border-white/20 bg-black/60 px-3 py-2 text-sm text-white"
                      />
                      <input
                        type="text"
                        value={editTownDesc}
                        onChange={(e) => setEditTownDesc(e.target.value)}
                        placeholder="簡介（選填）"
                        className="w-full min-w-0 sm:flex-1 rounded-md border border-white/20 bg-black/60 px-3 py-2 text-sm text-white"
                      />
                      <button
                        onClick={handleSaveTownInfo}
                        disabled={isBusy}
                        className="w-full sm:w-auto shrink-0 whitespace-nowrap rounded-md bg-white/15 px-3 py-2 text-xs font-bold text-white hover:bg-white/25 disabled:opacity-40"
                      >
                        更新
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-sm font-bold text-white/85">
                      小鎮 Icon
                    </label>
                    <div className="flex items-center gap-3 rounded-md border border-white/15 bg-black/40 px-3 py-1.5">
                      {town.icon && (town.icon.startsWith("data:") || town.icon.startsWith("http")) ? (
                        <img
                          src={town.icon}
                          alt={town.name}
                          className="h-9 w-9 shrink-0 rounded-lg border border-amber-300/40 object-cover"
                        />
                      ) : (
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-dashed border-white/20 text-[10px] text-white/40">
                          無圖
                        </span>
                      )}
                      <label className="cursor-pointer rounded-md border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-bold text-white hover:bg-white/20 transition-colors">
                        上傳圖片
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleUploadTownIcon(file);
                            e.currentTarget.value = "";
                          }}
                        />
                      </label>
                      {town.icon && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleSelectTownIcon("")}
                          className="rounded-md border border-red-400/30 bg-red-950/40 px-2.5 py-1.5 text-xs text-red-200 hover:bg-red-900/60"
                        >
                          移除
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-sm font-bold text-white/85">
                      小鎮設定
                    </label>
                    <div className="grid grid-cols-2 gap-2 rounded-md border border-white/15 bg-black/40 p-3 text-xs">
                      <label className="flex cursor-pointer items-center gap-2 text-zinc-200">
                        <input
                          type="checkbox"
                          checked={town.storytellersPublic !== false}
                          disabled={isBusy}
                          onChange={() =>
                            handleToggleSetting(
                              "storytellersPublic",
                              town.storytellersPublic !== false,
                            )
                          }
                        />
                        <span>公開說書人</span>
                      </label>
                      <label className="flex cursor-pointer items-center gap-2 text-zinc-200">
                        <input
                          type="checkbox"
                          checked={town.membersPublic !== false}
                          disabled={isBusy}
                          onChange={() =>
                            handleToggleSetting("membersPublic", town.membersPublic !== false)
                          }
                        />
                        <span>公開成員</span>
                      </label>
                      <label className="flex cursor-pointer items-center gap-2 text-zinc-200">
                        <input
                          type="checkbox"
                          checked={town.statsPublic !== false}
                          disabled={isBusy}
                          onChange={() =>
                            handleToggleSetting("statsPublic", town.statsPublic !== false)
                          }
                        />
                        <span>公開戰績</span>
                      </label>
                      <label className="flex cursor-pointer items-center gap-2 text-zinc-200">
                        <input
                          type="checkbox"
                          checked={town.requireJoinApproval !== false}
                          disabled={isBusy}
                          onChange={() =>
                            handleToggleSetting(
                              "requireJoinApproval",
                              town.requireJoinApproval !== false,
                            )
                          }
                        />
                        <span>進入審核</span>
                      </label>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <label className="block text-sm font-bold text-white/85">
                      定義遊戲標籤
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        maxLength={20}
                        value={newTagInput}
                        onChange={(e) => setNewTagInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddTownTag();
                          }
                        }}
                        placeholder="輸入標籤（如：春季盃、新手教學）"
                        className="min-w-0 flex-1 rounded-md border border-white/20 bg-black/60 px-3 py-2 text-sm text-white placeholder:text-white/30"
                      />
                      <button
                        type="button"
                        onClick={handleAddTownTag}
                        disabled={isBusy || !newTagInput.trim()}
                        className="shrink-0 whitespace-nowrap rounded-md bg-indigo-600 px-3 py-2 text-xs font-bold text-white hover:bg-indigo-500 disabled:opacity-40"
                      >
                        ＋ 新增標籤
                      </button>
                    </div>
                    {townCustomTags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {townCustomTags.map((tag) => (
                          <span
                            key={tag}
                            className="inline-flex items-center gap-1 rounded-full border border-indigo-400/30 bg-indigo-950/60 px-2.5 py-0.5 text-xs text-indigo-200"
                          >
                            #{tag}
                            <button
                              type="button"
                              onClick={() => handleRemoveTownTag(tag)}
                              className="ml-0.5 text-white/50 hover:text-red-300"
                              title="移除標籤"
                            >
                              ✕
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="space-y-2 md:col-span-2">
                    <label className="block text-sm font-bold text-white/85">
                      遊戲紀錄密碼（最多 {PASSCODE_MAX_LENGTH} 字）
                    </label>
                    <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                      <input
                        type="text"
                        maxLength={PASSCODE_MAX_LENGTH}
                        value={newPasscode}
                        onChange={(e) => setNewPasscode(e.target.value)}
                        placeholder="輸入新密碼（最多15字）"
                        className="w-full sm:w-auto min-w-0 sm:flex-1 rounded-md border border-white/20 bg-black/60 px-3 py-2 text-sm text-white placeholder:text-white/30"
                      />
                      <button
                        onClick={() => handleSavePasscode(false)}
                        disabled={isBusy || !newPasscode.trim()}
                        className="flex-1 sm:flex-initial shrink-0 whitespace-nowrap rounded-md bg-amber-600 px-3 py-2 text-xs font-bold text-white hover:bg-amber-500 disabled:opacity-40"
                      >
                        儲存密碼
                      </button>
                      {town.passcodeHash && (
                        <button
                          onClick={() => handleSavePasscode(true)}
                          disabled={isBusy}
                          className="flex-1 sm:flex-initial shrink-0 whitespace-nowrap rounded-md border border-white/20 bg-white/10 px-3 py-2 text-xs text-white/80 hover:bg-white/20 disabled:opacity-40"
                        >
                          設為公開
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Mayor Member Rename & Replay Sync */}
                  <div className="space-y-2 md:col-span-2 border-t border-amber-500/20 pt-4">
                    <label className="block text-sm font-bold text-white/85">
                      指定成員改名與戰報同步
                    </label>
                    <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-2">
                      <select
                        value={mayorRenameTargetUid}
                        onChange={(e) => {
                          const uid = e.target.value;
                          setMayorRenameTargetUid(uid);
                          const m = storytellers.find((x) => x.uid === uid);
                          setMayorRenameInput(m?.name || "");
                        }}
                        className="w-full sm:w-auto rounded-md border border-white/15 bg-black/70 px-3 py-2 text-xs text-white"
                      >
                        <option value="">選擇小鎮成員...</option>
                        {storytellers.map((m) => (
                          <option key={m.uid} value={m.uid}>
                            {m.name}（{m.role === "mayor" ? "鎮長" : m.role === "storyteller" ? "說書人" : "鎮民"}）
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={mayorRenameInput}
                        onChange={(e) => setMayorRenameInput(e.target.value)}
                        placeholder="輸入新的城鎮暱稱..."
                        className="w-full sm:min-w-[180px] sm:flex-1 rounded-md border border-white/15 bg-black/60 px-3 py-2 text-xs text-white placeholder:text-white/30"
                      />
                      <button
                        type="button"
                        disabled={isBusy || !mayorRenameTargetUid || !mayorRenameInput.trim()}
                        onClick={async () => {
                          const target = storytellers.find((x) => x.uid === mayorRenameTargetUid);
                          const trimmed = mayorRenameInput.trim();
                          if (!target || !trimmed) return;
                          try {
                            setIsBusy(true);
                            const synced = await renameTownMember(town.id, target.uid, trimmed, {
                              isMayorMember: target.role === "mayor",
                              syncReplays: mayorSyncReplays,
                              oldName: target.name,
                            });
                            setActionMsg({
                              type: "ok",
                              text:
                                synced > 0
                                  ? `已將「${target.name}」改名為「${trimmed}」，並同步更新 ${synced} 場戰報。`
                                  : `已將「${target.name}」改名為「${trimmed}」。`,
                            });
                          } catch (err: unknown) {
                            const msg = err instanceof Error ? err.message : "更改成員名稱失敗";
                            setActionMsg({ type: "err", text: msg });
                          } finally {
                            setIsBusy(false);
                          }
                        }}
                        className="w-full sm:w-auto shrink-0 rounded-md bg-amber-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-amber-500 disabled:opacity-40"
                      >
                        套用改名
                      </button>
                    </div>
                    <label className="flex items-center gap-2 text-xs text-white/75 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={mayorSyncReplays}
                        onChange={(e) => setMayorSyncReplays(e.target.checked)}
                        className="rounded border-white/30 bg-black/60"
                      />
                      <span>同時更新本鎮歷史戰報中的名稱</span>
                    </label>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Passcode Gate or Town Stats + Replays */}
        {!isUnlocked ? (
          <div className="mx-auto max-w-md rounded-xl border border-amber-500/30 bg-black/75 p-5 sm:p-8 text-center backdrop-blur-md shadow-2xl space-y-4">
            <h2 className="text-xl font-bold text-amber-100">此小鎮戰報已受密碼保護</h2>
            <p className="text-sm text-white/60">
              請輸入小鎮自定義密碼以查看戰績統計與對局覆盤（一般玩家無須登入）。
            </p>
            <form onSubmit={handleUnlock} className="space-y-3">
              <input
                type="password"
                maxLength={PASSCODE_MAX_LENGTH}
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                placeholder="輸入小鎮密碼"
                className="w-full rounded-md border border-white/20 bg-black/60 px-4 py-2.5 text-center text-white placeholder:text-white/30"
              />
              {passcodeError && (
                <p className="text-xs text-red-400">{passcodeError}</p>
              )}
              <button
                type="submit"
                className="w-full rounded-md bg-amber-600 py-2.5 text-sm font-bold text-white hover:bg-amber-500 transition-colors"
              >
                解鎖小鎮戰報
              </button>
            </form>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Stats Cards */}
            {showStats && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
                <div className="rounded-xl border border-white/20 bg-zinc-900/75 p-3 sm:p-4">
                  <div className="text-xs text-zinc-400">累積對局</div>
                  <div className="mt-1 text-xl sm:text-2xl font-bold text-white">{stats.total} 場</div>
                </div>
                <div className="rounded-xl border border-blue-400/30 bg-blue-950/40 p-3 sm:p-4">
                  <div className="text-xs text-blue-300/90">正義陣營勝場</div>
                  <div className="mt-1 text-xl sm:text-2xl font-bold text-blue-200">
                    {stats.goodWins} 場 <span className="text-xs sm:text-sm font-normal">({stats.goodRate}%)</span>
                  </div>
                </div>
                <div className="rounded-xl border border-red-400/30 bg-red-950/40 p-3 sm:p-4">
                  <div className="text-xs text-red-300/90">邪惡陣營勝場</div>
                  <div className="mt-1 text-xl sm:text-2xl font-bold text-red-200">
                    {stats.evilWins} 場 <span className="text-xs sm:text-sm font-normal">({stats.evilRate}%)</span>
                  </div>
                </div>
                <div className="rounded-xl border border-white/20 bg-zinc-900/75 p-3 sm:p-4">
                  <div className="text-xs text-zinc-400">小鎮說書人</div>
                  <div className="mt-1 text-xl sm:text-2xl font-bold text-amber-200">{storytellerCount} 位</div>
                </div>
              </div>
            )}

            {/* Section Tabs: Replays vs Members */}
            {(showStorytellers || showMembers) && (
              <div className="flex items-center gap-2 border-b border-white/15 pb-2">
                <button
                  type="button"
                  onClick={() => setActiveSectionTab("replays")}
                  className={`rounded-lg px-3.5 py-2 text-xs sm:text-sm font-bold transition-colors ${
                    activeSectionTab === "replays"
                      ? "bg-amber-600/90 text-white shadow"
                      : "bg-zinc-900/70 text-zinc-300 hover:bg-white/10"
                  }`}
                >
                  小鎮戰報 ({replays.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveSectionTab("members")}
                  className={`rounded-lg px-3.5 py-2 text-xs sm:text-sm font-bold transition-colors ${
                    activeSectionTab === "members"
                      ? "bg-amber-600/90 text-white shadow"
                      : "bg-zinc-900/70 text-zinc-300 hover:bg-white/10"
                  }`}
                >
                  小鎮成員 ({visibleMembers.length})
                </button>
              </div>
            )}

            {/* Members List Tab */}
            {(showStorytellers || showMembers) && activeSectionTab === "members" && (
              <div className="rounded-xl border border-white/20 bg-zinc-900/75 p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base sm:text-lg font-bold text-white/90">小鎮成員</h2>
                    {isTownMember && (
                      <span className="text-xs text-zinc-400">
                        （點擊成員可查看個人戰績）
                      </span>
                    )}
                  </div>
                  {(!showStorytellers || !showMembers) && isTownMember && (
                    <span className="rounded bg-white/10 px-2 py-0.5 text-[11px] text-white/60">
                      部分身分僅小鎮成員可見
                    </span>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={memberListSearch}
                    onChange={(e) => setMemberListSearch(e.target.value)}
                    placeholder="搜尋成員名稱..."
                    className="w-full sm:flex-1 rounded-md border border-white/15 bg-black/60 px-3 py-1.5 text-xs text-white placeholder:text-white/30"
                  />
                  <div className="grid grid-cols-3 sm:flex gap-1.5">
                    {(
                      [
                        { id: "all", label: "全部" },
                        { id: "staff", label: "鎮長/說書人" },
                        { id: "villager", label: "鎮民" },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setMemberRoleFilter(opt.id)}
                        className={`rounded-md border px-2.5 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
                          memberRoleFilter === opt.id
                            ? "border-amber-400/60 bg-amber-950/60 text-amber-200"
                            : "border-white/15 bg-black/40 text-zinc-300 hover:bg-white/10"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredVisibleMembers.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-white/15 bg-black/30 p-6 text-center text-xs text-zinc-400">
                    沒有符合條件的小鎮成員。
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {filteredVisibleMembers.map((st) => (
                      <div
                        key={st.uid}
                        onClick={() => {
                          if (isTownMember) {
                            setSelectedMember(st);
                          }
                        }}
                        role={isTownMember ? "button" : undefined}
                        tabIndex={isTownMember ? 0 : undefined}
                        onKeyDown={(e) => {
                          if (isTownMember && (e.key === "Enter" || e.key === " ")) {
                            e.preventDefault();
                            setSelectedMember(st);
                          }
                        }}
                        className={`flex items-center justify-between gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-2 text-sm ${
                          isTownMember
                            ? "cursor-pointer transition-colors hover:border-amber-300/50 hover:bg-white/10"
                            : ""
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          {st.avatarUrl ? (
                            <img
                              src={st.avatarUrl}
                              alt={st.name}
                              className="h-6 w-6 shrink-0 rounded-full object-cover border border-amber-300/40"
                            />
                          ) : (
                            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-zinc-800 text-[11px] font-bold text-amber-200/80 border border-white/15">
                              {(st.name || "成").slice(0, 1).toUpperCase()}
                            </div>
                          )}
                          <span className="truncate font-medium text-white">{st.name}</span>
                        </div>
                        {canManageTown && st.role !== "mayor" ? (
                          <select
                            value={st.role}
                            disabled={isBusy}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === "kick") {
                                handleRemoveStoryteller(st);
                              } else {
                                handleChangeMemberRole(
                                  st,
                                  val as "storyteller" | "villager",
                                );
                              }
                            }}
                            className="shrink-0 rounded border border-white/20 bg-zinc-900 px-1.5 py-0.5 text-[11px] font-bold text-white"
                          >
                            <option value="villager">鎮民</option>
                            <option value="storyteller">說書人</option>
                            <option value="kick" className="text-red-300">
                              驅除
                            </option>
                          </select>
                        ) : (
                          <span
                            className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                              st.role === "mayor"
                                ? "bg-amber-500/25 text-amber-200"
                                : st.role === "storyteller"
                                  ? "bg-indigo-500/25 text-indigo-200"
                                  : "bg-emerald-500/25 text-emerald-200"
                            }`}
                          >
                            {st.role === "mayor"
                              ? "鎮長"
                              : st.role === "storyteller"
                                ? "說書人"
                                : "鎮民"}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Replays & Match History */}
            {(!(showStorytellers || showMembers) || activeSectionTab === "replays") && (
            <div className="rounded-xl border border-white/20 bg-zinc-900/75 p-4 sm:p-5 space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-white">
                    小鎮戰報
                    {tagFilter !== "all" && (
                      <span className="ml-2 text-xs font-normal text-indigo-300">
                        （標籤：#{tagFilter}）
                      </span>
                    )}
                  </h2>
                  {canRecordManualReplay && (
                    <button
                      type="button"
                      onClick={() => {
                        setPasteReportInput("");
                        setIsPasteImportOpen(true);
                      }}
                      className="shrink-0 whitespace-nowrap rounded-md border border-amber-400/50 bg-amber-950/60 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-900/70 transition-colors"
                    >
                      + 補登戰報
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="搜尋標題、劇本、標籤或玩家..."
                    className="col-span-2 sm:w-64 rounded-md border border-white/15 bg-black/60 px-3 py-1.5 text-xs text-white placeholder:text-white/30"
                  />
                  {allAvailableTags.length > 0 && (
                    <select
                      value={tagFilter}
                      onChange={(e) => setTagFilter(e.target.value)}
                      className="w-full sm:w-auto rounded-md border border-white/15 bg-black/80 px-2.5 py-1.5 text-xs text-white"
                    >
                      <option value="all">全部標籤</option>
                      {allAvailableTags.map((tag) => (
                        <option key={tag} value={tag}>
                          #{tag}
                        </option>
                      ))}
                    </select>
                  )}
                  <select
                    value={winnerFilter}
                    onChange={(e) => setWinnerFilter(e.target.value as "all" | "good" | "evil")}
                    className={`${allAvailableTags.length > 0 ? "" : "col-span-2"} w-full sm:w-auto rounded-md border border-white/15 bg-black/80 px-2.5 py-1.5 text-xs text-white`}
                  >
                    <option value="all">全部勝方</option>
                    <option value="good">正義勝利</option>
                    <option value="evil">邪惡勝利</option>
                  </select>
                </div>
              </div>

              {filteredReplays.length === 0 ? (
                <div className="rounded-lg border border-dashed border-white/15 bg-black/30 p-8 text-center text-sm text-white/40">
                  尚無符合條件的戰報紀錄。由小鎮說書人開團並於對局中／結束後點擊「儲存戰報至小鎮」即可留下紀錄。
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredReplays.map((r) => {
                    const canEditThisReplay =
                      canManageTown || (isGoogleUser && user?.uid === r.storytellerUid);
                    const isPlayersExpanded = Boolean(expandedReplayPlayers[r.replayId]);
                    return (
                    <div
                      key={r.replayId}
                      onClick={() => setViewingReplay(r)}
                      className="cursor-pointer rounded-xl border border-white/10 bg-white/5 p-3.5 sm:p-4 transition-colors hover:bg-white/10 hover:border-amber-300/35"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5 sm:gap-3">
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-base font-bold text-white">{r.title}</span>
                            {r.winner === "good" && (
                              <span className="rounded bg-blue-500/25 border border-blue-400/30 px-2 py-0.5 text-xs font-bold text-blue-200">
                                善良陣營
                              </span>
                            )}
                            {r.winner === "evil" && (
                              <span className="rounded bg-red-800/40 border border-red-500/40 px-2 py-0.5 text-xs font-bold text-red-200">
                                邪惡陣營
                              </span>
                            )}
                            {!r.winner && (
                              <span className="rounded bg-white/10 px-2 py-0.5 text-xs text-white/60">
                                未定
                              </span>
                            )}
                            {(r.tags || []).map((tag) => (
                              <button
                                key={tag}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setTagFilter(tagFilter === tag ? "all" : tag);
                                }}
                                className="rounded-full border border-indigo-400/35 bg-indigo-950/60 px-2 py-0.5 text-[11px] text-indigo-200 hover:bg-indigo-900/70"
                              >
                                #{tag}
                              </button>
                            ))}
                          </div>
                          <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-x-2.5 gap-y-1 text-xs text-white/60">
                            <span className="truncate">劇本：{r.scriptName || r.scriptId || "自訂/未知"}</span>
                            <span className="hidden sm:inline">•</span>
                            <span className="truncate">說書人：{r.storytellerName}</span>
                            <span className="hidden sm:inline">•</span>
                            <span>人數：{r.playerCount} 人</span>
                            <span className="hidden sm:inline">•</span>
                            <span>日期：{formatReplayDate(r.endedAt || r.createdAt)}</span>
                          </div>
                          {r.note && (
                            <p className="text-xs text-amber-200/80 line-clamp-2 sm:line-clamp-none">備註：{r.note}</p>
                          )}
                        </div>

                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="flex w-full sm:w-auto shrink-0 items-center justify-between sm:justify-end gap-2 whitespace-nowrap pt-1 sm:pt-0"
                        >
                          {r.playersSummary && r.playersSummary.length > 0 ? (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedReplayPlayers((prev) => ({
                                  ...prev,
                                  [r.replayId]: !prev[r.replayId],
                                }))
                              }
                              className="sm:hidden rounded-md border border-white/15 bg-black/40 px-2.5 py-1.5 text-[11px] font-medium text-zinc-300 hover:bg-white/10"
                            >
                              參與玩家 ({r.playersSummary.length}) {isPlayersExpanded ? "▲" : "▼"}
                            </button>
                          ) : (
                            <span className="sm:hidden" />
                          )}
                          <div className="flex items-center gap-2">
                            {r.hasReplay === false ? (
                              <span className="rounded-md border border-white/15 bg-zinc-900/80 px-2.5 py-1.5 text-xs text-white/45">
                                不支援復盤
                              </span>
                            ) : (
                              <button
                                onClick={() => navigate(`/replay/${r.replayId}`)}
                                className="rounded-md bg-amber-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-amber-500 transition-colors"
                              >
                                復盤
                              </button>
                            )}
                            {canEditThisReplay && (
                              <button
                                type="button"
                                onClick={() => setEditingReplay(r)}
                                className="rounded-md border border-indigo-400/40 bg-indigo-950/50 px-2.5 py-1.5 text-xs font-bold text-indigo-200 hover:bg-indigo-900/60"
                              >
                                編輯
                              </button>
                            )}
                            {canEditThisReplay && (
                              <button
                                onClick={() => handleDeleteReplay(r)}
                                disabled={isBusy}
                                className="rounded-md border border-red-500/30 bg-red-950/50 px-2.5 py-1.5 text-xs text-red-300 hover:bg-red-900/60"
                              >
                                刪除
                              </button>
                            )}
                          </div>
                        </div>
                      </div>

                      {r.playersSummary && r.playersSummary.length > 0 && (
                        <div
                          className={`${
                            isPlayersExpanded ? "flex" : "hidden sm:flex"
                          } mt-2.5 sm:mt-3 flex-wrap gap-1.5 border-t border-white/10 pt-2.5`}
                        >
                          {r.playersSummary.map((p, idx) => {
                            const roleName =
                              p.customRoleName ||
                              (p.roleId ? AllRoles[p.roleId]?.name || p.roleId : null);
                            const alignment =
                              p.finalAlignment ||
                              (p.roleId ? AllRoles[p.roleId]?.alignment : undefined);
                            const badgeClass =
                              alignment === "evil"
                                ? "border-red-400/45 bg-red-950/55 text-red-200"
                                : alignment === "good"
                                  ? "border-blue-400/45 bg-blue-950/55 text-blue-200"
                                  : "border-white/15 bg-black/40 text-white/75";
                            return (
                              <span
                                key={`${p.name}-${idx}`}
                                className={`rounded border px-2 py-0.5 text-[11px] font-medium ${badgeClass}`}
                              >
                                {p.seat ? `${p.seat}號 ` : ""}
                                {p.name}
                                {roleName ? ` (${roleName})` : ""}
                              </span>
                            );
                          })}
                        </div>
                      )}
                    </div>
                    );
                  })}
                </div>
              )}
            </div>
            )}
          </div>
        )}
      </div>

      {/* 未登入提示視窗 */}
      {isLoginPromptOpen && (
        <div
          onClick={() => setIsLoginPromptOpen(false)}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-amber-200/35 bg-zinc-800/95 p-6 text-center text-zinc-100 shadow-2xl space-y-4"
          >
            <h3 className="text-lg font-bold text-amber-200">請先登入 Google 帳號</h3>
            <p className="text-sm text-zinc-300">
              加入小鎮成為鎮民或申請成為說書人，需先綁定 Google 帳號以保存您的身分與戰績。
            </p>
            <GoogleSignInButton
              onClick={handleLoginThenJoin}
              disabled={isBusy}
              className="w-full"
            />
            <p className="text-center text-[11px] text-zinc-400">
              若登入異常 可嘗試使用原生瀏覽器
            </p>
            <button
              type="button"
              onClick={() => setIsLoginPromptOpen(false)}
              className="w-full rounded-lg border border-white/20 bg-zinc-700/60 py-2 text-sm text-zinc-200 hover:bg-zinc-700"
            >
              取消
            </button>
          </div>
        </div>
      )}

      {/* 已登入加入小鎮審核彈窗 */}
      {isJoinModalOpen && isGoogleUser && (
        <div
          onClick={() => setIsJoinModalOpen(false)}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={async (e) => {
              await handleApply(e);
              setIsJoinModalOpen(false);
            }}
            className="w-full max-w-md rounded-2xl border border-amber-200/35 bg-zinc-800/95 p-6 text-zinc-100 shadow-2xl space-y-4"
          >
            <h3 className="text-lg font-bold text-amber-200">申請加入「{town.name}」</h3>
            <p className="text-xs text-zinc-300">
              送出申請後將由鎮長審核加入（成為鎮民後，鎮長可於小鎮成員中調整為說書人）。
            </p>
            <input
              type="text"
              value={applyMessage}
              onChange={(e) => setApplyMessage(e.target.value)}
              placeholder="自我介紹或備註（選填）"
              className="w-full rounded-md border border-white/20 bg-black/60 px-3 py-2 text-sm text-white placeholder:text-white/30"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsJoinModalOpen(false)}
                className="rounded-md border border-white/20 px-4 py-2 text-xs text-zinc-300 hover:bg-white/10"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="rounded-md bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                送出申請
              </button>
            </div>
          </form>
        </div>
      )}
      {/* 戰報檢視視窗 */}
      {viewingReplay && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            setViewingReplay(null);
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-2.5 sm:p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] sm:max-h-[88vh] overflow-y-auto rounded-2xl border border-amber-200/35 bg-zinc-800/95 p-4 sm:p-6 text-zinc-100 shadow-2xl space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 border-b border-white/15 pb-3">
              <div className="min-w-0 flex-1">
                <h3 className="text-lg sm:text-xl font-bold text-amber-200 break-words">{viewingReplay.title}</h3>
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-300">
                  <span>劇本：{viewingReplay.scriptName || viewingReplay.scriptId || "未知"}</span>
                  <span>•</span>
                  <span>說書人：{viewingReplay.storytellerName}</span>
                  <span>•</span>
                  <span>日期：{formatReplayDate(viewingReplay.endedAt || viewingReplay.createdAt)}</span>
                </div>
              </div>
              <div className="flex shrink-0 items-center justify-end gap-2 whitespace-nowrap">
                {(canManageTown || (isGoogleUser && user?.uid === viewingReplay.storytellerUid)) && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = viewingReplay;
                      setViewingReplay(null);
                      setEditingReplay(target);
                    }}
                    className="shrink-0 rounded-md border border-indigo-400/50 bg-indigo-950/60 px-3 py-1.5 text-xs font-bold text-indigo-200 hover:bg-indigo-900/70"
                  >
                    編輯
                  </button>
                )}
                {viewingReplay.hasReplay === false ? (
                  <span className="shrink-0 rounded-md border border-white/15 bg-zinc-900/80 px-3 py-1.5 text-xs text-white/45">
                    不支援復盤
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => navigate(`/replay/${viewingReplay.replayId}`)}
                    className="shrink-0 rounded-md bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-500 transition-colors"
                  >
                    覆盤
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewingReplay(null)}
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/25 bg-zinc-900 text-zinc-200 hover:bg-black"
                >
                  ✕
                </button>
              </div>
            </div>

            {viewingReplay.playersSummary && viewingReplay.playersSummary.length > 0 && (
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-amber-200/90">玩家座位</div>
                <div className="flex flex-wrap gap-1.5">
                  {viewingReplay.playersSummary.map((p, idx) => {
                    const roleName =
                      p.customRoleName ||
                      (p.roleId ? AllRoles[p.roleId]?.name || p.roleId : null);
                    const alignment =
                      p.finalAlignment ||
                      (p.roleId ? AllRoles[p.roleId]?.alignment : undefined);
                    const badgeClass =
                      alignment === "evil"
                        ? "border-red-400/45 bg-red-950/55 text-red-200"
                        : alignment === "good"
                          ? "border-blue-400/45 bg-blue-950/55 text-blue-200"
                          : "border-white/15 bg-zinc-900/80 text-zinc-100";
                    return (
                      <span
                        key={`${p.name}-${idx}`}
                        className={`rounded border px-2.5 py-1 text-xs font-medium ${badgeClass}`}
                      >
                        {p.seat ? `${p.seat}號 ` : ""}
                        {p.name}
                        {roleName ? ` (${roleName})` : ""}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {viewingReplay.battleReportText && (
              <div className="space-y-1.5">
                <div className="text-xs font-bold text-amber-200/90">文字戰報</div>
                <pre className="max-h-[42vh] overflow-y-auto whitespace-pre-wrap rounded-xl border border-white/15 bg-zinc-900/80 p-4 text-xs leading-relaxed text-zinc-200 font-sans">
                  {viewingReplay.battleReportText}
                </pre>
              </div>
            )}

            {viewingReplay.note && (
              <div className="space-y-1">
                <div className="text-xs font-bold text-amber-200/90">備註</div>
                <p className="rounded-lg border border-white/10 bg-zinc-900/60 p-3 text-xs text-zinc-200">
                  {viewingReplay.note}
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* 編輯已儲存戰報視窗（共用組件） */}
      {editingReplay && (
        <TownReplayEditorModal
          isOpen={Boolean(editingReplay)}
          onClose={() => setEditingReplay(null)}
          mode="edit_existing"
          townId={town.id}
          storytellerUid={user?.uid}
          initialStorytellerUid={editingReplay.storytellerUid}
          initialStorytellerName={editingReplay.storytellerName}
          initialTitle={editingReplay.title}
          initialPlayedDate={toDateInputValue(editingReplay.endedAt || editingReplay.createdAt)}
          initialWinner={editingReplay.winner || null}
          initialNote={editingReplay.note || ""}
          initialBattleReportText={editingReplay.battleReportText || ""}
          initialTags={editingReplay.tags || []}
          initialSeats={editingReplay.playersSummary || []}
          initialScript={
            editingReplay.scriptId ? AllScripts[editingReplay.scriptId] : undefined
          }
          onSubmit={async (data) => {
            await updateTownReplay(town.id, editingReplay.replayId, {
              title: data.title,
              winner: data.winner,
              note: data.note,
              battleReportText: data.battleReportText,
              tags: data.tags,
              playersSummary: data.playersSummary,
              scriptId: data.scriptOverride?.scriptId,
              scriptName: data.scriptOverride?.scriptName,
              hasReplay: editingReplay.hasReplay,
              playedDate: data.playedDate,
              storytellerUid: data.storytellerOverride?.uid,
              storytellerName: data.storytellerOverride?.name,
            });
            setActionMsg({ type: "ok", text: "已更新戰報內容。" });
          }}
        />
      )}

      {isPasteImportOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2.5 sm:p-4 backdrop-blur-sm"
          onClick={(e) => {
            e.stopPropagation();
            setIsPasteImportOpen(false);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-amber-200/30 bg-zinc-900/95 p-4 sm:p-6 text-zinc-100 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h3 className="text-lg font-bold text-amber-200">補登歷史戰報（不支援復盤）</h3>
                <p className="text-xs text-zinc-400">
                  可貼上過去匯出的對局文字戰報，系統會自動解析標題、劇本與玩家陣容；也可直接空白建立後手動填寫。
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsPasteImportOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-zinc-800 text-zinc-200 hover:bg-zinc-700"
              >
                ✕
              </button>
            </div>
            <textarea
              value={pasteReportInput}
              onChange={(e) => setPasteReportInput(e.target.value)}
              rows={12}
              placeholder="在此貼上完整對局文字戰報（選填）..."
              className="w-full rounded-lg border border-white/15 bg-black/60 p-3 text-xs leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-amber-300/60"
            />
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsPasteImportOpen(false)}
                className="rounded-lg border border-white/20 bg-zinc-800 px-4 py-2 text-xs font-bold text-zinc-200 hover:bg-zinc-700"
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsPasteImportOpen(false);
                  setManualDraft({
                    title: "歷史戰報",
                    playersSummary: Array.from({ length: 7 }, (_, i) => ({
                      seat: i + 1,
                      name: "",
                      finalAlignment: "good" as const,
                      isTownMember: false,
                    })),
                    battleReportText: "",
                  });
                }}
                className="rounded-lg border border-indigo-400/40 bg-indigo-950/60 px-4 py-2 text-xs font-bold text-indigo-200 hover:bg-indigo-900/70"
              >
                空白建立
              </button>
              <button
                type="button"
                onClick={() => {
                  const parsed = parseBattleReportText(pasteReportInput, storytellers);
                  setIsPasteImportOpen(false);
                  setManualDraft(parsed);
                }}
                className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-bold text-white hover:bg-amber-500"
              >
                解析並進入編輯
              </button>
            </div>
          </div>
        </div>
      )}

      {manualDraft && town && (
        <TownReplayEditorModal
          isOpen={Boolean(manualDraft)}
          onClose={() => setManualDraft(null)}
          mode="manual_create"
          townId={town.id}
          storytellerUid={user?.uid}
          initialStorytellerUid={user?.uid}
          initialStorytellerName={
            localStorage.getItem("botc_player_name")?.trim() ||
            user?.displayName ||
            user?.email?.split("@")[0] ||
            "說書人"
          }
          initialTitle={manualDraft.title}
          initialPlayedDate={manualDraft.playedDate}
          initialWinner={null}
          initialNote="歷史補登（不支援復盤）"
          initialBattleReportText={manualDraft.battleReportText}
          initialTags={[]}
          initialSeats={manualDraft.playersSummary}
          initialScript={manualDraft.script}
          onSubmit={async (data) => {
            if (!user?.uid) return;
            const myDisplayName =
              localStorage.getItem("botc_player_name")?.trim() ||
              user.displayName ||
              user.email?.split("@")[0] ||
              "說書人";
            await createManualTownReplay(town.id, {
              title: data.title,
              winner: data.winner,
              storytellerUid: data.storytellerOverride?.uid || user.uid,
              storytellerName: data.storytellerOverride?.name || myDisplayName,
              note: data.note,
              battleReportText: data.battleReportText,
              tags: data.tags,
              playersSummary: data.playersSummary,
              scriptId: data.scriptOverride?.scriptId || manualDraft.script?.id,
              scriptName: data.scriptOverride?.scriptName || manualDraft.script?.name,
              playedAt: parseDateInputToTimestamp(data.playedDate),
            });
            setActionMsg({ type: "ok", text: "已補登戰報至小鎮。" });
          }}
        />
      )}
      {selectedMember && isTownMember && town && selectedMemberStats && (
        <div
          onClick={(e) => {
            e.stopPropagation();
            setSelectedMember(null);
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/75 p-2.5 sm:p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-md max-h-[90vh] sm:max-h-[88vh] overflow-y-auto rounded-2xl border border-amber-200/30 bg-zinc-800/95 p-4 sm:p-6 text-zinc-100 shadow-2xl space-y-4"
          >
            <button
              type="button"
              onClick={() => setSelectedMember(null)}
              title="關閉"
              className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full border border-white/20 bg-zinc-700/80 text-sm text-zinc-200 hover:bg-zinc-600 transition-colors"
            >
              ✕
            </button>

            <div className="flex items-center gap-4 pr-10">
              {selectedMember.avatarUrl ? (
                <img
                  src={selectedMember.avatarUrl}
                  alt={selectedMember.name}
                  className="h-14 w-14 shrink-0 rounded-full border-2 border-amber-300/60 object-cover"
                />
              ) : (
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 border-amber-300/60 bg-zinc-700 text-xl font-bold text-amber-200">
                  {(selectedMember.name || "成").slice(0, 1).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate text-lg font-bold text-amber-200">
                    {selectedMember.name}
                  </span>
                  <span
                    className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                      selectedMember.role === "mayor"
                        ? "bg-amber-500/25 text-amber-200"
                        : selectedMember.role === "storyteller"
                          ? "bg-indigo-500/25 text-indigo-200"
                          : "bg-emerald-500/25 text-emerald-200"
                    }`}
                  >
                    {selectedMember.role === "mayor"
                      ? "鎮長"
                      : selectedMember.role === "storyteller"
                        ? "說書人"
                        : "鎮民"}
                  </span>
                </div>
                <div className="text-xs text-zinc-400">
                  所屬小鎮：{town.name}
                  {selectedMember.joinedAt ? ` • 加入於 ${formatReplayDate(selectedMember.joinedAt)}` : ""}
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-white/15 bg-zinc-900/60 p-3 space-y-2 text-xs">
              <div className="font-bold text-zinc-200">小鎮戰績統計</div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded bg-zinc-800/80 p-2">
                  <div className="text-zinc-400">總場次</div>
                  <div className="mt-0.5 text-sm font-bold text-white">{selectedMemberStats.total}</div>
                </div>
                <div className="rounded bg-zinc-800/80 p-2">
                  <div className="text-zinc-400">總勝場</div>
                  <div className="mt-0.5 text-sm font-bold text-white">{selectedMemberStats.wins}</div>
                </div>
                <div className="rounded bg-zinc-800/80 p-2">
                  <div className="text-zinc-400">總勝率</div>
                  <div className="mt-0.5 text-sm font-bold text-amber-300">{selectedMemberStats.winRate}%</div>
                </div>
                <div className="rounded bg-red-950/40 p-2 border border-red-400/15">
                  <div className="text-red-300/80">紅方總場次</div>
                  <div className="mt-0.5 text-sm font-bold text-red-200">{selectedMemberStats.redTotal}</div>
                </div>
                <div className="rounded bg-red-950/40 p-2 border border-red-400/15">
                  <div className="text-red-300/80">紅方總勝場</div>
                  <div className="mt-0.5 text-sm font-bold text-red-200">{selectedMemberStats.redWins}</div>
                </div>
                <div className="rounded bg-red-950/40 p-2 border border-red-400/15">
                  <div className="text-red-300/80">紅方總勝率</div>
                  <div className="mt-0.5 text-sm font-bold text-red-200">{selectedMemberStats.redWinRate}%</div>
                </div>
                <div className="rounded bg-blue-950/40 p-2 border border-blue-400/15">
                  <div className="text-blue-300/80">藍方總場次</div>
                  <div className="mt-0.5 text-sm font-bold text-blue-200">{selectedMemberStats.blueTotal}</div>
                </div>
                <div className="rounded bg-blue-950/40 p-2 border border-blue-400/15">
                  <div className="text-blue-300/80">藍方總勝場</div>
                  <div className="mt-0.5 text-sm font-bold text-blue-200">{selectedMemberStats.blueWins}</div>
                </div>
                <div className="rounded bg-blue-950/40 p-2 border border-blue-400/15">
                  <div className="text-blue-300/80">藍方總勝率</div>
                  <div className="mt-0.5 text-sm font-bold text-blue-200">{selectedMemberStats.blueWinRate}%</div>
                </div>
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="font-bold text-zinc-200">近期參與對局</div>
              {selectedMemberRecentReplays.length === 0 ? (
                <div className="rounded-lg border border-white/10 bg-black/30 p-3 text-center text-zinc-400">
                  尚無參與的已結算對局紀錄
                </div>
              ) : (
                <div className="space-y-1.5">
                  {selectedMemberRecentReplays.map((r) => {
                    const entry = findMemberEntryInReplay(r, selectedMember.uid, [selectedMember.name]);
                    const alignment =
                      entry?.finalAlignment ||
                      (entry?.roleId ? AllRoles[entry.roleId]?.alignment : undefined);
                    const isGood = alignment !== "evil";
                    const roleLabel = entry?.roleId
                      ? AllRoles[entry.roleId]?.name || entry.roleId
                      : entry?.customRoleName || "未指定";
                    return (
                      <button
                        key={r.replayId}
                        type="button"
                        onClick={() => {
                          setSelectedMember(null);
                          setViewingReplay(r);
                        }}
                        className="flex w-full items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/35 px-3 py-2 text-left hover:border-amber-300/40 hover:bg-black/55 transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-bold text-white">{r.title}</div>
                          <div className="text-[11px] text-zinc-400">
                            {formatReplayDate(r.endedAt || r.createdAt)} •{" "}
                            <span className={isGood ? "text-blue-300" : "text-red-400"}>
                              {roleLabel}
                            </span>
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-bold ${
                            r.winner === "good"
                              ? "bg-blue-500/25 text-blue-200"
                              : r.winner === "evil"
                                ? "bg-red-800/40 text-red-200"
                                : "bg-white/10 text-white/60"
                          }`}
                        >
                          {r.winner === "good" ? "善勝" : r.winner === "evil" ? "邪勝" : "未定"}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export const TownDetail = () => {
  const { townId } = useParams<{ townId: string }>();
  const navigate = useNavigate();

  if (!townId) {
    return null;
  }

  return (
    <div className="relative min-h-screen bg-black">
      <div
        className="fixed inset-0 z-0 bg-cover bg-center bg-no-repeat blur-[1pt]"
        style={{ backgroundImage: "url('/BackgroundRoom.jpg')" }}
      />
      <div className="fixed inset-0 z-0 bg-black/65 backdrop-blur-sm" />
      <TownDetailModal
        townId={townId}
        onClose={() => navigate("/towns")}
        backLabel="← 返回小鎮一覽"
      />
    </div>
  );
};
