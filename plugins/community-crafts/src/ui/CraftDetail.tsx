import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import LibraryAddRounded from '@mui/icons-material/LibraryAddRounded';
import PlayArrowRounded from '@mui/icons-material/PlayArrowRounded';
import SaveAltRounded from '@mui/icons-material/SaveAltRounded';
import { Box, Typography } from '@mui/material';
import { formatPrice } from '@divbelt/economy';
import { Card, Empty, IconAction, Price, Trunc, usePluginData } from '@divbelt/ui';
import type { Craft, CostView } from '../shared/types';
import { PLUGIN, Section, shortDate, Stars, stepsText } from './parts';

const LINE = 32;
const STEP_ROW = 76;

export interface DetailActions {
  onReplay: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onExport: () => void;
  onCopy: () => void;
  onDelete: () => void;
  onRate: (rating: number | null) => void;
}

/** One craft: rating, target, materials with their current cost, and every step. */
export function CraftDetail({ craft, ...on }: { craft: Craft } & DetailActions) {
  const meta = [
    craft.author ? `By ${craft.author}` : 'No author',
    craft.gameVersion ? `Game version ${craft.gameVersion}` : null,
    `Changed ${shortDate(craft.updated)}`,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Card
      title={craft.title}
      testId="cc-detail"
      actions={
        <>
          <IconAction title="Replay over the game" onClick={on.onReplay} testId="cc-replay">
            <PlayArrowRounded fontSize="small" />
          </IconAction>
          <IconAction title="Edit" onClick={on.onEdit} testId="cc-edit">
            <EditRounded fontSize="small" />
          </IconAction>
          <IconAction title="Duplicate" onClick={on.onDuplicate} testId="cc-duplicate">
            <LibraryAddRounded fontSize="small" />
          </IconAction>
          <IconAction title="Export to a file" onClick={on.onExport} testId="cc-export">
            <SaveAltRounded fontSize="small" />
          </IconAction>
          <IconAction title="Copy as JSON" onClick={on.onCopy} testId="cc-copy">
            <ContentCopyRounded fontSize="small" />
          </IconAction>
          <IconAction title="Delete" onClick={on.onDelete} testId="cc-delete">
            <DeleteOutlineRounded fontSize="small" />
          </IconAction>
        </>
      }
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
        <Box sx={{ mt: -1.5 }} data-testid="cc-meta">
          <Trunc variant="caption" color="text.secondary">
            {meta}
          </Trunc>
        </Box>
        <Box sx={{ display: 'grid', gap: 2.5, gridTemplateColumns: { xs: '1fr', lg: '1fr 1fr' } }}>
          <Section label="Target" testId="cc-target">
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: LINE }}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Trunc sx={{ fontWeight: 800, color: 'var(--ek-item-rare)' }}>{craft.target.base}</Trunc>
              </Box>
              <Typography variant="caption" sx={{ flexShrink: 0, color: 'text.secondary' }} noWrap>
                {`Item level ${craft.target.itemLevel}`}
              </Typography>
            </Box>
            {craft.target.mods.length === 0 && (
              <Typography variant="body2" sx={{ color: 'text.secondary', lineHeight: `${LINE - 8}px` }}>
                No wanted mods listed.
              </Typography>
            )}
            {craft.target.mods.map((m, i) => (
              <Box key={i} sx={{ height: LINE - 8, display: 'flex', alignItems: 'center' }}>
                <Trunc sx={{ color: 'var(--ek-item-magic)' }}>{m}</Trunc>
              </Box>
            ))}
          </Section>
          <Section label="Your rating">
            <Box sx={{ height: LINE, display: 'flex', alignItems: 'center' }}>
              <Stars value={craft.rating} onChange={on.onRate} />
            </Box>
            <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap', mt: 1 }}>
              {craft.tags.map((t) => (
                <Box
                  key={t}
                  component="span"
                  sx={{
                    height: 22,
                    px: 1.25,
                    display: 'inline-flex',
                    alignItems: 'center',
                    borderRadius: 999,
                    fontSize: 12,
                    fontWeight: 700,
                    color: 'text.secondary',
                    bgcolor: 'var(--ek-obs3)',
                  }}
                >
                  {t}
                </Box>
              ))}
            </Box>
          </Section>
        </Box>
        <Materials craft={craft} />
        <Section label={`Steps, ${stepsText(craft.steps.length)}`} testId="cc-steps">
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
            {craft.steps.map((s, i) => (
              <Box
                key={i}
                data-testid={`cc-step-${i}`}
                sx={{
                  height: STEP_ROW,
                  display: 'flex',
                  gap: 1.5,
                  alignItems: 'flex-start',
                  px: 1.5,
                  py: 1,
                  borderRadius: 'var(--ek-r-inner)',
                  bgcolor: 'var(--ek-well)',
                }}
              >
                <Typography
                  sx={{ width: 24, flexShrink: 0, fontWeight: 800, color: 'text.secondary' }}
                  variant="body2"
                >
                  {i + 1}
                </Typography>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Trunc sx={{ fontWeight: 700 }}>{s.action}</Trunc>
                  <Trunc variant="caption" color="text.secondary">
                    {s.currency ? `${s.currency}. Result: ${s.result}` : `Result: ${s.result}`}
                  </Trunc>
                  <Trunc variant="caption" color="text.secondary" sx={{ fontStyle: 'italic' }}>
                    {s.note ?? ''}
                  </Trunc>
                </Box>
                <Typography
                  variant="body2"
                  title="Chance that the step works"
                  sx={{
                    width: 56,
                    flexShrink: 0,
                    textAlign: 'right',
                    fontWeight: 700,
                    fontVariantNumeric: 'tabular-nums',
                    visibility: s.chance === null ? 'hidden' : 'visible',
                  }}
                >
                  {`${s.chance ?? 0}%`}
                </Typography>
              </Box>
            ))}
          </Box>
        </Section>
      </Box>
    </Card>
  );
}

function Materials({ craft }: { craft: Craft }) {
  const { data: cost, error: failed } = usePluginData<CostView | null>(
    PLUGIN,
    'cost',
    [craft.id],
    ['changed', 'prices'],
  );
  const price = (v: number | null) => {
    if (v === null || !cost?.rates) return null;
    const unit = cost.unit === 'auto' ? 'auto' : cost.unit;
    return formatPrice(v, cost.rates, unit);
  };
  const total = cost && cost.lines.length > cost.missing.length ? price(cost.total) : null;
  const status = failed
    ? `Prices could not load: ${failed}`
    : !cost
      ? 'Loading prices'
      : cost.pending
        ? 'Prices are still loading from poe.ninja. The total updates when they arrive.'
        : cost.error
          ? `Prices could not load: ${cost.error}`
          : cost.missing.length
            ? `No price for ${cost.missing.join(', ')}. The total leaves them out.`
            : `Prices from poe.ninja, ${cost.league}`;
  return (
    <Section label="Materials" testId="cc-materials">
      {craft.materials.length === 0 ? (
        <Empty>No materials listed.</Empty>
      ) : (
        <Box>
          {craft.materials.map((m, i) => {
            const p = price(cost?.lines[i]?.value ?? null);
            return (
              <Box
                key={m.name}
                data-testid={`cc-material-${i}`}
                sx={{ display: 'flex', alignItems: 'center', gap: 1.5, height: LINE }}
              >
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Trunc sx={{ color: 'var(--ek-item-currency)', fontWeight: 600 }}>{m.name}</Trunc>
                </Box>
                <Typography
                  variant="body2"
                  sx={{ width: 56, textAlign: 'right', fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}
                >
                  {`x${m.count}`}
                </Typography>
                <Box sx={{ width: 88, textAlign: 'right', flexShrink: 0 }}>
                  {p ? (
                    <Price amount={p.amount} unit={p.unit} title={exact(p)} />
                  ) : (
                    <Typography variant="body2" color="text.secondary" title="No price">
                      -
                    </Typography>
                  )}
                </Box>
              </Box>
            );
          })}
          <Box
            data-testid="cc-total"
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1.5,
              height: LINE + 4,
              mt: 0.5,
              px: 1.5,
              mx: -1.5,
              borderRadius: 'var(--ek-r-inner)',
              bgcolor: 'var(--ek-well)',
            }}
          >
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Trunc
                variant="caption"
                color={
                  failed || cost?.error || (cost && !cost.pending && cost.missing.length)
                    ? 'var(--ek-warn)'
                    : undefined
                }
              >
                {status}
              </Trunc>
            </Box>
            <Typography variant="body2" sx={{ fontWeight: 700, flexShrink: 0 }}>
              Total
            </Typography>
            <Box sx={{ width: 88, textAlign: 'right', flexShrink: 0 }}>
              {total ? (
                <Price amount={total.amount} unit={total.unit} title={exact(total)} />
              ) : (
                <Typography variant="body2" color="text.secondary">
                  -
                </Typography>
              )}
            </Box>
          </Box>
        </Box>
      )}
    </Section>
  );
}

const exact = (p: { value: number; unit: string }): string =>
  `${Number(p.value.toPrecision(4))} ${p.unit === 'divine' ? 'divine orbs' : p.unit === 'exalted' ? 'exalted orbs' : 'chaos orbs'}`;
