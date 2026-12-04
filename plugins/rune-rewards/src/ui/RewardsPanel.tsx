import CloseRounded from '@mui/icons-material/CloseRounded';
import { Box, CircularProgress, Typography } from '@mui/material';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import { IconAction, Trunc, usePlugin, usePluginData, useSettings } from '@divbelt/ui';
import type { ReactNode } from 'react';
import { badgeBox, cardPlace, LIST, listHeight } from '../shared/layout';
import { DEFAULT_SETTINGS, PLUGIN, REWARDS_PANEL, type RuneView, type ScanResult } from '../shared/types';
import { WindowLayer } from './frame';
import { Amount, bestFill, priceTitle, RewardList, Total } from './parts';

const PANEL_ID = `${PLUGIN}/${REWARDS_PANEL}`;
const MAX_LIST_ROWS = 12;
const STATUS_H = 96;

/** An overlay card with a title, an optional right side and a close button that takes the mouse. */
function OverlayCard({
  left,
  top,
  width,
  title,
  side,
  onClose,
  testId,
  children,
}: {
  left: number;
  top: number;
  width: number;
  title: string;
  side?: ReactNode;
  onClose: () => void;
  testId: string;
  children: ReactNode;
}) {
  return (
    <Box
      data-testid={testId}
      sx={{
        position: 'absolute',
        left,
        top,
        width,
        px: 1.5,
        pb: 1.5,
        bgcolor: 'var(--ek-overlay-surface)',
        border: 1,
        borderColor: 'var(--ek-line)',
        borderRadius: 'var(--ek-r-panel)',
        boxShadow: '0 12px 32px rgba(0,0,0,0.45)',
        color: 'text.primary',
        userSelect: 'none',
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: LIST.head - 8, pl: 1 }}>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Trunc variant="body2" sx={{ fontWeight: 800 }}>
            {title}
          </Trunc>
        </Box>
        {side}
        <Box data-ek-hit sx={{ display: 'flex' }}>
          <IconAction title="Close" onClick={onClose} testId="rune-close">
            <CloseRounded fontSize="small" />
          </IconAction>
        </Box>
      </Box>
      {children}
    </Box>
  );
}

/** Price badges right of each reward row and the best row lit up. */
function Badges({ scan }: { scan: ScanResult }) {
  const perRow = new Map<number, number>();
  return (
    <>
      {scan.rewards.map((r, i) => {
        const row = scan.rows[r.row];
        if (!row) return null;
        const n = perRow.get(r.row) ?? 0;
        perRow.set(r.row, n + 1);
        const b = badgeBox(row, n);
        return (
          <Box
            key={i}
            data-testid="rune-badge"
            data-best={r.best ? 'true' : undefined}
            title={priceTitle(r)}
            sx={{
              position: 'absolute',
              left: b.x,
              top: b.y,
              width: b.width,
              height: b.height,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              px: 1,
              borderRadius: 'var(--ek-r-inner)',
              bgcolor: r.best ? 'var(--ek-blood)' : 'var(--ek-overlay-surface)',
              color: r.display ? 'text.primary' : 'text.secondary',
              fontSize: 15,
              overflow: 'hidden',
            }}
          >
            {r.display ? (
              <Amount amount={r.display.amount} unit={r.display.unit} units={scan.units} size={20} />
            ) : (
              <Typography variant="caption" noWrap>
                {r.status === 'no-price' ? 'No price' : 'Unknown'}
              </Typography>
            )}
          </Box>
        );
      })}
      {scan.rewards
        .filter((r) => r.best)
        .map((r) => {
          const row = scan.rows[r.row];
          if (!row) return null;
          return (
            <Box
              key="best"
              data-testid="rune-best-row"
              sx={{
                position: 'absolute',
                left: row.x,
                top: row.y,
                width: row.width,
                height: row.height,
                borderRadius: 'var(--ek-r-inner)',
                bgcolor: bestFill(scan.highValue),
              }}
            />
          );
        })}
    </>
  );
}

/** The prices over the game: badges next to the reward rows and the ranked list beside them. */
export function RewardsPanel({ close, focusGame }: PanelProps) {
  const api = usePlugin(PLUGIN);
  const { data: view } = usePluginData<RuneView>(PLUGIN, 'view', [], ['changed']);
  const [settings] = useSettings(PLUGIN);
  const showList = typeof settings?.showList === 'boolean' ? settings.showList : DEFAULT_SETTINGS.showList;
  const shut = () => {
    void api.invoke('close').catch(() => close());
    focusGame();
  };

  return (
    <WindowLayer panelId={PANEL_ID} testId="rune-rewards-panel">
      {(frame) => {
        if (!view) return null;
        const size = { width: frame.width, height: frame.height };
        const scan = view.scan;
        const region = scan?.region ?? view.region;
        if (view.scanning) {
          const at = cardPlace(region, size, LIST.width, STATUS_H);
          return (
            <OverlayCard
              left={at.left}
              top={at.top}
              width={LIST.width}
              title="Reading the rewards"
              onClose={shut}
              testId="rune-scanning"
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, height: 32, px: 1 }}>
                <CircularProgress size={18} />
                <Typography variant="caption" color="text.secondary">
                  Reading the panel and looking up prices
                </Typography>
              </Box>
            </OverlayCard>
          );
        }
        if (!scan) return null;
        if (scan.status !== 'ok') {
          const at = cardPlace(region, size, LIST.width, STATUS_H);
          return (
            <OverlayCard
              left={at.left}
              top={at.top}
              width={LIST.width}
              title="No rewards found"
              onClose={shut}
              testId="rune-message"
            >
              <Typography
                variant="caption"
                component="div"
                color="text.secondary"
                sx={{
                  px: 1,
                  lineHeight: 1.4,
                  height: 34,
                  overflow: 'hidden',
                  display: '-webkit-box',
                  WebkitBoxOrient: 'vertical',
                  WebkitLineClamp: 2,
                }}
              >
                {scan.message}
              </Typography>
            </OverlayCard>
          );
        }
        const rows = Math.min(MAX_LIST_ROWS, scan.rewards.length);
        const at = cardPlace(region, size, LIST.width, listHeight(rows) + (scan.priceNote ? 28 : 0));
        return (
          <>
            <Badges scan={scan} />
            {showList && (
              <OverlayCard
                left={at.left}
                top={at.top}
                width={LIST.width}
                title="Rune rewards"
                side={<Total scan={scan} />}
                onClose={shut}
                testId="rune-list-card"
              >
                <RewardList scan={scan} max={MAX_LIST_ROWS} />
                {scan.priceNote && (
                  <Box sx={{ px: 1, pt: 1 }}>
                    <Trunc variant="caption" color="var(--ek-warn)">
                      {scan.priceNote}
                    </Trunc>
                  </Box>
                )}
              </OverlayCard>
            )}
          </>
        );
      }}
    </WindowLayer>
  );
}
