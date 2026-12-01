import { PowerUpType } from './types';

export interface PowerUpConfig {
  type: PowerUpType;
  label: string;
  shortTag: string;
  color: string;
  duration: number; // 0 = instant effect
  weight: number; // spawn probability weight
}

export const POWER_UP_CONFIGS: Record<PowerUpType, PowerUpConfig> = {
  magnet: {
    type: 'magnet',
    label: 'Magnet',
    shortTag: 'MAG',
    color: '#EC4899',
    duration: 8.5,
    weight: 1.1,
  },
  speed_boost: {
    type: 'speed_boost',
    label: 'Speed Boost',
    shortTag: 'SPD',
    color: '#38BDF8',
    duration: 7.5,
    weight: 1.2,
  },
  super_speed: {
    type: 'super_speed',
    label: 'Super Speed',
    shortTag: 'HYP',
    color: '#FACC15',
    duration: 5.5,
    weight: 0.75,
  },
  shield: {
    type: 'shield',
    label: 'Shield',
    shortTag: 'SHD',
    color: '#22D3EE',
    duration: 7.0,
    weight: 0.9,
  },
  double_coin: {
    type: 'double_coin',
    label: 'Double Coin',
    shortTag: '2X',
    color: '#F59E0B',
    duration: 10.0,
    weight: 1.0,
  },
  rainbow_food: {
    type: 'rainbow_food',
    label: 'Rainbow Food',
    shortTag: 'RNB',
    color: '#E879F9',
    duration: 0,
    weight: 1.0,
  },
  mega_growth: {
    type: 'mega_growth',
    label: 'Mega Growth',
    shortTag: '+LEN',
    color: '#10B981',
    duration: 0,
    weight: 0.95,
  },
  invisibility: {
    type: 'invisibility',
    label: 'Invisibility',
    shortTag: 'INV',
    color: '#CBD5E1',
    duration: 6.5,
    weight: 0.85,
  },
  recovery: {
    type: 'recovery',
    label: 'Recovery',
    shortTag: 'REC',
    color: '#4ADE80',
    duration: 3.0,
    weight: 1.0,
  },
  fire_trail: {
    type: 'fire_trail',
    label: 'Fire Trail',
    shortTag: 'FIRE',
    color: '#F97316',
    duration: 7.5,
    weight: 0.9,
  },
  freeze: {
    type: 'freeze',
    label: 'Freeze',
    shortTag: 'ICE',
    color: '#60A5FA',
    duration: 7.0,
    weight: 0.85,
  },
};

const ALL_TYPES = Object.keys(POWER_UP_CONFIGS) as PowerUpType[];
const TOTAL_WEIGHT = ALL_TYPES.reduce((sum, t) => sum + POWER_UP_CONFIGS[t].weight, 0);

export function pickRandomPowerUpType(): PowerUpType {
  let roll = Math.random() * TOTAL_WEIGHT;
  for (const type of ALL_TYPES) {
    roll -= POWER_UP_CONFIGS[type].weight;
    if (roll <= 0) return type;
  }
  return 'magnet';
}
