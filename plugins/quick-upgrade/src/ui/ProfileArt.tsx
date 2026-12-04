import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import AutoFixHighRounded from '@mui/icons-material/AutoFixHighRounded';
import BalanceRounded from '@mui/icons-material/BalanceRounded';
import BoltRounded from '@mui/icons-material/BoltRounded';
import CalculateRounded from '@mui/icons-material/CalculateRounded';
import DiamondRounded from '@mui/icons-material/DiamondRounded';
import HardwareRounded from '@mui/icons-material/HardwareRounded';
import LocalFireDepartmentRounded from '@mui/icons-material/LocalFireDepartmentRounded';
import PetsRounded from '@mui/icons-material/PetsRounded';
import ShieldRounded from '@mui/icons-material/ShieldRounded';
import SpeedRounded from '@mui/icons-material/SpeedRounded';
import { Box } from '@mui/material';
import type { ElementType } from 'react';
import type { ProfileIcon } from '../shared/types';

const ICONS: Record<Exclude<ProfileIcon, 'custom'>, ElementType> = {
  auto: AutoAwesomeRounded,
  balanced: BalanceRounded,
  caster: AutoFixHighRounded,
  defence_tank: ShieldRounded,
  dot_ailment: LocalFireDepartmentRounded,
  elemental_attack: BoltRounded,
  minion_spirit: PetsRounded,
  physical_attack: HardwareRounded,
  pob: CalculateRounded,
  rarity: DiamondRounded,
  speed_crit: SpeedRounded,
};

/** A profile's icon at a fixed size; the user's own profiles show their first letter. */
export function ProfileArt({ icon, name, width = 52 }: { icon: ProfileIcon; name: string; width?: number }) {
  const height = Math.round((width * 170) / 210);
  const Icon = icon === 'custom' ? null : ICONS[icon];
  return (
    <Box
      sx={{
        width,
        height,
        flexShrink: 0,
        borderRadius: '8px',
        overflow: 'hidden',
        bgcolor: 'var(--ek-well)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'text.secondary',
        fontWeight: 800,
        fontSize: Math.round(height / 2),
      }}
    >
      {Icon ? <Icon sx={{ fontSize: Math.round(height * 0.6) }} /> : (name.trim()[0] ?? '?').toUpperCase()}
    </Box>
  );
}
