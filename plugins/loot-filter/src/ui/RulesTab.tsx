import EditRounded from '@mui/icons-material/EditRounded';
import PaletteRounded from '@mui/icons-material/PaletteRounded';
import ReplayRounded from '@mui/icons-material/ReplayRounded';
import { Box, ButtonBase, Dialog, TextField, Tooltip, Typography } from '@mui/material';
import type { Operator, Visibility } from '@divbelt/filter';
import { Card, Empty, IconAction, Select, Trunc, usePlugin, usePluginData } from '@divbelt/ui';
import { useState, type ReactNode } from 'react';
import { RANGE_KEYWORDS } from '../shared/blocks';
import { patchStyle } from '../shared/style';
import type { CategoryView, Overview, Profile, RangeView, RuleView, StylePatch } from '../shared/types';
import { DialogHead, dialogPaper, Ground, LabelPreview, PLUGIN, VirtualList } from './parts';
import { StyleEditor } from './StyleEditor';

const LIST_HEIGHT = 420;
const CAT_ROW = 44;
const RULE_ROW = 52;

export const VISIBILITY_OPTIONS = [
  { value: 'Show', label: 'Show' },
  { value: 'Minimal', label: 'Minimal' },
  { value: 'Hide', label: 'Hide' },
];

const OPERATOR_OPTIONS = ['=', '!=', '<', '<=', '>', '>='].map((o) => ({ value: o, label: o }));

function EditedMark({ on, title }: { on: boolean; title: string }) {
  return (
    <Tooltip title={title}>
      <EditRounded
        aria-label={on ? title : undefined}
        sx={{
          fontSize: 16,
          color: 'var(--ek-scarlet)',
          flexShrink: 0,
          visibility: on ? 'visible' : 'hidden',
        }}
      />
    </Tooltip>
  );
}

function ListRow({
  selected,
  onClick,
  children,
  testId,
}: {
  selected: boolean;
  onClick: () => void;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <ButtonBase
      // a div, because a row holds its own sound button
      component="div"
      onClick={onClick}
      data-testid={testId}
      aria-selected={selected}
      sx={{
        width: '100%',
        height: '100%',
        px: 1.5,
        gap: 1,
        justifyContent: 'flex-start',
        textAlign: 'left',
        borderRadius: 'var(--ek-r-inner)',
        bgcolor: selected ? 'var(--ek-obs3)' : 'transparent',
        '&:hover': { bgcolor: selected ? 'var(--ek-obs3)' : 'var(--ek-obs2)' },
      }}
    >
      {children}
    </ButtonBase>
  );
}

/** Categories, the rules of the picked category, and the editor of the picked rule. */
export function RulesTab({ overview, profile }: { overview: Overview; profile: Profile | null }) {
  const api = usePlugin(PLUGIN);
  const [catKey, setCatKey] = useState<string | null>(null);
  const [ruleHash, setRuleHash] = useState<string | null>(null);
  const [grouping, setGrouping] = useState(false);
  const cat: CategoryView | null =
    overview.categories.find((c) => c.key === catKey) ?? overview.categories[0] ?? null;
  const rules = usePluginData<RuleView[]>(PLUGIN, 'rules', [cat?.key ?? ''], ['changed']);
  const list = rules.data ?? [];
  const rule = list.find((r) => `${r.ref.index}:${r.ref.hash}` === ruleHash) ?? list[0] ?? null;
  const groupStyle = cat ? profile?.categories[cat.key] : undefined;

  return (
    <>
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '320px 1fr' } }}>
        <Card
          title="Categories"
          count={overview.categories.length}
          hint={`${overview.blocks} rules in the filter`}
        >
          <VirtualList
            items={overview.categories}
            rowHeight={CAT_ROW}
            height={LIST_HEIGHT}
            testId="loot-filter-categories"
            render={(c) => (
              <ListRow
                selected={c.key === cat?.key}
                onClick={() => {
                  setCatKey(c.key);
                  setRuleHash(null);
                }}
                testId="loot-filter-category"
              >
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Trunc>{c.label}</Trunc>
                </Box>
                <EditedMark on={c.edited} title="Edited in this profile" />
                <Typography
                  variant="body2"
                  color="text.secondary"
                  sx={{ width: 36, textAlign: 'right', fontVariantNumeric: 'tabular-nums', flexShrink: 0 }}
                >
                  {c.count}
                </Typography>
              </ListRow>
            )}
          />
        </Card>
        <Card
          title={cat?.label ?? 'Rules'}
          count={list.length}
          hint="Rules in filter order; the first rule that matches an item decides"
          actions={
            <>
              <Box sx={{ visibility: groupStyle ? 'visible' : 'hidden' }}>
                <IconAction
                  title="Remove the group style"
                  onClick={() => cat && void api.invoke('style-category', cat.key, {})}
                  testId="loot-filter-group-revert"
                >
                  <ReplayRounded fontSize="small" />
                </IconAction>
              </Box>
              <IconAction
                title="Style the whole category"
                onClick={() => setGrouping(true)}
                disabled={!cat}
                testId="loot-filter-group-style"
              >
                <PaletteRounded fontSize="small" />
              </IconAction>
            </>
          }
        >
          {rules.data && list.length === 0 ? (
            <Empty>No rules in this category.</Empty>
          ) : (
            <VirtualList
              items={list}
              rowHeight={RULE_ROW}
              height={LIST_HEIGHT}
              testId="loot-filter-rules"
              render={(r) => (
                <ListRow
                  selected={rule?.ref.hash === r.ref.hash && rule.ref.index === r.ref.index}
                  onClick={() => setRuleHash(`${r.ref.index}:${r.ref.hash}`)}
                  testId="loot-filter-rule"
                >
                  <Box sx={{ width: 250, flexShrink: 0, display: 'flex', overflow: 'hidden' }}>
                    <LabelPreview
                      style={r.style}
                      name={r.sample}
                      rarity={r.rarity}
                      hidden={r.visibility === 'Hide' || r.disabled}
                    />
                  </Box>
                  <Box sx={{ flex: 1, minWidth: 0 }}>
                    <Trunc>{r.label}</Trunc>
                    <Trunc variant="caption" color="text.secondary">
                      {ruleCaption(r)}
                    </Trunc>
                  </Box>
                  <EditedMark on={r.edited} title="Edited in this profile" />
                </ListRow>
              )}
            />
          )}
        </Card>
      </Box>
      {rule ? (
        <RuleCard key={`${rule.ref.index}:${rule.ref.hash}`} rule={rule} />
      ) : (
        <Card title="Rule" hint="Pick a rule to edit it">
          <Empty>Nothing picked.</Empty>
        </Card>
      )}
      {cat && (
        <GroupDialog
          open={grouping}
          category={cat}
          patch={groupStyle ?? {}}
          onClose={() => setGrouping(false)}
          onChange={(p) => void api.invoke('style-category', cat.key, p)}
        />
      )}
    </>
  );
}

function ruleCaption(r: RuleView): string {
  const parts = [`Line ${r.line}`, r.disabled ? 'Off: no bases left' : r.visibility];
  if (r.continues) parts.push('Continues');
  if (r.movedIn) parts.push(`${r.movedIn} moved in`);
  if (r.movedOut) parts.push(`${r.movedOut} moved out`);
  return parts.join(', ');
}

function RangeRow({ range, onChange }: { range: RangeView; onChange: (op: Operator, v: number) => void }) {
  const [draft, setDraft] = useState(String(range.value));
  const commit = () => {
    const n = Number(draft);
    if (Number.isFinite(n) && draft.trim() !== '' && n !== range.value) onChange(range.operator ?? '=', n);
    else setDraft(String(range.value));
  };
  return (
    <Box sx={{ height: 48, display: 'flex', alignItems: 'center', gap: 1.5 }} data-testid="loot-filter-range">
      <Typography variant="body2" color="text.secondary" noWrap sx={{ flex: 1, minWidth: 0 }}>
        {RANGE_KEYWORDS[range.keyword] ?? range.keyword}
      </Typography>
      <Select
        value={range.operator === '==' ? '=' : (range.operator ?? '=')}
        options={OPERATOR_OPTIONS}
        width={80}
        onChange={(op) => onChange(op as Operator, range.value)}
      />
      <TextField
        size="small"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && commit()}
        sx={{ width: 88 }}
        slotProps={{ htmlInput: { inputMode: 'numeric', 'aria-label': `${range.keyword} value` } }}
      />
    </Box>
  );
}

function RuleCard({ rule }: { rule: RuleView }) {
  const api = usePlugin(PLUGIN);
  const edit = (change: { visibility?: Visibility; style?: StylePatch; ranges?: Record<string, unknown> }) =>
    void api.invoke('edit-rule', rule.ref, change);
  return (
    <Card
      title={rule.label}
      hint={`Line ${rule.line} of the base filter`}
      testId="loot-filter-rule-card"
      actions={
        <Box sx={{ visibility: rule.edited ? 'visible' : 'hidden' }}>
          <IconAction
            title="Back to the base filter for this rule"
            onClick={() => void api.invoke('revert-rule', rule.ref)}
            testId="loot-filter-rule-revert"
          >
            <ReplayRounded fontSize="small" />
          </IconAction>
        </Box>
      }
    >
      <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
        <Box sx={{ minWidth: 0 }}>
          <Ground height={96}>
            <LabelPreview
              style={rule.style}
              name={rule.sample}
              rarity={rule.rarity}
              scale={0.75}
              hidden={rule.visibility === 'Hide' || rule.disabled}
              testId="loot-filter-preview"
            />
          </Ground>
          <Typography
            variant="caption"
            component="div"
            color="text.secondary"
            sx={{ fontWeight: 700, mt: 2, mb: 0.75 }}
          >
            Conditions
          </Typography>
          <Box
            sx={{
              height: 120,
              overflowY: 'auto',
              bgcolor: 'var(--ek-well)',
              borderRadius: 'var(--ek-r-inner)',
              px: 1.5,
              py: 1,
              fontFamily: 'var(--ek-mono)',
              fontSize: 12,
            }}
          >
            {rule.conditions.length === 0 && <Box sx={{ color: 'text.secondary' }}>Every item</Box>}
            {rule.conditions.map((c, i) => (
              <Box
                key={i}
                sx={{
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  lineHeight: '20px',
                }}
              >
                {c}
              </Box>
            ))}
          </Box>
          {rule.ranges.length > 0 && (
            <>
              <Typography
                variant="caption"
                component="div"
                color="text.secondary"
                sx={{ fontWeight: 700, mt: 2 }}
              >
                Ranges
              </Typography>
              {rule.ranges.map((r) => (
                <RangeRow
                  key={`${r.at}:${r.operator}:${r.value}`}
                  range={r}
                  onChange={(operator, value) => edit({ ranges: { [r.at]: { operator, value } } })}
                />
              ))}
            </>
          )}
        </Box>
        <Box sx={{ minWidth: 0 }}>
          <Box sx={{ height: 48, display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
              Visibility
            </Typography>
            <Select
              value={rule.visibility}
              options={VISIBILITY_OPTIONS}
              width={140}
              testId="loot-filter-visibility"
              onChange={(v) => edit({ visibility: v as Visibility })}
            />
          </Box>
          <StyleEditor style={rule.style} onPatch={(style) => edit({ style })} />
        </Box>
      </Box>
    </Card>
  );
}

/** Sets one style for every rule of a category; a rule's own edit still wins. */
function GroupDialog({
  open,
  category,
  patch,
  onClose,
  onChange,
}: {
  open: boolean;
  category: CategoryView;
  patch: StylePatch;
  onClose: () => void;
  onChange: (p: StylePatch) => void;
}) {
  const style = patchStyle({}, patch);
  const apply = (p: StylePatch) => {
    const next: StylePatch = { ...patch };
    for (const [k, v] of Object.entries(p)) {
      if (v === null) delete next[k];
      else next[k] = v;
    }
    onChange(next);
  };
  return (
    <Dialog open={open} onClose={onClose} slotProps={dialogPaper}>
      <Box sx={{ width: 520 }} data-testid="loot-filter-group-dialog">
        <DialogHead
          title={`Style ${category.label}`}
          sub={`Sets these values on all ${category.count} rules; unset values keep each rule's own`}
          onClose={onClose}
        />
        <Ground height={72}>
          <LabelPreview
            style={patchStyle(category.sample, patch)}
            name={category.sampleName}
            rarity={category.sampleRarity}
            scale={0.7}
          />
        </Ground>
        <StyleEditor style={style} onPatch={apply} testId="loot-filter-group-editor" />
      </Box>
    </Dialog>
  );
}
