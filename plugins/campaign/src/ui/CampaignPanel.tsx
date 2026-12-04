import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import RadioButtonUncheckedRounded from '@mui/icons-material/RadioButtonUncheckedRounded';
import { Box, Typography } from '@mui/material';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import { Chip, IconAction, Trunc, usePlugin, usePluginData } from '@divbelt/ui';
import type { PanelView } from '../shared/types';

type PanelExtraView = NonNullable<PanelView['zone']>['extras'][number];

const PLUGIN = 'campaign';
const HEADER = 32;
const LINE = 24;

const levelLabel = (v: PanelView): string => {
  const { name, level } = v.character;
  if (level === null) return 'Level not known yet';
  return name ? `${name}, level ${level}` : `Level ${level}`;
};

const nextLabel = (v: PanelView | null): string => {
  if (!v?.next) return 'Nothing left';
  return v.act && v.next.actTitle !== v.act.title ? `${v.next.name}, ${v.next.actTitle}` : v.next.name;
};

/** The campaign guide over the game; only the close button takes the mouse. */
export function CampaignPanel({ close }: PanelProps) {
  const api = usePlugin(PLUGIN);
  const { data: v } = usePluginData<PanelView>(PLUGIN, 'panel', [], ['changed']);
  const zone = v?.zone ?? null;
  const title = zone ? zone.name : 'Campaign';
  const steps = zone ? [...zone.steps, ...zone.userSteps] : [];

  return (
    <Box
      data-testid="campaign-panel"
      sx={{ display: 'flex', flexDirection: 'column', height: '100%', fontSize: 14 }}
    >
      <Box
        sx={{
          height: HEADER,
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          gap: 1,
          pl: 1.5,
          pr: 0.5,
          bgcolor: 'var(--ek-well)',
        }}
      >
        <Typography
          variant="caption"
          sx={{ color: 'text.secondary', flexShrink: 0, visibility: v?.act ? 'visible' : 'hidden' }}
          data-testid="campaign-act"
        >
          {v?.act?.title ?? 'Act'}
        </Typography>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Trunc variant="body2" sx={{ fontWeight: 800 }}>
            {title}
          </Trunc>
        </Box>
        <Box data-ek-hit sx={{ display: 'flex' }}>
          <IconAction title="Close" onClick={close} testId="campaign-close">
            <CloseRounded fontSize="small" />
          </IconAction>
        </Box>
      </Box>

      <Box sx={{ px: 1.5, pt: 0.75, display: 'flex', flexDirection: 'column', flexShrink: 0 }}>
        <Box sx={{ height: LINE, display: 'flex', alignItems: 'center', gap: 1 }}>
          <Typography
            variant="body2"
            data-testid="campaign-area-level"
            sx={{
              flex: 1,
              fontVariantNumeric: 'tabular-nums',
              visibility: typeof zone?.areaLevel === 'number' ? 'visible' : 'hidden',
            }}
          >
            {`Area level ${zone?.areaLevel ?? 0}`}
          </Typography>
          <Typography
            variant="body2"
            data-testid="campaign-char-level"
            sx={{ color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}
            noWrap
          >
            {v ? levelLabel(v) : ''}
          </Typography>
        </Box>
        <Typography
          variant="body2"
          data-testid="campaign-warn"
          sx={{
            height: LINE,
            lineHeight: `${LINE}px`,
            color: 'var(--ek-warn)',
            fontWeight: 700,
            visibility: v?.levelsBelow ? 'visible' : 'hidden',
          }}
          noWrap
        >
          {v?.levelsBelow ? `You are ${v.levelsBelow} levels below this area` : 'Level gap'}
        </Typography>
        <Box
          sx={{ height: 28, display: 'flex', alignItems: 'center', gap: 0.75, overflow: 'hidden' }}
          data-testid="campaign-facts"
        >
          {zone?.facts.map((f) => (
            <Chip key={f}>{f}</Chip>
          ))}
        </Box>
      </Box>

      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto', px: 1.5, py: 0.5 }} data-testid="campaign-steps">
        {zone && zone.extras.length > 0 && (
          <Box data-testid="campaign-panel-extras" sx={{ pb: 0.5 }}>
            <Typography variant="caption" component="div" sx={{ color: 'text.secondary', fontWeight: 700 }}>
              {`Extras here, ${zone.extras.filter((e) => e.done).length} of ${zone.extras.length} done`}
            </Typography>
            {zone.extras.map((e) => (
              <PanelExtra key={e.id} extra={e} onToggle={() => void api.invoke('set-extra', e.id, !e.done)} />
            ))}
          </Box>
        )}
        {!v?.problem && zone && !zone.inRoute && <Dim>Not a campaign zone.</Dim>}
        {v?.problem && <Dim>{v.problem}</Dim>}
        {!v?.problem && !zone && <Dim>Enter a zone to start.</Dim>}
        {zone?.inRoute && steps.length === 0 && zone.extras.length === 0 && (
          <Dim>No steps for this zone. Add your own on the Campaign page.</Dim>
        )}
        {steps.map((s, i) => (
          <Typography
            key={i}
            sx={{
              fontSize: 'inherit',
              lineHeight: 1.45,
              py: 0.25,
              whiteSpace: 'pre-wrap',
              overflowWrap: 'anywhere',
            }}
          >
            {s}
          </Typography>
        ))}
      </Box>

      <Box
        sx={{
          px: 1.5,
          py: 0.75,
          flexShrink: 0,
          bgcolor: 'var(--ek-well)',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <Box sx={{ height: LINE, display: 'flex', alignItems: 'center', gap: 1 }} data-testid="campaign-next">
          <Typography variant="body2" sx={{ color: 'text.secondary', flexShrink: 0 }}>
            Next
          </Typography>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Trunc variant="body2" sx={{ fontWeight: 700 }}>
              {nextLabel(v)}
            </Trunc>
          </Box>
          <Box sx={{ flexShrink: 0, visibility: v?.next?.waypoint ? 'visible' : 'hidden' }}>
            <Chip>Waypoint</Chip>
          </Box>
        </Box>
        <Box
          sx={{ height: LINE, display: 'flex', alignItems: 'center', gap: 1 }}
          data-testid="campaign-progress"
        >
          <Typography variant="body2" sx={{ flex: 1, fontVariantNumeric: 'tabular-nums' }} noWrap>
            {v?.act ? `${v.act.visited} of ${v.act.total} zones visited` : ''}
          </Typography>
          <Typography variant="caption" sx={{ color: 'text.secondary' }} noWrap>
            {v?.act?.levelText ?? ''}
          </Typography>
        </Box>
      </Box>
    </Box>
  );
}

/** One extra of the zone: what it gives, how to get it, and a done toggle that takes the mouse. */
function PanelExtra({ extra, onToggle }: { extra: PanelExtraView; onToggle: () => void }) {
  return (
    <Box
      data-testid={`campaign-panel-extra-${extra.id}`}
      sx={{ display: 'flex', alignItems: 'flex-start', gap: 0.5, pt: 0.5 }}
    >
      <Box data-ek-hit sx={{ display: 'flex', flexShrink: 0, ml: -0.75 }}>
        <IconAction
          title={extra.done ? 'Mark as not done' : 'Mark as done'}
          onClick={onToggle}
          testId={`campaign-panel-extra-toggle-${extra.id}`}
        >
          {extra.done ? (
            <CheckCircleRounded fontSize="small" sx={{ color: 'var(--ek-good)' }} />
          ) : (
            <RadioButtonUncheckedRounded fontSize="small" />
          )}
        </IconAction>
      </Box>
      <Box sx={{ flex: 1, minWidth: 0, pt: 0.5 }}>
        <Trunc
          variant="body2"
          color={extra.done ? 'text.secondary' : 'text.primary'}
          sx={{ fontWeight: 800 }}
          lines={2}
        >
          {extra.reward}
        </Trunc>
        <Trunc variant="caption" color="text.secondary" lines={3}>
          {extra.optional ? `Optional. ${extra.how}` : extra.how}
        </Trunc>
      </Box>
    </Box>
  );
}

function Dim({ children }: { children: string }) {
  return <Typography sx={{ fontSize: 'inherit', color: 'text.secondary', py: 0.25 }}>{children}</Typography>;
}
