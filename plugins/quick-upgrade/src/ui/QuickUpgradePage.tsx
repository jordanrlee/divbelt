import AddRounded from '@mui/icons-material/AddRounded';
import ContentCopyRounded from '@mui/icons-material/ContentCopyRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import RestartAltRounded from '@mui/icons-material/RestartAltRounded';
import { Box, Button, InputBase, Typography } from '@mui/material';
import type { PageProps } from '@divbelt/plugin-api/ui';
import {
  Card,
  CardGrid,
  Empty,
  IconAction,
  ItemName,
  Label,
  Page,
  Row,
  Select,
  TextInput,
  Trunc,
  usePlugin,
  usePluginData,
} from '@divbelt/ui';
import { useState } from 'react';
import { filtersLine, minimumLine, num } from '../shared/format';
import { cleanWeight, MAX_NAME } from '../shared/profiles';
import type { LastSearch, Profile, ProfilesInfo, StatWeight } from '../shared/types';
import { ProfileArt } from './ProfileArt';
import { StatTable } from './StatTable';

/** The profiles editor and the last search. */
export function QuickUpgradePage({ pluginId }: PageProps) {
  const info = usePluginData<ProfilesInfo>(pluginId, 'profiles', [], ['profiles']);
  const last = usePluginData<LastSearch | null>(pluginId, 'last', [], ['last']);
  const build = usePluginData<string | null>(pluginId, 'build', [], ['build']);
  const sub = build.data
    ? `Weighted trade searches that find upgrades for the hovered item. Active build: ${build.data}.`
    : 'Weighted trade searches that find upgrades for the hovered item. Import a build in Build import to use From build.';
  return (
    <Page title="Quick upgrade" sub={sub}>
      <CardGrid cols="2:1">
        {info.data ? <ProfilesCard pluginId={pluginId} info={info.data} /> : <Card title="Profiles" />}
        <LastCard pluginId={pluginId} last={last.data} />
      </CardGrid>
    </Page>
  );
}

function ProfilesCard({ pluginId, info }: { pluginId: string; info: ProfilesInfo }) {
  const api = usePlugin(pluginId);
  const [selected, setSelected] = useState<string>(info.profiles[0]?.id ?? '');
  const profile = info.profiles.find((p) => p.id === selected) ?? info.profiles[0] ?? null;
  const [adding, setAdding] = useState('');

  const save = (p: Profile) => void api.invoke('save-profile', p);
  const pick = async (method: string, ...args: unknown[]) => {
    const id = await api.invoke<string | null>(method, ...args);
    if (id) setSelected(id);
  };
  const missing = profile
    ? info.catalog.filter((c) => !profile.stats.some((s) => s.ids.some((id) => c.ids.includes(id))))
    : [];
  // a pick from another profile, or one already added, counts as no pick
  const pickValue = missing.some((c) => c.ids[0] === adding) ? adding : '';

  return (
    <Card
      title="Profiles"
      count={info.profiles.length}
      hint="Each stat adds its value times its weight to an item's score"
      testId="profiles-card"
      actions={
        <>
          <IconAction title="New profile" onClick={() => void pick('add-profile')} testId="profile-add">
            <AddRounded fontSize="small" />
          </IconAction>
          <IconAction
            title="Duplicate profile"
            onClick={() => profile && void pick('duplicate-profile', profile.id)}
            disabled={!profile}
            testId="profile-duplicate"
          >
            <ContentCopyRounded fontSize="small" />
          </IconAction>
          <Box component="span" sx={{ visibility: profile?.builtin ? 'visible' : 'hidden' }}>
            <IconAction
              title="Reset to default weights"
              onClick={() => profile && void api.invoke('reset-profile', profile.id)}
              disabled={!profile?.builtin}
              testId="profile-reset"
            >
              <RestartAltRounded fontSize="small" />
            </IconAction>
          </Box>
          <IconAction
            title="Remove profile"
            onClick={() => {
              if (!profile) return;
              const next = info.profiles.find((p) => p.id !== profile.id);
              void api.invoke('remove-profile', profile.id);
              setSelected(next?.id ?? '');
            }}
            disabled={!profile}
            testId="profile-remove"
          >
            <DeleteOutlineRounded fontSize="small" />
          </IconAction>
        </>
      }
      foot={
        <Button
          size="small"
          variant="outlined"
          startIcon={<RestartAltRounded />}
          onClick={() => void api.invoke('reset-profiles')}
          data-testid="profiles-reset-all"
        >
          Restore default profiles
        </Button>
      }
    >
      {!profile ? (
        <Empty>No profiles. Add one or restore the default profiles.</Empty>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Row label="Profile">
            <Select
              value={profile.id}
              options={info.profiles.map((p) => ({ value: p.id, label: p.name }))}
              onChange={setSelected}
              width={260}
              testId="profile-select"
            />
          </Row>
          <Row label="Name">
            <NameInput key={profile.id} profile={profile} onSave={save} />
          </Row>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, minHeight: 56 }}>
            <ProfileArt icon={profile.icon} name={profile.name} width={62} />
            <Trunc variant="body2" color="text.secondary" lines={2}>
              {profile.description || 'Your own weights'}
            </Trunc>
          </Box>
          <Label>Weighted stats</Label>
          <WeightList profile={profile} onSave={save} />
          <Label>Add a stat</Label>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 44 }}>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Select
                value={pickValue}
                options={missing.map((c) => ({ value: c.ids[0]!, label: c.label }))}
                onChange={setAdding}
                width="100%"
                disabled={missing.length === 0}
                testId="stat-pick"
                placeholder={missing.length ? 'Pick a stat to add' : 'Every known stat is in this profile'}
              />
            </Box>
            <IconAction
              title="Add stat"
              disabled={!pickValue}
              testId="stat-add"
              onClick={() => {
                const c = info.catalog.find((x) => x.ids[0] === pickValue);
                if (!c) return;
                save({
                  ...profile,
                  stats: [...profile.stats, { ids: c.ids, label: c.label, weight: c.weight }],
                });
                setAdding('');
              }}
            >
              <AddRounded fontSize="small" />
            </IconAction>
          </Box>
        </Box>
      )}
    </Card>
  );
}

function NameInput({ profile, onSave }: { profile: Profile; onSave: (p: Profile) => void }) {
  const [name, setName] = useState(profile.name);
  const commit = () => {
    const n = name.trim();
    if (n && n !== profile.name) onSave({ ...profile, name: n });
    else setName(profile.name);
  };
  return (
    <Box onBlur={commit}>
      <TextInput
        value={name}
        onChange={setName}
        onEnter={commit}
        maxLength={MAX_NAME}
        testId="profile-name"
      />
    </Box>
  );
}

function WeightList({ profile, onSave }: { profile: Profile; onSave: (p: Profile) => void }) {
  const set = (i: number, s: StatWeight | null) =>
    onSave({
      ...profile,
      stats: s ? profile.stats.map((x, j) => (j === i ? s : x)) : profile.stats.filter((_x, j) => j !== i),
    });
  return (
    <Box
      data-testid="weight-list"
      sx={{
        height: 360,
        overflowY: 'auto',
        bgcolor: 'var(--ek-well)',
        borderRadius: 'var(--ek-r-inner)',
        py: 0.5,
      }}
    >
      {profile.stats.length === 0 && (
        <Box sx={{ px: 1.5, py: 1.5, color: 'text.secondary', fontSize: 13 }}>
          No stats yet. Add one below.
        </Box>
      )}
      {profile.stats.map((s, i) => (
        <Box
          key={s.ids[0]}
          sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 36, pl: 1.5, pr: 0.5 }}
        >
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <Trunc variant="body2">{s.label}</Trunc>
          </Box>
          <WeightInput
            key={`${s.ids[0]}-${s.weight}`}
            label={s.label}
            weight={s.weight}
            onCommit={(w) => w !== s.weight && set(i, { ...s, weight: w })}
          />
          <IconAction title={`Remove ${s.label}`} onClick={() => set(i, null)} testId="stat-remove">
            <DeleteOutlineRounded fontSize="small" />
          </IconAction>
        </Box>
      ))}
    </Box>
  );
}

function WeightInput({
  label,
  weight,
  onCommit,
}: {
  label: string;
  weight: number;
  onCommit: (w: number) => void;
}) {
  const [text, setText] = useState(num(weight));
  const commit = () => {
    const n = Number(text);
    if (text.trim() === '' || !Number.isFinite(n)) return setText(num(weight));
    const w = cleanWeight(n);
    setText(num(w));
    onCommit(w);
  };
  return (
    <InputBase
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && commit()}
      inputProps={{ inputMode: 'decimal', 'aria-label': `Weight for ${label}` }}
      sx={{
        width: 72,
        height: 28,
        px: 1,
        fontSize: 13,
        bgcolor: 'var(--ek-control)',
        borderRadius: '8px',
        flexShrink: 0,
        '& input': { textAlign: 'right', p: 0, fontVariantNumeric: 'tabular-nums' },
      }}
    />
  );
}

const when = (at: number) =>
  new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function LastCard({ pluginId, last }: { pluginId: string; last: LastSearch | null }) {
  const api = usePlugin(pluginId);
  return (
    <Card
      title="Last search"
      hint={last ? when(last.at) : 'Hover an item in the game and press the hotkey'}
      testId="last-card"
      foot={
        last ? (
          <Button
            size="small"
            variant="contained"
            startIcon={<OpenInNewRounded />}
            onClick={() => void api.invoke('open', last.url)}
            data-testid="last-open"
          >
            Open on trade site
          </Button>
        ) : undefined
      }
    >
      {!last ? (
        <Empty>No search yet.</Empty>
      ) : (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <ItemName name={last.item.name} baseType={last.item.baseType} rarity={last.item.rarity} />
          <Box>
            <Trunc variant="body2" sx={{ fontWeight: 700 }}>
              {last.query.profileName}
            </Trunc>
            <Trunc variant="caption">{last.query.reason ?? 'Weights from the profile'}</Trunc>
          </Box>
          <Box sx={{ height: 280, display: 'flex' }}>
            <StatTable stats={last.query.stats} testId="last-stats" />
          </Box>
          <Trunc variant="body2" lines={2}>
            {minimumLine(last.query)}
          </Trunc>
          <Trunc variant="caption">{filtersLine(last.query, last.item.categoryLabel)}</Trunc>
          <Typography variant="caption" color="text.secondary">
            {`Opened on ${last.query.league}`}
          </Typography>
        </Box>
      )}
    </Card>
  );
}
