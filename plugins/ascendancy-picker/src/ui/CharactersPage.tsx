import RefreshRounded from '@mui/icons-material/RefreshRounded';
import { Box, Button } from '@mui/material';
import { normalizeAccountTag } from '@divbelt/characters';
import type { PageProps } from '@divbelt/plugin-api/ui';
import { Card, IconAction, Page, Row, Select, TextInput, usePlugin, useSettings } from '@divbelt/ui';
import { useMemo, useState } from 'react';
import { filterByLeague, leaguesOf, updatedText } from '../shared/characters';
import type { Outcome } from '../shared/types';
import { CharacterList, ClassGrid, Note, PLUGIN, useCharacters, useNow } from './parts';

const ALL = '';
const LIST_HEIGHT = 420;

/** The app page: the class grid, the account tag and the account's characters with a league filter. */
export function CharactersPage(_props: PageProps) {
  const api = usePlugin(PLUGIN);
  const chars = useCharacters();
  const now = useNow();
  const [settings, setSetting] = useSettings(PLUGIN);
  const [draft, setDraft] = useState<string | null>(null);
  const [tagError, setTagError] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);
  const [filter, setFilter] = useState<string | null>(null);

  const saved = typeof settings?.accountTag === 'string' ? settings.accountTag : '';
  const tag = draft ?? saved;
  const league = chars.state?.league ?? '';
  const account = chars.state?.account ?? '';
  const all = useMemo(() => chars.state?.characters ?? [], [chars.state]);
  const leagues = useMemo(() => leaguesOf(all), [all]);
  const picked = filter ?? (leagues.includes(league) ? league : ALL);
  const active = leagues.includes(picked) ? picked : ALL;
  const shown = filterByLeague(all, active);
  const options = [{ value: ALL, label: 'All leagues' }, ...leagues.map((l) => ({ value: l, label: l }))];

  const saveTag = async () => {
    const raw = tag.trim();
    const next = raw ? normalizeAccountTag(raw) : '';
    if (next === null) return setTagError('Enter an account tag such as Name#1234.');
    setTagError(null);
    await setSetting('accountTag', next);
    setDraft(null);
    setFilter(null);
  };
  const pick = async (ascendancy: string) => {
    const out = await api.invoke<Outcome<null>>('open-builds', ascendancy);
    setOpenError(out.ok ? null : out.error);
  };

  return (
    <Page title="Characters" sub="Classes and ascendancies, and the characters of your account">
      <Card
        title="Classes and ascendancies"
        hint={
          league
            ? `Pick an ascendancy to see its builds on poe.ninja for ${league}`
            : 'Pick an ascendancy to see its builds on poe.ninja'
        }
        testId="ap-page-classes"
      >
        <ClassGrid league={league} onPick={(a) => void pick(a)} />
        <Note text={openError} testId="ap-open-error" />
      </Card>
      <Card
        title="Your characters"
        count={account ? shown.length : undefined}
        hint={account ? updatedText(chars.state?.fetchedAt ?? null, now) : 'Not loaded yet'}
        testId="ap-page-characters"
        actions={
          <>
            <Select
              value={active}
              options={options}
              onChange={setFilter}
              width={200}
              disabled={leagues.length === 0}
              testId="ap-league"
            />
            <IconAction
              title="Refresh characters"
              onClick={chars.refresh}
              disabled={chars.loading || !account}
              testId="ap-refresh"
            >
              <RefreshRounded fontSize="small" />
            </IconAction>
          </>
        }
      >
        <Row label="Account tag" hint="Lists the public characters of this account from poe.ninja">
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
            <TextInput
              value={tag}
              onChange={(v) => {
                setDraft(v);
                setTagError(null);
              }}
              onEnter={() => void saveTag()}
              placeholder="Name#1234"
              maxLength={64}
              width={220}
              testId="ap-account"
            />
            <Button
              variant="contained"
              onClick={() => void saveTag()}
              disabled={draft === null || draft.trim() === saved}
              data-testid="ap-account-save"
            >
              Save
            </Button>
          </Box>
        </Row>
        <Note text={tagError ?? chars.error} testId="ap-page-error" />
        <Box sx={{ height: LIST_HEIGHT, overflowY: 'auto', mt: 1 }}>
          {chars.state && (
            <CharacterList
              characters={account ? shown : []}
              league={league}
              emptyText={
                !account
                  ? 'Enter your account tag to list your characters.'
                  : chars.loading
                    ? 'Loading characters'
                    : 'No public characters on this account.'
              }
            />
          )}
        </Box>
      </Card>
    </Page>
  );
}
