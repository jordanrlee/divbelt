import CloseRounded from '@mui/icons-material/CloseRounded';
import { Box, Button, Modal, Typography } from '@mui/material';
import type { AppLayerProps } from '@divbelt/plugin-api/ui';
import { IconAction, invoke } from '@divbelt/ui';
import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import {
  holeFor,
  placeCard,
  startsOnLaunch,
  TOUR_CLOSED,
  TOUR_STEPS,
  tourReducer,
  type Box as Rect,
  type TourAction,
  type TourInfo,
  type TourState,
} from '../shared/tour';
import { useTourRequests } from './tour-store';

const CARD = { width: 360, height: 208 } as const;
const MOVE = '0.18s ease';

const sameRect = (a: Rect | null, b: Rect | null) =>
  a === b || (!!a && !!b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height);

const viewSize = () => ({ width: window.innerWidth, height: window.innerHeight });

/** The first-run tour of the app window; it starts once by itself and again from the Help page. */
export function TourLayer({ pluginId, page, navigate }: AppLayerProps) {
  const [state, dispatch] = useReducer((s: TourState, a: TourAction) => tourReducer(s, a), TOUR_CLOSED);
  const requests = useTourRequests();
  const handled = useRef(requests);
  const pageRef = useRef(page);
  const navRef = useRef(navigate);
  useEffect(() => {
    pageRef.current = page;
    navRef.current = navigate;
  });

  useEffect(() => {
    let alive = true;
    invoke('plugin:invoke', pluginId, 'tour', []).then(
      (info) =>
        alive && startsOnLaunch((info as TourInfo | null)?.seen) && dispatch({ type: 'start', from: null }),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [pluginId]);

  useEffect(() => {
    if (requests === handled.current) return;
    handled.current = requests;
    dispatch({ type: 'start', from: pageRef.current });
  }, [requests]);

  // ending the tour in any way stores it as seen and goes back to where a restart began
  const wasOpen = useRef(false);
  useEffect(() => {
    if (state.open) wasOpen.current = true;
    else if (wasOpen.current) {
      wasOpen.current = false;
      void invoke('plugin:invoke', pluginId, 'tour-seen', []).catch(() => undefined);
      if (state.returnTo && state.returnTo !== pageRef.current) navRef.current(state.returnTo);
    }
  }, [state.open, state.returnTo, pluginId]);

  const step = TOUR_STEPS[state.step] ?? TOUR_STEPS[0]!;
  useEffect(() => {
    if (state.open && step.page && pageRef.current !== step.page) navRef.current(step.page);
  }, [state.open, step]);

  const [target, setTarget] = useState<Rect | null>(null);
  const [view, setView] = useState(viewSize);
  useLayoutEffect(() => {
    if (!state.open) return;
    let scrolled = false;
    const measure = () => {
      const el = step.target ? document.querySelector(step.target) : null;
      if (el && !scrolled) {
        scrolled = true;
        el.scrollIntoView?.({ block: 'nearest' });
      }
      const r = el?.getBoundingClientRect();
      const next =
        r && r.width > 0 && r.height > 0 ? { x: r.left, y: r.top, width: r.width, height: r.height } : null;
      setTarget((prev) => (sameRect(prev, next) ? prev : next));
      setView((prev) => {
        const v = viewSize();
        return prev.width === v.width && prev.height === v.height ? prev : v;
      });
    };
    measure();
    // targets can render late or move, so the layer keeps measuring while it is open
    const timer = window.setInterval(measure, 150);
    window.addEventListener('resize', measure);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('resize', measure);
    };
  }, [state.open, step]);

  const primary = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (state.open) primary.current?.focus();
  }, [state.open, state.step]);

  if (!state.open) return null;
  const hole = target ? holeFor(target, view) : null;
  const at = placeCard(hole, CARD, view);
  const last = state.step === TOUR_STEPS.length - 1;
  const close = () => dispatch({ type: 'close' });

  return (
    <Modal open onClose={close} hideBackdrop disableAutoFocus disableScrollLock>
      <Box data-testid="tour" sx={{ position: 'fixed', inset: 0, outline: 'none' }}>
        <Box data-testid="tour-backdrop" onClick={close} sx={{ position: 'absolute', inset: 0 }} />
        {hole ? (
          <Box
            data-testid="tour-hole"
            sx={{
              position: 'absolute',
              left: hole.x,
              top: hole.y,
              width: hole.width,
              height: hole.height,
              borderRadius: 'var(--ek-radius)',
              boxShadow: '0 0 0 200vmax var(--ek-scrim)',
              pointerEvents: 'none',
              transition: `left ${MOVE}, top ${MOVE}, width ${MOVE}, height ${MOVE}`,
            }}
          />
        ) : (
          <Box sx={{ position: 'absolute', inset: 0, bgcolor: 'var(--ek-scrim)', pointerEvents: 'none' }} />
        )}
        <Box
          role="dialog"
          aria-modal="true"
          aria-labelledby="ek-tour-title"
          aria-describedby="ek-tour-body"
          data-testid="tour-card"
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') dispatch({ type: 'next' });
            if (e.key === 'ArrowLeft') dispatch({ type: 'back' });
          }}
          sx={{
            position: 'absolute',
            left: at.x,
            top: at.y,
            width: CARD.width,
            height: CARD.height,
            boxSizing: 'border-box',
            bgcolor: 'background.paper',
            borderRadius: 'var(--ek-r-panel)',
            border: 1,
            borderColor: 'divider',
            px: 2.5,
            pt: 1.5,
            pb: 2,
            display: 'flex',
            flexDirection: 'column',
            transition: `left ${MOVE}, top ${MOVE}`,
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', minHeight: 36, mr: -1 }}>
            <Typography variant="caption" sx={{ flex: 1, fontWeight: 700 }} data-testid="tour-step">
              {`Step ${state.step + 1} of ${TOUR_STEPS.length}`}
            </Typography>
            <IconAction title="Close the tour" onClick={close} testId="tour-close">
              <CloseRounded fontSize="small" />
            </IconAction>
          </Box>
          <Typography id="ek-tour-title" variant="h3" noWrap sx={{ mt: 0.5 }}>
            {step.title}
          </Typography>
          <Typography
            id="ek-tour-body"
            variant="body2"
            sx={{ mt: 0.75, flex: 1, color: 'text.secondary', lineHeight: 1.6, overflow: 'hidden' }}
          >
            {step.body}
          </Typography>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Button
              size="small"
              onClick={close}
              data-testid="tour-skip"
              sx={{ ml: -2, color: 'text.secondary', visibility: last ? 'hidden' : 'visible' }}
            >
              Skip tour
            </Button>
            <Box sx={{ flex: 1 }} />
            <Button
              variant="outlined"
              size="small"
              onClick={() => dispatch({ type: 'back' })}
              data-testid="tour-back"
              sx={{ width: 80, visibility: state.step === 0 ? 'hidden' : 'visible' }}
            >
              Back
            </Button>
            <Button
              ref={primary}
              autoFocus
              variant="contained"
              size="small"
              onClick={() => dispatch({ type: 'next' })}
              data-testid="tour-next"
              sx={{ width: 80 }}
            >
              {last ? 'Done' : 'Next'}
            </Button>
          </Box>
        </Box>
      </Box>
    </Modal>
  );
}
