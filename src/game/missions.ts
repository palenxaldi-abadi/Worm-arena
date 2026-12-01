import { getExclusiveSkins, getSkinById } from './skins';
import { DailyMission, MissionMetric } from './types';

interface MissionTemplate {
  id: string;
  title: string;
  description: string;
  metric: MissionMetric;
  target: number;
  modeHint: 'battle' | 'any';
  baseCoins: number;
}

const SLOT_1_POOL: MissionTemplate[] = [
  {
    id: 'kill-3',
    title: 'Pemburu Arena',
    description: 'Eliminasi 3 cacing lawan dalam 1 sesi',
    metric: 'kills',
    target: 3,
    modeHint: 'battle',
    baseCoins: 220,
  },
  {
    id: 'kill-5',
    title: 'Dominasi Total',
    description: 'Eliminasi 5 cacing lawan dalam 1 sesi',
    metric: 'kills',
    target: 5,
    modeHint: 'battle',
    baseCoins: 300,
  },
  {
    id: 'score-1500',
    title: 'Skor Elite',
    description: 'Raih skor 1.500 poin dalam 1 sesi',
    metric: 'score',
    target: 1500,
    modeHint: 'any',
    baseCoins: 240,
  },
];

const SLOT_2_POOL: MissionTemplate[] = [
  {
    id: 'level-5',
    title: 'Penguasa Level',
    description: 'Capai Level 5 dalam 1 sesi',
    metric: 'level',
    target: 5,
    modeHint: 'any',
    baseCoins: 180,
  },
  {
    id: 'length-55',
    title: 'Ular Raksasa',
    description: 'Capai panjang tubuh 55 dalam 1 sesi',
    metric: 'length',
    target: 55,
    modeHint: 'any',
    baseCoins: 170,
  },
];

const SLOT_3_POOL: MissionTemplate[] = [
  {
    id: 'powerup-4',
    title: 'Kolektor Energi',
    description: 'Ambil 4 Power-Up dalam 1 sesi',
    metric: 'powerups',
    target: 4,
    modeHint: 'any',
    baseCoins: 140,
  },
  {
    id: 'coins-60',
    title: 'Pemburu Koin',
    description: 'Kumpulkan 60 koin dalam 1 sesi',
    metric: 'coins',
    target: 60,
    modeHint: 'any',
    baseCoins: 150,
  },
  {
    id: 'survive-90',
    title: 'Penyintas Tangguh',
    description: 'Bertahan 90 detik dalam 1 sesi',
    metric: 'survival',
    target: 90,
    modeHint: 'any',
    baseCoins: 160,
  },
];

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function hashDateKey(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

export function generateDailyMissions(
  dateKey: string,
  unlockedSkins: string[]
): DailyMission[] {
  const seed = hashDateKey(dateKey);
  const exclusiveSkins = getExclusiveSkins();
  const lockedSkins = exclusiveSkins.filter((s) => !unlockedSkins.includes(s.id));

  // Pick one mission from each slot deterministically per day
  // Prioritizing iconic objectives ('kill-3' & 'level-5') when exclusive skins are still locked
  const t1 =
    lockedSkins.length >= 3
      ? SLOT_1_POOL[0]
      : (SLOT_1_POOL[seed % SLOT_1_POOL.length] ?? SLOT_1_POOL[0]);
  const t2 =
    lockedSkins.length >= 3
      ? SLOT_2_POOL[0]
      : (SLOT_2_POOL[(seed >>> 3) % SLOT_2_POOL.length] ?? SLOT_2_POOL[0]);
  const t3 = SLOT_3_POOL[(seed >>> 6) % SLOT_3_POOL.length] ?? SLOT_3_POOL[0];

  const templates = [t1, t2, t3];
  const firstLockedSkin = lockedSkins[0];

  return templates.map((tpl, idx) => {
    const grantsSkin = idx === 0 && firstLockedSkin !== undefined;
    return {
      id: `${dateKey}-${tpl.id}`,
      title: tpl.title,
      description: tpl.description,
      metric: tpl.metric,
      target: tpl.target,
      progress: 0,
      bestSessionProgress: 0,
      modeHint: tpl.modeHint,
      reward: grantsSkin
        ? {
            bonusCoins: 100,
            skinId: firstLockedSkin.id,
          }
        : {
            bonusCoins: tpl.baseCoins,
          },
      completed: false,
      completedThisRun: false,
    };
  });
}

export function formatMissionRewardText(mission: DailyMission): string {
  const parts: string[] = [];
  if (mission.reward.skinId) {
    const skin = getSkinById(mission.reward.skinId);
    parts.push(`Skin ${skin.name}`);
  }
  if (mission.reward.bonusCoins > 0) {
    parts.push(`+${mission.reward.bonusCoins} Koin`);
  }
  return parts.join(' + ');
}

export function formatMissionProgressValue(metric: MissionMetric, value: number): string {
  if (metric === 'survival') {
    return `${Math.floor(value)}d`;
  }
  if (metric === 'score') {
    return Math.floor(value).toLocaleString('id-ID');
  }
  return `${Math.floor(value)}`;
}
