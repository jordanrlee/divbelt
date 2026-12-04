import HelpOutlineRounded from '@mui/icons-material/HelpOutlineRounded';
import { Box, IconButton, Tooltip, Typography, type SxProps, type Theme } from '@mui/material';
import type { ReactNode } from 'react';
import { RADIUS } from '../theme/tokens';
import { usePageHelp } from './page-help';

/** Text that wraps to at most `lines` lines, cuts with an ellipsis and shows the full text on hover. */
export function Trunc({
  children,
  sx,
  variant = 'body2',
  color,
  lines = 1,
}: {
  children: string;
  sx?: SxProps<Theme>;
  variant?: 'body1' | 'body2' | 'caption' | 'h3' | 'h4';
  color?: string;
  lines?: number;
}) {
  const clamp =
    lines > 1
      ? ({
          display: '-webkit-box',
          WebkitBoxOrient: 'vertical',
          WebkitLineClamp: lines,
          overflow: 'hidden',
          overflowWrap: 'anywhere',
        } as const)
      : // block display: a caption renders as an inline span, which ignores width and never shows an ellipsis
        ({ display: 'block' } as const);
  return (
    <Tooltip title={children} placement="top-start" enterDelay={600}>
      <Typography variant={variant} noWrap={lines === 1} sx={{ ...clamp, minWidth: 0, color, ...sx }}>
        {children}
      </Typography>
    </Tooltip>
  );
}

/** The page standard: title, one-line subtitle, actions and the help icon on the right, then content. */
export function Page({
  title,
  sub,
  actions,
  children,
}: {
  title: string;
  sub?: string;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  const help = usePageHelp();
  return (
    <Box
      sx={{ maxWidth: 1080, mx: 'auto', px: 4, py: 3, display: 'flex', flexDirection: 'column', gap: 2.5 }}
    >
      <Box component="header" sx={{ display: 'flex', alignItems: 'center', gap: 2, minHeight: 56 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="h2" noWrap>
            {title}
          </Typography>
          {sub && <Trunc color="text.secondary">{sub}</Trunc>}
        </Box>
        {actions && (
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexShrink: 0 }}>{actions}</Box>
        )}
        {help && (
          <Tooltip title="How to use this tool">
            <IconButton
              aria-label="How to use this tool"
              onClick={help}
              data-testid="page-help"
              sx={{ flexShrink: 0, mr: -1, color: 'text.secondary', '&:hover': { color: 'text.primary' } }}
            >
              <HelpOutlineRounded />
            </IconButton>
          </Tooltip>
        )}
      </Box>
      {children}
    </Box>
  );
}

/** Cards side by side: 1, 2, or a wide and a narrow column; stacks on narrow windows. */
export function CardGrid({ cols = 1, children }: { cols?: 1 | 2 | '2:1'; children: ReactNode }) {
  const template = cols === 1 ? '1fr' : cols === 2 ? '1fr 1fr' : '2fr 1fr';
  return (
    <Box
      sx={{
        display: 'grid',
        gap: 2,
        gridTemplateColumns: { xs: '1fr', md: template },
        alignItems: 'stretch',
      }}
    >
      {children}
    </Box>
  );
}

/** A card: head with title, count and one-line hint, actions on the right; body; optional foot. */
export function Card({
  title,
  count,
  hint,
  actions,
  foot,
  children,
  testId,
}: {
  title: string;
  count?: number;
  hint?: string;
  actions?: ReactNode;
  foot?: ReactNode;
  children?: ReactNode;
  testId?: string;
}) {
  return (
    <Box
      component="section"
      data-testid={testId}
      sx={{
        bgcolor: 'background.paper',
        borderRadius: `${RADIUS.panel}px`,
        border: 1,
        borderColor: 'divider',
        display: 'flex',
        flexDirection: 'column',
        minWidth: 0,
      }}
    >
      <Box
        component="header"
        sx={{ display: 'flex', alignItems: 'center', gap: 1.5, px: 2.5, pt: 2, pb: 1.5, minHeight: 64 }}
      >
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography variant="h3" noWrap>
            {title}
            {count !== undefined && (
              <Box
                component="span"
                sx={{ ml: 1, color: 'text.secondary', fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
              >
                {count}
              </Box>
            )}
          </Typography>
          {hint && <Trunc variant="caption">{hint}</Trunc>}
        </Box>
        {actions && (
          <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'center', flexShrink: 0 }}>{actions}</Box>
        )}
      </Box>
      {children !== undefined && children !== null && (
        <Box sx={{ px: 2.5, pb: 2.5, flex: 1, minWidth: 0 }}>{children}</Box>
      )}
      {foot && (
        <Box sx={{ px: 2.5, pt: 0.5, pb: 2, display: 'flex', gap: 1, justifyContent: 'flex-end' }}>
          {foot}
        </Box>
      )}
    </Box>
  );
}

export type Tone = 'good' | 'warn' | 'crit' | 'dim' | 'accent';

const TONE: Record<Tone, string> = {
  good: 'var(--ek-good)',
  warn: 'var(--ek-warn)',
  crit: 'var(--ek-crit)',
  dim: 'var(--ek-ash)',
  accent: 'var(--ek-bone)',
};

/** A small rounded tag; the tone colors its text, never an edge. */
export function Chip({
  tone = 'dim',
  title,
  children,
}: {
  tone?: Tone;
  title?: string;
  children: ReactNode;
}) {
  const chip = (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        height: 22,
        px: 1.25,
        borderRadius: 999,
        fontSize: 12,
        fontWeight: 700,
        whiteSpace: 'nowrap',
        color: TONE[tone],
        bgcolor: tone === 'accent' ? 'var(--ek-blood)' : 'var(--ek-obs3)',
      }}
    >
      {children}
    </Box>
  );
  return title ? <Tooltip title={title}>{chip}</Tooltip> : chip;
}

/** The line a list shows when it is empty. */
export function Empty({ children, fill = false }: { children: ReactNode; fill?: boolean }) {
  return (
    <Box
      sx={{
        // fill takes the whole height of a reserved area and centers the text in it
        ...(fill && { height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }),
        py: 3,
        px: 2,
        textAlign: 'center',
        color: 'text.secondary',
        fontSize: 13,
        bgcolor: 'var(--ek-well)',
        borderRadius: `${RADIUS.inner}px`,
      }}
    >
      {children}
    </Box>
  );
}

/** A plain dim sentence-case label above a group. */
export function Label({ children }: { children: ReactNode }) {
  return (
    <Typography variant="caption" component="div" sx={{ color: 'text.secondary', fontWeight: 700, mb: 0.75 }}>
      {children}
    </Typography>
  );
}
