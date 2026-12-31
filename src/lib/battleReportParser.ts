import { AllRoles } from "../data/roles";
import { AllScripts } from "../data/scripts";
import type { Script } from "../data/types";
import type { TownReplayPlayerSummary, TownStoryteller } from "../services/townService";

export interface ParsedBattleReport {
  title: string;
  playedDate?: string;
  script?: Script;
  playersSummary: TownReplayPlayerSummary[];
  battleReportText: string;
}

const parseDatePrefix = (line: string): string | undefined => {
  const full = line.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (full) {
    return `${full[1]}-${full[2].padStart(2, "0")}-${full[3].padStart(2, "0")}`;
  }
  const short = line.match(/^(\d{1,2})[/-](\d{1,2})$/);
  if (short) {
    const year = new Date().getFullYear();
    return `${year}-${short[1].padStart(2, "0")}-${short[2].padStart(2, "0")}`;
  }
  return undefined;
};

const findRoleByName = (rawRole: string) => {
  const cleaned = rawRole
    .replace(/[（(][^）)]*[）)]/g, "")
    .trim();
  if (!cleaned) return undefined;
  return Object.values(AllRoles).find(
    (r) =>
      r.name === cleaned ||
      r.id.toLowerCase() === cleaned.toLowerCase(),
  );
};

const findParenRole = (rawRole: string) => {
  const m = rawRole.match(/[（(]([^）)]+)[）)]/);
  if (!m) return undefined;
  return findRoleByName(m[1]);
};

const findScriptByTitle = (titleText: string): Script | undefined => {
  const lower = titleText.toLowerCase();
  return Object.values(AllScripts).find(
    (s) =>
      lower.includes(s.name.toLowerCase()) ||
      lower.includes(s.id.toLowerCase()),
  );
};

/**
 * 解析 ClockTown 匯出的「對局文字戰報」純文字，盡可能還原標題、劇本、座位玩家與角色陣營。
 */
export const parseBattleReportText = (
  rawText: string,
  townMembers: TownStoryteller[] = [],
): ParsedBattleReport => {
  const text = rawText.trim();
  const normalizedLines = text
    .replace(/\[\/?(yellow|blue|red)\]/g, "")
    .replace(/#([^\s，。、：；！？（）()丨\n]+)/g, "$1");
  const lines = normalizedLines.split(/\r?\n/).map((l) => l.trim());

  // 1. 解析標題與對局日期（日期不加進標題，改存至 playedDate 時間欄位）
  let title = "";
  let playedDate: string | undefined;
  const headerIdx = lines.findIndex((l) => l.includes("【") && l.includes("】"));
  if (headerIdx !== -1) {
    const bracketMatch = lines[headerIdx].match(/【([^】]+)】/);
    title = (bracketMatch?.[1] || lines[headerIdx])
      .replace(/\s*[—–-]\s*對局文字戰報\s*$/, "")
      .trim();
    const prevLine = headerIdx > 0 ? lines[headerIdx - 1] : "";
    playedDate = parseDatePrefix(prevLine);
  } else {
    title = lines.find((l) => Boolean(l)) || "歷史戰報";
  }

  const script = findScriptByTitle(title);

  // 2. 分離「玩家陣容」與「對局經過」
  const lineupStart = lines.findIndex((l) => l.includes("玩家陣容"));
  const logStart = lines.findIndex((l) => l.includes("對局經過"));
  const lineupLines =
    lineupStart !== -1
      ? lines.slice(lineupStart + 1, logStart !== -1 ? logStart : undefined)
      : [];
  const logLines = logStart !== -1 ? lines.slice(logStart + 1) : lines;

  const seatMap = new Map<
    number,
    {
      seat: number;
      name?: string;
      initialRoleRaw?: string;
      finalRoleRaw?: string;
    }
  >();

  const ensureSeat = (seat: number) => {
    let entry = seatMap.get(seat);
    if (!entry) {
      entry = { seat };
      seatMap.set(seat, entry);
    }
    return entry;
  };

  for (const line of lineupLines) {
    if (!line || line.startsWith("▎") || line.startsWith("本局惡魔的偽裝為")) continue;
    const becomeMatch = line.match(
      /^(\d+)號\s*-\s*(.+?)\s*成為了\s*【([^】]+)】/,
    );
    if (becomeMatch) {
      const seat = Number(becomeMatch[1]);
      const entry = ensureSeat(seat);
      if (!entry.name) entry.name = becomeMatch[2].trim();
      entry.finalRoleRaw = becomeMatch[3].trim();
      continue;
    }
    const roleMatch = line.match(/^(\d+)號\s*-\s*(.+)$/);
    if (roleMatch) {
      const seat = Number(roleMatch[1]);
      const entry = ensureSeat(seat);
      const rawRight = roleMatch[2].trim();
      // 新版戰報格式：`1號 - 角色 (#真角色)丨玩家名稱`
      const pipeIdx = rawRight.indexOf("丨");
      if (pipeIdx !== -1) {
        const rolePart = rawRight.slice(0, pipeIdx).trim();
        const playerPart = rawRight.slice(pipeIdx + 1).trim();
        if (rolePart && rolePart !== "未分配角色") {
          entry.initialRoleRaw = rolePart;
        }
        if (playerPart) {
          entry.name = playerPart;
        }
      } else {
        if (rawRight !== "未分配角色") {
          entry.initialRoleRaw = rawRight;
        }
      }
    }
  }

  // 3. 從對局經過提取每位座位的玩家名稱（相容舊版 `1號 - 玩家名稱` 格式；若已由 `丨` 取得則不覆蓋）
  const nameRegex = /(\d+)號\s*-\s*([^[\]→：:、\r\n]+?)(?=\s*(?:\[|→|：|:|、|$))/g;
  for (const line of logLines) {
    let m: RegExpExecArray | null;
    nameRegex.lastIndex = 0;
    while ((m = nameRegex.exec(line)) !== null) {
      const seat = Number(m[1]);
      const candidate = m[2].trim();
      if (!candidate || candidate.length > 30) continue;
      const entry = ensureSeat(seat);
      if (!entry.name) {
        entry.name = candidate;
      }
    }
  }

  // 4. 組成 TownReplayPlayerSummary[]
  const memberByName = new Map<string, TownStoryteller>();
  townMembers.forEach((m) => {
    memberByName.set(m.name.trim().toLowerCase(), m);
  });

  const maxSeat = [...seatMap.keys()].reduce((max, s) => (s > max ? s : max), 0);
  const playersSummary: TownReplayPlayerSummary[] = [];

  for (let seat = 1; seat <= maxSeat; seat += 1) {
    const entry = seatMap.get(seat);
    if (!entry) {
      // 補齊中間缺漏的座號，保留空白欄位讓說書人手動補填
      playersSummary.push({
        seat,
        name: "",
        isTownMember: false,
        finalAlignment: "good",
      });
      continue;
    }

    const rawName = entry.name?.trim() || "";
    const initialRole = entry.initialRoleRaw
      ? findRoleByName(entry.initialRoleRaw)
      : undefined;
    const parenRole = entry.initialRoleRaw
      ? findParenRole(entry.initialRoleRaw)
      : undefined;
    const finalRole = entry.finalRoleRaw
      ? findRoleByName(entry.finalRoleRaw)
      : undefined;
    const displayRole = initialRole || finalRole;
    const alignmentRole = finalRole || parenRole || initialRole;
    const matchedMember = rawName
      ? memberByName.get(rawName.toLowerCase())
      : undefined;

    playersSummary.push({
      seat,
      name: matchedMember ? matchedMember.name : rawName,
      ...(matchedMember
        ? { uid: matchedMember.uid, isTownMember: true }
        : { isTownMember: false }),
      ...(displayRole
        ? { roleId: displayRole.id }
        : entry.initialRoleRaw || entry.finalRoleRaw
          ? { customRoleName: entry.initialRoleRaw || entry.finalRoleRaw }
          : {}),
      finalAlignment: alignmentRole?.alignment === "evil" ? "evil" : "good",
    });
  }

  return {
    title,
    ...(playedDate ? { playedDate } : {}),
    script,
    playersSummary,
    battleReportText: text,
  };
};
