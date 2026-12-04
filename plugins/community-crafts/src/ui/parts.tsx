import CloseRounded from '@mui/icons-material/CloseRounded';
import StarBorderRounded from '@mui/icons-material/StarBorderRounded';
import StarRounded from '@mui/icons-material/StarRounded';
import { Box, Button, Dialog, IconButton, Tooltip, Typography } from '@mui/material';
import { IconAction, Trunc } from '@divbelt/ui';
import type { ReactNode } from 'react';

export const PLUGIN = 'community-crafts';

/** Paper props shared by every dialog of the plugin. */
export const dialogPaper = (width: number, testId: string) => ({
  paper: {
    sx: { borderRadius: 'var(--ek-r-panel)', width, maxWidth: 'calc(100% - 32px)' },
    ...({ 'data-testid': testId } as object),
  },
});

/** A dialog title row with the X button. */
export function DialogHead({
  title,
  onClose,
  testId,
}: {
  title: string;
  onClose: () => void;
  testId?: string;
}) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 3, pt: 2.5, pb: 1, minHeight: 56 }}>
      <Typography variant="h3" noWrap sx={{ flex: 1, minWidth: 0 }}>
        {title}
      </Typography>
      <IconAction title="Close" onClick={onClose} testId={testId}>
        <CloseRounded fontSize="small" />
      </IconAction>
    </Box>
  );
}

/** Asks before a destructive action; closes with X, Escape and a click outside. */
export function ConfirmDialog({
  open,
  title,
  text,
  action,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  text: string;
  action: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog open={open} onClose={onClose} slotProps={dialogPaper(420, 'cc-confirm')}>
      <DialogHead title={title} onClose={onClose} />
      <Box sx={{ px: 3, pb: 2.5 }}>
        <Trunc color="text.secondary" lines={2}>
          {text}
        </Trunc>
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 2.5 }}>
          <Button variant="outlined" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="contained" color="error" onClick={onConfirm} data-testid="cc-confirm-ok">
            {action}
          </Button>
        </Box>
      </Box>
    </Dialog>
  );
}

/** Five stars; a click on the current rating clears it. */
export function Stars({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center' }} data-testid="cc-stars">
      {[1, 2, 3, 4, 5].map((n) => {
        const on = value !== null && n <= value;
        return (
          <Tooltip key={n} title={value === n ? 'Clear the rating' : `Rate ${n} of 5`}>
            <IconButton
              size="small"
              aria-label={`Rate ${n} of 5`}
              onClick={() => onChange(value === n ? null : n)}
              sx={{ color: on ? 'var(--ek-item-currency)' : 'text.secondary', p: 0.5 }}
            >
              {on ? <StarRounded fontSize="small" /> : <StarBorderRounded fontSize="small" />}
            </IconButton>
          </Tooltip>
        );
      })}
    </Box>
  );
}

/** A section with a dim label above it. */
export function Section({
  label,
  children,
  testId,
}: {
  label: string;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <Box data-testid={testId}>
      <Typography
        variant="caption"
        component="div"
        sx={{ color: 'text.secondary', fontWeight: 700, mb: 0.75, height: 18 }}
      >
        {label}
      </Typography>
      {children}
    </Box>
  );
}

/** "1 Dec 2026" from an ISO date. */
export function shortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export const stepsText = (n: number): string => (n === 1 ? '1 step' : `${n} steps`);

export const errorText = (e: unknown): string => (e instanceof Error ? e.message : String(e));
