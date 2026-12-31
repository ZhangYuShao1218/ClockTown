import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { User } from "firebase/auth";
import { AllRoles } from "../../data/roles";
import { loginWithGoogle } from "../../services/firebase";
import { GoogleSignInButton } from "./GoogleSignInButton";
import {
  subscribeTownReplays,
  type StorytellerTownMembership,
  type TownReplaySummary,
} from "../../services/townService";

export interface UserInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  isGoogleUser: boolean;
  playerName: string;
  playerAvatar: string | null;
  townMembership: StorytellerTownMembership | null;
  onEditProfile?: () => void;
  onOpenTown?: (townId: string) => void;
}

export const UserInfoModal = ({
  isOpen,
  onClose,
  user,
  isGoogleUser,
  playerName,
  playerAvatar,
  townMembership,
  onEditProfile,
  onOpenTown,
}: UserInfoModalProps) => {
  const navigate = useNavigate();
  const [townReplays, setTownReplays] = useState<TownReplaySummary[]>([]);

  useEffect(() => {
    if (!isOpen || !townMembership?.townId) {
      setTownReplays([]);
      return;
    }
    const unsub = subscribeTownReplays(townMembership.townId, setTownReplays);
    return () => unsub();
  }, [isOpen, townMembership?.townId]);

  const personalStats = useMemo(() => {
    const myNames = new Set(
      [playerName, user?.displayName]
        .map((n) => n?.trim().toLowerCase())
        .filter((n): n is string => Boolean(n)),
    );
    let redTotal = 0;
    let redWins = 0;
    let blueTotal = 0;
    let blueWins = 0;

    const myUid = user?.uid;

    for (const r of townReplays) {
      if (r.winner !== "good" && r.winner !== "evil") continue;
      // 已登入玩家優先以 uid 識別（更換遊戲 ID 仍能累積過往戰績，也不會與同名玩家混淆）；
      // 僅在該筆座位紀錄缺少 uid 時才退回比對遊戲名稱
      const myEntry = (r.playersSummary || []).find((p) => {
        if (myUid && p.uid) {
          return p.uid === myUid;
        }
        return myNames.has(p.name.trim().toLowerCase());
      });
      if (!myEntry) continue;
      const alignment =
        myEntry.finalAlignment ||
        (myEntry.roleId ? AllRoles[myEntry.roleId]?.alignment : undefined);
      if (alignment === "good") {
        blueTotal += 1;
        if (r.winner === "good") blueWins += 1;
      } else if (alignment === "evil") {
        redTotal += 1;
        if (r.winner === "evil") redWins += 1;
      }
    }

    const total = redTotal + blueTotal;
    const wins = redWins + blueWins;
    return {
      total,
      wins,
      winRate: total > 0 ? Math.round((wins / total) * 100) : 0,
      redTotal,
      redWins,
      redWinRate: redTotal > 0 ? Math.round((redWins / redTotal) * 100) : 0,
      blueTotal,
      blueWins,
      blueWinRate: blueTotal > 0 ? Math.round((blueWins / blueTotal) * 100) : 0,
    };
  }, [townReplays, playerName, user?.displayName, user?.uid]);

  if (!isOpen) return null;

  const avatarSrc = (isGoogleUser ? user?.photoURL : null) || playerAvatar || "";
  const displayName =
    playerName || (isGoogleUser ? user?.displayName : null) || "旅人";
  const roleLabel =
    townMembership?.role === "mayor"
      ? "鎮長"
      : townMembership?.role === "storyteller"
        ? "說書人"
        : "鎮民";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md rounded-2xl border border-amber-200/30 bg-zinc-800/95 p-6 text-zinc-100 shadow-2xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 右上角：編輯（左，若可用）與圓形關閉（右） */}
        <div className="absolute top-4 right-4 flex items-center gap-2">
          {onEditProfile && (
            <button
              type="button"
              title="編輯頭像與名字"
              aria-label="編輯頭像與名字"
              onClick={onEditProfile}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-zinc-700/80 text-zinc-200 hover:bg-zinc-600 hover:text-white transition-colors"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="h-4 w-4"
              >
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
              </svg>
            </button>
          )}
          <button
            type="button"
            title="關閉"
            aria-label="關閉"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-zinc-700/80 text-zinc-200 hover:bg-red-900/70 hover:text-white transition-colors"
          >
            ✕
          </button>
        </div>

        <div className="flex items-center gap-3.5 pr-20">
          {avatarSrc ? (
            <img
              src={avatarSrc}
              alt={displayName}
              className="h-14 w-14 rounded-full border-2 border-amber-300/60 object-cover shadow"
            />
          ) : (
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-zinc-700 text-xl font-bold text-amber-300">
              {displayName.charAt(0).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div className="truncate text-lg font-bold text-amber-300">
              {displayName}
            </div>
            <div className="truncate text-sm text-zinc-300">
              {isGoogleUser && user?.email ? user.email : "訪客模式"}
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-white/15 bg-zinc-900/70 p-3.5 text-sm space-y-1.5">
          <div className="flex justify-between gap-2">
            <span className="text-zinc-400">小鎮歸屬</span>
            <span className="text-amber-300 font-bold text-right">
              {townMembership
                ? `${townMembership.townName}（${roleLabel}）`
                : "尚未加入小鎮"}
            </span>
          </div>
        </div>

        {/* 戰績顯示 */}
        <div className="rounded-xl border border-white/15 bg-zinc-900/70 p-3.5 space-y-2.5">
          <div className="text-xs font-bold tracking-wider text-zinc-400">小鎮個人戰績</div>
          <div className="grid grid-cols-3 gap-2 text-center text-xs">
            <div className="rounded-lg border border-white/10 bg-zinc-800/70 p-2">
              <div className="text-zinc-400">總場次</div>
              <div className="mt-0.5 text-sm font-bold text-white">{personalStats.total}</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-zinc-800/70 p-2">
              <div className="text-zinc-400">總勝場</div>
              <div className="mt-0.5 text-sm font-bold text-white">{personalStats.wins}</div>
            </div>
            <div className="rounded-lg border border-white/10 bg-zinc-800/70 p-2">
              <div className="text-zinc-400">總勝率</div>
              <div className="mt-0.5 text-sm font-bold text-amber-300">{personalStats.winRate}%</div>
            </div>

            <div className="rounded-lg border border-red-400/20 bg-red-950/35 p-2">
              <div className="text-red-300/80">紅方總場次</div>
              <div className="mt-0.5 text-sm font-bold text-red-100">{personalStats.redTotal}</div>
            </div>
            <div className="rounded-lg border border-red-400/20 bg-red-950/35 p-2">
              <div className="text-red-300/80">紅方總勝場</div>
              <div className="mt-0.5 text-sm font-bold text-red-100">{personalStats.redWins}</div>
            </div>
            <div className="rounded-lg border border-red-400/20 bg-red-950/35 p-2">
              <div className="text-red-300/80">紅方總勝率</div>
              <div className="mt-0.5 text-sm font-bold text-red-200">{personalStats.redWinRate}%</div>
            </div>

            <div className="rounded-lg border border-blue-400/20 bg-blue-950/35 p-2">
              <div className="text-blue-300/80">藍方總場次</div>
              <div className="mt-0.5 text-sm font-bold text-blue-100">{personalStats.blueTotal}</div>
            </div>
            <div className="rounded-lg border border-blue-400/20 bg-blue-950/35 p-2">
              <div className="text-blue-300/80">藍方總勝場</div>
              <div className="mt-0.5 text-sm font-bold text-blue-100">{personalStats.blueWins}</div>
            </div>
            <div className="rounded-lg border border-blue-400/20 bg-blue-950/35 p-2">
              <div className="text-blue-300/80">藍方總勝率</div>
              <div className="mt-0.5 text-sm font-bold text-blue-200">{personalStats.blueWinRate}%</div>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          {!isGoogleUser && (
            <GoogleSignInButton
              onClick={() => loginWithGoogle().catch(console.error)}
              className="w-full"
            />
          )}
          {townMembership ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                if (onOpenTown) {
                  onOpenTown(townMembership.townId);
                } else {
                  navigate(`/town/${townMembership.townId}`);
                }
              }}
              className="w-full rounded-lg bg-amber-600 py-2.5 text-sm font-bold text-white hover:bg-amber-500 transition-colors shadow"
            >
              前往{townMembership.townName}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                navigate("/towns");
              }}
              className="w-full rounded-lg bg-indigo-600 py-2.5 text-sm font-bold text-white hover:bg-indigo-500 transition-colors shadow"
            >
              前往小鎮一覽
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
