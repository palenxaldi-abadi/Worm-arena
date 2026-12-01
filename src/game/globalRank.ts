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
import { GlobalRankRecord, PlayerRankStats } from './types';

const PLAYER_RANKS_COLLECTION = 'player_ranks';

function sanitizePlayerName(name: string): string {
  const cleaned = name.trim().replace(/\s+/g, ' ');
  return cleaned.length > 0 ? cleaned.slice(0, 16) : 'Pemain';
}

function sanitizeSkinId(skinId: string): string {
  const cleaned = skinId.trim().toLowerCase().slice(0, 40);
  return /^[a-z0-9-]+$/.test(cleaned) ? cleaned : 'cyber-viper';
}

function clampInt(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.max(min, Math.min(max, Math.floor(val)));
}

export async function syncPlayerRankToGlobal(
  user: User,
  stats: PlayerRankStats,
  playerName: string,
  skinId: string
): Promise<void> {
  if (!user.emailVerified) return;

  const cleanName = sanitizePlayerName(playerName || user.displayName || 'Pemain');
  const cleanSkin = sanitizeSkinId(skinId);
  const docPath = `${PLAYER_RANKS_COLLECTION}/${user.uid}`;
  const docRef = doc(db, PLAYER_RANKS_COLLECTION, user.uid);

  let exists = false;
  let existingData: Record<string, unknown> | undefined;

  try {
    const snap = await getDoc(docRef);
    exists = snap.exists();
    existingData = snap.data();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, docPath);
  }

  const localRp = clampInt(stats.rp, 0, 50_000_000);
  const localExp = clampInt(stats.playerExp, 0, 100_000_000);
  const localBestScore = clampInt(stats.bestScore, 0, 10_000_000);
  const localTotalKills = clampInt(stats.totalKills, 0, 1_000_000);
  const localTotalGames = clampInt(stats.totalGames, 0, 100_000);
  const localHighestLevel = clampInt(stats.highestLevel, 1, 500);

  if (!exists) {
    try {
      await setDoc(docRef, {
        userId: user.uid,
        playerName: cleanName,
        rp: Math.min(localRp, 50_000),
        playerExp: Math.min(localExp, 100_000),
        bestScore: localBestScore,
        totalKills: localTotalKills,
        totalGames: localTotalGames,
        highestLevel: localHighestLevel,
        skinId: cleanSkin,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, docPath);
    }
    return;
  }

  const remoteRp = typeof existingData?.rp === 'number' ? existingData.rp : 0;
  const remoteExp = typeof existingData?.playerExp === 'number' ? existingData.playerExp : 0;
  const hasRemoteExp = typeof existingData?.playerExp === 'number';
  const remoteBest = typeof existingData?.bestScore === 'number' ? existingData.bestScore : 0;
  const remoteKills = typeof existingData?.totalKills === 'number' ? existingData.totalKills : 0;
  const remoteGames = typeof existingData?.totalGames === 'number' ? existingData.totalGames : 0;
  const remoteLevel = typeof existingData?.highestLevel === 'number' ? existingData.highestLevel : 1;
  const remoteName = typeof existingData?.playerName === 'string' ? existingData.playerName : '';
  const remoteSkin = typeof existingData?.skinId === 'string' ? existingData.skinId : '';

  const nextRp = Math.min(Math.max(remoteRp, localRp), remoteRp + 50_000);
  const nextExp = Math.min(Math.max(remoteExp, localExp), remoteExp + 100_000);
  const nextBest = Math.max(remoteBest, localBestScore);
  const nextKills = Math.max(remoteKills, localTotalKills);
  const nextGames = Math.max(remoteGames, localTotalGames);
  const nextLevel = Math.max(remoteLevel, localHighestLevel);

  const hasChanges =
    !hasRemoteExp ||
    nextRp > remoteRp ||
    nextExp > remoteExp ||
    nextBest > remoteBest ||
    nextKills > remoteKills ||
    nextGames > remoteGames ||
    nextLevel > remoteLevel ||
    cleanName !== remoteName ||
    cleanSkin !== remoteSkin;

  if (!hasChanges) return;

  try {
    await updateDoc(docRef, {
      playerName: cleanName,
      rp: nextRp,
      playerExp: nextExp,
      bestScore: nextBest,
      totalKills: nextKills,
      totalGames: nextGames,
      highestLevel: nextLevel,
      skinId: cleanSkin,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, docPath);
  }
}

export function subscribeToGlobalRanks(
  onUpdate: (records: GlobalRankRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, PLAYER_RANKS_COLLECTION),
    where('rp', '>=', 0),
    orderBy('rp', 'desc'),
    limit(50)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const records: GlobalRankRecord[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        if (
          typeof data.userId !== 'string' ||
          typeof data.playerName !== 'string' ||
          typeof data.rp !== 'number'
        ) {
          return;
        }
        const ts = data.updatedAt instanceof Timestamp ? data.updatedAt.toMillis() : Date.now();
        records.push({
          userId: data.userId,
          playerName: data.playerName,
          rp: data.rp,
          playerExp: typeof data.playerExp === 'number' ? data.playerExp : 0,
          bestScore: typeof data.bestScore === 'number' ? data.bestScore : 0,
          totalKills: typeof data.totalKills === 'number' ? data.totalKills : 0,
          totalGames: typeof data.totalGames === 'number' ? data.totalGames : 0,
          highestLevel: typeof data.highestLevel === 'number' ? data.highestLevel : 1,
          skinId: typeof data.skinId === 'string' ? data.skinId : 'cyber-viper',
          updatedAtMs: ts,
        });
      });
      onUpdate(records);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, PLAYER_RANKS_COLLECTION);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}
