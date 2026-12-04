import CloseRounded from '@mui/icons-material/CloseRounded';
import { Box, Dialog, Typography } from '@mui/material';
import { IconAction } from '@divbelt/ui';
import type { ReactNode } from 'react';

/** A dialog that closes with its X, Escape or a click outside. */
export function Modal({
  open,
  title,
  onClose,
  actions,
  children,
  width = 520,
  testId,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  actions?: ReactNode;
  children: ReactNode;
  width?: number;
  testId?: string;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      slotProps={{
        paper: { sx: { width, maxWidth: 'calc(100% - 32px)' }, ...({ 'data-testid': testId } as object) },
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 3, pt: 2.5, pb: 1, minHeight: 56 }}>
        <Typography variant="h3" noWrap sx={{ flex: 1, minWidth: 0 }}>
          {title}
        </Typography>
        <IconAction title="Close" onClick={onClose} testId="tl-modal-close">
          <CloseRounded fontSize="small" />
        </IconAction>
      </Box>
      <Box sx={{ px: 3, pb: 2, display: 'flex', flexDirection: 'column', gap: 1.5 }}>{children}</Box>
      {actions && (
        <Box sx={{ px: 3, pb: 2.5, display: 'flex', justifyContent: 'flex-end', gap: 1 }}>{actions}</Box>
      )}
    </Dialog>
  );
}

/** One line for an error or a note, in a fixed slot so the dialog never jumps. */
export function Note({
  text,
  tone = 'crit',
  testId,
}: {
  text: string | null;
  tone?: 'crit' | 'good' | 'dim';
  testId?: string;
}) {
  const color = tone === 'crit' ? 'var(--ek-crit)' : tone === 'good' ? 'var(--ek-good)' : 'text.secondary';
  return (
    <Typography
      variant="body2"
      noWrap
      sx={{ minHeight: 20, color }}
      data-testid={testId}
      title={text ?? undefined}
    >
      {text ?? ''}
    </Typography>
  );
}
