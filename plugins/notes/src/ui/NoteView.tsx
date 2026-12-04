import { Box, Checkbox, Typography } from '@mui/material';
import { IconView, useIcon } from '@divbelt/icons';
import { useMemo } from 'react';
import { parseBlocks, plainText, type Block, type Inline } from '../shared/markup';
import { NoteChart } from './NoteChart';

const LINE = 1.45;

/** A :key: icon from any pack; an unknown key stays as the text the user typed. */
function NoteIcon({ name, color }: { name: string; color: string | null }) {
  const icon = useIcon(name);
  if (!icon)
    return (
      <Box component="span" sx={{ color: color ?? undefined }}>
        {`:${name}:`}
      </Box>
    );
  return (
    <IconView
      icon={icon}
      label={name.replace(/^.*\//, '').replace(/_/g, ' ')}
      color={color}
      testId={`note-icon-${name.replace('/', '-')}`}
      sx={{ fontSize: '1.15em', verticalAlign: '-0.2em', mx: '0.05em' }}
    />
  );
}

/** Inline runs: bold and colored text, and :key: icons. */
export function InlineRuns({ runs }: { runs: readonly Inline[] }) {
  return (
    <>
      {runs.map((r, i) => {
        if (r.kind === 'icon') return <NoteIcon key={i} name={r.name} color={r.color} />;
        if (!r.bold && !r.color) return <span key={i}>{r.text}</span>;
        return (
          <Box
            component="span"
            key={i}
            data-testid={r.color ? 'note-color' : undefined}
            sx={{ fontWeight: r.bold ? 800 : undefined, color: r.color ?? undefined }}
          >
            {r.text}
          </Box>
        );
      })}
    </>
  );
}

const textSx = (right: boolean) =>
  ({
    fontSize: 'inherit',
    lineHeight: LINE,
    whiteSpace: 'pre-wrap',
    overflowWrap: 'anywhere',
    textAlign: right ? 'right' : 'left',
  }) as const;

const HEADING_SIZE = { 1: '1.35em', 2: '1.18em', 3: '1.04em' } as const;

/**
 * A note body drawn as blocks. In the overlay only checkboxes take the mouse (data-ek-hit);
 * `interactive` adds chart hover for the page preview.
 */
export function NoteView({
  body,
  right = false,
  interactive = false,
  onToggle,
}: {
  body: string;
  right?: boolean;
  interactive?: boolean;
  onToggle?: (line: number) => void;
}) {
  const blocks = useMemo(() => parseBlocks(body), [body]);
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column' }} data-testid="notes-lines">
      {blocks.map((b) => (
        <BlockView key={b.line} block={b} right={right} interactive={interactive} onToggle={onToggle} />
      ))}
    </Box>
  );
}

function BlockView({
  block: b,
  right,
  interactive,
  onToggle,
}: {
  block: Block;
  right: boolean;
  interactive: boolean;
  onToggle?: (line: number) => void;
}) {
  switch (b.kind) {
    case 'text':
      return (
        <Typography sx={{ ...textSx(right), minHeight: `${LINE}em` }}>
          <InlineRuns runs={b.inline} />
        </Typography>
      );
    case 'heading':
      return (
        <Typography
          data-testid={`note-h${b.level}`}
          sx={{
            ...textSx(right),
            fontSize: HEADING_SIZE[b.level],
            fontWeight: 800,
            lineHeight: 1.25,
            mt: '0.35em',
            mb: '0.15em',
            color: b.level === 3 ? 'text.secondary' : 'text.primary',
          }}
        >
          <InlineRuns runs={b.inline} />
        </Typography>
      );
    case 'divider':
      return (
        <Box
          data-testid="note-divider"
          sx={{ height: '1px', bgcolor: 'var(--ek-line-strong)', my: '0.6em' }}
        />
      );
    case 'check':
      return (
        <Box
          sx={{
            display: 'flex',
            flexDirection: right ? 'row-reverse' : 'row',
            alignItems: 'flex-start',
            gap: 0.5,
            minHeight: '1.9em',
            [right ? 'pr' : 'pl']: `${b.indent * 1.25}em`,
          }}
        >
          <Checkbox
            data-ek-hit
            size="small"
            checked={b.checked}
            disabled={!onToggle}
            onChange={() => onToggle?.(b.line)}
            sx={{ p: 0.25, flexShrink: 0 }}
            slotProps={{
              input: { 'aria-label': plainText(b.inline) || 'Checkbox' } as Record<string, string>,
            }}
          />
          <Typography
            sx={{
              ...textSx(right),
              pt: '0.15em',
              flex: 1,
              minWidth: 0,
              color: b.checked ? 'text.secondary' : 'text.primary',
              textDecoration: b.checked ? 'line-through' : 'none',
            }}
          >
            <InlineRuns runs={b.inline} />
          </Typography>
        </Box>
      );
    case 'table':
      return <TableView block={b} />;
    case 'chart':
      return <NoteChart chart={b.chart} interactive={interactive} />;
  }
}

function TableView({ block }: { block: Extract<Block, { kind: 'table' }> }) {
  const cell = {
    px: '0.6em',
    py: '0.3em',
    // a table cell's height is its minimum, so empty rows keep one line
    height: '2em',
    borderBottom: '1px solid var(--ek-line)',
    overflowWrap: 'anywhere',
    verticalAlign: 'top',
    fontVariantNumeric: 'tabular-nums',
  } as const;
  return (
    <Box sx={{ my: '0.4em', overflowX: 'auto' }}>
      <Box
        component="table"
        data-testid="note-table"
        sx={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.92em', lineHeight: 1.35 }}
      >
        {block.head && (
          <thead>
            <tr>
              {block.head.map((c, i) => (
                <Box
                  component="th"
                  key={i}
                  sx={{
                    ...cell,
                    textAlign: block.align[i],
                    fontWeight: 800,
                    color: 'text.secondary',
                    borderBottomColor: 'var(--ek-line-strong)',
                  }}
                >
                  <InlineRuns runs={c} />
                </Box>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {block.rows.map((row, r) => (
            <tr key={r}>
              {row.map((c, i) => (
                <Box component="td" key={i} sx={{ ...cell, textAlign: block.align[i] }}>
                  <InlineRuns runs={c} />
                </Box>
              ))}
            </tr>
          ))}
        </tbody>
      </Box>
    </Box>
  );
}
