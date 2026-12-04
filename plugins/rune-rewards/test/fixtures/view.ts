import type { DebugData, PricedReward, RuneView, ScanResult } from '../../src/shared/types';

const REGION = { x: 253, y: 149, width: 293, height: 562 };

const reward = (over: Partial<PricedReward>): PricedReward => ({
  raw: '',
  name: 'Divine Orb',
  count: 1,
  tier: null,
  highTier: false,
  priceable: true,
  row: 0,
  status: 'priced',
  matched: null,
  eachDivine: 1,
  totalDivine: 1,
  display: { amount: '1', unit: 'divine' },
  rank: 1,
  best: false,
  icon: null,
  ...over,
});

export const SCAN: ScanResult = {
  at: Date.UTC(2026, 11, 1, 12, 0, 0),
  status: 'ok',
  message: '',
  size: { width: 1920, height: 1080 },
  region: REGION,
  source: 'keyboard',
  rows: [0, 1, 2].map((i) => ({
    x: REGION.x,
    y: REGION.y + i * 48,
    width: REGION.width,
    height: 48,
    text: '',
    highTier: false,
  })),
  rewards: [
    reward({
      name: 'Greater Exalted Orb',
      count: 3,
      row: 0,
      totalDivine: 0.15,
      rank: 2,
      display: { amount: '4.5', unit: 'chaos' },
    }),
    reward({
      name: 'Divine Orb',
      count: 2,
      row: 1,
      totalDivine: 2,
      rank: 1,
      best: true,
      display: { amount: '2', unit: 'divine' },
    }),
    reward({
      name: 'Unique Helmet',
      row: 2,
      priceable: false,
      status: 'no-price',
      eachDivine: null,
      totalDivine: null,
      display: null,
      rank: null,
    }),
  ],
  totalDivine: 2.15,
  highValue: true,
  units: [
    { key: 'divine', label: 'div', name: 'Divine Orb', divine: 1, icon: 'data:image/png;base64,AAAA' },
    { key: 'chaos', label: 'chaos', name: 'Chaos Orb', divine: 1 / 30, icon: null },
    { key: 'exalted', label: 'ex', name: 'Exalted Orb', divine: 1 / 300, icon: null },
  ],
  priceNote: '',
};

export const view = (over: Partial<RuneView> = {}): RuneView => ({
  rev: 1,
  size: { width: 1920, height: 1080 },
  region: REGION,
  calibrated: false,
  mode: 'view',
  hotkey: 'F6',
  scanning: false,
  scan: SCAN,
  ...over,
});

export const DEBUG: DebugData = {
  at: SCAN.at,
  image: 'data:image/png;base64,AAAA',
  width: 293,
  height: 562,
  scale: 1,
  gameHeight: 1080,
  lines: [{ text: '3x Greater Exalted Orb', words: [{ text: '3x', x: 12, y: 14, width: 18, height: 20 }] }],
  rows: [{ y: 0, height: 48, highTier: false, text: '3x Greater Exalted Orb' }],
};
