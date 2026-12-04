import { Box, Button, Typography } from '@mui/material';
import type { UpdateState } from '@divbelt/plugin-api/ui';
import { invoke, useLive } from '@divbelt/ui';

/** The update state from the main process, kept current. */
export function useUpdateState(): UpdateState | null {
  return useLive(
    () => invoke('update:get'),
    'update:state',
    (s) => s,
  );
}

/** Offers a restart once a new version has downloaded; shows nothing before that. */
export function UpdateReady() {
  const state = useUpdateState();
  if (!state?.ready) return null;
  return (
    <Box
      data-testid="update-ready"
      sx={{
        mt: 1,
        p: 1.5,
        borderRadius: 'var(--ek-r-inner)',
        border: '1px solid var(--ek-line-strong)',
        bgcolor: 'var(--ek-well)',
      }}
    >
      <Typography variant="body2" sx={{ fontWeight: 700 }}>
        Update ready
      </Typography>
      <Typography variant="caption" component="p" sx={{ pb: 1 }}>
        Version {state.ready} installs when you quit.
      </Typography>
      <Button
        variant="contained"
        size="small"
        fullWidth
        onClick={() => void invoke('update:install')}
        data-testid="update-restart"
      >
        Restart now
      </Button>
    </Box>
  );
}
