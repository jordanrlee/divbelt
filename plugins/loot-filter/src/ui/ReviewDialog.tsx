import { Box, Button, Dialog, Typography } from '@mui/material';
import { Chip, Empty, usePlugin } from '@divbelt/ui';
import { useEffect, useState } from 'react';
import type { DiffRow, Review } from '../shared/types';
import { DialogHead, dialogPaper, errorText, PLUGIN, VirtualList } from './parts';

const ROW = 22;
const NUM_W = 52;

const ROW_STYLE: Record<string, { sign: string; color: string; bg: string }> = {
  added: { sign: '+', color: 'var(--ek-good)', bg: 'color-mix(in srgb, var(--ek-good) 10%, transparent)' },
  removed: { sign: '-', color: 'var(--ek-crit)', bg: 'color-mix(in srgb, var(--ek-crit) 10%, transparent)' },
  context: { sign: ' ', color: 'var(--ek-ash)', bg: 'transparent' },
};

function Line({ row }: { row: DiffRow }) {
  if (row.kind === 'gap')
    return (
      <Box
        sx={{
          height: ROW,
          display: 'flex',
          alignItems: 'center',
          px: 1,
          color: 'text.secondary',
          fontSize: 12,
        }}
      >
        {`${row.hidden} unchanged lines`}
      </Box>
    );
  const s = ROW_STYLE[row.kind]!;
  const num = (n: number | null) => (
    <Box
      component="span"
      sx={{ width: NUM_W, flexShrink: 0, textAlign: 'right', pr: 1, color: 'var(--ek-ash-dim)' }}
    >
      {n ?? ''}
    </Box>
  );
  return (
    <Box
      data-testid={`loot-filter-diff-${row.kind}`}
      sx={{
        height: ROW,
        display: 'flex',
        alignItems: 'center',
        fontFamily: 'var(--ek-mono)',
        fontSize: 12,
        whiteSpace: 'pre',
        bgcolor: s.bg,
      }}
    >
      {num(row.old)}
      {num(row.new)}
      <Box component="span" sx={{ width: 16, flexShrink: 0, color: s.color }}>
        {s.sign}
      </Box>
      <Box
        component="span"
        sx={{
          flex: 1,
          minWidth: 0,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          color: s.color,
          tabSize: 4,
        }}
      >
        {row.text}
      </Box>
    </Box>
  );
}

/** Shows the line diff of the managed file and writes it only after the user confirms. */
export function ReviewDialog(props: {
  open: boolean;
  folder: string | null;
  onClose: () => void;
  onWritten: (name: string) => void;
}) {
  return (
    <Dialog open={props.open} onClose={props.onClose} maxWidth="lg" slotProps={dialogPaper}>
      {props.open && <ReviewBody {...props} />}
    </Dialog>
  );
}

function ReviewBody({
  folder,
  onClose,
  onWritten,
}: {
  folder: string | null;
  onClose: () => void;
  onWritten: (name: string) => void;
}) {
  const api = usePlugin(PLUGIN);
  const [review, setReview] = useState<Review | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [invoke] = useState(() => api.invoke);
  useEffect(() => {
    let alive = true;
    invoke<Review>('review').then(
      (r) => alive && setReview(r),
      (e: unknown) => alive && setError(errorText(e)),
    );
    return () => {
      alive = false;
    };
  }, [invoke]);

  const write = async () => {
    if (!review) return;
    setBusy(true);
    try {
      const name = await api.invoke<string>('write', review.hash);
      onWritten(name);
      onClose();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const upToDate = review !== null && review.against === 'managed' && review.rows.length === 0;
  const note =
    error ??
    review?.blocked ??
    (upToDate
      ? 'The managed file is up to date.'
      : review
        ? review.against === 'base'
          ? 'Compared with the base filter. Your own filter files stay as they are.'
          : 'Compared with the managed file on disk. Your own filter files stay as they are.'
        : 'Comparing');

  return (
    <>
      <Box sx={{ width: 880, maxWidth: '100%' }} data-testid="loot-filter-review">
        <DialogHead
          title="Review changes"
          sub={review ? `Writes "${review.target}"${folder ? ` in ${folder}` : ''}` : undefined}
          onClose={onClose}
        />
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 32, mb: 1 }}>
          <Chip tone="good">{`${review?.added ?? 0} added`}</Chip>
          <Chip tone="crit">{`${review?.removed ?? 0} removed`}</Chip>
          <Typography
            variant="body2"
            noWrap
            sx={{
              flex: 1,
              minWidth: 0,
              color: error || review?.blocked ? 'var(--ek-crit)' : 'text.secondary',
            }}
          >
            {note}
          </Typography>
        </Box>
        <Box sx={{ bgcolor: 'var(--ek-well)', borderRadius: 'var(--ek-r-inner)', py: 1 }}>
          {review && review.rows.length === 0 ? (
            <Box sx={{ height: 440, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Empty>No line changes.</Empty>
            </Box>
          ) : (
            <VirtualList
              items={review?.rows ?? []}
              rowHeight={ROW}
              height={440}
              testId="loot-filter-diff"
              render={(r) => <Line row={r} />}
            />
          )}
        </Box>
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 2 }}>
          <Button variant="outlined" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="contained"
            onClick={() => void write()}
            disabled={!review || !!review.blocked || upToDate || busy}
            data-testid="loot-filter-write"
          >
            Write filter
          </Button>
        </Box>
      </Box>
    </>
  );
}
