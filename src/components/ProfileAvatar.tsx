import { Crown, Diamond, Flame, Rocket, Swords, Zap } from 'lucide-react';
import { ProfileAvatarId } from '../game/types';

export const PROFILE_AVATAR_OPTIONS: { id: ProfileAvatarId; label: string }[] = [
  { id: 'worm', label: 'Naga' },
  { id: 'crown', label: 'Mahkota' },
  { id: 'bolt', label: 'Petir' },
  { id: 'sword', label: 'Pedang' },
  { id: 'diamond', label: 'Berlian' },
  { id: 'rocket', label: 'Roket' },
];

export const PROFILE_TITLE_PRESETS = [
  'Pemburu Arena',
  'Trader Saham Cacing',
  'Kolektor Skin',
  'Penakluk AI',
  'Sultan Koin',
  'Legenda Neon',
] as const;

interface ProfileAvatarProps {
  avatarId: ProfileAvatarId;
  primaryColor: string;
  secondaryColor: string;
  size?: 'sm' | 'md' | 'lg';
}

export function ProfileAvatar({
  avatarId,
  primaryColor,
  secondaryColor,
  size = 'md',
}: ProfileAvatarProps) {
  const dims =
    size === 'lg'
      ? 'w-12 h-12 rounded-2xl'
      : size === 'sm'
        ? 'w-9 h-9 rounded-xl'
        : 'w-11 h-11 rounded-xl';
  const iconClass = size === 'lg' ? 'w-6 h-6' : size === 'sm' ? 'w-4 h-4' : 'w-5 h-5';

  return (
    <div
      className={`${dims} shrink-0 border border-white/25 flex items-center justify-center text-white shadow-sm`}
      style={{
        background: `linear-gradient(135deg, ${primaryColor} 0%, ${secondaryColor} 100%)`,
      }}
      aria-hidden="true"
    >
      {avatarId === 'worm' && <Flame className={iconClass} />}
      {avatarId === 'crown' && <Crown className={iconClass} />}
      {avatarId === 'bolt' && <Zap className={iconClass} />}
      {avatarId === 'sword' && <Swords className={iconClass} />}
      {avatarId === 'diamond' && <Diamond className={iconClass} />}
      {avatarId === 'rocket' && <Rocket className={iconClass} />}
    </div>
  );
}
