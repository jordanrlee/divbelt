import AddRounded from '@mui/icons-material/AddRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import RemoveRounded from '@mui/icons-material/RemoveRounded';
import { Box, ButtonBase, Tooltip, Typography } from '@mui/material';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import { IconAction, Trunc, usePlugin, usePluginData } from '@divbelt/ui';
import { useState } from 'react';
import { OWNED_MAX, type EmotionView, type InstillingState, type RecipeView } from '../shared/types';
import { statusText, statusTone } from '../shared/view';
import { EmotionIcon, PLUGIN, PriceSlot, RecipeIcons } from './parts';

const HEADER = 40;
const ROW = 48;
const EMOTION_ROW = 40;
const TONE_COLOR = { good: 'var(--ek-good)', warn: 'var(--ek-warn)', dim: 'text.secondary' } as const;
type View = 'recipes' | 'emotions';

/** Recipes in reach and owned emotion counts over the game. */
export function InstillingPanel({ close }: PanelProps) {
  const api = usePlugin(PLUGIN);
  const { data } = usePluginData<InstillingState>(PLUGIN, 'state', [], ['changed']);
  const [view, setView] = useState<View>('recipes');
  const emotions = data?.emotions ?? [];
  const recipes = data?.recipes ?? [];
  const ready = recipes.filter((r) => r.status !== 'missing').length;

  return (
    <Box
      data-testid="inst-panel"
      sx={{ display: 'flex', flexDirection: 'column', height: '100%', fontSize: 14 }}
    >
      <Box
        sx={{
          height: HEADER,
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          gap: 0.5,
          pl: 1,
          pr: 0.5,
          bgcolor: 'var(--ek-well)',
        }}
      >
        <Tab
          label="Recipes"
          active={view === 'recipes'}
          onClick={() => setView('recipes')}
          testId="inst-tab-recipes"
        />
        <Tab
          label="Emotions"
          active={view === 'emotions'}
          onClick={() => setView('emotions')}
          testId="inst-tab-emotions"
        />
        <Typography
          variant="caption"
          data-testid="inst-ready-count"
          sx={{
            flex: 1,
            textAlign: 'right',
            color: 'text.secondary',
            pr: 0.5,
            fontVariantNumeric: 'tabular-nums',
          }}
          noWrap
        >
          {recipes.length ? `${ready} of ${recipes.length} ready` : ''}
        </Typography>
        <IconAction title="Close" onClick={close} testId="inst-close">
          <CloseRounded fontSize="small" />
        </IconAction>
      </Box>
      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', px: 1, py: 0.5 }} data-testid="inst-panel-body">
        {data?.problem && <Dim>{data.problem}</Dim>}
        {view === 'recipes' && !data?.problem && !recipes.length && (
          <Dim>No recipes yet. Add them on the Instilling page.</Dim>
        )}
        {view === 'recipes' && recipes.map((r) => <PanelRecipe key={r.id} recipe={r} emotions={emotions} />)}
        {view === 'emotions' &&
          emotions.map((e) => (
            <PanelEmotion key={e.key} emotion={e} onCount={(n) => void api.invoke('set-owned', e.key, n)} />
          ))}
      </Box>
    </Box>
  );
}

function Tab({
  label,
  active,
  onClick,
  testId,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  testId: string;
}) {
  return (
    <ButtonBase
      onClick={onClick}
      data-testid={testId}
      aria-pressed={active}
      sx={{
        height: 28,
        px: 1.25,
        borderRadius: 'var(--ek-r-inner)',
        fontSize: 13,
        fontWeight: 700,
        color: active ? 'text.primary' : 'text.secondary',
        bgcolor: active ? 'var(--ek-obs3)' : 'transparent',
        '&:hover': { bgcolor: 'var(--ek-obs3)' },
      }}
    >
      {label}
    </ButtonBase>
  );
}

function PanelRecipe({ recipe: r, emotions }: { recipe: RecipeView; emotions: readonly EmotionView[] }) {
  return (
    <Box
      data-testid={`inst-panel-recipe-${r.notable}`}
      sx={{ height: ROW, display: 'flex', alignItems: 'center', gap: 1, px: 0.5 }}
    >
      <RecipeIcons keys={r.emotions} emotions={emotions} size={22} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Tooltip
          placement="top-start"
          enterDelay={400}
          title={
            <Box>
              <Box sx={{ fontWeight: 800 }}>{r.name}</Box>
              {r.lines.map((l, i) => (
                <Box key={i}>{l}</Box>
              ))}
            </Box>
          }
        >
          <Typography variant="body2" noWrap sx={{ fontWeight: 700 }}>
            {r.name}
          </Typography>
        </Tooltip>
        <Trunc variant="caption" color={TONE_COLOR[statusTone(r)]}>
          {statusText(r, emotions)}
        </Trunc>
      </Box>
      <PriceSlot price={r.cost} width={64} />
    </Box>
  );
}

function PanelEmotion({ emotion: e, onCount }: { emotion: EmotionView; onCount: (n: number) => void }) {
  return (
    <Box
      data-testid={`inst-panel-emotion-${e.key}`}
      sx={{ height: EMOTION_ROW, display: 'flex', alignItems: 'center', gap: 1, px: 0.5 }}
    >
      <EmotionIcon emotion={e} size={26} />
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Trunc variant="body2" color="var(--ek-item-currency)" sx={{ fontWeight: 700 }}>
          {e.short}
        </Trunc>
      </Box>
      <PriceSlot price={e.price} width={60} />
      <IconAction
        title={`One less ${e.short}`}
        onClick={() => onCount(e.owned - 1)}
        disabled={e.owned <= 0}
        testId={`inst-less-${e.key}`}
      >
        <RemoveRounded fontSize="small" />
      </IconAction>
      <Typography
        variant="body2"
        data-testid={`inst-count-${e.key}`}
        sx={{
          width: 48,
          textAlign: 'center',
          fontWeight: 700,
          fontVariantNumeric: 'tabular-nums',
          flexShrink: 0,
        }}
      >
        {e.owned}
      </Typography>
      <IconAction
        title={`One more ${e.short}`}
        onClick={() => onCount(e.owned + 1)}
        disabled={e.owned >= OWNED_MAX}
        testId={`inst-more-${e.key}`}
      >
        <AddRounded fontSize="small" />
      </IconAction>
    </Box>
  );
}

function Dim({ children }: { children: string }) {
  return (
    <Typography sx={{ fontSize: 'inherit', color: 'text.secondary', py: 0.5, px: 0.5 }}>
      {children}
    </Typography>
  );
}
