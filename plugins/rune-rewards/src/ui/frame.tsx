import { Box } from '@mui/material';
import { invoke } from '@divbelt/ui';
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';

export interface Frame {
  left: number;
  top: number;
  scale: number;
  width: number;
  height: number;
}

const readFrame = (el: HTMLElement | null): Frame => {
  const r = el?.getBoundingClientRect();
  const scale = r && el && el.offsetWidth > 0 ? r.width / el.offsetWidth : 1;
  return {
    left: r?.left ?? 0,
    top: r?.top ?? 0,
    scale: scale > 0 ? scale : 1,
    width: window.innerWidth,
    height: window.innerHeight,
  };
};

const same = (a: Frame, b: Frame) =>
  a.left === b.left && a.top === b.top && a.scale === b.scale && a.width === b.width && a.height === b.height;

/** Measures where the panel sits in the overlay and asks the host to make it cover the whole window. */
function useWindowFrame(root: RefObject<HTMLDivElement | null>, panelId: string): Frame {
  const [frame, setFrame] = useState<Frame>(() => readFrame(null));
  useEffect(() => {
    let asked = '';
    const measure = () => {
      const f = readFrame(root.current);
      setFrame((old) => (same(old, f) ? old : f));
      const fits = f.left === 0 && f.top === 0 && f.scale === 1 && root.current?.offsetWidth === f.width;
      const key = `${f.width}x${f.height}`;
      if (fits) asked = '';
      else if (asked !== key) {
        asked = key;
        void invoke('overlay:layout', panelId, {
          rect: { x: 0, y: 0, width: f.width, height: f.height },
          scale: 1,
        });
      }
    };
    window.addEventListener('resize', measure);
    // the observer also reports once right away, which gives the first measurement
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    if (root.current) ro?.observe(root.current);
    return () => {
      window.removeEventListener('resize', measure);
      ro?.disconnect();
    };
  }, [root, panelId]);
  return frame;
}

/** A layer at the window origin and scale 1, so game window units are layer px. */
export function WindowLayer({
  panelId,
  testId,
  children,
}: {
  panelId: string;
  testId: string;
  children: (frame: Frame) => ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const frame = useWindowFrame(root, panelId);
  return (
    <Box
      ref={root}
      data-testid={testId}
      sx={{ position: 'relative', width: '100%', height: '100%', overflow: 'hidden' }}
    >
      <Box
        sx={{
          position: 'absolute',
          left: -frame.left / frame.scale,
          top: -frame.top / frame.scale,
          width: frame.width,
          height: frame.height,
          transform: frame.scale === 1 ? 'none' : `scale(${1 / frame.scale})`,
          transformOrigin: '0 0',
        }}
      >
        {children(frame)}
      </Box>
    </Box>
  );
}
