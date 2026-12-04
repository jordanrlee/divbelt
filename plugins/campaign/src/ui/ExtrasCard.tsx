import AccountTreeRounded from '@mui/icons-material/AccountTreeRounded';
import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import DiamondRounded from '@mui/icons-material/DiamondRounded';
import FavoriteRounded from '@mui/icons-material/FavoriteRounded';
import Inventory2Rounded from '@mui/icons-material/Inventory2Rounded';
import LockOpenRounded from '@mui/icons-material/LockOpenRounded';
import MilitaryTechRounded from '@mui/icons-material/MilitaryTechRounded';
import PlaceRounded from '@mui/icons-material/PlaceRounded';
import RadioButtonUncheckedRounded from '@mui/icons-material/RadioButtonUncheckedRounded';
import ShieldRounded from '@mui/icons-material/ShieldRounded';
import TravelExploreRounded from '@mui/icons-material/TravelExploreRounded';
import TrendingUpRounded from '@mui/icons-material/TrendingUpRounded';
import { Box, Tooltip } from '@mui/material';
import { Card, Chip, Empty, IconAction, Select, Trunc } from '@divbelt/ui';
import { useEffect, useRef, useState, type ReactElement } from 'react';
import { EXTRA_KIND_LABELS } from '../shared/extras';
import { EXTRA_KINDS, type ExtraKind, type RouteAct, type ZoneExtra } from '../shared/types';

const LIST_HEIGHT = 384;
const ROW = 56;
const ALL = 'all';

const ICONS: Record<ExtraKind, ReactElement> = {
  spirit: <AutoAwesomeRounded fontSize="small" />,
  points: <AccountTreeRounded fontSize="small" />,
  resistance: <ShieldRounded fontSize="small" />,
  life: <FavoriteRounded fontSize="small" />,
  buff: <TrendingUpRounded fontSize="small" />,
  gem: <DiamondRounded fontSize="small" />,
  ascendancy: <MilitaryTechRounded fontSize="small" />,
  secret: <TravelExploreRounded fontSize="small" />,
  loot: <Inventory2Rounded fontSize="small" />,
  unlock: <LockOpenRounded fontSize="small" />,
};

/** The extras of one act: where each is, what it gives, and a done toggle per extra. */
export function ExtrasCard({
  act,
  done,
  here,
  onToggle,
}: {
  act: RouteAct | null;
  done: ReadonlySet<string>;
  here: string | null;
  onToggle: (extraId: string, done: boolean) => void;
}) {
  const [kind, setKind] = useState<string>(ALL);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // brings the extras of the zone you stand in into the list box without scrolling the page
    const box = list.current;
    const row = box?.querySelector<HTMLElement>('[data-here="true"]');
    if (box && row) box.scrollTop = row.offsetTop;
  }, [here, kind]);
  const rows = (act?.zones ?? []).flatMap((z) => z.extras.map((e) => ({ zone: z, extra: e })));
  const kinds = EXTRA_KINDS.filter((k) => rows.some((r) => r.extra.kind === k));
  const shown = rows.filter((r) => kind === ALL || r.extra.kind === kind);
  const count = rows.filter((r) => done.has(r.extra.id)).length;

  return (
    <Card
      title="Extras"
      hint={act ? `${count} of ${rows.length} done in ${act.title}` : 'No route yet'}
      testId="campaign-extras"
      actions={
        <Select
          value={kinds.includes(kind as ExtraKind) ? kind : ALL}
          options={[
            { value: ALL, label: 'Every kind' },
            ...kinds.map((k) => ({ value: k, label: EXTRA_KIND_LABELS[k] })),
          ]}
          onChange={setKind}
          disabled={rows.length === 0}
          width={180}
          testId="campaign-extras-kind"
        />
      }
    >
      <Box
        ref={list}
        sx={{ position: 'relative', height: LIST_HEIGHT, overflowY: 'auto' }}
        data-testid="campaign-extras-list"
      >
        {shown.length === 0 && <Empty>No extras in this act.</Empty>}
        {shown.map(({ zone, extra }) => (
          <ExtraRow
            key={extra.id}
            extra={extra}
            zoneName={zone.name}
            here={zone.key === here}
            done={done.has(extra.id)}
            onToggle={() => onToggle(extra.id, !done.has(extra.id))}
          />
        ))}
      </Box>
    </Card>
  );
}

function ExtraRow({
  extra,
  zoneName,
  here,
  done,
  onToggle,
}: {
  extra: ZoneExtra;
  zoneName: string;
  here: boolean;
  done: boolean;
  onToggle: () => void;
}) {
  return (
    <Box
      data-testid={`campaign-extra-${extra.id}`}
      data-here={here}
      sx={{
        height: ROW,
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        pl: 0.5,
        pr: 1.25,
        borderRadius: 'var(--ek-r-inner)',
        bgcolor: here ? 'var(--ek-well)' : 'transparent',
      }}
    >
      <IconAction
        title={done ? 'Mark as not done' : 'Mark as done'}
        onClick={onToggle}
        testId={`campaign-extra-toggle-${extra.id}`}
      >
        {done ? (
          <CheckCircleRounded fontSize="small" sx={{ color: 'var(--ek-good)' }} />
        ) : (
          <RadioButtonUncheckedRounded fontSize="small" />
        )}
      </IconAction>
      <Tooltip title={EXTRA_KIND_LABELS[extra.kind]}>
        <Box sx={{ display: 'flex', flexShrink: 0, color: 'text.secondary' }}>{ICONS[extra.kind]}</Box>
      </Tooltip>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Trunc color={done ? 'text.secondary' : 'text.primary'} sx={{ fontWeight: 700 }}>
          {extra.reward}
        </Trunc>
        <Trunc variant="caption" color="text.secondary">
          {extra.how}
        </Trunc>
      </Box>
      <Box sx={{ width: 84, flexShrink: 0, display: 'flex', justifyContent: 'flex-end' }}>
        <Box sx={{ visibility: extra.optional ? 'visible' : 'hidden', display: 'flex' }}>
          <Chip>Optional</Chip>
        </Box>
      </Box>
      <Box sx={{ width: 200, flexShrink: 0, display: 'flex', alignItems: 'center', gap: 0.5 }}>
        <Tooltip title="You are here">
          <PlaceRounded
            fontSize="small"
            sx={{ flexShrink: 0, color: 'text.primary', visibility: here ? 'visible' : 'hidden' }}
          />
        </Tooltip>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Trunc variant="body2" color={here ? 'text.primary' : 'text.secondary'}>
            {zoneName}
          </Trunc>
        </Box>
      </Box>
    </Box>
  );
}
