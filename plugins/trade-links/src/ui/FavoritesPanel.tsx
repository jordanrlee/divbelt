import CloseRounded from '@mui/icons-material/CloseRounded';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import { Box, ButtonBase, Tooltip, Typography } from '@mui/material';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import { Empty, IconAction, Trunc, usePlugin, usePluginData } from '@divbelt/ui';
import { useState } from 'react';
import type { Outcome, TradeLink } from '../shared/types';
import { linkLeague } from '../shared/url';
import { Note } from './Modal';
import { PLUGIN } from './plugin';

/** Favorite links over the game: one click opens a link in the browser. */
export function FavoritesPanel({ close }: PanelProps) {
  const api = usePlugin(PLUGIN);
  const favs = usePluginData<TradeLink[]>(PLUGIN, 'favorites', [], ['changed']);
  const [error, setError] = useState<string | null>(null);
  const open = async (id: number) => {
    const out = await api.invoke<Outcome<null>>('open-link', id);
    if (out.ok) close();
    else setError(out.error);
  };

  return (
    <Box
      sx={{ display: 'flex', flexDirection: 'column', height: '100%', p: 2, gap: 1.5 }}
      data-testid="tl-favorites-panel"
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minHeight: 36 }}>
        <Typography variant="h3" noWrap sx={{ flex: 1, minWidth: 0 }}>
          Favorite trade links
        </Typography>
        <IconAction title="Close" onClick={close} testId="tl-favorites-close">
          <CloseRounded fontSize="small" />
        </IconAction>
      </Box>
      <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }} data-testid="tl-favorites">
        {favs.data && favs.data.length === 0 && (
          <Empty>Star a link on the Trade links page to see it here.</Empty>
        )}
        {favs.data?.map((l) => (
          <Tooltip key={l.id} title="Open on trade site" placement="left" enterDelay={600}>
            <ButtonBase
              onClick={() => void open(l.id)}
              data-testid="tl-favorite"
              sx={{
                width: '100%',
                height: 48,
                px: 1.5,
                gap: 1.5,
                justifyContent: 'flex-start',
                textAlign: 'left',
                borderRadius: 'var(--ek-r-inner)',
                '&:hover, &.Mui-focusVisible': { bgcolor: 'var(--ek-obs3)' },
              }}
            >
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Trunc variant="body2" sx={{ fontWeight: 700 }}>
                  {l.name}
                </Trunc>
                <Trunc variant="caption">{linkLeague(l.url) ?? ''}</Trunc>
              </Box>
              <OpenInNewRounded fontSize="small" sx={{ color: 'text.secondary', flexShrink: 0 }} />
            </ButtonBase>
          </Tooltip>
        ))}
      </Box>
      <Note text={error ?? favs.error} />
    </Box>
  );
}
