import { onAuthStateChanged, User } from 'firebase/auth';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AdminModal } from './components/AdminModal';
import { DailyLoginToast } from './components/DailyLoginToast';
import { GameHud } from './components/GameHud';
import { GameOverModal, PauseModal } from './components/GameModals';
import { LuckySpinModal, LuckySpinTabId } from './components/LuckySpinModal';
import { SettingsModal, SettingsSection } from './components/SettingsModal';
import { TitleOverlay } from './components/TitleOverlay';
import { TopUpModal } from './components/TopUpModal';
import { TouchControls } from './components/TouchControls';
import {
  DEFAULT_ADMIN_CONFIG,
  isAdminSessionActive,
  isGoogleAdminUser,
  loadAdminConfig,
  publishAppSettingsToFirestore,
  saveAdminConfig,
  subscribeToGlobalAppSettings,
} from './game/admin';
import { soundEngine } from './game/audio';
import { GameEngine } from './game/engine';
import { auth, signInWithGoogle, signOutPlayer } from './game/firebase';
import {
  subscribeToGlobalLeaderboard,
  syncAllLocalScoresToGlobal,
  syncScoreToGlobalLeaderboard,
} from './game/globalLeaderboard';
import { subscribeToGlobalRanks, syncPlayerRankToGlobal } from './game/globalRank';
import {
  deleteLobbyChatMessage,
  sendLobbyChatMessage,
  subscribeToLobbyChat,
} from './game/lobbyChat';
import {
  publishLuckySpinWinner,
  subscribeToLuckySpinWinners,
} from './game/luckySpinWinners';
import { getPlayerLevelInfo } from './game/playerLevel';
import { getRankForRp } from './game/ranks';
import { GameRenderer } from './game/renderer';
import { getSkinById, isSkinUnlocked, WORM_SKINS } from './game/skins';
import {
  applyPortfolioBuy,
  applyPortfolioSell,
  claimDailyLoginReward,
  getPendingWalletRequestsCount,
  grantBonusPlayerExp,
  isRankedMode,
  loadDailyMissions,
  loadHighScores,
  loadLocalLeaderboard,
  loadLuckySpinState,
  loadPlayerRankStats,
  loadSettings,
  loadUnlockedSkins,
  loadWalletCoins,
  loadWormPortfolio,
  purchaseSkin,
  recordMatchRankProgress,
  resetLocalScores,
  saveSettings,
} from './game/storage';
import {
  AdminConfig,
  BetSpinResult,
  DailyLoginClaimResult,
  DailyMission,
  GameMode,
  GlobalLeaderboardRecord,
  GlobalRankRecord,
  HighScores,
  HudSnapshot,
  LobbyChatMessage,
  LocalScoreRecord,
  LuckySpinResult,
  LuckySpinState,
  LuckySpinWinnerRecord,
  MatchProgressionSummary,
  PlayerRankStats,
  PlayerSettings,
  WormMarketStock,
  WormMarketTrade,
  WormPortfolio,
  WormSkin,
} from './game/types';
import {
  ensureWormMarketInitialized,
  executeGlobalMarketTrade,
  subscribeToWormMarket,
  subscribeToWormMarketTrades,
} from './game/wormMarket';

const INITIAL_HUD: HudSnapshot = {
  status: 'TITLE',
  mode: 'battle',
  score: 0,
  coins: 0,
  walletCoins: 0,
  highScore: 0,
  length: 14,
  level: 1,
  levelProgress: 0,
  kills: 0,
  boostEnergy: 100,
  isBoosting: false,
  rank: 1,
  totalWorms: 1,
  leaderboard: [],
  activePowerUps: [],
  missions: [],
  missionBanner: null,
  isNewRecord: false,
  deathReason: '',
  survivalTime: 0,
  levelBanner: null,
};

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const rendererRef = useRef<GameRenderer | null>(null);
  const heldKeysRef = useRef<Set<string>>(new Set());

  const [unlockedSkins, setUnlockedSkins] = useState<string[]>(() => loadUnlockedSkins());
  const [portfolio, setPortfolio] = useState<WormPortfolio>(() => loadWormPortfolio());
  const [walletCoins, setWalletCoins] = useState<number>(() => loadWalletCoins());
  const [dailyMissions, setDailyMissions] = useState<DailyMission[]>(
    () => loadDailyMissions().missions
  );
  const [rankStats, setRankStats] = useState<PlayerRankStats>(() => loadPlayerRankStats());

  const [settings, setSettings] = useState<PlayerSettings>(() => {
    const loaded = loadSettings();
    const unlocked = loadUnlockedSkins();
    const savedPortfolio = loadWormPortfolio();
    if (!isSkinUnlocked(loaded.skinId, unlocked, savedPortfolio)) {
      return { ...loaded, skinId: 'cyber-viper' };
    }
    return loaded;
  });
  const [mode, setMode] = useState<GameMode>('battle');
  const [hud, setHud] = useState<HudSnapshot>(() => ({
    ...INITIAL_HUD,
    walletCoins: loadWalletCoins(),
    missions: loadDailyMissions().missions,
  }));
  const [highScores, setHighScores] = useState<HighScores>(() => loadHighScores());
  const [localLeaderboard, setLocalLeaderboard] = useState<LocalScoreRecord[]>(() =>
    loadLocalLeaderboard()
  );
  const [hasTouchDevice, setHasTouchDevice] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return 'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 768;
  });

  // Firebase Auth, Global Leaderboard, Global Ranks & Global Worm Stock Market
  const [authReady, setAuthReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [globalLeaderboard, setGlobalLeaderboard] = useState<GlobalLeaderboardRecord[]>([]);
  const [globalRanks, setGlobalRanks] = useState<GlobalRankRecord[]>([]);
  const [marketStocks, setMarketStocks] = useState<WormMarketStock[]>([]);
  const [marketTrades, setMarketTrades] = useState<WormMarketTrade[]>([]);
  const [lobbyMessages, setLobbyMessages] = useState<LobbyChatMessage[]>([]);
  const [luckySpinWinners, setLuckySpinWinners] = useState<LuckySpinWinnerRecord[]>([]);
  const [isSyncingGlobal, setIsSyncingGlobal] = useState(false);
  const [isSyncingRank, setIsSyncingRank] = useState(false);
  const [globalSyncMessage, setGlobalSyncMessage] = useState<string | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [rankError, setRankError] = useState<string | null>(null);
  const [marketError, setMarketError] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);

  const currentUserRef = useRef<User | null>(null);
  currentUserRef.current = currentUser;

  const settingsRef = useRef<PlayerSettings>(settings);
  settingsRef.current = settings;

  const isTouchLayout =
    settings.controlMode === 'joystick' ||
    (settings.controlMode === 'auto' && hasTouchDevice);

  const isTouchLayoutRef = useRef(isTouchLayout);
  isTouchLayoutRef.current = isTouchLayout;

  const [dailyLogin, setDailyLogin] = useState<DailyLoginClaimResult | null>(null);
  const [dailyLoginToast, setDailyLoginToast] = useState<DailyLoginClaimResult | null>(null);
  const [luckySpinOpen, setLuckySpinOpen] = useState(false);
  const [luckySpinTab, setLuckySpinTab] = useState<LuckySpinTabId>('daily');
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [walletModalTab, setWalletModalTab] = useState<'topup' | 'withdraw'>('topup');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsSection, setSettingsSection] = useState<SettingsSection>('profile');
  const [adminOpen, setAdminOpen] = useState(false);
  const [isAdminLoggedIn, setIsAdminLoggedIn] = useState<boolean>(() => isAdminSessionActive());
  const [adminConfig, setAdminConfig] = useState<AdminConfig>(() => loadAdminConfig());
  const [pendingAdminCount, setPendingAdminCount] = useState<number>(() =>
    getPendingWalletRequestsCount()
  );
  const [matchSummary, setMatchSummary] = useState<MatchProgressionSummary | null>(null);
  const [luckySpinState, setLuckySpinState] = useState<LuckySpinState>(() =>
    loadLuckySpinState()
  );
  const toastTimerRef = useRef<number | null>(null);

  const showDailyLoginToast = useCallback((result: DailyLoginClaimResult) => {
    setDailyLoginToast(result);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setDailyLoginToast(null);
      toastTimerRef.current = null;
    }, 6000);
  }, []);

  const dismissDailyLoginToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setDailyLoginToast(null);
  }, []);

  const syncProgressionState = useCallback(() => {
    const latestUnlocked = loadUnlockedSkins();
    const latestPortfolio = loadWormPortfolio();
    setWalletCoins(loadWalletCoins());
    setUnlockedSkins(latestUnlocked);
    setPortfolio(latestPortfolio);
    setDailyMissions(loadDailyMissions().missions);
    setLuckySpinState(loadLuckySpinState());
    setRankStats(loadPlayerRankStats());
    setPendingAdminCount(getPendingWalletRequestsCount());

    setSettings((prev) => {
      if (!isSkinUnlocked(prev.skinId, latestUnlocked, latestPortfolio)) {
        return { ...prev, skinId: 'cyber-viper' };
      }
      return prev;
    });
  }, []);

  // Claim Daily Login Reward once per day when opening the app
  useEffect(() => {
    const result = claimDailyLoginReward();
    setDailyLogin(result);
    const updatedCoins = loadWalletCoins();
    setWalletCoins(updatedCoins);
    setHud((prev) => ({ ...prev, walletCoins: updatedCoins }));
    if (result.claimedNow) {
      showDailyLoginToast(result);
    }

    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
        toastTimerRef.current = null;
      }
    };
  }, [showDailyLoginToast]);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setAuthReady(true);
      if (!user) {
        setGlobalSyncMessage(null);
      }
    });
    return () => unsub();
  }, []);

  // Public Realtime Subscriptions (Leaderboard, Ranks, Market, App Settings, Lobby Chat, Lucky Spin Winners)
  useEffect(() => {
    if (!authReady) return;

    let cancelled = false;
    setGlobalError(null);
    setRankError(null);
    setMarketError(null);
    setChatError(null);

    const unsubLeaderboard = subscribeToGlobalLeaderboard(
      (records) => {
        if (!cancelled) setGlobalLeaderboard(records);
      },
      (err) => {
        if (!cancelled) {
          setGlobalError(
            err.message.includes('Quota exceeded')
              ? 'Kuota harian Firestore tercapai. Reset besok.'
              : 'Koneksi leaderboard global terganggu.'
          );
        }
      }
    );

    const unsubRanks = subscribeToGlobalRanks(
      (records) => {
        if (!cancelled) setGlobalRanks(records);
      },
      (err) => {
        if (!cancelled) {
          setRankError(
            err.message.includes('Quota exceeded')
              ? 'Kuota harian Firestore tercapai. Reset besok.'
              : 'Koneksi peringkat pangkat global terganggu.'
          );
        }
      }
    );

    const unsubMarket = subscribeToWormMarket(
      (stocks) => {
        if (!cancelled) setMarketStocks(stocks);
      },
      (err) => {
        if (!cancelled) {
          setMarketError(
            err.message.includes('Quota exceeded')
              ? 'Kuota harian Firestore tercapai. Reset besok.'
              : 'Koneksi Bursa Cacing Global terganggu.'
          );
        }
      }
    );

    const unsubMarketTrades = subscribeToWormMarketTrades(
      (trades) => {
        if (!cancelled) setMarketTrades(trades);
      },
      (err) => {
        if (!cancelled) {
          setMarketError(
            err.message.includes('Quota exceeded')
              ? 'Kuota harian Firestore tercapai. Reset besok.'
              : 'Gagal memuat histori transaksi bursa publik.'
          );
        }
      }
    );

    const unsubAppSettings = subscribeToGlobalAppSettings((remoteConfig) => {
      if (cancelled) return;
      const migrationKey = 'worm_arena_ranked_micro_migrated_v1';
      let alreadyMigrated = false;
      try {
        alreadyMigrated = localStorage.getItem(migrationKey) === '1';
      } catch {
        alreadyMigrated = false;
      }

      if (
        !alreadyMigrated &&
        remoteConfig.rankedCoinRatePct === 5 &&
        remoteConfig.rankedKillCoinRatePct === 1
      ) {
        const updatedConfig = saveAdminConfig({
          ...remoteConfig,
          rankedCoinRatePct: DEFAULT_ADMIN_CONFIG.rankedCoinRatePct,
          rankedKillCoinRatePct: DEFAULT_ADMIN_CONFIG.rankedKillCoinRatePct,
        });
        try {
          localStorage.setItem(migrationKey, '1');
        } catch {
          // Ignore storage errors
        }
        setAdminConfig(updatedConfig);
        const signedInAdmin = currentUserRef.current;
        if (signedInAdmin && isGoogleAdminUser(signedInAdmin)) {
          void publishAppSettingsToFirestore(signedInAdmin, updatedConfig).catch(() => {});
        }
        return;
      }

      try {
        localStorage.setItem(migrationKey, '1');
      } catch {
        // Ignore storage errors
      }
      saveAdminConfig(remoteConfig);
      setAdminConfig(remoteConfig);
    });

    const unsubLobbyChat = subscribeToLobbyChat(
      (messages) => {
        if (!cancelled) setLobbyMessages(messages);
      },
      (err) => {
        if (!cancelled) {
          setChatError(
            err.message.includes('Quota exceeded')
              ? 'Kuota harian Firestore tercapai. Reset besok.'
              : 'Koneksi chat lobi global terganggu.'
          );
        }
      }
    );

    const unsubSpinWinners = subscribeToLuckySpinWinners(
      (winners) => {
        if (!cancelled) setLuckySpinWinners(winners);
      },
      () => {
        // Ignore transient public feed listener errors
      }
    );

    return () => {
      cancelled = true;
      unsubLeaderboard();
      unsubRanks();
      unsubMarket();
      unsubMarketTrades();
      unsubAppSettings();
      unsubLobbyChat();
      unsubSpinWinners();
    };
  }, [authReady]);

  // Authenticated Player Sync & Market Bootstrap
  useEffect(() => {
    if (!authReady || !currentUser) return;

    let cancelled = false;
    setIsSyncingGlobal(true);
    setIsSyncingRank(true);

    syncAllLocalScoresToGlobal(
      currentUser,
      settingsRef.current.playerName,
      settingsRef.current.skinId
    )
      .then((res) => {
        if (cancelled) return;
        if (res.syncedCount > 0) {
          setGlobalSyncMessage(`${res.syncedCount} skor lokal tersinkron ke global`);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('Quota exceeded')) {
          setGlobalError('Kuota harian Firestore tercapai. Coba lagi besok.');
        } else {
          setGlobalError('Gagal menyinkronkan skor lokal.');
        }
      })
      .finally(() => {
        if (!cancelled) setIsSyncingGlobal(false);
      });

    syncPlayerRankToGlobal(
      currentUser,
      loadPlayerRankStats(),
      settingsRef.current.playerName,
      settingsRef.current.skinId
    )
      .catch((err) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : String(err);
        if (msg.includes('Quota exceeded')) {
          setRankError('Kuota harian Firestore tercapai.');
        } else {
          setRankError('Gagal menyinkronkan data pangkat.');
        }
      })
      .finally(() => {
        if (!cancelled) setIsSyncingRank(false);
      });

    ensureWormMarketInitialized(currentUser, settingsRef.current.playerName).catch((err) => {
      if (cancelled) return;
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('Quota exceeded')) {
        setMarketError('Kuota harian Firestore tercapai.');
      } else {
        setMarketError('Gagal memuat inisialisasi bursa cacing.');
      }
    });

    return () => {
      cancelled = true;
    };
  }, [authReady, currentUser]);

  // Fallback away from Ranked modes if Admin turns them off
  useEffect(() => {
    if (!adminConfig.features.rankedModesEnabled && isRankedMode(mode)) {
      setMode('battle');
    }
  }, [adminConfig.features.rankedModesEnabled, mode]);

  // Persist settings & sync audio engine
  useEffect(() => {
    saveSettings(settings);
    soundEngine.setSfxEnabled(settings.soundEnabled);
    soundEngine.setMusicEnabled(settings.musicEnabled);
  }, [settings]);

  // Initialize Engine, Renderer, and isolated 60fps loop
  useEffect(() => {
    const engine = new GameEngine({
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onGameOver: (snapshot) => {
        setHud(snapshot);
        setHighScores(loadHighScores());
        setLocalLeaderboard(loadLocalLeaderboard());

        const rankUpdate = recordMatchRankProgress({
          score: snapshot.score,
          kills: snapshot.kills,
          level: snapshot.level,
          survivalTime: snapshot.survivalTime,
          mode: snapshot.mode,
          isVictory: snapshot.isVictory,
        });
        setRankStats(rankUpdate.stats);
        setMatchSummary({
          expEarned: rankUpdate.expEarned,
          rpEarned: rankUpdate.rpEarned,
          prevPlayerLevel: rankUpdate.prevPlayerLevel,
          newPlayerLevel: rankUpdate.newPlayerLevel,
          levelUpCoinsBonus: rankUpdate.levelUpCoinsBonus,
          playerExpAfter: rankUpdate.stats.playerExp,
        });
        syncProgressionState();

        const activeUser = currentUserRef.current;
        if (activeUser && (snapshot.score > 0 || snapshot.isVictory)) {
          setIsSyncingGlobal(true);
          setIsSyncingRank(true);
          setGlobalError(null);
          setRankError(null);

          syncScoreToGlobalLeaderboard(activeUser, {
            playerName: settingsRef.current.playerName,
            mode: snapshot.mode,
            score: snapshot.score,
            length: snapshot.length,
            level: snapshot.level,
            kills: snapshot.kills,
            skinId: settingsRef.current.skinId,
          })
            .then((res) => {
              if (res.isNewGlobalBest) {
                setGlobalSyncMessage('Rekor global baru tersinkron!');
              } else {
                setGlobalSyncMessage('Skor tersimpan (rekor global lebih tinggi)');
              }
            })
            .catch(() => {
              setGlobalError('Gagal menyinkronkan skor ke peringkat global.');
            })
            .finally(() => {
              setIsSyncingGlobal(false);
            });

          syncPlayerRankToGlobal(
            activeUser,
            rankUpdate.stats,
            settingsRef.current.playerName,
            settingsRef.current.skinId
          )
            .catch(() => {
              setRankError('Gagal menyinkronkan RP ke peringkat pangkat.');
            })
            .finally(() => {
              setIsSyncingRank(false);
            });
        }
      },
      onMissionCompleted: () => {
        grantBonusPlayerExp(60);
        syncProgressionState();
      },
    });
    const renderer = new GameRenderer();
    engineRef.current = engine;
    rendererRef.current = renderer;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const handleResize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
    };

    handleResize();
    window.addEventListener('resize', handleResize);

    let animId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      const dt = Math.min(rawDt, 0.05);
      lastTime = now;

      engine.update(dt);

      ctx.save();
      ctx.scale(dpr, dpr);
      renderer.render(ctx, engine, width, height, isTouchLayoutRef.current, dt, {
        showMinimap: settingsRef.current.showMinimap,
        showGrid: settingsRef.current.showGrid,
      });
      ctx.restore();

      animId = requestAnimationFrame(frame);
    };

    animId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      soundEngine.stopMusic();
    };
  }, [syncProgressionState]);

  const handleSignInGoogle = useCallback(async () => {
    soundEngine.playUiClick();
    setGlobalError(null);
    setRankError(null);
    setMarketError(null);
    try {
      const user = await signInWithGoogle();
      if (user.displayName && settingsRef.current.playerName === 'Pemain') {
        const cleanName = user.displayName.trim().slice(0, 16);
        if (cleanName) {
          setSettings((prev) => ({ ...prev, playerName: cleanName }));
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.includes('popup-closed-by-user')) {
        setGlobalError('Login Google gagal atau dibatalkan.');
      }
    }
  }, []);

  const handleSignOutGoogle = useCallback(async () => {
    soundEngine.playUiClick();
    await signOutPlayer();
  }, []);

  const handleManualSyncGlobal = useCallback(async () => {
    const user = currentUserRef.current;
    if (!user) return;
    soundEngine.playUiClick();
    setIsSyncingGlobal(true);
    setGlobalError(null);
    try {
      const res = await syncAllLocalScoresToGlobal(
        user,
        settingsRef.current.playerName,
        settingsRef.current.skinId
      );
      setGlobalSyncMessage(
        res.syncedCount > 0
          ? `${res.syncedCount} skor lokal berhasil disinkronkan`
          : 'Semua rekor global sudah paling baru'
      );
    } catch {
      setGlobalError('Gagal menyinkronkan skor.');
    } finally {
      setIsSyncingGlobal(false);
    }
  }, []);

  const handleManualSyncRank = useCallback(async () => {
    const user = currentUserRef.current;
    if (!user) return;
    soundEngine.playUiClick();
    setIsSyncingRank(true);
    setRankError(null);
    try {
      await syncPlayerRankToGlobal(
        user,
        loadPlayerRankStats(),
        settingsRef.current.playerName,
        settingsRef.current.skinId
      );
    } catch {
      setRankError('Gagal menyinkronkan data pangkat.');
    } finally {
      setIsSyncingRank(false);
    }
  }, []);

  const handleSyncAllProfile = useCallback(async () => {
    await Promise.all([handleManualSyncGlobal(), handleManualSyncRank()]);
  }, [handleManualSyncGlobal, handleManualSyncRank]);

  const handleCloseSettings = useCallback(() => {
    soundEngine.playUiClick();
    setSettingsOpen(false);
    const user = currentUserRef.current;
    if (user) {
      void syncPlayerRankToGlobal(
        user,
        loadPlayerRankStats(),
        settingsRef.current.playerName,
        settingsRef.current.skinId
      );
    }
  }, []);

  const handleResetLocalScores = useCallback(() => {
    soundEngine.playUiClick();
    const reset = resetLocalScores();
    setHighScores(reset.highScores);
    setLocalLeaderboard(reset.leaderboard);
  }, []);

  const handleBuyStock = useCallback(async (stock: WormMarketStock, shares = 1) => {
    if (!loadAdminConfig().features.marketEnabled) {
      throw new Error('Bursa Saham Cacing sedang ditutup sementara oleh Admin.');
    }
    const user = currentUserRef.current;
    if (!user) {
      throw new Error('Masuk dengan Google terlebih dahulu.');
    }
    const qty = Math.max(1, Math.min(1000, Math.floor(shares)));
    const availableCoins = loadWalletCoins();
    if (availableCoins < stock.currentPrice * qty) {
      throw new Error('Koin tidak mencukupi untuk jumlah lot ini.');
    }
    soundEngine.unlock();
    setMarketError(null);

    const exec = await executeGlobalMarketTrade(user, {
      ticker: stock.ticker,
      action: 'buy',
      shares: qty,
      playerName: settingsRef.current.playerName,
      expectedMaxCost: availableCoins,
    });

    const updated = applyPortfolioBuy(stock.ticker, exec.shares, exec.executedUnitPrice);
    soundEngine.playMissionComplete();
    setPortfolio(updated.portfolio);
    setWalletCoins(updated.walletCoins);
    setSettings((prev) => ({ ...prev, skinId: stock.skinId }));
  }, []);

  const handleSellStock = useCallback(async (stock: WormMarketStock, shares = 1) => {
    if (!loadAdminConfig().features.marketEnabled) {
      throw new Error('Bursa Saham Cacing sedang ditutup sementara oleh Admin.');
    }
    const user = currentUserRef.current;
    if (!user) {
      throw new Error('Masuk dengan Google terlebih dahulu.');
    }
    const currentPortfolio = loadWormPortfolio();
    const owned = currentPortfolio[stock.ticker]?.shares ?? 0;
    if (owned <= 0) {
      throw new Error('Kamu belum memiliki saham cacing ini.');
    }
    const qty = Math.max(1, Math.min(owned, Math.floor(shares)));
    soundEngine.unlock();
    setMarketError(null);

    const exec = await executeGlobalMarketTrade(user, {
      ticker: stock.ticker,
      action: 'sell',
      shares: qty,
      playerName: settingsRef.current.playerName,
    });

    const updated = applyPortfolioSell(stock.ticker, exec.shares, exec.executedUnitPrice);
    soundEngine.playUiClick();
    setPortfolio(updated.portfolio);
    setWalletCoins(updated.walletCoins);

    const latestUnlocked = loadUnlockedSkins();
    setSettings((prev) => {
      if (!isSkinUnlocked(prev.skinId, latestUnlocked, updated.portfolio)) {
        return { ...prev, skinId: 'cyber-viper' };
      }
      return prev;
    });

    return {
      coinsReceived: updated.coinsReceived,
      feeCoins: updated.feeCoins,
      sharesSold: exec.shares,
    };
  }, []);

  const handleSendChatMessage = useCallback(
    async (text: string) => {
      const user = currentUserRef.current;
      if (!user) {
        throw new Error('Masuk dengan Google terlebih dahulu.');
      }
      const currentStats = loadPlayerRankStats();
      const rankInfo = getRankForRp(currentStats.rp);
      const levelInfo = getPlayerLevelInfo(currentStats.playerExp);
      setChatError(null);
      await sendLobbyChatMessage(user, {
        playerName: settingsRef.current.playerName,
        avatarId: settingsRef.current.avatarId,
        skinId: settingsRef.current.skinId,
        rankTitle: rankInfo.fullTitle,
        playerLevel: levelInfo.level,
        text,
      });
    },
    []
  );

  const handleDeleteChatMessage = useCallback(async (messageId: string) => {
    setChatError(null);
    await deleteLobbyChatMessage(messageId);
  }, []);

  const handleLuckySpinSettled = useCallback(
    (spinRes?: LuckySpinResult) => {
      syncProgressionState();
      const user = currentUserRef.current;
      if (spinRes && spinRes.isGoodPrize && user && user.emailVerified) {
        const rewardType = spinRes.isWeeklyGrand
          ? spinRes.unlockedSkinId
            ? 'grand_skin'
            : 'grand_coins'
          : spinRes.unlockedSkinId
            ? 'exclusive_skin'
            : 'jackpot_coins';
        const wonSkinName = spinRes.unlockedSkinId
          ? getSkinById(spinRes.unlockedSkinId).name
          : '';
        const rewardTitle = wonSkinName
          ? `${wonSkinName}${spinRes.coinsWon > 0 ? ` + ${spinRes.coinsWon.toLocaleString('id-ID')} Koin` : ''}`
          : `${spinRes.isWeeklyGrand ? 'Grand Jackpot' : 'Jackpot'} +${spinRes.coinsWon.toLocaleString('id-ID')} Koin`;

        void publishLuckySpinWinner(user, {
          playerName: settingsRef.current.playerName,
          avatarId: settingsRef.current.avatarId,
          skinId: settingsRef.current.skinId,
          rewardType,
          rewardTitle,
          rewardCoins: spinRes.coinsWon,
          wonSkinId: spinRes.unlockedSkinId ?? '',
          isWeeklyGrand: spinRes.isWeeklyGrand,
        }).catch(() => {
          // Ignore background broadcast error
        });
      }
    },
    [syncProgressionState]
  );

  const handleBetSpinSettled = useCallback(
    (betRes: BetSpinResult) => {
      syncProgressionState();
      const user = currentUserRef.current;
      if (betRes.isGoodPrize && user && user.emailVerified) {
        const rewardTitle = `${betRes.isJackpot ? 'Jackpot Spin 2' : 'Spin 2'} +${betRes.coinsWon.toLocaleString('id-ID')} Koin`;
        void publishLuckySpinWinner(user, {
          playerName: settingsRef.current.playerName,
          avatarId: settingsRef.current.avatarId,
          skinId: settingsRef.current.skinId,
          rewardType: 'jackpot_coins',
          rewardTitle,
          rewardCoins: betRes.coinsWon,
          wonSkinId: '',
          isWeeklyGrand: false,
        }).catch(() => {
          // Ignore background broadcast error
        });
      }
    },
    [syncProgressionState]
  );

  const syncKeyVector = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const keys = heldKeysRef.current;
    let x = 0;
    let y = 0;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) x += 1;
    if (keys.has('KeyW') || keys.has('ArrowUp')) y -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) y += 1;
    engine.input.keyVector = { x, y };

    const boostFromKey =
      keys.has('Space') || keys.has('ShiftLeft') || keys.has('ShiftRight');
    engine.input.boostHeld = boostFromKey;
  }, []);

  const handleStartGame = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    soundEngine.playUiClick();
    setLuckySpinOpen(false);
    setTopUpOpen(false);
    setSettingsOpen(false);
    setAdminOpen(false);
    setMatchSummary(null);
    heldKeysRef.current.clear();
    engine.input.keyVector = { x: 0, y: 0 };
    engine.input.boostHeld = false;
    setGlobalSyncMessage(null);
    const activeCfg = loadAdminConfig();
    const startMode: GameMode =
      !activeCfg.features.rankedModesEnabled && isRankedMode(mode) ? 'battle' : mode;
    if (startMode !== mode) {
      setMode(startMode);
    }
    const activeSkinId = isSkinUnlocked(settings.skinId, loadUnlockedSkins(), loadWormPortfolio())
      ? settings.skinId
      : 'cyber-viper';
    engine.startGame(startMode, settings.playerName, activeSkinId);
    syncProgressionState();
  }, [mode, settings.playerName, settings.skinId, syncProgressionState]);

  const handleBuySkin = useCallback((skin: WormSkin) => {
    if (typeof skin.price !== 'number' || skin.price <= 0) return;
    soundEngine.unlock();
    const res = purchaseSkin(skin.id, skin.price);
    if (res.success) {
      soundEngine.playMissionComplete();
      setWalletCoins(res.walletCoins);
      setUnlockedSkins(res.unlockedSkins);
      setSettings((prev) => ({ ...prev, skinId: skin.id }));
    }
  }, []);

  const handlePauseToggle = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    soundEngine.playUiClick();
    if (engine.status === 'PLAYING') {
      heldKeysRef.current.clear();
      engine.pause();
    } else if (engine.status === 'PAUSED') {
      engine.resume();
    }
  }, []);

  const handleBackToMenu = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    soundEngine.playUiClick();
    heldKeysRef.current.clear();
    const loginResult = claimDailyLoginReward();
    setDailyLogin(loginResult);
    if (loginResult.claimedNow) {
      showDailyLoginToast(loginResult);
    }
    engine.returnToTitle();
    setHighScores(loadHighScores());
    setLocalLeaderboard(loadLocalLeaderboard());
    syncProgressionState();
  }, [showDailyLoginToast, syncProgressionState]);

  // Keyboard & Blur Listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' || target?.tagName === 'TEXTAREA';

      if (e.code === 'Escape') {
        if (adminOpen) {
          e.preventDefault();
          soundEngine.playUiClick();
          setAdminOpen(false);
          return;
        }
        if (settingsOpen) {
          e.preventDefault();
          handleCloseSettings();
          return;
        }
        if (topUpOpen) {
          e.preventDefault();
          soundEngine.playUiClick();
          setTopUpOpen(false);
          return;
        }
        if (luckySpinOpen) {
          e.preventDefault();
          setLuckySpinOpen(false);
          return;
        }
        const status = engineRef.current?.status;
        if (status === 'PLAYING' || status === 'PAUSED') {
          e.preventDefault();
          handlePauseToggle();
          return;
        }
      }

      if (e.code === 'KeyP' && !isTyping && !settingsOpen && !topUpOpen && !adminOpen) {
        const status = engineRef.current?.status;
        if (status === 'PLAYING' || status === 'PAUSED') {
          e.preventDefault();
          handlePauseToggle();
          return;
        }
      }

      if (e.code === 'Enter' && !isTyping) {
        if (luckySpinOpen || settingsOpen || topUpOpen || adminOpen) return;
        const status = engineRef.current?.status;
        if (status === 'TITLE' || status === 'GAME_OVER') {
          e.preventDefault();
          handleStartGame();
          return;
        }
      }

      if (engineRef.current?.status !== 'PLAYING') return;

      if (
        e.code === 'Space' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight'
      ) {
        e.preventDefault();
      }

      heldKeysRef.current.add(e.code);
      syncKeyVector();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      heldKeysRef.current.delete(e.code);
      syncKeyVector();
    };

    const onWindowBlur = () => {
      heldKeysRef.current.clear();
      if (engineRef.current) {
        engineRef.current.input.keyVector = { x: 0, y: 0 };
        engineRef.current.input.boostHeld = false;
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
    };
  }, [adminOpen, handleCloseSettings, handlePauseToggle, handleStartGame, luckySpinOpen, settingsOpen, syncKeyVector, topUpOpen]);

  // Mouse Steering & Click-Boost on Canvas
  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch') {
      if (!hasTouchDevice) setHasTouchDevice(true);
      return;
    }
    const engine = engineRef.current;
    if (!engine || engine.status !== 'PLAYING') return;
    if (isTouchLayout) return;

    const cx = window.innerWidth / 2;
    const cy = window.innerHeight / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    if (dx * dx + dy * dy > 16) {
      engine.input.targetAngle = Math.atan2(dy, dx);
      engine.input.hasPointerDirection = true;
    }
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    soundEngine.unlock();
    if (e.pointerType === 'touch') {
      if (!hasTouchDevice) setHasTouchDevice(true);
      return;
    }
    const engine = engineRef.current;
    if (!engine || engine.status !== 'PLAYING' || isTouchLayout) return;
    if (e.button === 0) {
      engine.input.boostHeld = true;
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'touch') return;
    const engine = engineRef.current;
    if (!engine || isTouchLayout) return;
    const keyBoost =
      heldKeysRef.current.has('Space') ||
      heldKeysRef.current.has('ShiftLeft') ||
      heldKeysRef.current.has('ShiftRight');
    engine.input.boostHeld = keyBoost;
  };

  const handleToggleSound = () => {
    setSettings((prev) => {
      const next = !prev.soundEnabled;
      soundEngine.setSfxEnabled(next);
      if (next) soundEngine.playUiClick();
      return { ...prev, soundEnabled: next };
    });
  };

  const handleToggleMusic = () => {
    soundEngine.playUiClick();
    setSettings((prev) => ({ ...prev, musicEnabled: !prev.musicEnabled }));
  };

  const handleJoystickDirection = (angle: number | null) => {
    const engine = engineRef.current;
    if (!engine) return;
    if (angle !== null) {
      engine.input.targetAngle = angle;
      engine.input.hasPointerDirection = true;
    }
  };

  const handleTouchBoost = (active: boolean) => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.input.boostHeld = active;
  };

  const unlockedSkinsCount = WORM_SKINS.filter((s) =>
    isSkinUnlocked(s.id, unlockedSkins, portfolio)
  ).length;

  return (
    <main className="relative w-screen h-[100dvh] overflow-hidden bg-[#050811] touch-none-game">
      {/* Isolated Full-Viewport Game Canvas */}
      <canvas
        ref={canvasRef}
        onPointerMove={handleCanvasPointerMove}
        onPointerDown={handleCanvasPointerDown}
        onPointerUp={handleCanvasPointerUp}
        onContextMenu={(e) => e.preventDefault()}
        className="fixed inset-0 block w-full h-full touch-none-game cursor-crosshair"
      />

      {/* Daily Login Reward Toast */}
      {dailyLoginToast && (
        <DailyLoginToast claim={dailyLoginToast} onDismiss={dismissDailyLoginToast} />
      )}

      {/* Title Screen */}
      {hud.status === 'TITLE' && (
        <TitleOverlay
          playerName={settings.playerName}
          profileTitle={settings.profileTitle}
          avatarId={settings.avatarId}
          skinId={settings.skinId}
          unlockedSkins={unlockedSkins}
          portfolio={portfolio}
          walletCoins={walletCoins}
          dailyLogin={dailyLogin}
          luckySpinState={luckySpinState}
          dailyMissions={dailyMissions}
          rankStats={rankStats}
          mode={mode}
          controlMode={settings.controlMode}
          highScores={highScores}
          localLeaderboard={localLeaderboard}
          authReady={authReady}
          currentUser={currentUser}
          globalLeaderboard={globalLeaderboard}
          globalRanks={globalRanks}
          marketStocks={marketStocks}
          marketTrades={marketTrades}
          lobbyMessages={lobbyMessages}
          luckySpinWinners={luckySpinWinners}
          isSyncingGlobal={isSyncingGlobal}
          isSyncingRank={isSyncingRank}
          globalSyncMessage={globalSyncMessage}
          globalError={globalError}
          rankError={rankError}
          marketError={marketError}
          chatError={chatError}
          adminConfig={adminConfig}
          isAdminLoggedIn={isAdminLoggedIn}
          pendingAdminCount={pendingAdminCount}
          onSignInGoogle={handleSignInGoogle}
          onSignOutGoogle={handleSignOutGoogle}
          onSyncGlobal={handleManualSyncGlobal}
          onSyncRank={handleManualSyncRank}
          onSendChatMessage={handleSendChatMessage}
          onDeleteChatMessage={handleDeleteChatMessage}
          onSkinChange={(skinId) => {
            if (!isSkinUnlocked(skinId, unlockedSkins, portfolio)) return;
            soundEngine.playUiClick();
            setSettings((prev) => ({ ...prev, skinId }));
          }}
          onBuySkin={handleBuySkin}
          onBuyStock={handleBuyStock}
          onSellStock={handleSellStock}
          onOpenLuckySpin={(tab = 'daily') => {
            if (!adminConfig.features.luckySpinEnabled) return;
            soundEngine.playUiClick();
            setLuckySpinTab(tab);
            setLuckySpinOpen(true);
          }}
          onOpenTopUp={() => {
            soundEngine.playUiClick();
            setWalletModalTab('topup');
            setTopUpOpen(true);
          }}
          onOpenWithdraw={() => {
            soundEngine.playUiClick();
            setWalletModalTab('withdraw');
            setTopUpOpen(true);
          }}
          onOpenSettings={(section = 'profile') => {
            soundEngine.playUiClick();
            setSettingsSection(section);
            setSettingsOpen(true);
          }}
          onOpenAdmin={() => {
            soundEngine.playUiClick();
            setAdminOpen(true);
          }}
          onModeChange={(nextMode) => {
            if (!adminConfig.features.rankedModesEnabled && isRankedMode(nextMode)) return;
            soundEngine.playUiClick();
            setMode(nextMode);
          }}
          onStartGame={handleStartGame}
        />
      )}

      {/* Profile & Settings Modal */}
      {hud.status === 'TITLE' && settingsOpen && (
        <SettingsModal
          initialSection={settingsSection}
          settings={settings}
          rankStats={rankStats}
          unlockedSkinsCount={unlockedSkinsCount}
          totalSkinsCount={WORM_SKINS.length}
          currentUser={currentUser}
          isSyncingGlobal={isSyncingGlobal || isSyncingRank}
          isAdminLoggedIn={isAdminLoggedIn}
          onUpdateSettings={(updater) => {
            setSettings(updater);
          }}
          onSignInGoogle={handleSignInGoogle}
          onSignOutGoogle={handleSignOutGoogle}
          onSyncAll={handleSyncAllProfile}
          onResetLocalScores={handleResetLocalScores}
          onOpenAdmin={() => {
            soundEngine.playUiClick();
            setSettingsOpen(false);
            setAdminOpen(true);
          }}
          onClose={handleCloseSettings}
        />
      )}

      {/* Daily Lucky Spin & Bet Spin 2 Modal */}
      {hud.status === 'TITLE' && luckySpinOpen && (
        <LuckySpinModal
          initialTab={luckySpinTab}
          walletCoins={walletCoins}
          luckySpinState={luckySpinState}
          spinCostCoins={adminConfig.luckySpinCostCoins}
          betSpinOdds={adminConfig.betSpinOdds}
          currentUser={currentUser}
          luckySpinWinners={luckySpinWinners}
          onSignInGoogle={handleSignInGoogle}
          onSpinStarted={(coinsAfterSpend) => {
            setWalletCoins(coinsAfterSpend);
          }}
          onSpinSettled={handleLuckySpinSettled}
          onBetSpinSettled={handleBetSpinSettled}
          onEquipSkin={(newSkinId) => {
            const latestUnlocked = loadUnlockedSkins();
            setUnlockedSkins(latestUnlocked);
            if (isSkinUnlocked(newSkinId, latestUnlocked, portfolio)) {
              setSettings((prev) => ({ ...prev, skinId: newSkinId }));
            }
          }}
          onClose={() => setLuckySpinOpen(false)}
        />
      )}

      {/* Coin Top-Up & Withdraw Modal */}
      {hud.status === 'TITLE' && topUpOpen && (
        <TopUpModal
          initialTab={walletModalTab}
          walletCoins={walletCoins}
          defaultAccountName={settings.playerName}
          playerName={settings.playerName}
          adminConfig={adminConfig}
          onCoinsUpdated={(coins) => {
            setWalletCoins(coins);
            setHud((prev) => ({ ...prev, walletCoins: coins }));
          }}
          onTransactionsChanged={() => setPendingAdminCount(getPendingWalletRequestsCount())}
          onClose={() => {
            soundEngine.playUiClick();
            setTopUpOpen(false);
          }}
        />
      )}

      {/* Admin Login & Company Management Panel */}
      {hud.status === 'TITLE' && adminOpen && (
        <AdminModal
          isAdminLoggedIn={isAdminLoggedIn}
          adminConfig={adminConfig}
          walletCoins={walletCoins}
          currentUser={currentUser}
          marketStocks={marketStocks}
          marketTrades={marketTrades}
          globalLeaderboard={globalLeaderboard}
          globalRanks={globalRanks}
          onAdminLoginChange={(loggedIn) => setIsAdminLoggedIn(loggedIn)}
          onUpdateAdminConfig={(nextCfg) => {
            saveAdminConfig(nextCfg);
            setAdminConfig(nextCfg);
          }}
          onWalletCoinsChanged={(coins) => {
            setWalletCoins(coins);
            setHud((prev) => ({ ...prev, walletCoins: coins }));
          }}
          onTransactionsChanged={() => setPendingAdminCount(getPendingWalletRequestsCount())}
          onProgressionRefresh={syncProgressionState}
          onResetLocalScores={handleResetLocalScores}
          onClose={() => {
            soundEngine.playUiClick();
            setAdminOpen(false);
          }}
        />
      )}

      {/* Active Play HUD */}
      {(hud.status === 'PLAYING' || hud.status === 'PAUSED') && (
        <GameHud
          hud={hud}
          soundEnabled={settings.soundEnabled}
          musicEnabled={settings.musicEnabled}
          adminConfig={adminConfig}
          onToggleSound={handleToggleSound}
          onToggleMusic={handleToggleMusic}
          onPause={handlePauseToggle}
        />
      )}

      {/* Mobile / Touch Virtual Joystick & Boost Button */}
      {hud.status === 'PLAYING' && isTouchLayout && (
        <TouchControls
          boostEnergy={hud.boostEnergy}
          isBoosting={hud.isBoosting}
          onDirectionChange={handleJoystickDirection}
          onBoostChange={handleTouchBoost}
        />
      )}

      {/* Pause Modal */}
      {hud.status === 'PAUSED' && (
        <PauseModal
          missions={hud.missions}
          soundEnabled={settings.soundEnabled}
          musicEnabled={settings.musicEnabled}
          onToggleSound={handleToggleSound}
          onToggleMusic={handleToggleMusic}
          onResume={handlePauseToggle}
          onRestart={handleStartGame}
          onBackToMenu={handleBackToMenu}
        />
      )}

      {/* Game Over Modal */}
      {hud.status === 'GAME_OVER' && (
        <GameOverModal
          hud={hud}
          matchSummary={matchSummary}
          currentUser={currentUser}
          isSyncingGlobal={isSyncingGlobal}
          globalSyncMessage={globalSyncMessage}
          globalError={globalError}
          adminConfig={adminConfig}
          onSignInAndSync={handleSignInGoogle}
          onPlayAgain={handleStartGame}
          onBackToMenu={handleBackToMenu}
        />
      )}
    </main>
  );
}
