import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import { Box, Button, Typography } from '@mui/material';
import type {
  DesktopInstall,
  HotkeysState,
  McpActivity,
  McpState,
  McpToolInfo,
  PageProps,
} from '@divbelt/plugin-api/ui';
import {
  Card,
  Chip,
  Empty,
  IconAction,
  invoke,
  Label,
  matchesSearch,
  Page,
  Row,
  SearchField,
  Select,
  Toggle,
  Trunc,
  usePlugin,
  usePluginData,
  usePluginEvent,
  useLive,
  useSettings,
} from '@divbelt/ui';
import { useMemo, useState } from 'react';
import { CLAUDE_ID, IDLE_HINT, LISTEN_COMMAND, type AskState } from '../shared/manifest';

const ACCESS = [
  { value: 'read', label: 'Read only' },
  { value: 'change', label: 'Read and change' },
] as const;

const MODELS = [
  { value: 'default', label: 'Claude Code default' },
  { value: 'haiku', label: 'Haiku' },
  { value: 'sonnet', label: 'Sonnet' },
  { value: 'opus', label: 'Opus' },
] as const;

const LIST_HEIGHT = 420;

const time = (at: number) =>
  new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

/** Turns Claude access on and off, shows how to connect, the tools and every call Claude made. */
export function ClaudePage(_props: PageProps) {
  const plugin = usePlugin(CLAUDE_ID);
  const { data, reload } = usePluginData<McpState>(CLAUDE_ID, 'state');
  usePluginEvent(CLAUDE_ID, 'state', reload);
  const [settings, setSetting] = useSettings(CLAUDE_ID);
  const on = settings?.enabled === true;
  const access = settings?.access === 'change' ? 'change' : 'read';

  return (
    <Page
      title="Claude"
      sub="Let Claude Desktop or Claude Code work with DivBelt. Claude never acts in the game."
    >
      <Card
        title="Access"
        hint="Off until you turn it on. You can turn it off at any time."
        testId="claude-access"
      >
        <Row label="Let Claude use DivBelt" hint="Claude sees the tools only while this is on">
          <Toggle
            checked={on}
            onChange={(v) => void setSetting('enabled', v)}
            label="Let Claude use DivBelt"
            testId="claude-enabled"
          />
        </Row>
        <Row label="Access" hint="Read and change also lets Claude edit builds and notes">
          <Select
            value={access}
            options={ACCESS}
            onChange={(v) => void setSetting('access', v)}
            width={180}
            testId="claude-access-level"
          />
        </Row>
        <Row
          label="Let Claude copy chat replies"
          hint="Claude may put one chat line on the clipboard; you send it in the game yourself"
        >
          <Toggle
            checked={settings?.clipboard === true}
            onChange={(v) => void setSetting('clipboard', v)}
            label="Let Claude copy chat replies"
            testId="claude-clipboard"
          />
        </Row>
        <Row label="Connection" hint="The Claude app that uses DivBelt now">
          <ConnectionChip state={data} on={on} />
        </Row>
        <Row
          label="Connection token"
          hint="A new token closes every Claude connection; reconnect in Claude after"
        >
          <Button
            variant="outlined"
            onClick={() => void plugin.invoke('new-token').then(reload)}
            data-testid="claude-new-token"
          >
            New token
          </Button>
        </Row>
      </Card>
      <Card
        title="Set up"
        hint="Do one of these once. DivBelt starts in the tray when Claude needs it."
        testId="claude-setup"
      >
        {data && (
          <>
            <SetupBlock
              label="Claude Code: run this in a terminal"
              text={data.setup.claudeCode}
              testId="claude-setup-code"
            />
            <DesktopInstallRow />
            <SetupBlock
              label="Claude Desktop by hand: Settings, Developer, Edit Config, add this to the file, then restart Claude Desktop"
              text={data.setup.desktopConfig}
              testId="claude-setup-desktop"
            />
          </>
        )}
      </Card>
      <AskCard />
      {data && (
        <ToolsCard
          state={data}
          access={access}
          onToggle={(n, v) => void plugin.invoke('set-tool', n, v).then(reload)}
        />
      )}
      {data && <ActivityCard activity={data.activity} />}
    </Page>
  );
}

const ASK_CHIP: Record<AskState['status'], { tone: 'good' | 'warn' | 'dim'; label: string; title?: string }> =
  {
    listening: { tone: 'good', label: 'Session listening' },
    ready: { tone: 'good', label: 'Ready' },
    idle: { tone: 'warn', label: 'No Claude', title: IDLE_HINT },
    off: { tone: 'warn', label: 'Access off', title: 'Needs Claude access with Read and change' },
  };

function AskCard() {
  const { data } = usePluginData<AskState>(CLAUDE_ID, 'ask-state', [], ['ask']);
  const [settings, setSetting] = useSettings(CLAUDE_ID);
  const keys = useLive(
    () => invoke('hotkeys:get'),
    'hotkeys:state',
    (p: HotkeysState) => p,
  );
  const hotkey = keys?.bindings.find((b) => b.id === `${CLAUDE_ID}/ask`)?.hotkey ?? null;
  const chip = data ? ASK_CHIP[data.status] : null;
  const run = settings?.runClaudeCode !== false;
  const model = MODELS.find((m) => m.value === settings?.runModel)?.value ?? 'default';
  return (
    <Card
      title="Ask Claude over the game"
      hint="Ask a question while you play. Claude Code answers it over the game. It needs Read and change access."
      testId="claude-ask-card"
    >
      <Row
        label="Question box"
        hint="The hotkey opens a box over the game. Type, or hold the key of a dictation app such as Wispr Flow, then press Enter"
      >
        <Typography variant="body2" sx={{ fontWeight: 700 }} data-testid="claude-ask-hotkey">
          {keys ? (hotkey ?? 'No hotkey; set one in Settings, Hotkeys') : ''}
        </Typography>
      </Row>
      <Row label="Status" hint="Who answers a question you send now">
        {chip && (
          <Chip
            tone={chip.tone}
            title={
              data?.status === 'ready' && data.listening
                ? 'A session listens, but each question starts a new Claude Code run'
                : chip.title
            }
          >
            <span data-testid="claude-ask-listening">{chip.label}</span>
          </Chip>
        )}
      </Row>
      <Row
        label="Start Claude Code for each question"
        hint={
          data && !data.claudeCode
            ? 'Claude Code is not installed on this computer'
            : 'Claude Code runs in the background with DivBelt tools only, and ends after the answer'
        }
      >
        <Toggle
          checked={run}
          onChange={(v) => void setSetting('runClaudeCode', v)}
          label="Start Claude Code for each question"
          testId="claude-ask-run"
        />
      </Row>
      <Row
        label="Even while a session listens"
        hint="Runs take follow-up questions for 5 minutes; a listening session keeps one long conversation"
      >
        <Toggle
          checked={settings?.runWhileListening === true}
          onChange={(v) => void setSetting('runWhileListening', v)}
          label="Start Claude Code even while a session listens"
          testId="claude-ask-run-always"
          disabled={!run}
        />
      </Row>
      <Row label="Model" hint="The model of each run. Haiku is the fastest and costs the least">
        <Select
          value={model}
          options={MODELS}
          onChange={(v) => void setSetting('runModel', v)}
          width={180}
          testId="claude-ask-model"
          disabled={!run}
        />
      </Row>
      <SetupBlock
        label="Or run this command in a Claude Code session to answer there, and watch Claude work. Press Esc in Claude Code to stop"
        text={LISTEN_COMMAND}
        testId="claude-ask-command"
      />
    </Card>
  );
}

function ConnectionChip({ state, on }: { state: McpState | null; on: boolean }) {
  if (!state) return null;
  if (state.error)
    return (
      <Chip tone="crit" title={state.error}>
        Not running
      </Chip>
    );
  const c = state.clients[0];
  if (c)
    return (
      <Chip tone={on ? 'good' : 'warn'} title={on ? undefined : 'Connected, but access is off'}>
        <span data-testid="claude-connection">{`${c.name}${state.clients.length > 1 ? ` +${state.clients.length - 1}` : ''}`}</span>
      </Chip>
    );
  return (
    <Chip>
      <span data-testid="claude-connection">Not connected</span>
    </Chip>
  );
}

/** Writes the Claude Desktop extension and opens it, which shows Claude Desktop's install window. */
function DesktopInstallRow() {
  const plugin = usePlugin(CLAUDE_ID);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<DesktopInstall | null>(null);
  const add = () => {
    setBusy(true);
    void plugin
      .invoke<DesktopInstall>('add-to-desktop')
      .then(setResult)
      .finally(() => setBusy(false));
  };
  return (
    <Box sx={{ mb: 1.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Label>Claude Desktop: add DivBelt as an extension, then press Install in Claude Desktop</Label>
        </Box>
        <Button variant="outlined" disabled={busy} onClick={add} data-testid="claude-add-desktop">
          Add to Claude Desktop
        </Button>
      </Box>
      {result && (
        <Typography
          variant="body2"
          color={result.ok ? 'text.secondary' : 'warning.main'}
          sx={{ mt: 0.75 }}
          data-testid="claude-add-desktop-result"
        >
          {result.text}
        </Typography>
      )}
    </Box>
  );
}

function SetupBlock({ label, text, testId }: { label: string; text: string; testId: string }) {
  const plugin = usePlugin(CLAUDE_ID);
  return (
    <Box sx={{ mb: 1.5 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Label>{label}</Label>
        </Box>
        <IconAction title="Copy" onClick={() => void plugin.invoke('copy', text)} testId={`${testId}-copy`}>
          <ContentCopyRounded fontSize="small" />
        </IconAction>
      </Box>
      <Box
        component="pre"
        data-testid={testId}
        sx={{
          m: 0,
          p: 1.25,
          maxHeight: 132,
          overflow: 'auto',
          fontFamily: 'var(--ek-mono)',
          fontSize: 12,
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-all',
          bgcolor: 'var(--ek-well)',
          borderRadius: 'var(--ek-radius)',
        }}
      >
        {text}
      </Box>
    </Box>
  );
}

function ToolsCard({
  state,
  access,
  onToggle,
}: {
  state: McpState;
  access: 'read' | 'change';
  onToggle: (name: string, enabled: boolean) => void;
}) {
  const [query, setQuery] = useState('');
  const shown = useMemo(
    () => state.tools.filter((t) => matchesSearch(query, t.name, t.title, t.description, t.pluginId)),
    [state.tools, query],
  );
  return (
    <Card
      title="Tools"
      count={state.tools.length}
      hint="Turn off any tool Claude should not use. Change tools need Read and change access."
      testId="claude-tools"
      actions={
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Search tools"
          width={240}
          testId="claude-tools-search"
        />
      }
    >
      <Box sx={{ maxHeight: LIST_HEIGHT, overflow: 'auto' }}>
        {shown.length === 0 && <Empty>No tool has every word you typed.</Empty>}
        {shown.map((t) => (
          <ToolRow
            key={t.name}
            tool={t}
            blocked={
              (t.access === 'change' && access === 'read') ||
              (t.needs.includes('clipboard') && !state.clipboard)
            }
            onToggle={onToggle}
          />
        ))}
      </Box>
    </Card>
  );
}

function ToolRow({
  tool,
  blocked,
  onToggle,
}: {
  tool: McpToolInfo;
  blocked: boolean;
  onToggle: (name: string, enabled: boolean) => void;
}) {
  return (
    <Box
      data-testid={`claude-tool-${tool.name}`}
      sx={{
        display: 'flex',
        alignItems: 'center',
        gap: 1.5,
        minHeight: 52,
        py: 0.5,
        opacity: blocked ? 0.55 : 1,
      }}
    >
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Trunc variant="body2" sx={{ fontWeight: 700 }}>
          {tool.title}
        </Trunc>
        <Trunc variant="caption">{`${tool.name} · ${tool.description}`}</Trunc>
      </Box>
      {tool.needs.includes('clipboard') && (
        <Chip tone="warn" title="Needs Let Claude copy chat replies">
          Clipboard
        </Chip>
      )}
      <Chip
        tone={tool.access === 'change' ? 'warn' : 'dim'}
        title={tool.access === 'change' ? 'Needs Read and change access' : undefined}
      >
        {tool.access === 'change' ? 'Change' : 'Read'}
      </Chip>
      <Toggle
        checked={tool.enabled}
        onChange={(v) => onToggle(tool.name, v)}
        label={`Allow ${tool.title}`}
        testId={`claude-tool-${tool.name}-toggle`}
      />
    </Box>
  );
}

function ActivityCard({ activity }: { activity: McpActivity[] }) {
  const [query, setQuery] = useState('');
  const shown = useMemo(
    () => activity.filter((a) => matchesSearch(query, a.tool, a.args, a.result, a.client)),
    [activity, query],
  );
  return (
    <Card
      title="Activity"
      count={activity.length}
      hint="Every call Claude made since DivBelt started, newest first"
      testId="claude-activity"
      actions={
        <SearchField
          value={query}
          onChange={setQuery}
          placeholder="Search activity"
          width={240}
          testId="claude-activity-search"
        />
      }
    >
      <Box sx={{ maxHeight: LIST_HEIGHT, overflow: 'auto' }}>
        {activity.length === 0 && <Empty>No calls yet.</Empty>}
        {activity.length > 0 && shown.length === 0 && <Empty>No call has every word you typed.</Empty>}
        {shown.map((a, i) => (
          <Box
            key={`${a.at}-${i}`}
            data-testid="claude-activity-row"
            sx={{
              display: 'grid',
              gridTemplateColumns: '72px 200px minmax(0, 1fr) 64px',
              gap: 1.5,
              alignItems: 'center',
              minHeight: 44,
              px: 1.25,
              py: 0.5,
              borderRadius: 'var(--ek-r-inner)',
              // every other row has a fill, so long lists stay easy to follow
              bgcolor: i % 2 ? 'transparent' : 'var(--ek-well)',
              '&:hover': { bgcolor: 'var(--ek-obs3)' },
            }}
          >
            <Typography variant="caption" sx={{ fontVariantNumeric: 'tabular-nums' }}>
              {time(a.at)}
            </Typography>
            <Box sx={{ minWidth: 0 }}>
              <Trunc variant="body2" sx={{ fontWeight: 700 }}>
                {a.tool}
              </Trunc>
              <Trunc variant="caption">{a.client}</Trunc>
            </Box>
            <Box sx={{ minWidth: 0 }}>
              <Trunc variant="caption" sx={{ fontFamily: 'var(--ek-mono)' }}>
                {a.args}
              </Trunc>
              <Trunc variant="caption" color={a.ok ? 'text.secondary' : 'var(--ek-crit)'}>
                {a.result}
              </Trunc>
            </Box>
            <Box sx={{ justifySelf: 'end' }}>
              <Chip tone={a.ok ? 'good' : 'crit'} title={`${a.ms} ms`}>
                {a.ok ? 'Done' : 'Failed'}
              </Chip>
            </Box>
          </Box>
        ))}
      </Box>
    </Card>
  );
}
