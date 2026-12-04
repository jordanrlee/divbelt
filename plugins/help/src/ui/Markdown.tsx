import { Box, Button, Link, Typography } from '@mui/material';
import { invoke } from '@divbelt/ui';
import { createContext, Fragment, useContext, useState, type ReactNode } from 'react';
import { hotkeyListIdsOf, hotkeyListOf, keyIdsOf, splitKeys } from '../shared/keys';
import { inlineText, safeHref, type Block, type Inline } from '../shared/markdown';
import { LiveKeys, useKeys } from './live-keys';

const CODE_SX = {
  fontFamily: 'var(--ek-mono)',
  fontSize: '0.92em',
  bgcolor: 'var(--ek-obs3)',
  borderRadius: '6px',
  px: 0.625,
  py: 0.125,
  overflowWrap: 'anywhere',
} as const;

const KEY_SX = {
  display: 'inline-block',
  fontWeight: 700,
  fontSize: '0.92em',
  color: 'text.primary',
  bgcolor: 'var(--ek-obs3)',
  borderRadius: '6px',
  px: 0.75,
  py: 0.125,
  whiteSpace: 'nowrap',
} as const;

/** Points at a control on the page; only a surface that can show the page gives a handler. */
const ShowContext = createContext<((testId: string) => boolean) | null>(null);

function ShowButton({ id }: { id: string }) {
  const show = useContext(ShowContext);
  const [missing, setMissing] = useState(false);
  if (!show) return null;
  return (
    <>
      {' '}
      <Button
        size="small"
        variant="outlined"
        data-testid={`guide-show-${id}`}
        onClick={() => {
          if (show(id)) return;
          setMissing(true);
          window.setTimeout(() => setMissing(false), 3000);
        }}
        sx={{ py: 0, px: 1, minHeight: 24, verticalAlign: 'baseline' }}
      >
        Show me
      </Button>
      {missing && (
        <Box component="span" role="status" sx={{ ml: 1, color: 'text.secondary', fontSize: '0.9em' }}>
          Not on this page right now.
        </Box>
      )}
    </>
  );
}

/** The key now bound to an action; the text names the action when the binding is unknown. */
function KeyChip({ id }: { id: string }) {
  const binding = useKeys()?.bindings.find((b) => b.id === id);
  if (!binding) return <>the hotkey</>;
  return (
    <Box component="kbd" sx={KEY_SX} data-testid={`guide-key-${id}`}>
      {binding.hotkey ?? 'no key set'}
    </Box>
  );
}

/** Every key of one tool, as the player set them. */
function KeyList({ pluginId }: { pluginId: string }) {
  const rows = useKeys()?.bindings.filter((b) => b.pluginId === pluginId) ?? [];
  if (rows.length === 0) return null;
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }} data-testid={`guide-keys-${pluginId}`}>
      {rows.map((b) => (
        <Box key={b.id} sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Box component="kbd" sx={{ ...KEY_SX, minWidth: 96, textAlign: 'center' }}>
            {b.hotkey ?? 'not set'}
          </Box>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            {b.label}
          </Typography>
        </Box>
      ))}
    </Box>
  );
}

function InlineView({ nodes }: { nodes: Inline[] }) {
  return (
    <>
      {nodes.map((n, k) => (
        <Fragment key={k}>{inlineNode(n)}</Fragment>
      ))}
    </>
  );
}

function inlineNode(n: Inline): ReactNode {
  switch (n.t) {
    case 'text':
      return splitKeys(n.v).map((p, k) =>
        typeof p === 'string' ? (
          <Fragment key={k}>{p}</Fragment>
        ) : 'key' in p ? (
          <KeyChip key={k} id={p.key} />
        ) : (
          <ShowButton key={k} id={p.show} />
        ),
      );
    case 'code':
      return (
        <Box component="code" sx={CODE_SX}>
          {n.v}
        </Box>
      );
    case 'strong':
      return (
        <Box component="strong" sx={{ fontWeight: 800, color: 'text.primary' }}>
          <InlineView nodes={n.c} />
        </Box>
      );
    case 'em':
      return (
        <Box component="em" sx={{ fontStyle: 'italic' }}>
          <InlineView nodes={n.c} />
        </Box>
      );
    case 'link': {
      const href = safeHref(n.href);
      if (!href) return <InlineView nodes={n.c} />;
      return (
        <Link
          href={href}
          title={href}
          underline="hover"
          sx={{ color: 'text.primary', fontWeight: 700, overflowWrap: 'anywhere', cursor: 'pointer' }}
          onClick={(e) => {
            e.preventDefault();
            void invoke('app:open-external', href);
          }}
        >
          <InlineView nodes={n.c} />
        </Link>
      );
    }
  }
}

const HEADING_VARIANT = { 1: 'h2', 2: 'h3', 3: 'h4' } as const;

function BlockView({ block }: { block: Block }) {
  switch (block.t) {
    case 'heading': {
      const variant = HEADING_VARIANT[block.level as 1 | 2 | 3] ?? 'h4';
      return (
        <Typography variant={variant} component={`h${Math.min(block.level + 1, 6)}` as 'h2'} sx={{ mt: 1.5 }}>
          <InlineView nodes={block.c} />
        </Typography>
      );
    }
    case 'para': {
      const listOf = hotkeyListOf(block);
      if (listOf) return <KeyList pluginId={listOf} />;
      return (
        <Typography variant="body2" component="p" sx={{ lineHeight: 1.65, color: 'text.secondary' }}>
          <InlineView nodes={block.c} />
        </Typography>
      );
    }
    case 'list':
      return (
        <Box
          component={block.ordered ? 'ol' : 'ul'}
          start={block.ordered && block.start !== 1 ? block.start : undefined}
          sx={{ m: 0, pl: 2.75, display: 'flex', flexDirection: 'column', gap: 0.75 }}
        >
          {block.items.map((it, k) => (
            <Typography
              key={k}
              component="li"
              variant="body2"
              sx={{ lineHeight: 1.65, color: 'text.secondary', pl: 0.25 }}
            >
              <InlineView nodes={it.c} />
              {it.sub.length > 0 && (
                <Box sx={{ mt: 0.75 }}>
                  {it.sub.map((b, j) => (
                    <BlockView key={j} block={b} />
                  ))}
                </Box>
              )}
            </Typography>
          ))}
        </Box>
      );
    case 'table':
      return (
        <Box sx={{ bgcolor: 'var(--ek-well)', borderRadius: 'var(--ek-r-inner)', overflowX: 'auto' }}>
          <Box component="table" sx={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr>
                {block.head.map((c, k) => (
                  <Box
                    component="th"
                    key={k}
                    sx={{
                      textAlign: block.align[k] ?? 'left',
                      color: 'text.secondary',
                      fontWeight: 700,
                      fontSize: 12,
                      px: 1.5,
                      py: 1,
                    }}
                  >
                    <InlineView nodes={c} />
                  </Box>
                ))}
              </tr>
            </thead>
            <tbody>
              {block.rows.map((row, r) => (
                <Box component="tr" key={r} sx={{ bgcolor: r % 2 === 0 ? 'var(--ek-obs1)' : 'transparent' }}>
                  {row.map((c, k) => (
                    <Box
                      component="td"
                      key={k}
                      sx={{
                        textAlign: block.align[k] ?? 'left',
                        px: 1.5,
                        py: 1,
                        verticalAlign: 'top',
                        lineHeight: 1.5,
                      }}
                    >
                      <InlineView nodes={c} />
                    </Box>
                  ))}
                </Box>
              ))}
            </tbody>
          </Box>
        </Box>
      );
    case 'code':
      return (
        <Box
          component="pre"
          sx={{
            m: 0,
            p: 1.5,
            bgcolor: 'var(--ek-well)',
            borderRadius: 'var(--ek-r-inner)',
            fontFamily: 'var(--ek-mono)',
            fontSize: 12,
            lineHeight: 1.5,
            overflowX: 'auto',
            color: 'text.secondary',
          }}
        >
          <code>{block.v}</code>
        </Box>
      );
    case 'rule':
      return <Box sx={{ height: '1px', bgcolor: 'var(--ek-line)', my: 1 }} />;
  }
}

const MORE = 'more details';

const isMore = (b: Block) =>
  b.t === 'heading' && b.level === 2 && inlineText(b.c).trim().toLowerCase() === MORE;

function Blocks({ blocks }: { blocks: Block[] }) {
  const more = blocks.findIndex(isMore);
  const shown = more < 0 ? blocks : blocks.slice(0, more);
  const folded = more < 0 ? [] : blocks.slice(more + 1);
  return (
    <>
      {shown.map((b, k) => (
        <BlockView key={k} block={b} />
      ))}
      {folded.length > 0 && (
        <Box component="details" data-testid="guide-more" sx={{ mt: 1 }}>
          <Box
            component="summary"
            sx={{ cursor: 'pointer', fontWeight: 700, fontSize: 13, color: 'text.primary', mb: 1.25 }}
          >
            More details
          </Box>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.25 }}>
            {folded.map((b, k) => (
              <BlockView key={k} block={b} />
            ))}
          </Box>
        </Box>
      )}
    </>
  );
}

/** Renders parsed Markdown with the theme; text is never read as HTML. Keys follow the player's hotkeys. */
export function Markdown({ blocks, onShow }: { blocks: Block[]; onShow?: (testId: string) => boolean }) {
  const body = (
    <Box
      sx={{ display: 'flex', flexDirection: 'column', gap: 1.25, minWidth: 0 }}
      data-testid="help-markdown"
    >
      <ShowContext.Provider value={onShow ?? null}>
        <Blocks blocks={blocks} />
      </ShowContext.Provider>
    </Box>
  );
  const live = keyIdsOf(blocks).length > 0 || hotkeyListIdsOf(blocks).length > 0;
  return live ? <LiveKeys>{body}</LiveKeys> : body;
}
