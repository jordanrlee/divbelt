import OpenWithRounded from '@mui/icons-material/OpenWithRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import { Box, Button, Typography } from '@mui/material';
import type { PluginInfo, StatusInfo } from '@divbelt/plugin-api/ui';
import { Card, CardGrid, Chip, invoke, Page, Trunc, useStatus, type Tone } from '@divbelt/ui';

const ago = (t: number | null) => {
  if (!t) return 'never';
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
};

function gameLine(s: StatusInfo): { tone: Tone; chip: string; text: string } {
  const g = s.game;
  if (!g.found)
    return {
      tone: 'dim',
      chip: 'Not running',
      text: 'Start Path of Exile 2. The overlay attaches by itself.',
    };
  if (g.hasAccess === false)
    return {
      tone: 'crit',
      chip: 'No access',
      text: 'The game runs as administrator. Start DivBelt as administrator too.',
    };
  if (g.fullscreen)
    return {
      tone: 'warn',
      chip: 'Fullscreen',
      text: 'Overlays cannot draw over exclusive fullscreen. Use windowed fullscreen.',
    };
  return {
    tone: 'good',
    chip: g.focused ? 'In focus' : 'Running',
    text: g.bounds ? `${g.bounds.width} x ${g.bounds.height}` : '',
  };
}

function logLine(s: StatusInfo): { tone: Tone; chip: string; text: string } {
  const c = s.clientLog;
  if (c.status === 'ok')
    return {
      tone: 'good',
      chip: 'Reading',
      text: c.zone
        ? `${c.zone}${c.areaLevel ? `, area level ${c.areaLevel}` : ''}`
        : 'Waiting for a zone change',
    };
  if (c.status === 'not-found')
    return { tone: 'warn', chip: 'Not found', text: 'Set the Client.txt path in Settings, General.' };
  if (c.status === 'unreadable') return { tone: 'crit', chip: 'Unreadable', text: c.path ?? '' };
  return { tone: 'dim', chip: 'Idle', text: '' };
}

/** The start page: what the app can see right now, and the main actions. */
export function HomePage({
  onNavigate,
  plugins,
}: {
  onNavigate: (page: string) => void;
  plugins: PluginInfo[];
}) {
  const s = useStatus();
  if (!s) return null;
  const game = gameLine(s);
  const clog = logLine(s);
  const dataTone: Tone = s.data.error && !s.data.fetchedAt ? 'crit' : s.data.loading ? 'dim' : 'good';
  const ecoTone: Tone = s.economy.error && !s.economy.fetchedAt ? 'crit' : s.economy.stale ? 'warn' : 'good';
  const broken = plugins.filter((p) => p.error);
  return (
    <Page
      title="Home"
      sub="What DivBelt sees right now"
      actions={
        <>
          <Button
            variant="outlined"
            startIcon={<OpenWithRounded />}
            onClick={() => void invoke('overlay:editing', true)}
            data-testid="move-mode"
          >
            Move panels
          </Button>
          <Button
            variant="outlined"
            startIcon={<RefreshRounded />}
            onClick={() => void invoke('app:refresh-data')}
            data-testid="refresh-data"
          >
            Refresh data
          </Button>
        </>
      }
    >
      <CardGrid cols={2}>
        <StatusCard
          title="Game window"
          tone={game.tone}
          chip={game.chip}
          text={game.text}
          testId="status-game"
        />
        <StatusCard
          title="Client.txt"
          tone={clog.tone}
          chip={clog.chip}
          text={clog.text}
          testId="status-clientlog"
        />
        <StatusCard
          title="Game data"
          tone={dataTone}
          chip={
            s.data.loading
              ? 'Loading'
              : s.data.fetchedAt
                ? `Version ${s.data.version ?? 'unknown'}`
                : 'Missing'
          }
          text={s.data.error && !s.data.fetchedAt ? s.data.error : `Updated ${ago(s.data.fetchedAt)}`}
          testId="status-data"
        />
        <StatusCard
          title="Prices"
          tone={ecoTone}
          chip={s.economy.loading ? 'Loading' : s.economy.stale ? 'Old' : 'Fresh'}
          text={`${s.economy.league ?? 'No league'}, updated ${ago(s.economy.fetchedAt)}`}
          testId="status-economy"
        />
      </CardGrid>
      {broken.length > 0 && (
        <Card
          title="Tools with problems"
          count={broken.length}
          actions={
            <Button size="small" onClick={() => onNavigate('settings')}>
              Open settings
            </Button>
          }
        >
          {broken.map((p) => (
            <Box key={p.manifest.id} sx={{ display: 'flex', gap: 1.5, alignItems: 'center', minHeight: 32 }}>
              <Typography variant="body2" sx={{ fontWeight: 700, width: 180, flexShrink: 0 }} noWrap>
                {p.manifest.name}
              </Typography>
              <Trunc variant="caption">{p.error ?? ''}</Trunc>
            </Box>
          ))}
        </Card>
      )}
    </Page>
  );
}

function StatusCard({
  title,
  tone,
  chip,
  text,
  testId,
}: {
  title: string;
  tone: Tone;
  chip: string;
  text: string;
  testId: string;
}) {
  return (
    <Card title={title} actions={<Chip tone={tone}>{chip}</Chip>} testId={testId}>
      <Box sx={{ minHeight: 20 }}>
        <Trunc variant="body2" color="text.secondary">
          {text || ' '}
        </Trunc>
      </Box>
    </Card>
  );
}
