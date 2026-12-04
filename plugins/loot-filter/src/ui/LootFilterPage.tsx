import AddRounded from '@mui/icons-material/AddRounded';
import DeleteOutlineRounded from '@mui/icons-material/DeleteOutlineRounded';
import EditRounded from '@mui/icons-material/EditRounded';
import RefreshRounded from '@mui/icons-material/RefreshRounded';
import SettingsRounded from '@mui/icons-material/SettingsRounded';
import { Box, Button, Dialog, Tab, Tabs, TextField, Typography } from '@mui/material';
import type { PageProps } from '@divbelt/plugin-api/ui';
import { Card, Empty, IconAction, Page, Select, Trunc, usePlugin, usePluginData } from '@divbelt/ui';
import { useState } from 'react';
import type { Overview, Profile, Status } from '../shared/types';
import { OverridesTab } from './OverridesTab';
import { DialogHead, dialogPaper, PLUGIN } from './parts';
import { ReviewDialog } from './ReviewDialog';
import { RulesTab } from './RulesTab';
import { TiersTab } from './TiersTab';

type TabId = 'rules' | 'overrides' | 'tiers';
const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'rules', label: 'Rules' },
  { id: 'overrides', label: 'Base overrides' },
  { id: 'tiers', label: 'Automatic tiers' },
];

const size = (n: number) =>
  n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`;

/** The loot filter editor: pick a base filter and a profile, edit, review the diff and write the managed file. */
export function LootFilterPage(_props: PageProps) {
  const api = usePlugin(PLUGIN);
  const status = usePluginData<Status>(PLUGIN, 'status', [], ['changed', 'written']);
  const profile = usePluginData<Profile>(PLUGIN, 'profile', [], ['changed']);
  const overview = usePluginData<Overview | null>(PLUGIN, 'overview', [], ['changed']);
  const [tab, setTab] = useState<TabId>('rules');
  const [reviewing, setReviewing] = useState(false);
  const [naming, setNaming] = useState<{ id: string | null; name: string } | null>(null);
  const [confirm, setConfirm] = useState<'reset' | 'delete' | null>(null);
  const [written, setWritten] = useState<string | null>(null);
  const s = status.data;
  const p = profile.data;
  const ready = !!s && !s.error && !!s.source && !!overview.data;

  const sub = s?.target
    ? `Writes "${s.target}" next to your filters; your own files stay as they are`
    : 'Edit a filter, override single bases and retier bases from league prices';

  return (
    <Page
      title="Loot filter"
      sub={sub}
      actions={
        <>
          <IconAction
            title="Reload the filter folder"
            onClick={() => {
              status.reload();
              overview.reload();
            }}
            testId="loot-filter-reload"
          >
            <RefreshRounded fontSize="small" />
          </IconAction>
          <Button
            variant="contained"
            disabled={!ready}
            onClick={() => setReviewing(true)}
            data-testid="loot-filter-review-open"
          >
            Review and write
          </Button>
        </>
      }
    >
      <Card
        title="Filter"
        hint={s?.folder ? `Folder: ${s.folder}` : 'Folder not found'}
        testId="loot-filter-source"
        actions={
          <IconAction title="Filter folder settings" onClick={() => void api.invoke('open-settings')}>
            <SettingsRounded fontSize="small" />
          </IconAction>
        }
      >
        {s?.error ? (
          <Empty>{s.error}</Empty>
        ) : (
          <Box
            sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) auto' } }}
          >
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, height: 48 }}>
              <Typography variant="body2" color="text.secondary" sx={{ width: 88, flexShrink: 0 }}>
                Base filter
              </Typography>
              <Box sx={{ flex: 1, minWidth: 0 }}>
                <Select
                  value={s?.source ?? ''}
                  options={(s?.files ?? []).map((f) => ({
                    value: f.name,
                    label: `${f.name}  (${size(f.size)})`,
                  }))}
                  width="100%"
                  testId="loot-filter-file"
                  onChange={(v) => void api.invoke('set-source', v)}
                />
              </Box>
            </Box>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, height: 48 }}>
              <Typography variant="body2" color="text.secondary" sx={{ width: 56, flexShrink: 0 }}>
                Profile
              </Typography>
              <Select
                value={s?.active ?? ''}
                options={(s?.profiles ?? []).map((x) => ({ value: x.id, label: x.name }))}
                width={180}
                testId="loot-filter-profile"
                onChange={(v) => void api.invoke('select-profile', v)}
              />
              <IconAction
                title="New profile"
                onClick={() => setNaming({ id: null, name: '' })}
                testId="loot-filter-new-profile"
              >
                <AddRounded fontSize="small" />
              </IconAction>
              <IconAction
                title="Rename the profile"
                onClick={() => p && setNaming({ id: p.id, name: p.name })}
                disabled={!p}
              >
                <EditRounded fontSize="small" />
              </IconAction>
              <IconAction
                title="Delete the profile"
                onClick={() => setConfirm('delete')}
                disabled={!p || p.id === 'default'}
              >
                <DeleteOutlineRounded fontSize="small" />
              </IconAction>
              <Box sx={{ flex: 1 }} />
              <Button
                variant="outlined"
                size="small"
                onClick={() => setConfirm('reset')}
                disabled={!p || (s?.profiles.find((x) => x.id === p.id)?.edits ?? 0) === 0}
                data-testid="loot-filter-reset"
                sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}
              >
                Back to base filter
              </Button>
            </Box>
          </Box>
        )}
        <Box sx={{ height: 20, mt: 0.5 }}>
          <Trunc variant="caption" color={written ? 'var(--ek-good)' : 'text.secondary'}>
            {written
              ? `Wrote "${written}". Pick it in the game under Options, Game, Item filter.`
              : overview.data && overview.data.stale > 0
                ? `${overview.data.stale} edits no longer find their rule in this filter and are skipped.`
                : ' '}
          </Trunc>
        </Box>
      </Card>

      {s && !s.error && !s.source && <Empty>Pick a base filter to start.</Empty>}
      {overview.error && <Empty>{overview.error}</Empty>}
      {ready && p && (
        <>
          <Tabs value={tab} onChange={(_e, v: TabId) => setTab(v)} aria-label="Editor">
            {TABS.map((t) => (
              <Tab key={t.id} value={t.id} label={t.label} data-testid={`loot-filter-tab-${t.id}`} />
            ))}
          </Tabs>
          {tab === 'rules' && <RulesTab overview={overview.data!} profile={p} />}
          {tab === 'overrides' && <OverridesTab profile={p} />}
          {tab === 'tiers' && <TiersTab profile={p} />}
        </>
      )}

      <ReviewDialog
        open={reviewing}
        folder={s?.folder ?? null}
        onClose={() => setReviewing(false)}
        onWritten={(name) => setWritten(name)}
      />
      <Dialog open={naming !== null} onClose={() => setNaming(null)} slotProps={dialogPaper}>
        <Box sx={{ width: 360 }}>
          <DialogHead title={naming?.id ? 'Rename profile' : 'New profile'} onClose={() => setNaming(null)} />
          <TextField
            size="small"
            fullWidth
            autoFocus
            value={naming?.name ?? ''}
            onChange={(e) => setNaming((n) => (n ? { ...n, name: e.target.value } : n))}
            slotProps={{ htmlInput: { maxLength: 40, 'data-testid': 'loot-filter-profile-name' } }}
          />
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 2.5 }}>
            <Button variant="outlined" onClick={() => setNaming(null)}>
              Cancel
            </Button>
            <Button
              variant="contained"
              disabled={!naming?.name.trim()}
              data-testid="loot-filter-profile-save"
              onClick={() => {
                if (!naming) return;
                if (naming.id) void api.invoke('rename-profile', naming.id, naming.name);
                else void api.invoke('add-profile', naming.name);
                setNaming(null);
              }}
            >
              Save
            </Button>
          </Box>
        </Box>
      </Dialog>
      <Dialog open={confirm !== null} onClose={() => setConfirm(null)} slotProps={dialogPaper}>
        <Box sx={{ width: 400 }}>
          <DialogHead
            title={confirm === 'reset' ? 'Back to base filter' : 'Delete profile'}
            onClose={() => setConfirm(null)}
          />
          <Typography variant="body2" color="text.secondary">
            {confirm === 'reset'
              ? `Remove every edit, group style, override and tier move of "${p?.name ?? ''}"?`
              : `Delete the profile "${p?.name ?? ''}" and its edits? Its managed file stays on disk.`}
          </Typography>
          <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1, mt: 2.5 }}>
            <Button variant="outlined" onClick={() => setConfirm(null)}>
              Cancel
            </Button>
            <Button
              variant="contained"
              color="error"
              data-testid="loot-filter-confirm"
              onClick={() => {
                if (confirm === 'reset') void api.invoke('reset-profile');
                else if (p) void api.invoke('delete-profile', p.id);
                setConfirm(null);
              }}
            >
              {confirm === 'reset' ? 'Remove edits' : 'Delete'}
            </Button>
          </Box>
        </Box>
      </Dialog>
    </Page>
  );
}
