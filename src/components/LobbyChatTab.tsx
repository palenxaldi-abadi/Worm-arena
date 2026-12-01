import { User } from 'firebase/auth';
import { LogIn, MessageSquare, Send, Trash2, Users } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { isGoogleAdminUser } from '../game/admin';
import { soundEngine } from '../game/audio';
import { sanitizeChatText } from '../game/lobbyChat';
import { getSkinById } from '../game/skins';
import { LobbyChatMessage } from '../game/types';
import { ProfileAvatar } from './ProfileAvatar';

interface LobbyChatTabProps {
  messages: LobbyChatMessage[];
  authReady: boolean;
  currentUser: User | null;
  chatError: string | null;
  onSignInGoogle: () => void;
  onSendMessage: (text: string) => Promise<void>;
  onDeleteMessage: (messageId: string) => Promise<void>;
}

function formatChatTime(timestampMs: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - timestampMs) / 1000));
  if (diffSec < 45) return 'Baru saja';
  return new Date(timestampMs).toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function LobbyChatTab({
  messages,
  authReady,
  currentUser,
  chatError,
  onSignInGoogle,
  onSendMessage,
  onDeleteMessage,
}: LobbyChatTabProps) {
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const feedEndRef = useRef<HTMLDivElement | null>(null);

  const isAdmin = isGoogleAdminUser(currentUser);
  const uniqueParticipants = new Set(messages.map((m) => m.userId)).size;

  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || sending) return;
    const cleaned = sanitizeChatText(draft);
    if (!cleaned) {
      setLocalError('Tulis pesan terlebih dahulu.');
      return;
    }

    soundEngine.unlock();
    setSending(true);
    setLocalError(null);
    try {
      await onSendMessage(cleaned);
      soundEngine.playUiClick();
      setDraft('');
    } catch (err) {
      setLocalError(
        err instanceof Error && !err.message.startsWith('{')
          ? err.message
          : 'Gagal mengirim pesan. Coba lagi sebentar.'
      );
    } finally {
      setSending(false);
    }
  };

  const handleDelete = async (messageId: string) => {
    if (deletingId) return;
    soundEngine.playUiClick();
    setDeletingId(messageId);
    setLocalError(null);
    try {
      await onDeleteMessage(messageId);
    } catch {
      setLocalError('Gagal menghapus pesan.');
    } finally {
      setDeletingId(null);
    }
  };

  if (!authReady) {
    return (
      <div className="flex-1 flex items-center justify-center bg-slate-900/60 border border-slate-800 rounded-xl p-6 text-center text-xs text-slate-400">
        Menghubungkan ke ruang chat global...
      </div>
    );
  }

  const displayError = localError || chatError;

  return (
    <div className="flex-1 flex flex-col gap-2.5 min-h-0">
      {/* Header Bar */}
      <div className="flex items-center justify-between gap-2 text-xs px-0.5">
        <div className="flex items-center gap-1.5 font-semibold text-slate-200">
          <MessageSquare className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span>Obrolan Lobi Global</span>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-slate-400 font-mono-num">
          <Users className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span>{uniqueParticipants} aktif · {messages.length} pesan</span>
        </div>
      </div>

      {displayError && (
        <div className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-3 py-1.5">
          {displayError}
        </div>
      )}

      {/* Message Feed (Public) */}
      <div className="flex-1 max-h-[325px] min-h-[250px] overflow-y-auto space-y-2 rounded-xl border border-slate-800 bg-slate-900/60 p-3">
        {messages.length === 0 ? (
          <div className="h-full min-h-[210px] flex flex-col items-center justify-center text-center text-xs text-slate-400 px-4">
            <MessageSquare className="w-6 h-6 text-slate-600 mb-2" />
            <span>Belum ada pesan di lobi global. Sapa pemain lain sekarang!</span>
          </div>
        ) : (
          messages.map((msg) => {
            const skin = getSkinById(msg.skinId);
            const isMe = Boolean(currentUser && msg.userId === currentUser.uid);
            const canDelete = isMe || isAdmin;

            return (
              <div
                key={msg.id}
                className={`rounded-xl border px-3 py-2 text-xs transition-colors ${
                  isMe
                    ? 'bg-emerald-500/10 border-emerald-500/35'
                    : 'bg-slate-900/85 border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <ProfileAvatar
                      avatarId={msg.avatarId}
                      primaryColor={skin.primary}
                      secondaryColor={skin.secondary}
                      size="sm"
                    />
                    <div className="min-w-0 flex items-center gap-1.5 flex-wrap">
                      <span
                        className={`font-bold truncate ${
                          isMe ? 'text-emerald-300' : 'text-white'
                        }`}
                      >
                        {msg.playerName}
                        {isMe ? ' (Kamu)' : ''}
                      </span>
                      <span className="font-mono-num text-[10px] font-bold text-amber-300">
                        Lv.{msg.playerLevel}
                      </span>
                      <span className="text-[10px] text-slate-400 truncate">
                        · {msg.rankTitle}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-mono-num text-[10px] text-slate-500">
                      {formatChatTime(msg.createdAtMs)}
                    </span>
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => void handleDelete(msg.id)}
                        disabled={deletingId === msg.id}
                        title="Hapus pesan"
                        aria-label="Hapus pesan"
                        className="w-6 h-6 rounded-md text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 flex items-center justify-center transition-colors cursor-pointer disabled:opacity-40"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>

                <p className="mt-1.5 pl-9 text-xs text-slate-100 leading-relaxed break-words">
                  {msg.text}
                </p>
              </div>
            );
          })
        )}
        <div ref={feedEndRef} />
      </div>

      {/* Composer Form or Google Sign-In Bar */}
      {!currentUser ? (
        <div className="rounded-xl border border-sky-500/35 bg-sky-500/10 px-3 py-2 flex items-center justify-between gap-2.5">
          <span className="text-[11px] text-slate-200 leading-snug">
            Masuk Google untuk mengirim pesan di obrolan lobi publik.
          </span>
          <button
            type="button"
            onClick={onSignInGoogle}
            className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs shrink-0 whitespace-nowrap cursor-pointer"
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Masuk</span>
          </button>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="flex items-center gap-2 pt-0.5">
          <div className="relative flex-1">
            <input
              type="text"
              maxLength={200}
              value={draft}
              disabled={sending}
              onChange={(e) => {
                setDraft(e.target.value);
                if (localError) setLocalError(null);
              }}
              placeholder="Ketik pesan ke lobi global..."
              aria-label="Ketik pesan chat lobi global"
              className="w-full h-10 pl-3 pr-12 rounded-xl bg-slate-900 border border-slate-700/80 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400 disabled:opacity-60"
            />
            {draft.length > 0 && (
              <span className="absolute right-2.5 top-1/2 -translate-y-1/2 font-mono-num text-[10px] text-slate-500 pointer-events-none">
                {draft.length}/200
              </span>
            )}
          </div>
          <button
            type="submit"
            disabled={sending || sanitizeChatText(draft).length === 0}
            className="h-10 px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 disabled:cursor-not-allowed text-slate-950 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{sending ? 'Kirim...' : 'Kirim'}</span>
          </button>
        </form>
      )}
    </div>
  );
}
