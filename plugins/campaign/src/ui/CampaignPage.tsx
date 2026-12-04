import AddRounded from '@mui/icons-material/AddRounded';
import AutoAwesomeRounded from '@mui/icons-material/AutoAwesomeRounded';
import CheckRounded from '@mui/icons-material/CheckRounded';
import CloseRounded from '@mui/icons-material/CloseRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import ExploreRounded from '@mui/icons-material/ExploreRounded';
import PlaceRounded from '@mui/icons-material/PlaceRounded';
import RestartAltRounded from '@mui/icons-material/RestartAltRounded';
import VisibilityRounded from '@mui/icons-material/VisibilityRounded';
import { Box, Button, ButtonBase, Dialog, Tooltip, Typography } from '@mui/material';
import type { PageProps } from '@divbelt/plugin-api/ui';
import {
  Card,
  Empty,
  IconAction,
  Label,
  Page,
  Select,
  TextInput,
  Trunc,
  usePlugin,
  usePluginData,
} from '@divbelt/ui';
import { useEffect, useRef, useState } from 'react';
import {
  STEP_MAX,
  STEPS_PER_ZONE,
  RUN_ID,
  type PageState,
  type ProgressRecord,
  type RouteZone,
} from '../shared/types';
import { ExtrasCard } from './ExtrasCard';

const PLUGIN = 'campaign';
const LIST_HEIGHT = 440;
const ROW = 36;

/** The name a record goes by on the page. */
export const recordLabel = (r: ProgressRecord): string => {
  if (r.id === RUN_ID) return 'Current run';
  const who = r.characterClass ? `${r.character ?? ''}, ${r.characterClass}` : (r.character ?? '');
  return r.level !== null ? `${who}, level ${r.level}` : who;
};

/** The Campaign page: progress per character, the route by act and the user step editor. */
export function CampaignPage(_props: PageProps) {
  const api = usePlugin(PLUGIN);
  const { data } = usePluginData<PageState>(PLUGIN, 'state', [], ['changed']);
  const [pickedRecord, setPickedRecord] = useState<string | null>(null);
  const [pickedAct, setPickedAct] = useState<string | null>(null);
  const [pickedZone, setPickedZone] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);

  const records = data?.records ?? [];
  const record =
    records.find((r) => r.id === pickedRecord) ?? records.find((r) => r.id === data?.active) ?? null;
  const acts = data?.route?.acts ?? [];
  const zones = acts.flatMap((a) => a.zones);
  const here = record?.current?.zoneKey ?? null;
  const anchor = here ?? record?.lastZoneKey ?? null;
  const act =
    acts.find((a) => a.id === pickedAct) ??
    acts.find((a) => a.zones.some((z) => z.key === anchor)) ??
    acts[0] ??
    null;
  const zone =
    zones.find((z) => z.key === pickedZone) ??
    act?.zones.find((z) => z.key === here) ??
    act?.zones[0] ??
    null;
  const visited = new Set(record?.visited ?? []);
  const extrasDone = new Set(record?.extrasDone ?? []);
  const field = act?.zones.filter((z) => !z.town) ?? [];
  const done = field.filter((z) => visited.has(z.key)).length;

  return (
    <Page
      title="Campaign"
      sub="Zone guidance and act progress for each character"
      actions={
        <>
          <Select
            value={record?.id ?? ''}
            options={
              records.length
                ? records.map((r) => ({ value: r.id, label: recordLabel(r) }))
                : [{ value: '', label: 'No progress yet' }]
            }
            onChange={setPickedRecord}
            disabled={records.length === 0}
            width={260}
            testId="campaign-record"
          />
          <IconAction
            title="Reset this progress"
            onClick={() => setConfirm(true)}
            disabled={!record}
            testId="campaign-reset"
          >
            <RestartAltRounded fontSize="small" />
          </IconAction>
          <IconAction title="Show or hide the campaign panel" onClick={() => void api.invoke('toggle-panel')}>
            <VisibilityRounded fontSize="small" />
          </IconAction>
        </>
      }
    >
      {data?.problem && <Empty>{data.problem}</Empty>}
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' } }}>
        <Card
          title="Route"
          hint={
            act
              ? `${done} of ${field.length} zones visited${act.levelText ? `. ${act.levelText}` : ''}`
              : 'No route yet'
          }
          testId="campaign-route"
          actions={
            <Select
              value={act?.id ?? ''}
              options={
                acts.length
                  ? acts.map((a) => ({ value: a.id, label: a.title }))
                  : [{ value: '', label: 'No acts' }]
              }
              onChange={(v) => {
                setPickedAct(v);
                setPickedZone(null);
              }}
              disabled={acts.length === 0}
              width={160}
              testId="campaign-act-select"
            />
          }
        >
          <Box
            sx={{ position: 'relative', height: LIST_HEIGHT, overflowY: 'auto' }}
            data-testid="campaign-zones"
          >
            {act?.zones.map((z) => (
              <ZoneRow
                key={z.key}
                zone={z}
                visited={visited.has(z.key)}
                extrasOpen={z.extras.filter((e) => !extrasDone.has(e.id)).length}
                here={z.key === here}
                selected={z.key === zone?.key}
                onPick={() => setPickedZone(z.key)}
              />
            ))}
          </Box>
        </Card>
        {zone ? (
          <StepEditor
            key={zone.key}
            zone={zone}
            lines={data?.userSteps[zone.key] ?? []}
            onSave={(lines) => api.invoke('set-steps', zone.key, lines)}
          />
        ) : (
          <Card title="Steps" hint="Pick a zone in the route">
            <Empty>No zone picked.</Empty>
          </Card>
        )}
        <Box sx={{ gridColumn: '1 / -1' }}>
          <ExtrasCard
            key={act?.id ?? ''}
            act={act}
            done={extrasDone}
            here={here}
            onToggle={(id, on) => {
              if (record) void api.invoke('set-extra', id, on, record.id);
            }}
          />
        </Box>
      </Box>
      <Dialog
        open={confirm}
        onClose={() => setConfirm(false)}
        slotProps={{ paper: { sx: { borderRadius: 'var(--ek-r-panel)', width: 400, p: 2.5 } } }}
      >
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1 }}>
          <Typography variant="h3" sx={{ flex: 1 }}>
            Reset progress
          </Typography>
          <IconAction title="Close" onClick={() => setConfirm(false)}>
            <CloseRounded fontSize="small" />
          </IconAction>
        </Box>
        <Trunc color="text.secondary">
          {record ? `Clear the visited zones of ${recordLabel(record)}?` : ''}
        </Trunc>
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 2.5 }}>
          <Button variant="outlined" onClick={() => setConfirm(false)}>
            Cancel
          </Button>
          <Button
            variant="contained"
            color="error"
            data-testid="campaign-confirm-reset"
            onClick={() => {
              setConfirm(false);
              if (record) void api.invoke('reset', record.id);
            }}
          >
            Reset
          </Button>
        </Box>
      </Dialog>
    </Page>
  );
}

function ZoneRow({
  zone,
  visited,
  extrasOpen,
  here,
  selected,
  onPick,
}: {
  zone: RouteZone;
  visited: boolean;
  extrasOpen: number;
  here: boolean;
  selected: boolean;
  onPick: () => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // keeps the selected row inside the list box without scrolling the page
    const row = ref.current;
    const box = row?.parentElement;
    if (!selected || !row || !box) return;
    const top = row.offsetTop;
    if (top < box.scrollTop) box.scrollTop = top;
    else if (top + row.offsetHeight > box.scrollTop + box.clientHeight)
      box.scrollTop = top + row.offsetHeight - box.clientHeight;
  }, [selected]);
  return (
    <ButtonBase
      ref={ref}
      onClick={onPick}
      aria-label={zone.name}
      data-testid={`campaign-zone-${zone.key}`}
      sx={{
        width: '100%',
        height: ROW,
        display: 'flex',
        alignItems: 'center',
        gap: 1,
        px: 1.25,
        borderRadius: 'var(--ek-r-inner)',
        bgcolor: selected ? 'var(--ek-obs3)' : 'transparent',
        '&:hover': { bgcolor: selected ? 'var(--ek-obs3)' : 'var(--ek-well)' },
      }}
    >
      <Tooltip title="Visited">
        <CheckRounded
          fontSize="small"
          data-testid={`campaign-visited-${zone.key}`}
          sx={{ color: 'var(--ek-good)', flexShrink: 0, visibility: visited ? 'visible' : 'hidden' }}
        />
      </Tooltip>
      <Box sx={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
        <Trunc
          variant="body2"
          color={visited || here ? 'text.primary' : 'text.secondary'}
          sx={{ fontWeight: here ? 800 : 600 }}
        >
          {zone.town ? `${zone.name} (town)` : zone.name}
        </Trunc>
      </Box>
      <Tooltip title={extrasOpen === 1 ? '1 extra to do here' : `${extrasOpen} extras to do here`}>
        <AutoAwesomeRounded
          fontSize="small"
          data-testid={`campaign-zone-extras-${zone.key}`}
          sx={{ color: 'var(--ek-warn)', flexShrink: 0, visibility: extrasOpen > 0 ? 'visible' : 'hidden' }}
        />
      </Tooltip>
      <Tooltip title="You are here">
        <PlaceRounded
          fontSize="small"
          data-testid={`campaign-here-${zone.key}`}
          sx={{ color: 'text.primary', flexShrink: 0, visibility: here ? 'visible' : 'hidden' }}
        />
      </Tooltip>
      <Tooltip title="Waypoint">
        <ExploreRounded
          fontSize="small"
          sx={{ color: 'text.secondary', flexShrink: 0, visibility: zone.waypoint ? 'visible' : 'hidden' }}
        />
      </Tooltip>
      <Tooltip title="Area level">
        <Typography
          variant="caption"
          sx={{
            width: 28,
            flexShrink: 0,
            textAlign: 'right',
            fontVariantNumeric: 'tabular-nums',
            visibility: zone.town ? 'hidden' : 'visible',
          }}
        >
          {zone.areaLevel}
        </Typography>
      </Tooltip>
    </ButtonBase>
  );
}

/** Lists a zone's bundled steps and edits the user's own lines; each change saves at once. */
function StepEditor({
  zone,
  lines,
  onSave,
}: {
  zone: RouteZone;
  lines: string[];
  onSave: (lines: string[]) => Promise<unknown>;
}) {
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState<number | null>(null);
  const full = lines.length >= STEPS_PER_ZONE && editing === null;

  const commit = () => {
    const text = draft.trim();
    if (!text) return;
    const next = editing === null ? [...lines, text] : lines.map((l, i) => (i === editing ? text : l));
    setDraft('');
    setEditing(null);
    void onSave(next);
  };
  const cancel = () => {
    setDraft('');
    setEditing(null);
  };
  const bundled = [...zone.facts, ...zone.steps];

  return (
    <Card
      title={zone.name}
      hint="Your steps show in the overlay after the bundled ones"
      testId="campaign-editor"
    >
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5, height: LIST_HEIGHT }}>
        <Box>
          <Label>Bundled</Label>
          {bundled.length === 0 && (
            <Typography variant="body2" color="text.secondary">
              Nothing bundled for this zone.
            </Typography>
          )}
          {bundled.map((s, i) => (
            <Trunc key={i} color="text.secondary">
              {s}
            </Trunc>
          ))}
        </Box>
        <Box sx={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}>
          <Label>Yours</Label>
          <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }} data-testid="campaign-user-steps">
            {lines.length === 0 && (
              <Typography variant="body2" color="text.secondary">
                No steps of your own yet.
              </Typography>
            )}
            {lines.map((l, i) => (
              <Box
                key={i}
                data-testid={`campaign-step-${i}`}
                sx={{
                  height: ROW,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 0.5,
                  pl: 1.25,
                  borderRadius: 'var(--ek-r-inner)',
                  bgcolor: editing === i ? 'var(--ek-obs3)' : 'transparent',
                }}
              >
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Trunc>{l}</Trunc>
                </Box>
                <IconAction
                  title="Edit"
                  onClick={() => {
                    setEditing(i);
                    setDraft(l);
                  }}
                  testId={`campaign-step-edit-${i}`}
                >
                  <EditRounded fontSize="small" />
                </IconAction>
                <IconAction
                  title="Remove"
                  onClick={() => {
                    if (editing !== null) cancel();
                    void onSave(lines.filter((_, j) => j !== i));
                  }}
                  testId={`campaign-step-remove-${i}`}
                >
                  <DeleteOutlineRounded fontSize="small" />
                </IconAction>
              </Box>
            ))}
          </Box>
        </Box>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, flexShrink: 0 }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <TextInput
              value={draft}
              onChange={setDraft}
              onEnter={commit}
              placeholder={full ? 'This zone has the most steps it can hold' : 'Add a step for this zone'}
              width="100%"
              maxLength={STEP_MAX}
              testId="campaign-step-input"
            />
          </Box>
          <IconAction
            title={editing === null ? 'Add step' : 'Save step'}
            onClick={commit}
            disabled={!draft.trim() || full}
            testId="campaign-step-save"
          >
            {editing === null ? <AddRounded fontSize="small" /> : <CheckRounded fontSize="small" />}
          </IconAction>
          <Box sx={{ visibility: editing === null ? 'hidden' : 'visible', display: 'flex' }}>
            <IconAction title="Cancel edit" onClick={cancel} testId="campaign-step-cancel">
              <CloseRounded fontSize="small" />
            </IconAction>
          </Box>
        </Box>
      </Box>
    </Card>
  );
}
