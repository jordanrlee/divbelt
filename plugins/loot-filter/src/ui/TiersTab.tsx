import CloseRounded from '@mui/icons-material/CloseRounded';
import { Box, Button, ButtonBase, Checkbox, TextField, Typography } from '@mui/material';
import { Card, Empty, IconAction, Select, Trunc, usePlugin, usePluginData, useSettings } from '@divbelt/ui';
import { useState } from 'react';
import type { CurrencyUnit, Profile, TierFamily, TierPreview, TierRule } from '../shared/types';
import { errorText, LabelPreview, PLUGIN, VirtualList } from './parts';

const LIST_HEIGHT = 380;
const ROW = 44;
const TIER_ROW = 52;

const UNITS = [
  { value: 'divine', label: 'Divine orbs' },
  { value: 'exalted', label: 'Exalted orbs' },
  { value: 'chaos', label: 'Chaos orbs' },
];
const UNIT_SHORT: Record<CurrencyUnit, string> = { divine: 'div', exalted: 'ex', chaos: 'c' };

const fmt = (n: number) => (n >= 100 ? n.toFixed(0) : n >= 1 ? n.toFixed(1) : n.toPrecision(2));

/** Retiers bases from league prices: each tier gets a minimum price, then picked moves join the profile. */
export function TiersTab({ profile }: { profile: Profile }) {
  const fams = usePluginData<TierFamily[]>(PLUGIN, 'families', [], ['changed']);
  const [key, setKey] = useState<string | null>(null);
  const list = fams.data ?? [];
  const fam = list.find((f) => f.key === key) ?? list[0] ?? null;

  return (
    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '300px 1fr' } }}>
      <Card title="Tier groups" count={list.length} hint="Categories with two or more base lists">
        {fams.data && list.length === 0 ? (
          <Empty>This filter has no tiered base lists.</Empty>
        ) : (
          <VirtualList
            items={list}
            rowHeight={ROW}
            height={LIST_HEIGHT}
            testId="loot-filter-families"
            render={(f) => (
              <ButtonBase
                onClick={() => setKey(f.key)}
                aria-selected={f.key === fam?.key}
                data-testid="loot-filter-family"
                sx={{
                  width: '100%',
                  height: '100%',
                  px: 1.5,
                  justifyContent: 'flex-start',
                  borderRadius: 'var(--ek-r-inner)',
                  bgcolor: f.key === fam?.key ? 'var(--ek-obs3)' : 'transparent',
                  '&:hover': { bgcolor: f.key === fam?.key ? 'var(--ek-obs3)' : 'var(--ek-obs2)' },
                }}
              >
                <Box sx={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                  <Trunc>{f.label}</Trunc>
                </Box>
                <Typography variant="body2" color="text.secondary" sx={{ width: 64, textAlign: 'right' }}>
                  {f.tiers.length} tiers
                </Typography>
              </ButtonBase>
            )}
          />
        )}
      </Card>
      {fam ? (
        <FamilyCard key={fam.key} family={fam} profile={profile} />
      ) : (
        <Card title="Tiers" hint="Pick a tier group">
          <Empty>Nothing picked.</Empty>
        </Card>
      )}
    </Box>
  );
}

function FamilyCard({ family, profile }: { family: TierFamily; profile: Profile }) {
  const api = usePlugin(PLUGIN);
  const [settings] = useSettings(PLUGIN);
  const saved = profile.tierRules[family.key];
  const fallbackUnit = (settings?.currency as CurrencyUnit | undefined) ?? 'divine';
  const [picked, setUnit] = useState<CurrencyUnit | null>(null);
  const unit = picked ?? saved?.unit ?? fallbackUnit;
  const [drafts, setDrafts] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      family.tiers.map((t) => {
        const v = saved?.thresholds[t.ref.hash];
        return [t.ref.hash, typeof v === 'number' ? String(v) : ''];
      }),
    ),
  );
  const [preview, setPreview] = useState<TierPreview | null>(null);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rule = (): TierRule => ({
    unit,
    thresholds: Object.fromEntries(
      family.tiers.map((t) => {
        const raw = drafts[t.ref.hash]?.trim() ?? '';
        const n = Number(raw);
        return [t.ref.hash, raw !== '' && Number.isFinite(n) && n >= 0 ? n : null];
      }),
    ),
  });
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.invoke('set-tier-rule', family.key, rule());
      const p = await api.invoke<TierPreview>('propose-tiers', family.key);
      setPreview(p);
      setChosen(new Set(p.proposals.map((x) => x.baseType)));
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const apply = async () => {
    if (!preview) return;
    const moves = preview.proposals
      .filter((p) => chosen.has(p.baseType))
      .map((p) => ({ baseType: p.baseType, from: p.from.ref, to: p.to.ref }));
    await api.invoke('apply-moves', moves);
    setPreview(null);
  };
  const hashes = new Set(family.tiers.map((t) => t.ref.hash));
  const label = (hash: string) => family.tiers.find((t) => t.ref.hash === hash)?.label ?? 'Gone';
  const moves = profile.moves.filter((m) => hashes.has(m.from.hash) || hashes.has(m.to.hash));
  const hasThreshold = Object.values(drafts).some((v) => v.trim() !== '');

  return (
    <Card
      title={family.label}
      hint={family.unique ? 'Uniques are priced by the best unique on each base' : 'Bases are priced by name'}
      testId="loot-filter-family-card"
      actions={
        <Select
          value={unit}
          options={UNITS}
          width={150}
          testId="loot-filter-unit"
          onChange={(v) => setUnit(v as CurrencyUnit)}
        />
      }
    >
      {family.tiers.map((t) => (
        <Box
          key={`${t.ref.index}`}
          sx={{ height: TIER_ROW, display: 'flex', alignItems: 'center', gap: 1.5 }}
        >
          <Box sx={{ width: 220, flexShrink: 0, display: 'flex', overflow: 'hidden' }}>
            <LabelPreview
              style={t.style}
              name={t.bases[0] ?? t.label}
              rarity={t.rarity}
              hidden={t.visibility === 'Hide'}
            />
          </Box>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Trunc>{t.label}</Trunc>
            <Trunc variant="caption" color="text.secondary">
              {`${t.bases.length} bases, ${t.visibility}`}
            </Trunc>
          </Box>
          <TextField
            size="small"
            value={drafts[t.ref.hash] ?? ''}
            placeholder="Not used"
            onChange={(e) => setDrafts((d) => ({ ...d, [t.ref.hash]: e.target.value }))}
            sx={{ width: 120 }}
            slotProps={{
              htmlInput: { inputMode: 'decimal', 'aria-label': `Minimum price for ${t.label}` },
              input: {
                endAdornment: (
                  <Typography variant="caption" color="text.secondary">
                    {UNIT_SHORT[unit]}
                  </Typography>
                ),
              },
            }}
          />
        </Box>
      ))}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mt: 1.5, minHeight: 40 }}>
        <Typography variant="caption" color="text.secondary" sx={{ flex: 1, minWidth: 0 }} noWrap>
          {error ??
            'Each base goes to the highest tier whose minimum price it reaches. Empty tiers are left alone.'}
        </Typography>
        <Button
          variant="outlined"
          onClick={() => void run()}
          disabled={busy || !hasThreshold}
          data-testid="loot-filter-preview-moves"
        >
          {busy ? 'Loading prices' : 'Preview moves'}
        </Button>
      </Box>
      {preview && (
        <Box sx={{ mt: 2 }} data-testid="loot-filter-proposals">
          <Typography
            variant="caption"
            component="div"
            color="text.secondary"
            sx={{ fontWeight: 700, mb: 0.75 }}
          >
            {`${preview.proposals.length} moves from ${preview.league} prices`}
            {preview.unpriced.length ? `, ${preview.unpriced.length} bases without a price` : ''}
            {preview.ambiguous.length ? `, ${preview.ambiguous.length} in several tiers` : ''}
          </Typography>
          {preview.proposals.length === 0 ? (
            <Empty>Every priced base already sits in its tier.</Empty>
          ) : (
            <VirtualList
              items={preview.proposals}
              rowHeight={40}
              height={Math.min(240, preview.proposals.length * 40)}
              render={(p) => (
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: '100%' }}>
                  <Checkbox
                    size="small"
                    checked={chosen.has(p.baseType)}
                    slotProps={{ input: { 'aria-label': `Move ${p.baseType}` } }}
                    onChange={(_e, on) =>
                      setChosen((s) => {
                        const n = new Set(s);
                        if (on) n.add(p.baseType);
                        else n.delete(p.baseType);
                        return n;
                      })
                    }
                  />
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Trunc>{p.baseType}</Trunc>
                  </Box>
                  <Typography
                    variant="body2"
                    sx={{ width: 80, textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}
                  >
                    {`${fmt(p.price)} ${UNIT_SHORT[unit]}`}
                  </Typography>
                  <Box sx={{ width: 180, minWidth: 0 }}>
                    <Trunc color="text.secondary">{`${p.from.label} to ${p.to.label}`}</Trunc>
                  </Box>
                </Box>
              )}
            />
          )}
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 1.5 }}>
            <Button variant="outlined" onClick={() => setPreview(null)}>
              Cancel
            </Button>
            <Button
              variant="contained"
              disabled={chosen.size === 0}
              onClick={() => void apply()}
              data-testid="loot-filter-apply-moves"
            >
              {`Add ${chosen.size} moves`}
            </Button>
          </Box>
        </Box>
      )}
      <Typography
        variant="caption"
        component="div"
        color="text.secondary"
        sx={{ fontWeight: 700, mt: 2, mb: 0.75 }}
      >
        {`Moves in this profile: ${moves.length}`}
      </Typography>
      {moves.length === 0 ? (
        <Empty>No moves yet.</Empty>
      ) : (
        <VirtualList
          items={moves}
          rowHeight={36}
          height={Math.min(216, moves.length * 36)}
          testId="loot-filter-moves"
          render={(m) => (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: '100%' }}>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Trunc>{m.baseType}</Trunc>
              </Box>
              <Box sx={{ width: 200, minWidth: 0 }}>
                <Trunc color="text.secondary">{`${label(m.from.hash)} to ${label(m.to.hash)}`}</Trunc>
              </Box>
              <IconAction
                title="Undo this move"
                onClick={() => void api.invoke('remove-move', m.baseType, m.from.hash)}
              >
                <CloseRounded fontSize="small" />
              </IconAction>
            </Box>
          )}
        />
      )}
    </Card>
  );
}
