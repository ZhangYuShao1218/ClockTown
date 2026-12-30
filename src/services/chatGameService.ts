import { onValue, push, serverTimestamp, set, update } from 'firebase/database';
import { nref } from './firebase';

export type RpsChoice = 'rock' | 'paper' | 'scissors';

export interface ChatParticipantMeta {
  uid: string;
  name: string;
  seat?: number | null;
}

export interface RpsGame {
  id: string;
  hostUid: string;
  participants: Record<string, ChatParticipantMeta>;
  choices?: Record<string, RpsChoice>;
  revealed?: boolean;
  closed?: boolean;
  round?: number;
  createdAt: number;
  /** 相容舊資料欄位 */
  revealAt?: number;
}

export interface SecretVote {
  id: string;
  hostUid: string;
  participants: Record<string, ChatParticipantMeta>;
  candidates?: Record<string, ChatParticipantMeta>;
  showTally?: boolean;
  showBallots?: boolean;
  votes?: Record<string, string>;
  revealed?: boolean;
  closed?: boolean;
  round?: number;
  createdAt: number;
  /** 相容舊資料欄位 */
  revealAt?: number;
}

export function subscribeRpsGames(
  roomId: string,
  onChange: (games: Record<string, RpsGame>) => void
): () => void {
  const gamesRef = nref(`rooms/${roomId}/rpsGames`);
  const unsub = onValue(gamesRef, (snap) => {
    const val = snap.val() || {};
    const out: Record<string, RpsGame> = {};
    Object.entries(val).forEach(([id, data]: [string, any]) => {
      if (data) out[id] = { id, ...data };
    });
    onChange(out);
  });
  return () => unsub();
}

export function subscribeSecretVotes(
  roomId: string,
  onChange: (votes: Record<string, SecretVote>) => void
): () => void {
  const votesRef = nref(`rooms/${roomId}/secretVotes`);
  const unsub = onValue(votesRef, (snap) => {
    const val = snap.val() || {};
    const out: Record<string, SecretVote> = {};
    Object.entries(val).forEach(([id, data]: [string, any]) => {
      if (data) out[id] = { id, ...data };
    });
    onChange(out);
  });
  return () => unsub();
}

export async function createRpsGame(params: {
  roomId: string;
  channelId: string;
  hostUid: string;
  hostName: string;
  participants: ChatParticipantMeta[];
  serverNowMs: number;
}): Promise<string> {
  const { roomId, channelId, hostUid, hostName, participants, serverNowMs } = params;
  const gameRef = push(nref(`rooms/${roomId}/rpsGames`));
  const gameId = gameRef.key!;
  const participantsMap: Record<string, ChatParticipantMeta> = {};
  participants.forEach((p) => {
    participantsMap[p.uid] = { uid: p.uid, name: p.name, seat: p.seat ?? null };
  });

  await set(gameRef, {
    hostUid,
    participants: participantsMap,
    revealed: false,
    closed: false,
    round: 1,
    createdAt: serverNowMs,
  });

  await push(nref(`rooms/${roomId}/messages/${channelId}`), {
    senderUid: hostUid,
    senderName: hostName,
    rpsGameId: gameId,
    text: `發起了猜拳（${participants.length} 人參與）`,
    timestamp: serverTimestamp(),
  });

  await update(nref(), { [`rooms/${roomId}/public/lastActivityAt`]: serverTimestamp() });
  return gameId;
}

export async function revealRpsGame(roomId: string, gameId: string): Promise<void> {
  await update(nref(), {
    [`rooms/${roomId}/rpsGames/${gameId}/revealed`]: true,
  });
}

export async function resetRpsGame(roomId: string, gameId: string, nextRound: number): Promise<void> {
  await update(nref(), {
    [`rooms/${roomId}/rpsGames/${gameId}/choices`]: null,
    [`rooms/${roomId}/rpsGames/${gameId}/revealed`]: false,
    [`rooms/${roomId}/rpsGames/${gameId}/round`]: nextRound,
  });
}

export async function closeRpsGame(roomId: string, gameId: string): Promise<void> {
  await update(nref(), {
    [`rooms/${roomId}/rpsGames/${gameId}/closed`]: true,
  });
}

export async function submitRpsChoice(
  roomId: string,
  gameId: string,
  uid: string,
  choice: RpsChoice
): Promise<void> {
  await update(nref(), {
    [`rooms/${roomId}/rpsGames/${gameId}/choices/${uid}`]: choice,
  });
}

export async function createSecretVote(params: {
  roomId: string;
  channelId: string;
  hostUid: string;
  hostName: string;
  participants: ChatParticipantMeta[];
  candidates?: ChatParticipantMeta[];
  showTally?: boolean;
  showBallots?: boolean;
  serverNowMs: number;
}): Promise<string> {
  const {
    roomId,
    channelId,
    hostUid,
    hostName,
    participants,
    candidates,
    showTally = true,
    showBallots = false,
    serverNowMs,
  } = params;
  const effectiveShowBallots = showTally ? Boolean(showBallots) : false;
  const voteRef = push(nref(`rooms/${roomId}/secretVotes`));
  const voteId = voteRef.key!;
  const participantsMap: Record<string, ChatParticipantMeta> = {};
  participants.forEach((p) => {
    participantsMap[p.uid] = { uid: p.uid, name: p.name, seat: p.seat ?? null };
  });
  const candidatesMap: Record<string, ChatParticipantMeta> = {};
  (candidates && candidates.length > 0 ? candidates : participants).forEach((p) => {
    candidatesMap[p.uid] = { uid: p.uid, name: p.name, seat: p.seat ?? null };
  });

  await set(voteRef, {
    hostUid,
    participants: participantsMap,
    candidates: candidatesMap,
    showTally,
    showBallots: effectiveShowBallots,
    revealed: false,
    closed: false,
    round: 1,
    createdAt: serverNowMs,
  });

  await push(nref(`rooms/${roomId}/messages/${channelId}`), {
    senderUid: hostUid,
    senderName: hostName,
    secretVoteId: voteId,
    text: `發起了秘密投票（${participants.length} 人可投，${Object.keys(candidatesMap).length} 人可被投）`,
    timestamp: serverTimestamp(),
  });

  await update(nref(), { [`rooms/${roomId}/public/lastActivityAt`]: serverTimestamp() });
  return voteId;
}

export async function submitSecretVote(
  roomId: string,
  voteId: string,
  uid: string,
  targetUid: string | null
): Promise<void> {
  await update(nref(), {
    [`rooms/${roomId}/secretVotes/${voteId}/votes/${uid}`]: targetUid,
  });
}

export async function revealSecretVote(roomId: string, voteId: string): Promise<void> {
  await update(nref(), {
    [`rooms/${roomId}/secretVotes/${voteId}/revealed`]: true,
  });
}

export async function resetSecretVote(roomId: string, voteId: string, nextRound: number): Promise<void> {
  await update(nref(), {
    [`rooms/${roomId}/secretVotes/${voteId}/votes`]: null,
    [`rooms/${roomId}/secretVotes/${voteId}/revealed`]: false,
    [`rooms/${roomId}/secretVotes/${voteId}/round`]: nextRound,
  });
}

export async function closeSecretVote(roomId: string, voteId: string): Promise<void> {
  await update(nref(), {
    [`rooms/${roomId}/secretVotes/${voteId}/closed`]: true,
  });
}
