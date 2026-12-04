import { Box, Button, TextField, Typography } from '@mui/material';
import { compact, fromDivine, toDivine, type CurrencyUnit } from '@divbelt/economy';
import type { PageProps } from '@divbelt/plugin-api/ui';
import {
  Card,
  CardGrid,
  Empty,
  Page,
  Price,
  Row,
  Select,
  TextInput,
  usePlugin,
  usePluginData,
} from '@divbelt/ui';
import { useState } from 'react';
import type { RatesInfo } from '../shared/types';

const UNITS: Array<{ value: CurrencyUnit; label: string }> = [
  { value: 'divine', label: 'Divine orbs' },
  { value: 'exalted', label: 'Exalted orbs' },
  { value: 'chaos', label: 'Chaos orbs' },
];

/** Currency conversion at the league's rates, and a price check for pasted item text. */
export function PricesPage({ pluginId }: PageProps) {
  const api = usePlugin(pluginId);
  const rates = usePluginData<RatesInfo | null>(pluginId, 'rates');
  const [amount, setAmount] = useState('1');
  const [unit, setUnit] = useState<CurrencyUnit>('divine');
  const [text, setText] = useState('');
  const [msg, setMsg] = useState('');
  const n = Number(amount);
  const r = rates.data;
  const divine = r && Number.isFinite(n) ? toDivine(n, unit, r.rates) : null;

  return (
    <Page title="Prices" sub={r ? `${r.league}, rates from poe.ninja` : 'Loading rates'}>
      <CardGrid cols={2}>
        <Card title="Currency converter" hint="Converts at the current poe.ninja rates">
          <Row label="Amount">
            <Box sx={{ display: 'flex', gap: 1 }}>
              <TextInput value={amount} onChange={setAmount} width={96} testId="convert-amount" />
              <Select
                value={unit}
                options={UNITS}
                onChange={(v) => setUnit(v as CurrencyUnit)}
                width={160}
                testId="convert-unit"
              />
            </Box>
          </Row>
          {rates.error && <Empty>{`Rates could not be loaded: ${rates.error}`}</Empty>}
          {r &&
            UNITS.filter((u) => u.value !== unit).map((u) => (
              <Row key={u.value} label={u.label} testId={`convert-${u.value}`}>
                <Price
                  amount={divine === null ? '-' : compact(fromDivine(divine, u.value, r.rates))}
                  unit={u.value}
                />
              </Row>
            ))}
        </Card>
        <Card title="Price item text" hint="Paste text copied from an item with Ctrl+C in the game">
          <TextField
            multiline
            minRows={6}
            maxRows={6}
            fullWidth
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Item Class: ..."
            slotProps={{ htmlInput: { 'data-testid': 'paste-item', spellCheck: false } }}
          />
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mt: 1.5 }}>
            <Button
              variant="contained"
              disabled={!text.trim()}
              data-testid="paste-check"
              onClick={() =>
                void api.invoke('check-text', text).then(
                  () => setMsg('The result shows in the overlay.'),
                  (e: unknown) => setMsg(e instanceof Error ? e.message : String(e)),
                )
              }
            >
              Price check
            </Button>
            <Typography variant="caption" sx={{ minHeight: 18 }}>
              {msg}
            </Typography>
          </Box>
        </Card>
      </CardGrid>
    </Page>
  );
}
