import CloseRounded from '@mui/icons-material/CloseRounded';
import LaunchRounded from '@mui/icons-material/LaunchRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import { Box, Typography } from '@mui/material';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import { Empty, IconAction, Label, Trunc, usePlugin } from '@divbelt/ui';
import { useState } from 'react';
import { updatedText } from '../shared/characters';
import type { Outcome } from '../shared/types';
import { CharacterList, ClassGrid, Note, PLUGIN, useCharacters, useNow } from './parts';

/** The picker over the game: classes with their ascendancies, then the account's characters. */
export function PickerPanel({ close }: PanelProps) {
  const api = usePlugin(PLUGIN);
  const chars = useCharacters();
  const now = useNow();
  const [error, setError] = useState<string | null>(null);
  const league = chars.state?.league ?? '';
  const account = chars.state?.account ?? '';

  const pick = async (ascendancy: string) => {
    const out = await api.invoke<Outcome<null>>('open-builds', ascendancy);
    if (out.ok) close();
    else setError(out.error);
  };
  const openPage = () => {
    void api.invoke('open-page');
    close();
  };

  return (
    <Box
      data-testid="ap-panel"
      sx={{ display: 'flex', flexDirection: 'column', height: '100%', p: 2, gap: 1.5 }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minHeight: 44 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="h3" noWrap>
            Ascendancy picker
          </Typography>
          <Trunc variant="caption" color="text.secondary">
            {league
              ? `Pick an ascendancy to see its builds in ${league}`
              : 'Pick an ascendancy to see its builds'}
          </Trunc>
        </Box>
        <IconAction title="Open the Characters page" onClick={openPage} testId="ap-open-page">
          <LaunchRounded fontSize="small" />
        </IconAction>
        <IconAction title="Close" onClick={close} testId="ap-close">
          <CloseRounded fontSize="small" />
        </IconAction>
      </Box>

      <ClassGrid league={league} onPick={(a) => void pick(a)} />

      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 36, mt: 0.5 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Label>{account ? `Characters of ${account}` : 'Your characters'}</Label>
        </Box>
        <Typography
          variant="caption"
          data-testid="ap-updated"
          noWrap
          sx={{
            width: 150,
            textAlign: 'right',
            color: 'text.secondary',
            visibility: account ? 'visible' : 'hidden',
          }}
        >
          {chars.loading ? 'Loading' : updatedText(chars.state?.fetchedAt ?? null, now)}
        </Typography>
        <Box sx={{ visibility: account ? 'visible' : 'hidden' }}>
          <IconAction
            title="Refresh characters"
            onClick={chars.refresh}
            disabled={chars.loading || !account}
            testId="ap-refresh"
          >
            <RefreshRounded fontSize="small" />
          </IconAction>
        </Box>
      </Box>
      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
        {chars.state && !account ? (
          <Empty>Add your account tag on the Characters page to see your characters here.</Empty>
        ) : (
          chars.state && (
            <CharacterList
              characters={chars.state.characters}
              league={league}
              emptyText={chars.loading ? 'Loading characters' : 'No public characters on this account.'}
            />
          )
        )}
      </Box>
      <Note text={error ?? chars.error} testId="ap-panel-error" />
    </Box>
  );
}
