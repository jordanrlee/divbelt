import ContentPasteRounded from '@mui/icons-material/ContentPasteRounded';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import { Box, Button, TextField, Tooltip } from '@mui/material';
import { normalizeAccountTag } from '@divbelt/characters';
import {
  Card,
  Empty,
  IconAction,
  Row,
  TextInput,
  Trunc,
  usePlugin,
  usePluginData,
  useSettings,
} from '@divbelt/ui';
import { useState } from 'react';
import type { BuildView, GggView, NinjaView } from '../shared/types';
import {
  Cell,
  LIST_HEIGHT,
  Level,
  ListRow,
  NameCell,
  Note,
  PLUGIN,
  Sentence,
  useAction,
  type Message,
} from './parts';

const imported = (b: BuildView) => `Imported ${b.character}. It is now the active build.`;

/** Sign-in to the Path of Exile account and its characters, each with an import button. */
export function AccountSource() {
  const api = usePlugin(PLUGIN);
  const live = usePluginData<GggView>(PLUGIN, 'ggg', [], ['ggg']);
  const act = useAction();
  const v = live.data;
  const refresh = () => void act.run('refresh', 'ggg', [{ refresh: true }]);
  const signOut = async () => {
    act.setMsg(null);
    await api.invoke('ggg-sign-out');
  };

  return (
    <Card
      title="Path of Exile account"
      hint="Sign in with Path of Exile to import your characters"
      testId="bi-account"
      actions={
        <Box sx={{ visibility: v?.signedIn ? 'visible' : 'hidden', display: 'flex' }}>
          <IconAction
            title="Refresh characters"
            onClick={refresh}
            disabled={!v?.signedIn || act.busy !== null}
            testId="bi-ggg-refresh"
          >
            <RefreshRounded fontSize="small" />
          </IconAction>
        </Box>
      }
    >
      <Box sx={{ height: LIST_HEIGHT + 56, display: 'flex', flexDirection: 'column' }}>
        {!v ? (
          <Sentence>{live.error ?? 'Loading'}</Sentence>
        ) : !v.available ? (
          <Sentence testId="bi-ggg-unavailable">
            Path of Exile account sign-in is not set up in this build.
          </Sentence>
        ) : !v.signedIn ? (
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, height: 40 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Sentence>Sign in to list your characters and import one.</Sentence>
            </Box>
            <Button
              variant="contained"
              onClick={() => void act.run('sign-in', 'ggg-sign-in', [])}
              disabled={act.busy !== null}
              data-testid="bi-ggg-sign-in"
              sx={{ width: 96, flexShrink: 0 }}
            >
              Sign in
            </Button>
          </Box>
        ) : (
          <>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, height: 40, mb: 1 }}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Trunc variant="body2" sx={{ fontWeight: 700 }}>
                  {v.account ?? 'Signed in'}
                </Trunc>
              </Box>
              <Button
                variant="outlined"
                onClick={() => void signOut()}
                disabled={act.busy !== null}
                data-testid="bi-ggg-sign-out"
                sx={{ width: 96, flexShrink: 0 }}
              >
                Sign out
              </Button>
            </Box>
            <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }} data-testid="bi-ggg-list">
              {v.characters.length === 0 ? (
                <Empty>{v.loaded ? 'This account has no characters.' : 'Loading characters'}</Empty>
              ) : (
                v.characters.map((c) => (
                  <ListRow key={c.name} testId="bi-ggg-character">
                    <Level value={c.level} />
                    <NameCell name={c.name} sub={c.ascendancy || c.className || 'Unknown class'} />
                    <Cell text={c.league} width={120} />
                    <Button
                      size="small"
                      variant="outlined"
                      onClick={() => void act.run(`import:${c.name}`, 'ggg-import', [c.name], imported)}
                      disabled={act.busy !== null}
                      data-testid="bi-ggg-import"
                      sx={{ width: 80, flexShrink: 0 }}
                    >
                      Import
                    </Button>
                  </ListRow>
                ))
              )}
            </Box>
          </>
        )}
      </Box>
      <Note msg={act.msg ?? (v?.error ? { text: v.error, tone: 'crit' } : null)} testId="bi-ggg-note" />
    </Card>
  );
}

const pasted = (b: BuildView) =>
  `Imported ${b.character || b.ascendancy || b.className || 'the build'}. It is now the active build.`;

/** A text box for a Path of Building code, a build link or character JSON. */
export function PasteSource() {
  const [text, setText] = useState('');
  const act = useAction();
  const submit = async () => {
    if (await act.run('paste', 'paste', [text], pasted)) setText('');
  };
  return (
    <Card
      title="Paste a build"
      hint="A Path of Building code, build link or JSON"
      testId="bi-paste"
      actions={
        <>
          <IconAction
            title="Import from the clipboard"
            onClick={() => void act.run('clipboard', 'paste-clipboard', [], pasted)}
            disabled={act.busy !== null}
            testId="bi-paste-clipboard"
          >
            <ContentPasteRounded fontSize="small" />
          </IconAction>
          <Button
            variant="contained"
            onClick={() => void submit()}
            disabled={!text.trim() || act.busy !== null}
            data-testid="bi-paste-import"
            sx={{ width: 96 }}
          >
            Import
          </Button>
        </>
      }
    >
      <TextField
        multiline
        rows={13}
        fullWidth
        value={text}
        placeholder={
          'Paste a Path of Building code, a poe.ninja character link, a pobb.in or Maxroll link, or character JSON from the Path of Exile API.'
        }
        onChange={(e) => {
          setText(e.target.value);
          act.setMsg(null);
        }}
        slotProps={{
          htmlInput: { 'data-testid': 'bi-paste-text', spellCheck: false, 'aria-label': 'Build to import' },
        }}
        sx={{ '& textarea': { fontFamily: 'var(--ek-mono)', fontSize: 12 } }}
      />
      <Note msg={act.msg} testId="bi-paste-note" />
    </Card>
  );
}
/** The public poe.ninja characters of the saved account tag, each with an import button and its page. */
export function NinjaSource() {
  const api = usePlugin(PLUGIN);
  const live = usePluginData<NinjaView>(PLUGIN, 'ninja', [], ['ninja']);
  const act = useAction();
  const [settings, setSetting] = useSettings(PLUGIN);
  const [draft, setDraft] = useState<string | null>(null);
  const [msg, setMsg] = useState<Message | null>(null);
  const [busy, setBusy] = useState(false);
  const saved = typeof settings?.accountTag === 'string' ? settings.accountTag : '';
  const tag = draft ?? saved;
  const v = live.data;

  const saveTag = async () => {
    const raw = tag.trim();
    const next = raw ? normalizeAccountTag(raw) : '';
    if (next === null) return setMsg({ text: 'Enter an account tag such as Name#1234.', tone: 'crit' });
    setMsg(null);
    act.setMsg(null);
    await setSetting('accountTag', next);
    setDraft(null);
  };
  const refresh = async () => {
    setBusy(true);
    setMsg(null);
    act.setMsg(null);
    try {
      const out = await api.invoke<NinjaView>('ninja', { refresh: true });
      if (out.error) setMsg({ text: out.error, tone: 'crit' });
    } finally {
      setBusy(false);
    }
  };
  const open = async (name: string) => {
    act.setMsg(null);
    const out = await api.invoke<{ ok: boolean; error?: string }>('open-ninja', name);
    setMsg(out.ok ? null : { text: out.error ?? '', tone: 'crit' });
  };
  const importCharacter = (name: string) => {
    setMsg(null);
    void act.run(`import:${name}`, 'ninja-import', [name], imported);
  };

  const note = msg ?? act.msg ?? (v?.error ? { text: v.error, tone: 'crit' as const } : null);
  return (
    <Card
      title="poe.ninja"
      count={v?.account ? v.characters.length : undefined}
      hint="Import the public characters of an account"
      testId="bi-ninja"
      actions={
        <IconAction
          title="Refresh characters"
          onClick={() => void refresh()}
          disabled={busy || !v?.account}
          testId="bi-ninja-refresh"
        >
          <RefreshRounded fontSize="small" />
        </IconAction>
      }
    >
      <Row label="Account tag" hint="Lists the public characters of this account">
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <TextInput
            value={tag}
            onChange={(t) => {
              setDraft(t);
              setMsg(null);
            }}
            onEnter={() => void saveTag()}
            placeholder="Name#1234"
            maxLength={64}
            width={220}
            testId="bi-ninja-account"
          />
          <Button
            variant="contained"
            onClick={() => void saveTag()}
            disabled={draft === null || draft.trim() === saved}
            data-testid="bi-ninja-save"
            sx={{ width: 80 }}
          >
            Save
          </Button>
        </Box>
      </Row>
      <Box sx={{ height: LIST_HEIGHT, overflowY: 'auto', mt: 1 }} data-testid="bi-ninja-list">
        {!v || !v.account || v.characters.length === 0 ? (
          <Empty>
            {!v
              ? 'Loading'
              : !v.account
                ? 'Enter your account tag to list your public characters.'
                : busy || v.fetchedAt === null
                  ? 'Loading characters'
                  : 'No public characters on this account.'}
          </Empty>
        ) : (
          v.characters.map((c) => (
            <ListRow key={`${c.name}/${c.league}`} testId="bi-ninja-character">
              <Level value={c.level} />
              <NameCell name={c.name} sub={c.className || 'Unknown class'} />
              <Cell text={c.league} width={160} />
              <IconAction title="Open on poe.ninja" onClick={() => void open(c.name)} testId="bi-ninja-open">
                <OpenInNewRounded fontSize="small" />
              </IconAction>
              <Tooltip
                title={c.listed ? '' : 'poe.ninja keeps no build of this character, as it does not list it.'}
              >
                {/* a disabled button takes no hover, so the span carries the hint */}
                <Box component="span" sx={{ display: 'inline-flex', flexShrink: 0 }}>
                  <Button
                    size="small"
                    variant="outlined"
                    onClick={() => importCharacter(c.name)}
                    disabled={!c.listed || act.busy !== null}
                    data-testid="bi-ninja-import"
                    sx={{ width: 80 }}
                  >
                    Import
                  </Button>
                </Box>
              </Tooltip>
            </ListRow>
          ))
        )}
      </Box>
      <Note msg={note} testId="bi-ninja-note" />
    </Card>
  );
}
