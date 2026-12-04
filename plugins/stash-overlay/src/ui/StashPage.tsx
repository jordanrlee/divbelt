import CloseRounded from '@mui/icons-material/CloseRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import RestartAltRounded from '@mui/icons-material/RestartAltRounded';
import VisibilityRounded from '@mui/icons-material/VisibilityRounded';
import { Box, Button, Dialog, Typography } from '@mui/material';
import type { PageProps } from '@divbelt/plugin-api/ui';
import {
  Card,
  CardGrid,
  Chip,
  IconAction,
  Page,
  Row,
  Select,
  Trunc,
  usePlugin,
  usePluginData,
  useSettings,
} from '@divbelt/ui';
import { useEffect, useRef, useState, type RefObject } from 'react';
import {
  DEFAULT_SETTINGS,
  isSpecialTab,
  PLUGIN,
  TAB_OPTIONS,
  tabLabel,
  type HighlightResult,
  type OverlayView,
} from '../shared/types';
import { GridLayer } from './GridLayer';

const PREVIEW = 300;
const PAD = 14;

const dialogPaper = { paper: { sx: { borderRadius: 'var(--ek-r-panel)', p: 2.5 } } };
const px = (v: number) => String(Math.round(v));

/** The Stash overlay page: tab type, calibration, slot maps and a test highlight with a preview. */
export function StashPage(_props: PageProps) {
  const api = usePlugin(PLUGIN);
  const { data: view } = usePluginData<OverlayView>(PLUGIN, 'view', [], ['changed']);
  const [clearing, setClearing] = useState(false);
  const [message, setMessage] = useState('');
  const special = view ? isSpecialTab(view.tab) : false;

  const test = () => {
    void api.invoke<HighlightResult>('test-highlight').then((r) => setMessage(r.ok ? '' : r.error));
  };

  return (
    <Page
      title="Stash overlay"
      sub="A grid over your stash tab that shows cells and lights them up"
      actions={
        <IconAction
          title="Show or hide the stash grid"
          onClick={() => void api.invoke('toggle-panel')}
          testId="stash-toggle"
        >
          <VisibilityRounded fontSize="small" />
        </IconAction>
      }
    >
      <CardGrid cols="2:1">
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 }}>
          <Card title="Tab" hint="Pick the kind of tab you have open in the game">
            <Row label="Tab type" hint="Special tabs use the slot map you draw">
              <Select
                value={view?.tab ?? 'normal'}
                options={TAB_OPTIONS}
                onChange={(v) => {
                  setMessage('');
                  void api.invoke('set-tab', v);
                }}
                testId="stash-tab-type"
              />
            </Row>
          </Card>
          <Card
            title="Calibration"
            hint="Fit the grid to the stash in the game, once per window size"
            actions={
              <IconAction
                title="Reset to the default"
                onClick={() => void api.invoke('reset-area')}
                disabled={!view?.calibrated}
                testId="stash-reset-area"
              >
                <RestartAltRounded fontSize="small" />
              </IconAction>
            }
          >
            <Row label="Game window" hint="The calibration is saved for this size">
              <Typography
                variant="body2"
                sx={{ fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}
                data-testid="stash-window-size"
              >
                {view ? `${px(view.size.width)} x ${px(view.size.height)}` : ''}
              </Typography>
            </Row>
            <Row
              label="Tab area"
              hint={
                view
                  ? `At ${px(view.area.x)}, ${px(view.area.y)}, ${px(view.area.width)} x ${px(view.area.height)} px`
                  : ''
              }
            >
              <Box
                sx={{ width: 96, display: 'flex', justifyContent: 'flex-end' }}
                data-testid="stash-area-state"
              >
                {view && (
                  <Chip tone={view.calibrated ? 'good' : 'dim'}>
                    {view.calibrated ? 'Calibrated' : 'Default'}
                  </Chip>
                )}
              </Box>
            </Row>
            <Row label="Calibrate" hint="Shows the grid over the game with corners to drag">
              <Button
                variant="contained"
                onClick={() => void api.invoke('set-mode', 'calibrate')}
                data-testid="stash-calibrate"
              >
                Calibrate
              </Button>
            </Row>
            <Box sx={{ visibility: special ? 'visible' : 'hidden' }} data-testid="stash-slots-row">
              <Row
                label="Slots"
                hint={
                  special && view
                    ? `${view.slots.length} ${view.slots.length === 1 ? 'slot' : 'slots'} on the ${tabLabel(view.tab).toLowerCase()}`
                    : 'No slots'
                }
              >
                <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                  <IconAction
                    title="Clear all slots"
                    onClick={() => setClearing(true)}
                    disabled={!special || !view?.slots.length}
                    testId="stash-clear-slots"
                  >
                    <DeleteOutlineRounded fontSize="small" />
                  </IconAction>
                  <Button
                    variant="outlined"
                    onClick={() => void api.invoke('set-mode', 'slots')}
                    disabled={!special}
                    data-testid="stash-edit-slots"
                  >
                    Edit slots
                  </Button>
                </Box>
              </Row>
            </Box>
          </Card>
        </Box>
        <Card
          title="Test"
          hint="Light up the corner cells to check the fit"
          foot={
            <>
              <Button
                variant="outlined"
                onClick={() => void api.invoke('clear-highlights')}
                data-testid="stash-clear"
              >
                Clear
              </Button>
              <Button variant="contained" onClick={test} data-testid="stash-test">
                Test highlight
              </Button>
            </>
          }
        >
          {view && <Preview view={view} />}
          <Box sx={{ height: 20, mt: 1 }}>
            <Trunc variant="caption" color="var(--ek-warn)">
              {message}
            </Trunc>
          </Box>
        </Card>
      </CardGrid>
      <Dialog open={clearing} onClose={() => setClearing(false)} slotProps={dialogPaper}>
        <Box sx={{ width: 360 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
            <Typography variant="h3" sx={{ flex: 1 }} noWrap>
              Clear slots
            </Typography>
            <IconAction title="Close" onClick={() => setClearing(false)}>
              <CloseRounded fontSize="small" />
            </IconAction>
          </Box>
          <Typography variant="body2" color="text.secondary">
            {view ? `Delete every slot of the ${tabLabel(view.tab).toLowerCase()}?` : ''}
          </Typography>
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 2.5 }}>
            <Button variant="outlined" onClick={() => setClearing(false)}>
              Cancel
            </Button>
            <Button
              variant="contained"
              color="error"
              onClick={() => {
                setClearing(false);
                void api.invoke('clear-slots');
              }}
              data-testid="stash-confirm-clear"
            >
              Clear
            </Button>
          </Box>
        </Box>
      </Dialog>
    </Page>
  );
}

/** The current tab drawn small, with its highlights, as the overlay shows it. */
function Preview({ view }: { view: OverlayView }) {
  const [settings] = useSettings(PLUGIN);
  const strength =
    typeof settings?.lineStrength === 'number' ? settings.lineStrength : DEFAULT_SETTINGS.lineStrength;
  const box = useRef<HTMLDivElement>(null);
  const size = useFitWidth(box, PREVIEW);
  const inner = size - 2 * PAD;
  const k = inner / Math.max(view.area.width, view.area.height);
  const w = view.area.width * k;
  const h = view.area.height * k;
  const area = { x: PAD + (inner - w) / 2, y: PAD + (inner - h) / 2, width: w, height: h };
  const dpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
  return (
    <Box ref={box} sx={{ width: '100%' }}>
      <Box
        data-testid="stash-preview"
        sx={{
          position: 'relative',
          width: size,
          height: size,
          mx: 'auto',
          bgcolor: 'var(--ek-well)',
          borderRadius: 'var(--ek-r-inner)',
          overflow: 'hidden',
        }}
      >
        <GridLayer
          width={size}
          height={size}
          area={area}
          tab={view.tab}
          slots={view.slots}
          highlights={view.highlights}
          dpr={dpr}
          lines
          lineOpacity={Math.max(0.25, strength / 100)}
        />
        {isSpecialTab(view.tab) && view.slots.length === 0 && (
          <Typography
            variant="caption"
            sx={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'text.secondary',
              px: 4,
              textAlign: 'center',
            }}
          >
            No slots yet. Use Edit slots to draw them over the game.
          </Typography>
        )}
      </Box>
    </Box>
  );
}

/** The width of the element, capped at `max`; `max` until the first measure. */
function useFitWidth(ref: RefObject<HTMLElement | null>, max: number): number {
  const [width, setWidth] = useState(max);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const fit = () => setWidth(Math.max(120, Math.min(max, Math.floor(el.clientWidth))));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, max]);
  return width;
}
