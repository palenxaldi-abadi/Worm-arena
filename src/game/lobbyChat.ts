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
import { LobbyChatMessage, ProfileAvatarId } from './types';

const LOBBY_CHAT_COLLECTION = 'lobby_chat';
const MIN_CHAT_TIMESTAMP = Timestamp.fromDate(new Date('2020-01-01T00:00:00Z'));
const VALID_AVATARS: ProfileAvatarId[] = ['worm', 'crown', 'bolt', 'sword', 'diamond', 'rocket'];

function sanitizeName(name: string): string {
  const cleaned = name.trim().replace(/\s+/g, ' ');
  return cleaned.length > 0 ? cleaned.slice(0, 16) : 'Pemain';
}

function sanitizeAvatar(avatar: string): ProfileAvatarId {
  return VALID_AVATARS.includes(avatar as ProfileAvatarId)
    ? (avatar as ProfileAvatarId)
    : 'worm';
}

function sanitizeSkinId(skinId: string): string {
  const cleaned = skinId.trim().toLowerCase().slice(0, 40);
  return /^[a-z0-9-]+$/.test(cleaned) ? cleaned : 'cyber-viper';
}

function sanitizeRankTitle(title: string): string {
  const cleaned = title.trim().replace(/\s+/g, ' ');
  return cleaned.length > 0 ? cleaned.slice(0, 32) : 'Bronze I';
}

function clampLevel(level: number): number {
  if (!Number.isFinite(level)) return 1;
  return Math.max(1, Math.min(500, Math.floor(level)));
}

export function sanitizeChatText(text: string): string {
  return text.replace(/\s+/g, ' ').trim().slice(0, 200);
}

export function subscribeToLobbyChat(
  onUpdate: (messages: LobbyChatMessage[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, LOBBY_CHAT_COLLECTION),
    where('createdAt', '>', MIN_CHAT_TIMESTAMP),
    orderBy('createdAt', 'desc'),
    limit(60)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const messages: LobbyChatMessage[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data();
        if (
          typeof data.userId !== 'string' ||
          typeof data.playerName !== 'string' ||
          typeof data.text !== 'string'
        ) {
          return;
        }
        const createdAtMs =
          data.createdAt instanceof Timestamp ? data.createdAt.toMillis() : Date.now();
        messages.push({
          id: docSnap.id,
          userId: data.userId,
          playerName: data.playerName,
          avatarId: sanitizeAvatar(typeof data.avatarId === 'string' ? data.avatarId : 'worm'),
          skinId: sanitizeSkinId(typeof data.skinId === 'string' ? data.skinId : 'cyber-viper'),
          rankTitle: sanitizeRankTitle(
            typeof data.rankTitle === 'string' ? data.rankTitle : 'Bronze I'
          ),
          playerLevel: clampLevel(typeof data.playerLevel === 'number' ? data.playerLevel : 1),
          text: data.text,
          createdAtMs,
        });
      });

      // Reverse descending snapshot so oldest is at top and newest is at bottom
      messages.reverse();
      onUpdate(messages);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, LOBBY_CHAT_COLLECTION);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export interface SendLobbyChatInput {
  playerName: string;
  avatarId: ProfileAvatarId;
  skinId: string;
  rankTitle: string;
  playerLevel: number;
  text: string;
}

export async function sendLobbyChatMessage(
  user: User,
  input: SendLobbyChatInput
): Promise<void> {
  if (!user.emailVerified) {
    throw new Error('Akun Google harus terverifikasi untuk mengirim pesan chat.');
  }

  const cleanText = sanitizeChatText(input.text);
  if (cleanText.length === 0) {
    throw new Error('Pesan tidak boleh kosong.');
  }

  const payload = {
    userId: user.uid,
    playerName: sanitizeName(input.playerName || user.displayName || 'Pemain'),
    avatarId: sanitizeAvatar(input.avatarId),
    skinId: sanitizeSkinId(input.skinId),
    rankTitle: sanitizeRankTitle(input.rankTitle),
    playerLevel: clampLevel(input.playerLevel),
    text: cleanText,
    createdAt: serverTimestamp(),
  };

  try {
    await addDoc(collection(db, LOBBY_CHAT_COLLECTION), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, LOBBY_CHAT_COLLECTION);
  }
}

export async function deleteLobbyChatMessage(messageId: string): Promise<void> {
  const cleanId = messageId.trim();
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanId)) {
    throw new Error('ID pesan chat tidak valid.');
  }
  const path = `${LOBBY_CHAT_COLLECTION}/${cleanId}`;
  try {
    await deleteDoc(doc(db, LOBBY_CHAT_COLLECTION, cleanId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
