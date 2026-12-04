import { Box, TextField, Tooltip, Typography } from '@mui/material';
import { Price } from '@divbelt/ui';
import { useState } from 'react';
import { cleanCount } from '../shared/recipes';
import { OWNED_MAX, type EmotionView, type PriceText } from '../shared/types';

export const PLUGIN = 'instilling';

/** The emotion art, or a neutral tile with its first letter while the art is not loaded. */
export function EmotionIcon({
  emotion,
  size = 28,
}: {
  emotion: Pick<EmotionView, 'name' | 'icon'> | undefined;
  size?: number;
}) {
  const name = emotion?.name ?? 'Unknown emotion';
  return (
    <Tooltip title={name}>
      <Box
        sx={{
          width: size,
          height: size,
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 'var(--ek-r-inner)',
          bgcolor: emotion?.icon ? 'transparent' : 'var(--ek-obs3)',
          color: 'var(--ek-item-currency)',
          fontSize: Math.round(size * 0.45),
          fontWeight: 800,
        }}
      >
        {emotion?.icon ? (
          <img src={emotion.icon} alt={name} width={size} height={size} style={{ objectFit: 'contain' }} />
        ) : (
          (emotion?.name.split(' ').pop() ?? '?').slice(0, 1)
        )}
      </Box>
    </Tooltip>
  );
}

/** Three emotion icons in a fixed-width slot. */
export function RecipeIcons({
  keys,
  emotions,
  size = 24,
}: {
  keys: readonly string[];
  emotions: readonly EmotionView[];
  size?: number;
}) {
  return (
    <Box sx={{ display: 'flex', gap: 0.5, flexShrink: 0, width: size * 3 + 8 }}>
      {keys.map((k, i) => (
        <EmotionIcon key={`${k}-${i}`} emotion={emotions.find((e) => e.key === k)} size={size} />
      ))}
    </Box>
  );
}

/** A price in a fixed-width slot, or a dim note when it is unknown. */
export function PriceSlot({
  price,
  width = 72,
  testId,
  empty = 'No price',
}: {
  price: PriceText | null;
  width?: number;
  testId?: string;
  /** Text shown when there is no price. */
  empty?: string;
}) {
  return (
    <Box
      data-testid={testId}
      sx={{ width, flexShrink: 0, textAlign: 'right', overflow: 'hidden', whiteSpace: 'nowrap' }}
    >
      {price ? (
        <Price
          amount={price.amount}
          unit={price.unit}
          title={`${Number(price.value.toFixed(4))} ${price.unit}`}
        />
      ) : (
        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
          {empty}
        </Typography>
      )}
    </Box>
  );
}

/** A whole-number field that saves each valid change and shows the saved value when it loses focus. */
export function CountField({
  value,
  onCommit,
  label,
  testId,
  width = 84,
}: {
  value: number;
  onCommit: (n: number) => void;
  label: string;
  testId?: string;
  width?: number;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <TextField
      size="small"
      value={draft ?? String(value)}
      onFocus={(e) => {
        setDraft(String(value));
        e.target.select();
      }}
      onBlur={() => setDraft(null)}
      onChange={(e) => {
        const text = e.target.value.replace(/[^\d]/g, '').slice(0, String(OWNED_MAX).length);
        setDraft(text);
        const n = text === '' ? 0 : cleanCount(Number(text));
        if (n !== value) onCommit(n);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === 'Escape') (e.target as HTMLInputElement).blur();
      }}
      sx={{ width, flexShrink: 0 }}
      slotProps={{
        htmlInput: {
          inputMode: 'numeric',
          'aria-label': label,
          'data-testid': testId,
          style: { textAlign: 'right', fontVariantNumeric: 'tabular-nums' },
        },
      }}
    />
  );
}
