import CloseRounded from '@mui/icons-material/CloseRounded';
import PushPinOutlined from '@mui/icons-material/PushPinOutlined';
import PushPinRounded from '@mui/icons-material/PushPinRounded';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import { IconAction, usePlugin, usePluginData, usePluginEvent } from '@divbelt/ui';
import { useState } from 'react';
import type { InfoResult } from '../shared/types';
import { InfoView, PLUGIN, useDisplay } from './InfoView';

const newest = (a: InfoResult | null, b: InfoResult | null): InfoResult | null =>
  !a ? b : !b ? a : a.id >= b.id ? a : b;

/** The transient info panel; Escape closes it, the pin keeps the result open in its own panel. */
export function InfoPanel({ close }: PanelProps) {
  const api = usePlugin(PLUGIN);
  const display = useDisplay();
  const initial = usePluginData<InfoResult | null>(PLUGIN, 'current');
  const [pushed, setPushed] = useState<InfoResult | null>(null);
  usePluginEvent<InfoResult>(PLUGIN, 'result', setPushed);
  const r = newest(pushed, initial.data);
  const canPin = r?.state === 'done';
  return (
    <InfoView
      result={r}
      display={display}
      actions={
        <>
          <span style={{ visibility: canPin ? 'visible' : 'hidden' }}>
            <IconAction
              title="Pin"
              onClick={() => void api.invoke('pin')}
              testId="info-pin"
              disabled={!canPin}
            >
              <PushPinOutlined fontSize="small" />
            </IconAction>
          </span>
          <IconAction title="Close" onClick={close} testId="info-close">
            <CloseRounded fontSize="small" />
          </IconAction>
        </>
      }
    />
  );
}

/** The pinned panel: stays open on Escape and on clicks outside, until the user unpins or closes it. */
export function PinnedPanel(_props: PanelProps) {
  const api = usePlugin(PLUGIN);
  const display = useDisplay();
  const initial = usePluginData<InfoResult | null>(PLUGIN, 'pinned');
  const [pushed, setPushed] = useState<{ value: InfoResult | null } | null>(null);
  usePluginEvent<InfoResult | null>(PLUGIN, 'pinned', (value) => setPushed({ value }));
  const r = pushed ? pushed.value : initial.data;
  return (
    <InfoView
      result={r}
      display={display}
      title="Nothing pinned"
      actions={
        <IconAction title="Unpin" onClick={() => void api.invoke('unpin')} testId="info-unpin" disabled={!r}>
          <PushPinRounded fontSize="small" />
        </IconAction>
      }
    />
  );
}
