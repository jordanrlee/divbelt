import CloseRounded from '@mui/icons-material/CloseRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import FileOpenRounded from '@mui/icons-material/FileOpenRounded';
import { Box, Button, Dialog, Typography } from '@mui/material';
import { Empty, IconAction, TextInput, Trunc } from '@divbelt/ui';
import { useRef, useState, type ReactNode } from 'react';
import { NAME_MAX, type CompactNode, type SavedPlan } from '../shared/types';
import { KIND_LABEL } from './TreeCanvas';

/** A list box of fixed height that scrolls inside, so the page never moves. */
export function ListBox({
  height,
  children,
  testId,
}: {
  height: number;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <Box
      data-testid={testId}
      sx={{ height, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 0.5, pr: 0.5 }}
    >
      {children}
    </Box>
  );
}

const rowSx = {
  display: 'flex',
  alignItems: 'center',
  gap: 1,
  flexShrink: 0,
  px: 1.5,
  borderRadius: 'var(--ek-r-inner)',
  bgcolor: 'var(--ek-well)',
} as const;

/** One search hit: name and kind; a click centres the view on it. */
export function ResultRow({
  node,
  onPick,
}: {
  node: Pick<CompactNode, 'id' | 'name' | 'kind' | 'stats'>;
  onPick: () => void;
}) {
  return (
    <Box
      role="button"
      tabIndex={0}
      onClick={onPick}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onPick())}
      data-testid={`tree-result-${node.id}`}
      sx={{
        ...rowSx,
        height: 48,
        cursor: 'pointer',
        outline: 'none',
        '&:hover, &:focus-visible': { bgcolor: 'var(--ek-obs3)' },
      }}
    >
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Trunc sx={{ fontWeight: 700 }}>{node.name || KIND_LABEL[node.kind]}</Trunc>
        <Trunc variant="caption" color="text.secondary">
          {[KIND_LABEL[node.kind], ...node.stats].join(', ')}
        </Trunc>
      </Box>
    </Box>
  );
}

/** One stat line of the summary with how many nodes give it. */
export function StatRow({ stat, count }: { stat: string; count: number }) {
  return (
    <Box sx={{ ...rowSx, height: 32 }}>
      <Box sx={{ flex: 1, minWidth: 0 }}>
        <Trunc>{stat}</Trunc>
      </Box>
      <Typography
        variant="caption"
        sx={{
          width: 40,
          flexShrink: 0,
          textAlign: 'right',
          color: 'text.secondary',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {count > 1 ? `x${count}` : ''}
      </Typography>
    </Box>
  );
}

/** A dim label with a value in a fixed slot on the right. */
export function Fact({ label, value, testId }: { label: string; value: string; testId?: string }) {
  return (
    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 28 }}>
      <Typography variant="body2" noWrap sx={{ color: 'text.secondary', flexShrink: 0 }}>
        {label}
      </Typography>
      <Box sx={{ flex: 1, minWidth: 0, textAlign: 'right' }}>
        <Typography
          variant="body2"
          noWrap
          data-testid={testId}
          sx={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
        >
          {value}
        </Typography>
      </Box>
    </Box>
  );
}

/** The saved plans with load, rename and delete; delete asks first. */
export function PlansList({
  plans,
  current,
  describe,
  onLoad,
  onRename,
  onRemove,
}: {
  plans: SavedPlan[];
  current: string | null;
  describe: (p: SavedPlan) => string;
  onLoad: (p: SavedPlan) => void;
  onRename: (p: SavedPlan, name: string) => void;
  onRemove: (p: SavedPlan) => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [doomed, setDoomed] = useState<SavedPlan | null>(null);
  const cancelled = useRef(false);

  const commit = (p: SavedPlan) => {
    setEditing(null);
    if (cancelled.current) return;
    if (draft.trim() && draft.trim() !== p.name) onRename(p, draft);
  };

  return (
    <>
      {plans.length === 0 ? (
        <Box sx={{ height: 280 }}>
          <Empty fill>No saved plans yet. Plan a tree, then press Save plan.</Empty>
        </Box>
      ) : (
        <ListBox height={280} testId="tree-plans">
          {plans.map((p) => (
            <Box
              key={p.id}
              data-testid={`tree-plan-${p.name}`}
              sx={{ ...rowSx, height: 52, bgcolor: p.id === current ? 'var(--ek-obs3)' : 'var(--ek-well)' }}
            >
              <Box sx={{ flex: 1, minWidth: 0 }}>
                {editing === p.id ? (
                  <Box
                    onBlur={() => commit(p)}
                    onKeyDown={(e) => {
                      if (e.key !== 'Escape') return;
                      e.stopPropagation();
                      cancelled.current = true;
                      setEditing(null);
                    }}
                  >
                    <TextInput
                      value={draft}
                      onChange={setDraft}
                      onEnter={() => commit(p)}
                      maxLength={NAME_MAX}
                      width="100%"
                      testId="tree-plan-name-input"
                    />
                  </Box>
                ) : (
                  <>
                    <Trunc sx={{ fontWeight: 700 }}>{p.name}</Trunc>
                    <Trunc variant="caption" color="text.secondary">
                      {describe(p)}
                    </Trunc>
                  </>
                )}
              </Box>
              <IconAction
                title="Load into the planner"
                onClick={() => onLoad(p)}
                testId={`tree-plan-load-${p.name}`}
              >
                <FileOpenRounded fontSize="small" />
              </IconAction>
              <IconAction
                title="Rename"
                onClick={() => {
                  cancelled.current = false;
                  setDraft(p.name);
                  setEditing(p.id);
                }}
                testId={`tree-plan-rename-${p.name}`}
              >
                <EditRounded fontSize="small" />
              </IconAction>
              <IconAction title="Delete" onClick={() => setDoomed(p)} testId={`tree-plan-delete-${p.name}`}>
                <DeleteOutlineRounded fontSize="small" />
              </IconAction>
            </Box>
          ))}
        </ListBox>
      )}
      <Dialog open={doomed !== null} onClose={() => setDoomed(null)} maxWidth="xs" fullWidth>
        <Box sx={{ p: 3, display: 'flex', flexDirection: 'column', gap: 2 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Typography variant="h3" sx={{ flex: 1 }} noWrap>
              Delete this plan?
            </Typography>
            <IconAction title="Close" onClick={() => setDoomed(null)}>
              <CloseRounded fontSize="small" />
            </IconAction>
          </Box>
          <Typography variant="body2" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>
            {doomed ? `${doomed.name} goes away for good.` : ''}
          </Typography>
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
            <Button variant="outlined" onClick={() => setDoomed(null)}>
              Keep
            </Button>
            <Button
              variant="contained"
              data-testid="tree-plan-delete-confirm"
              onClick={() => {
                const p = doomed;
                setDoomed(null);
                if (p) onRemove(p);
              }}
            >
              Delete
            </Button>
          </Box>
        </Box>
      </Dialog>
    </>
  );
}
