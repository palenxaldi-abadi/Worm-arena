import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { loadHighScores, loadLocalLeaderboard } from './storage';
import { GameMode, GlobalLeaderboardRecord } from './types';

const LEADERBOARD_COLLECTION = 'leaderboard';

export interface ScoreSyncInput {
  playerName: string;
  mode: GameMode;
  score: number;
  length: number;
  level: number;
  kills: number;
  skinId: string;
}

export interface ScoreSyncResult {
  synced: boolean;
  isNewGlobalBest: boolean;
  globalScore: number;
}

function sanitizePlayerName(name: string): string {
  const cleaned = name.trim().replace(/\s+/g, ' ');
  if (cleaned.length === 0) return 'Pemain';
  return cleaned.slice(0, 16);
}

function sanitizeSkinId(skinId: string): string {
  const cleaned = skinId.trim().toLowerCase().slice(0, 40);
  return /^[a-z0-9-]+$/.test(cleaned) ? cleaned : 'cyber-viper';
}

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.floor(value)));
}

function sanitizeMode(mode: unknown): GameMode {
  if (
    mode === 'single' ||
    mode === 'battle' ||
    mode === 'ranked_battle' ||
    mode === 'ranked_single'
  ) {
    return mode;
  }
  return 'battle';
}

function sanitizeEntryPayload(input: ScoreSyncInput) {
  return {
    playerName: sanitizePlayerName(input.playerName),
    mode: sanitizeMode(input.mode),
    score: clampInt(input.score, 1, 10_000_000),
    length: clampInt(input.length, 14, 1000),
    level: clampInt(input.level, 1, 500),
    kills: clampInt(input.kills, 0, 10_000),
    skinId: sanitizeSkinId(input.skinId),
  };
}

export async function syncScoreToGlobalLeaderboard(
  user: User,
  input: ScoreSyncInput
): Promise<ScoreSyncResult> {
  if (!user.emailVerified || input.score <= 0) {
    return { synced: false, isNewGlobalBest: false, globalScore: 0 };
  }

  const clean = sanitizeEntryPayload(input);
  const entryId = `${user.uid}_${clean.mode}`;
  const docPath = `${LEADERBOARD_COLLECTION}/${entryId}`;
  const docRef = doc(db, LEADERBOARD_COLLECTION, entryId);

  let existingScore = 0;
  let docExists = false;

  try {
    const snap = await getDoc(docRef);
    docExists = snap.exists();
    if (docExists) {
      const data = snap.data();
      existingScore = data && typeof data.score === 'number' ? data.score : 0;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }

  if (!docExists) {
    try {
      await setDoc(docRef, {
        userId: user.uid,
        playerName: clean.playerName,
        mode: clean.mode,
        score: clean.score,
        length: clean.length,
        level: clean.level,
        kills: clean.kills,
        skinId: clean.skinId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { synced: true, isNewGlobalBest: true, globalScore: clean.score };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }
  }

  if (clean.score > existingScore) {
    try {
      await updateDoc(docRef, {
        playerName: clean.playerName,
        score: clean.score,
        length: clean.length,
        level: clean.level,
        kills: clean.kills,
        skinId: clean.skinId,
        updatedAt: serverTimestamp(),
      });
      return { synced: true, isNewGlobalBest: true, globalScore: clean.score };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, docPath);
    }
  }

  return { synced: false, isNewGlobalBest: false, globalScore: existingScore };
}

export async function syncAllLocalScoresToGlobal(
  user: User,
  fallbackName: string,
  fallbackSkinId: string
): Promise<{ syncedCount: number }> {
  if (!user.emailVerified) {
    return { syncedCount: 0 };
  }

  const localRecords = loadLocalLeaderboard();
  const highScores = loadHighScores();
  let syncedCount = 0;

  for (const mode of ['battle', 'single', 'ranked_battle', 'ranked_single'] as const) {
    const bestRecordForMode = localRecords
      .filter((r) => r.mode === mode)
      .sort((a, b) => b.score - a.score)[0];

    const bestScore = Math.max(bestRecordForMode?.score ?? 0, highScores[mode] ?? 0);

    if (bestScore <= 0) continue;

    const payload: ScoreSyncInput =
      bestRecordForMode && bestRecordForMode.score >= bestScore
        ? {
            playerName: bestRecordForMode.playerName,
            mode,
            score: bestRecordForMode.score,
            length: bestRecordForMode.length,
            level: bestRecordForMode.level,
            kills: bestRecordForMode.kills,
            skinId: bestRecordForMode.skinId,
          }
        : {
            playerName: fallbackName || user.displayName || 'Pemain',
            mode,
            score: bestScore,
            length: 14,
            level: 1 + Math.floor(Math.sqrt(bestScore / 95)),
            kills: 0,
            skinId: fallbackSkinId,
          };

    const res = await syncScoreToGlobalLeaderboard(user, payload);
    if (res.synced) {
      syncedCount += 1;
    }
  }

  return { syncedCount };
}

export function subscribeToGlobalLeaderboard(
  onUpdate: (records: GlobalLeaderboardRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, LEADERBOARD_COLLECTION),
    where('score', '>', 0),
    orderBy('score', 'desc'),
    limit(60)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const records: GlobalLeaderboardRecord[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        if (
          typeof data.userId !== 'string' ||
          typeof data.playerName !== 'string' ||
          typeof data.score !== 'number' ||
          (data.mode !== 'battle' &&
            data.mode !== 'single' &&
            data.mode !== 'ranked_battle' &&
            data.mode !== 'ranked_single')
        ) {
          return;
        }
        const ts = data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : Date.now();
        records.push({
          id: docSnap.id,
          userId: data.userId,
          playerName: data.playerName,
          mode: data.mode,
          score: data.score,
          length: typeof data.length === 'number' ? data.length : 14,
          level: typeof data.level === 'number' ? data.level : 1,
          kills: typeof data.kills === 'number' ? data.kills : 0,
          skinId: typeof data.skinId === 'string' ? data.skinId : 'cyber-viper',
          updatedAtMs: ts,
        });
      });
      onUpdate(records);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, LEADERBOARD_COLLECTION);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}
