import AddRounded from '@mui/icons-material/AddRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import RestartAltRounded from '@mui/icons-material/RestartAltRounded';
import VisibilityRounded from '@mui/icons-material/VisibilityRounded';
import { Box, ButtonBase, Typography } from '@mui/material';
import type { PageProps } from '@divbelt/plugin-api/ui';
import {
  Card,
  Chip,
  Empty,
  IconAction,
  Label,
  Page,
  TextInput,
  Toggle,
  Trunc,
  usePlugin,
  usePluginData,
} from '@divbelt/ui';
import { useState } from 'react';
import type { EmotionView, InstillingState, RecipeView } from '../shared/types';
import { filterRecipes, shortOf, statusText, statusTone } from '../shared/view';
import { NotableFinder } from './NotableFinder';
import { CountField, EmotionIcon, PLUGIN, PriceSlot, RecipeIcons } from './parts';
import { RecipeDialog } from './RecipeDialog';

const LIST_HEIGHT = 420;
const ROW = 52;
const EMOTION_ROW = 44;
const DETAIL_LINES = 4;
const TONE_COLOR = { good: 'var(--ek-good)', warn: 'var(--ek-warn)', dim: 'text.secondary' } as const;

/** The Instilling page: owned emotions with prices, and the recipes they cover. */
export function InstillingPage(_props: PageProps) {
  const api = usePlugin(PLUGIN);
  const { data } = usePluginData<InstillingState>(PLUGIN, 'state', [], ['changed']);
  const [query, setQuery] = useState('');
  const [readyOnly, setReadyOnly] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [dialog, setDialog] = useState<{ editing: RecipeView | null } | null>(null);

  const emotions = data?.emotions ?? [];
  const recipes = data?.recipes ?? [];
  const shown = filterRecipes(recipes, query, emotions, readyOnly);
  const selected = recipes.find((r) => r.id === picked) ?? shown[0] ?? null;
  const ready = recipes.filter((r) => r.status !== 'missing').length;

  return (
    <Page
      title="Instilling"
      sub="Find how to instil any notable and what it costs, and track your distilled emotions"
      actions={
        <>
          <IconAction
            title="Refresh prices"
            onClick={() => void api.invoke('refresh-prices')}
            testId="inst-refresh"
          >
            <RefreshRounded fontSize="small" />
          </IconAction>
          <IconAction
            title="Show or hide the instilling panel"
            onClick={() => void api.invoke('toggle-panel')}
          >
            <VisibilityRounded fontSize="small" />
          </IconAction>
        </>
      }
    >
      {data?.problem && <Empty>{data.problem}</Empty>}
      <Box sx={{ mb: 2 }}>
        <NotableFinder />
      </Box>
      <Box
        sx={{
          display: 'grid',
          gap: 2,
          gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
          alignItems: 'start',
        }}
      >
        <Card
          title="Recipes"
          count={recipes.length}
          hint={[
            recipes.length ? `${ready} you can make now` : 'Add the recipes you want to track',
            data?.buildAnointments.length ? `your build anoints ${data.buildAnointments.join(', ')}` : '',
          ]
            .filter(Boolean)
            .join('; ')}
          testId="inst-recipes"
          actions={
            <IconAction
              title="Add a recipe"
              onClick={() => setDialog({ editing: null })}
              disabled={!emotions.length}
              testId="inst-add"
            >
              <AddRounded fontSize="small" />
            </IconAction>
          }
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1 }}>
            <TextInput
              value={query}
              onChange={setQuery}
              placeholder="Search notables, effects or emotions"
              width="100%"
              testId="inst-search"
            />
            <Box sx={{ display: 'flex', alignItems: 'center', flexShrink: 0 }}>
              <Typography variant="body2" sx={{ color: 'text.secondary' }} noWrap>
                Only ready
              </Typography>
              <Toggle
                checked={readyOnly}
                onChange={setReadyOnly}
                label="Only ready"
                testId="inst-ready-only"
              />
            </Box>
          </Box>
          <Box sx={{ height: LIST_HEIGHT, overflowY: 'auto' }} data-testid="inst-recipe-list">
            {!recipes.length && (
              <Empty>
                No recipes tracked yet. Add the ones you want: pick the notable and its three emotions. Find a
                notable above shows the recipe of every notable.
              </Empty>
            )}
            {recipes.length > 0 && !shown.length && <Empty>No recipe matches.</Empty>}
            {shown.map((r) => (
              <RecipeRow
                key={r.id}
                recipe={r}
                emotions={emotions}
                selected={r.id === selected?.id}
                onPick={() => setPicked(r.id)}
                onEdit={() => setDialog({ editing: r })}
                onRemove={() => void api.invoke('remove-recipe', r.id)}
              />
            ))}
          </Box>
          <RecipeDetail recipe={selected} emotions={emotions} />
        </Card>
        <EmotionsCard
          state={data}
          onCount={(key, n) => void api.invoke('set-owned', key, n)}
          onClear={() => void api.invoke('clear-owned')}
        />
      </Box>
      <RecipeDialog
        open={dialog !== null}
        editing={dialog?.editing ?? null}
        emotions={emotions}
        recipes={recipes}
        onClose={() => setDialog(null)}
      />
    </Page>
  );
}

function RecipeRow({
  recipe: r,
  emotions,
  selected,
  onPick,
  onEdit,
  onRemove,
}: {
  recipe: RecipeView;
  emotions: readonly EmotionView[];
  selected: boolean;
  onPick: () => void;
  onEdit: () => void;
  onRemove: () => void;
}) {
  return (
    <Box
      data-testid={`inst-recipe-${r.notable}`}
      sx={{
        height: ROW,
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        pr: 0.5,
        borderRadius: 'var(--ek-r-inner)',
        bgcolor: selected ? 'var(--ek-obs3)' : 'transparent',
        '&:hover': { bgcolor: selected ? 'var(--ek-obs3)' : 'var(--ek-well)' },
      }}
    >
      <ButtonBase
        onClick={onPick}
        aria-label={r.name}
        sx={{
          flex: 1,
          minWidth: 0,
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          gap: 1.25,
          pl: 1.25,
          justifyContent: 'flex-start',
        }}
      >
        <RecipeIcons keys={r.emotions} emotions={emotions} />
        <Box sx={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
          <Trunc variant="body2" sx={{ fontWeight: 700 }} color={r.stale ? 'text.secondary' : 'text.primary'}>
            {r.stale ? `${r.name} (not in game data)` : r.name}
          </Trunc>
          <Trunc variant="caption" color={TONE_COLOR[statusTone(r)]}>
            {statusText(r, emotions)}
          </Trunc>
        </Box>
        {r.onBuild && (
          <Box data-testid={`inst-build-${r.notable}`} sx={{ flexShrink: 0 }}>
            <Chip tone="accent" title="Your active build anoints this notable">
              Build
            </Chip>
          </Box>
        )}
        <PriceSlot price={r.cost} testId={`inst-cost-${r.notable}`} />
      </ButtonBase>
      <IconAction title="Edit recipe" onClick={onEdit} testId={`inst-edit-${r.notable}`}>
        <EditRounded fontSize="small" />
      </IconAction>
      <IconAction title="Remove recipe" onClick={onRemove} testId={`inst-remove-${r.notable}`}>
        <DeleteOutlineRounded fontSize="small" />
      </IconAction>
    </Box>
  );
}

/** The picked recipe in full; a fixed-height box so the card never changes size. */
function RecipeDetail({
  recipe: r,
  emotions,
}: {
  recipe: RecipeView | null;
  emotions: readonly EmotionView[];
}) {
  return (
    <Box
      data-testid="inst-detail"
      sx={{
        mt: 1.5,
        p: 1.5,
        height: 24 + 22 + DETAIL_LINES * 20 + 32,
        borderRadius: 'var(--ek-r-inner)',
        bgcolor: 'var(--ek-well)',
        overflow: 'hidden',
      }}
    >
      {r ? (
        <>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 24 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Trunc variant="body2" sx={{ fontWeight: 800 }}>
                {r.name}
              </Trunc>
            </Box>
            <Typography variant="caption" sx={{ color: 'text.secondary', flexShrink: 0 }}>
              Recipe cost
            </Typography>
            <PriceSlot price={r.cost} />
          </Box>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 22 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Trunc variant="caption" color="var(--ek-item-currency)">
                {r.emotions.map((k) => shortOf(k, emotions)).join(', ')}
              </Trunc>
            </Box>
            <Typography
              variant="caption"
              sx={{
                color: 'text.secondary',
                flexShrink: 0,
                visibility: r.missingCost ? 'visible' : 'hidden',
              }}
            >
              Cost of what is missing
            </Typography>
            <Box sx={{ visibility: r.missingCost ? 'visible' : 'hidden' }}>
              <PriceSlot price={r.missingCost} testId="inst-missing-cost" />
            </Box>
          </Box>
          <Box sx={{ mt: 0.5 }}>
            {(r.lines.length ? r.lines : ['The notable is not in the current game data.'])
              .slice(0, DETAIL_LINES)
              .map((l, i) => (
                <Trunc
                  key={i}
                  variant="body2"
                  sx={{ lineHeight: '20px' }}
                  color={r.lines.length ? 'text.primary' : 'text.secondary'}
                >
                  {l}
                </Trunc>
              ))}
          </Box>
        </>
      ) : (
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          Pick a recipe to see what the notable grants.
        </Typography>
      )}
    </Box>
  );
}

function EmotionsCard({
  state,
  onCount,
  onClear,
}: {
  state: InstillingState | null;
  onCount: (key: string, n: number) => void;
  onClear: () => void;
}) {
  const emotions = state?.emotions ?? [];
  const prices = state?.prices;
  const hint = prices?.problem
    ? prices.problem
    : prices?.league
      ? `Prices for ${prices.league}`
      : 'Loading prices';
  return (
    <Card
      title="Emotions"
      hint={hint}
      testId="inst-emotions"
      actions={
        <IconAction
          title="Set every count to zero"
          onClick={onClear}
          disabled={!emotions.some((e) => e.owned)}
          testId="inst-clear"
        >
          <RestartAltRounded fontSize="small" />
        </IconAction>
      }
      foot={
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, width: '100%' }}>
          <Typography variant="body2" sx={{ flex: 1, color: 'text.secondary' }}>
            Value of what you own
          </Typography>
          <PriceSlot price={state?.ownedValue ?? null} width={96} testId="inst-owned-value" />
        </Box>
      }
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 0.5 }}>
        <Box sx={{ flex: 1 }}>
          <Label>Emotion</Label>
        </Box>
        <Box sx={{ width: 72, textAlign: 'right' }}>
          <Label>Each</Label>
        </Box>
        <Box sx={{ width: 84, textAlign: 'right' }}>
          <Label>You own</Label>
        </Box>
      </Box>
      {!emotions.length && <Empty>{state?.problem ?? 'Game data is loading.'}</Empty>}
      {emotions.map((e) => (
        <Box
          key={e.key}
          sx={{ height: EMOTION_ROW, display: 'flex', alignItems: 'center', gap: 1 }}
          data-testid={`inst-emotion-row-${e.key}`}
        >
          <EmotionIcon emotion={e} />
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Trunc variant="body2" color="var(--ek-item-currency)" sx={{ fontWeight: 700 }}>
              {e.name}
            </Trunc>
          </Box>
          <PriceSlot price={e.price} testId={`inst-price-${e.key}`} />
          <CountField
            value={e.owned}
            label={`${e.short} owned`}
            testId={`inst-owned-${e.key}`}
            onCommit={(n) => onCount(e.key, n)}
          />
        </Box>
      ))}
    </Card>
  );
}
