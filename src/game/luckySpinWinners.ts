import { User } from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  Unsubscribe,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  LuckySpinWinnerRecord,
  LuckySpinWinnerRewardType,
  ProfileAvatarId,
} from './types';

const LUCKY_SPIN_WINNERS_COLLECTION = 'lucky_spin_winners';
const MIN_WINNER_TIMESTAMP = Timestamp.fromDate(new Date('2020-01-01T00:00:00Z'));
const VALID_AVATARS: ProfileAvatarId[] = ['worm', 'crown', 'bolt', 'sword', 'diamond', 'rocket'];
const VALID_REWARD_TYPES: LuckySpinWinnerRewardType[] = [
  'grand_skin',
  'exclusive_skin',
  'grand_coins',
  'jackpot_coins',
];

function sanitizeName(name: string): string {
  const cleaned = name.trim().replace(/\s+/g, ' ');
  return cleaned.length > 0 ? cleaned.slice(0, 16) : 'Pemain';
}

function sanitizeAvatar(avatar: string): ProfileAvatarId {
  return VALID_AVATARS.includes(avatar as ProfileAvatarId)
    ? (avatar as ProfileAvatarId)
    : 'worm';
}

function sanitizeSkinId(skinId: string, allowEmpty = false): string {
  const cleaned = skinId.trim().toLowerCase().slice(0, 40);
  if (allowEmpty && cleaned === '') return '';
  return /^[a-z0-9-]+$/.test(cleaned) ? cleaned : allowEmpty ? '' : 'cyber-viper';
}

function sanitizeRewardType(rewardType: string): LuckySpinWinnerRewardType {
  return VALID_REWARD_TYPES.includes(rewardType as LuckySpinWinnerRewardType)
    ? (rewardType as LuckySpinWinnerRewardType)
    : 'jackpot_coins';
}

function sanitizeRewardTitle(title: string): string {
  const cleaned = title.replace(/\s+/g, ' ').trim();
  return cleaned.length > 0 ? cleaned.slice(0, 64) : 'Hadiah Lucky Spin';
}

function clampCoins(coins: number): number {
  if (!Number.isFinite(coins)) return 0;
  return Math.max(0, Math.min(100000, Math.floor(coins)));
}

export function subscribeToLuckySpinWinners(
  onUpdate: (winners: LuckySpinWinnerRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, LUCKY_SPIN_WINNERS_COLLECTION),
    where('createdAt', '>', MIN_WINNER_TIMESTAMP),
    orderBy('createdAt', 'desc'),
    limit(25)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const winners: LuckySpinWinnerRecord[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        if (
          typeof data.userId !== 'string' ||
          typeof data.playerName !== 'string' ||
          typeof data.rewardTitle !== 'string'
        ) {
          return;
        }
        const createdAtMs =
          data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now();
        winners.push({
          id: docSnap.id,
          userId: data.userId,
          playerName: data.playerName,
          avatarId: sanitizeAvatar(typeof data.avatarId === 'string' ? data.avatarId : 'worm'),
          skinId: sanitizeSkinId(typeof data.skinId === 'string' ? data.skinId : 'cyber-viper'),
          rewardType: sanitizeRewardType(
            typeof data.rewardType === 'string' ? data.rewardType : 'jackpot_coins'
          ),
          rewardTitle: sanitizeRewardTitle(data.rewardTitle),
          rewardCoins: clampCoins(typeof data.rewardCoins === 'number' ? data.rewardCoins : 0),
          wonSkinId: sanitizeSkinId(typeof data.wonSkinId === 'string' ? data.wonSkinId : '', true),
          isWeeklyGrand: Boolean(data.isWeeklyGrand),
          createdAtMs,
        });
      });
      onUpdate(winners);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, LUCKY_SPIN_WINNERS_COLLECTION);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export interface PublishLuckySpinWinnerInput {
  playerName: string;
  avatarId: ProfileAvatarId;
  skinId: string;
  rewardType: LuckySpinWinnerRewardType;
  rewardTitle: string;
  rewardCoins: number;
  wonSkinId: string;
  isWeeklyGrand: boolean;
}

export async function publishLuckySpinWinner(
  user: User,
  input: PublishLuckySpinWinnerInput
): Promise<void> {
  if (!user.emailVerified) {
    return;
  }

  const payload = {
    userId: user.uid,
    playerName: sanitizeName(input.playerName || user.displayName || 'Pemain'),
    avatarId: sanitizeAvatar(input.avatarId),
    skinId: sanitizeSkinId(input.skinId),
    rewardType: sanitizeRewardType(input.rewardType),
    rewardTitle: sanitizeRewardTitle(input.rewardTitle),
    rewardCoins: clampCoins(input.rewardCoins),
    wonSkinId: sanitizeSkinId(input.wonSkinId, true),
    isWeeklyGrand: Boolean(input.isWeeklyGrand),
    createdAt: serverTimestamp(),
  };

  try {
    await addDoc(collection(db, LUCKY_SPIN_WINNERS_COLLECTION), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, LUCKY_SPIN_WINNERS_COLLECTION);
  }
}

export async function deleteLuckySpinWinner(winnerId: string): Promise<void> {
  const cleanId = winnerId.trim();
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanId)) {
    throw new Error('ID pemenang spin tidak valid.');
  }
  const path = `${LUCKY_SPIN_WINNERS_COLLECTION}/${cleanId}`;
  try {
    await deleteDoc(doc(db, LUCKY_SPIN_WINNERS_COLLECTION, cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
