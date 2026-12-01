import { User } from 'firebase/auth';
import {
  Check,
  Gamepad2,
  Grid,
  LogIn,
  LogOut,
  Map as MapIcon,
  Mouse,
  Music,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sliders,
  Trash2,
  User as UserIcon,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { getPlayerLevelInfo } from '../game/playerLevel';
import { getRankForRp } from '../game/ranks';
import { getSkinById } from '../game/skins';
import {
  ControlMode,
  PlayerRankStats,
  PlayerSettings,
  ProfileAvatarId,
} from '../game/types';
import {
  PROFILE_AVATAR_OPTIONS,
  PROFILE_TITLE_PRESETS,
  ProfileAvatar,
} from './ProfileAvatar';
import { RankInsignia } from './RankBadge';

export type SettingsSection = 'profile' | 'controls' | 'audio' | 'account';

interface SettingsModalProps {
  initialSection?: SettingsSection;
  settings: PlayerSettings;
  rankStats: PlayerRankStats;
  unlockedSkinsCount: number;
  totalSkinsCount: number;
  currentUser: User | null;
  isSyncingGlobal: boolean;
  isAdminLoggedIn?: boolean;
  onUpdateSettings: (updater: (prev: PlayerSettings) => PlayerSettings) => void;
  onSignInGoogle: () => void;
  onSignOutGoogle: () => void;
  onSyncAll: () => void;
  onResetLocalScores: () => void;
  onOpenAdmin?: () => void;
  onClose: () => void;
}

export function SettingsModal({
  initialSection = 'profile',
  settings,
  rankStats,
  unlockedSkinsCount,
  totalSkinsCount,
  currentUser,
  isSyncingGlobal,
  isAdminLoggedIn = false,
  onUpdateSettings,
  onSignInGoogle,
  onSignOutGoogle,
  onSyncAll,
  onResetLocalScores,
  onOpenAdmin,
  onClose,
}: SettingsModalProps) {
  const [section, setSection] = useState<SettingsSection>(initialSection);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  const skin = getSkinById(settings.skinId);
  const rankInfo = getRankForRp(rankStats.rp);
  const levelInfo = getPlayerLevelInfo(rankStats.playerExp);

  const handleAvatarSelect = (avatarId: ProfileAvatarId) => {
    onUpdateSettings((prev) => ({ ...prev, avatarId }));
  };

  const handleControlChange = (controlMode: ControlMode) => {
    onUpdateSettings((prev) => ({ ...prev, controlMode }));
  };

  const handleConfirmReset = () => {
    if (!confirmReset) {
      setConfirmReset(true);
      setResetDone(false);
      return;
    }
    onResetLocalScores();
    setConfirmReset(false);
    setResetDone(true);
  };

  return (
    <div
      className="fixed inset-0 z-40 overflow-y-auto bg-[#050811]/82 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="w-full max-w-lg my-auto bg-[#0B1120] border border-slate-700/80 rounded-2xl p-5 sm:p-6 animate-modal-enter">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-slate-800 border border-slate-700 flex items-center justify-center text-emerald-400">
              <Settings className="w-4 h-4" />
            </div>
            <div>
              <h2 id="settings-modal-title" className="font-display text-lg font-bold text-white leading-tight">
                Profil &amp; Pengaturan
              </h2>
              <p className="text-xs text-slate-400">
                Kelola identitas pemain, kontrol arena, audio, dan akun global
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Pengaturan"
            className="w-9 h-9 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="grid grid-cols-4 gap-1 p-1 mt-4 bg-slate-900 border border-slate-800 rounded-xl">
          <button
            type="button"
            onClick={() => setSection('profile')}
            className={`flex items-center justify-center gap-1.5 h-9 px-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              section === 'profile'
                ? 'bg-slate-800 text-white border border-slate-700'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <UserIcon className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            <span>Profil</span>
          </button>

          <button
            type="button"
            onClick={() => setSection('controls')}
            className={`flex items-center justify-center gap-1.5 h-9 px-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              section === 'controls'
                ? 'bg-slate-800 text-white border border-slate-700'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Sliders className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            <span>Kontrol</span>
          </button>

          <button
            type="button"
            onClick={() => setSection('audio')}
            className={`flex items-center justify-center gap-1.5 h-9 px-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              section === 'audio'
                ? 'bg-slate-800 text-white border border-slate-700'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Volume2 className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>Audio</span>
          </button>

          <button
            type="button"
            onClick={() => setSection('account')}
            className={`flex items-center justify-center gap-1.5 h-9 px-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap cursor-pointer ${
              section === 'account'
                ? 'bg-slate-800 text-white border border-slate-700'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <RefreshCw className="w-3.5 h-3.5 text-purple-400 shrink-0" />
            <span>Akun</span>
          </button>
        </div>

        {/* Section Content */}
        <div className="mt-4 space-y-4">
          {section === 'profile' && (
            <>
              {/* Live Profile Banner */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <ProfileAvatar
                      avatarId={settings.avatarId}
                      primaryColor={skin.primary}
                      secondaryColor={skin.secondary}
                      size="lg"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="text-sm font-bold text-white truncate">
                          {settings.playerName.trim() || 'Pemain'}
                        </span>
                        <span className={`font-mono-num text-xs font-extrabold shrink-0 ${levelInfo.tier.textClass}`}>
                          Lv.{levelInfo.level}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 truncate">
                        {settings.profileTitle} · {levelInfo.tier.title}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <RankInsignia tierId={rankInfo.tier.id} color={rankInfo.tier.color} size={22} />
                    <div className="text-right">
                      <div className={`text-xs font-bold ${rankInfo.tier.textClass}`}>
                        {rankInfo.fullTitle}
                      </div>
                      <div className="font-mono-num text-[10px] text-slate-400">
                        {rankStats.rp.toLocaleString('id-ID')} RP
                      </div>
                    </div>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1">
                    <span>Level Pemain {levelInfo.level}</span>
                    <span className="font-mono-num text-slate-300">
                      {levelInfo.expIntoLevel.toLocaleString('id-ID')} /{' '}
                      {levelInfo.expForNextLevel.toLocaleString('id-ID')} EXP
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-transform duration-200 origin-left ${levelInfo.tier.barClass}`}
                      style={{ transform: `scaleX(${Math.max(0.03, levelInfo.progress)})` }}
                    />
                  </div>
                </div>
              </div>

              {/* Player Name Input */}
              <div>
                <label htmlFor="settings-player-name" className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Nama Tampilan (Maks 16 Karakter)
                </label>
                <input
                  id="settings-player-name"
                  type="text"
                  maxLength={16}
                  value={settings.playerName}
                  onChange={(e) =>
                    onUpdateSettings((prev) => ({ ...prev, playerName: e.target.value }))
                  }
                  placeholder="Masukkan nama..."
                  className="w-full h-11 px-3.5 rounded-xl bg-slate-900 border border-slate-700/80 text-sm font-medium text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                />
              </div>

              {/* Avatar Picker */}
              <div>
                <div className="text-xs font-semibold text-slate-300 mb-2">Pilih Emblem Avatar</div>
                <div className="grid grid-cols-6 gap-2">
                  {PROFILE_AVATAR_OPTIONS.map((opt) => {
                    const active = settings.avatarId === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleAvatarSelect(opt.id)}
                        className={`flex flex-col items-center gap-1 p-2 rounded-xl border transition-colors cursor-pointer ${
                          active
                            ? 'bg-emerald-500/12 border-emerald-400 text-white'
                            : 'bg-slate-900/80 border-slate-800 text-slate-400 hover:border-slate-700'
                        }`}
                      >
                        <ProfileAvatar
                          avatarId={opt.id}
                          primaryColor={skin.primary}
                          secondaryColor={skin.secondary}
                          size="sm"
                        />
                        <span className="text-[10px] font-semibold truncate max-w-full">
                          {opt.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Profile Title Preset */}
              <div>
                <label htmlFor="settings-profile-title" className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Gelar Profil
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 mb-2">
                  {PROFILE_TITLE_PRESETS.map((preset) => {
                    const selected = settings.profileTitle === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() =>
                          onUpdateSettings((prev) => ({ ...prev, profileTitle: preset }))
                        }
                        className={`px-2.5 py-2 rounded-lg border text-xs font-semibold truncate transition-colors cursor-pointer ${
                          selected
                            ? 'bg-emerald-500/15 border-emerald-400/70 text-emerald-200'
                            : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
                <input
                  id="settings-profile-title"
                  type="text"
                  maxLength={24}
                  value={settings.profileTitle}
                  onChange={(e) =>
                    onUpdateSettings((prev) => ({ ...prev, profileTitle: e.target.value }))
                  }
                  placeholder="Atau tulis gelar khusus..."
                  className="w-full h-10 px-3 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-400"
                />
              </div>

              {/* Career Summary Row */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-2.5 text-center">
                  <div className="text-[10px] text-slate-400">Level Pemain</div>
                  <div className={`font-mono-num text-sm font-bold mt-0.5 ${levelInfo.tier.textClass}`}>
                    Lv.{levelInfo.level}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-2.5 text-center">
                  <div className="text-[10px] text-slate-400">Rekor Skor</div>
                  <div className="font-mono-num text-sm font-bold text-white mt-0.5">
                    {rankStats.bestScore.toLocaleString('id-ID')}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-2.5 text-center">
                  <div className="text-[10px] text-slate-400">Total Eliminasi</div>
                  <div className="font-mono-num text-sm font-bold text-emerald-400 mt-0.5">
                    {rankStats.totalKills.toLocaleString('id-ID')}
                  </div>
                </div>
                <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-2.5 text-center">
                  <div className="text-[10px] text-slate-400">Koleksi Skin</div>
                  <div className="font-mono-num text-sm font-bold text-amber-300 mt-0.5">
                    {unlockedSkinsCount}/{totalSkinsCount}
                  </div>
                </div>
              </div>
            </>
          )}

          {section === 'controls' && (
            <div className="space-y-4">
              <div>
                <div className="text-xs font-semibold text-slate-300 mb-2">Metode Kontrol Arah</div>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => handleControlChange('auto')}
                    className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                      settings.controlMode === 'auto'
                        ? 'bg-emerald-500/15 border-emerald-400 text-white'
                        : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <Sliders className="w-4 h-4 text-emerald-400" />
                    <span>Otomatis</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleControlChange('mouse')}
                    className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                      settings.controlMode === 'mouse'
                        ? 'bg-emerald-500/15 border-emerald-400 text-white'
                        : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <Mouse className="w-4 h-4 text-sky-400" />
                    <span>Mouse / Keyboard</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleControlChange('joystick')}
                    className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                      settings.controlMode === 'joystick'
                        ? 'bg-emerald-500/15 border-emerald-400 text-white'
                        : 'bg-slate-900/80 border-slate-800 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <Gamepad2 className="w-4 h-4 text-amber-400" />
                    <span>Joystick Sentuh</span>
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings((prev) => ({ ...prev, showMinimap: !prev.showMinimap }))
                  }
                  className="w-full flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-800 bg-slate-900/80 hover:border-slate-700 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <MapIcon className="w-4 h-4 text-sky-400 shrink-0" />
                    <div>
                      <div className="text-xs font-bold text-white">Radar Minimap Arena</div>
                      <div className="text-[11px] text-slate-400">
                        Tampilkan posisi cacing &amp; power-up di sudut arena
                      </div>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                      settings.showMinimap
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {settings.showMinimap ? 'Aktif' : 'Mati'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings((prev) => ({ ...prev, showGrid: !prev.showGrid }))
                  }
                  className="w-full flex items-center justify-between gap-3 p-3.5 rounded-xl border border-slate-800 bg-slate-900/80 hover:border-slate-700 text-left cursor-pointer"
                >
                  <div className="flex items-center gap-3">
                    <Grid className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div>
                      <div className="text-xs font-bold text-white">Kisi Latar Arena</div>
                      <div className="text-[11px] text-slate-400">
                        Garis geometris membantu membaca kecepatan gerak cacing
                      </div>
                    </div>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                      settings.showGrid
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {settings.showGrid ? 'Aktif' : 'Mati'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {section === 'audio' && (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings((prev) => ({ ...prev, soundEnabled: !prev.soundEnabled }))
                }
                className="w-full flex items-center justify-between gap-3 p-4 rounded-xl border border-slate-800 bg-slate-900/80 hover:border-slate-700 text-left cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  {settings.soundEnabled ? (
                    <Volume2 className="w-5 h-5 text-emerald-400 shrink-0" />
                  ) : (
                    <VolumeX className="w-5 h-5 text-slate-500 shrink-0" />
                  )}
                  <div>
                    <div className="text-sm font-bold text-white">Efek Suara (SFX)</div>
                    <div className="text-xs text-slate-400">
                      Suara makan orb, boost, power-up, transaksi bursa, dan UI
                    </div>
                  </div>
                </div>
                <span
                  className={`px-3 py-1 rounded-lg text-xs font-bold shrink-0 ${
                    settings.soundEnabled
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {settings.soundEnabled ? 'Aktif' : 'Mati'}
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onUpdateSettings((prev) => ({ ...prev, musicEnabled: !prev.musicEnabled }))
                }
                className="w-full flex items-center justify-between gap-3 p-4 rounded-xl border border-slate-800 bg-slate-900/80 hover:border-slate-700 text-left cursor-pointer"
              >
                <div className="flex items-center gap-3">
                  <Music
                    className={`w-5 h-5 shrink-0 ${
                      settings.musicEnabled ? 'text-sky-400' : 'text-slate-500'
                    }`}
                  />
                  <div>
                    <div className="text-sm font-bold text-white">Musik Latar Arena</div>
                    <div className="text-xs text-slate-400">
                      Musik elektronik dinamis selama pertandingan berlangsung
                    </div>
                  </div>
                </div>
                <span
                  className={`px-3 py-1 rounded-lg text-xs font-bold shrink-0 ${
                    settings.musicEnabled
                      ? 'bg-sky-500/20 text-sky-300'
                      : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {settings.musicEnabled ? 'Aktif' : 'Mati'}
                </span>
              </button>
            </div>
          )}

          {section === 'account' && (
            <div className="space-y-3">
              {/* Google Account Connection */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/85 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-white">Akun Google &amp; Sinkronisasi</div>
                    <div className="text-xs text-slate-400 mt-0.5">
                      {currentUser
                        ? `${currentUser.displayName || settings.playerName} (${currentUser.email || 'Terverifikasi'})`
                        : 'Belum masuk · Masuk untuk Global Rank, Skor Global & Bursa Saham'}
                    </div>
                  </div>
                </div>

                {currentUser ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={onSyncAll}
                      disabled={isSyncingGlobal}
                      className="flex-1 h-10 px-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${isSyncingGlobal ? 'animate-spin' : ''}`} />
                      <span>Sinkronkan Profil &amp; Skor</span>
                    </button>
                    <button
                      type="button"
                      onClick={onSignOutGoogle}
                      className="h-10 px-3.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Keluar</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={onSignInGoogle}
                    className="w-full h-10 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>Masuk dengan Google</span>
                  </button>
                )}
              </div>

              {/* Local Scores Reset */}
              <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-200">Catatan Skor Lokal</div>
                  <div className="text-[11px] text-slate-400">
                    {resetDone
                      ? 'Catatan skor lokal berhasil dibersihkan.'
                      : 'Hapus daftar rekor lokal di perangkat ini (koin & skin tetap aman).'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleConfirmReset}
                  className={`h-9 px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer ${
                    confirmReset
                      ? 'bg-rose-500 hover:bg-rose-400 text-white'
                      : 'bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200'
                  }`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{confirmReset ? 'Konfirmasi Hapus' : 'Reset Skor'}</span>
                </button>
              </div>

              {/* Company Admin Panel Access */}
              {onOpenAdmin && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/8 p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                      <ShieldCheck className="w-4 h-4 shrink-0" />
                      <span>Akses Admin Perusahaan</span>
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {isAdminLoggedIn
                        ? 'Sesi Admin aktif · Kelola keuangan, tarif ekonomi, fitur, & moderasi.'
                        : 'Masuk sebagai Admin untuk mengatur ekonomi, fitur aktif, voucher & bursa.'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenAdmin}
                    className="h-9 px-3.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs flex items-center gap-1.5 shrink-0 whitespace-nowrap cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>{isAdminLoggedIn ? 'Buka Panel' : 'Login Admin'}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="mt-5 pt-4 border-t border-slate-800 flex items-center justify-between gap-3">
          <span className="text-[11px] text-slate-400">
            Perubahan tersimpan otomatis
          </span>
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display font-bold text-sm flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Check className="w-4 h-4" />
            <span>Selesai</span>
          </button>
        </div>
      </div>
    </div>
  );
}
