import CloseRounded from '@mui/icons-material/CloseRounded';
import UploadRounded from '@mui/icons-material/UploadRounded';
import { Box, Button, ButtonBase, Popover, Tab, Tabs, Tooltip, Typography } from '@mui/material';
import type { IconUpload, IconUploadResult } from '@divbelt/plugin-api/ui';
import { Empty, invoke, matchesSearch, SearchField } from '@divbelt/ui';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { CUSTOM_PACK, iconKey } from './packs';
import { IconView, useIconPacks } from './react';
import type { PackIcon } from './types';

const COLS = 7;
/** How many matches the grid draws; a search narrows the rest. */
export const MAX_SHOWN = COLS * 30;
const ARM_MS = 3000;

const label = (name: string) => name.replace(/_/g, ' ');

const readFile = (file: File) =>
  new Promise<IconUpload>((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve({ fileName: file.name, dataUrl: typeof r.result === 'string' ? r.result : '' });
    r.onerror = () => resolve({ fileName: file.name, dataUrl: '' });
    r.readAsDataURL(file);
  });

/** Says what an upload did, in one or more short lines. */
export function uploadMessage(r: IconUploadResult): string[] {
  const lines: string[] = [];
  if (r.added.length) lines.push(`Added ${r.added.length === 1 ? '1 icon' : `${r.added.length} icons`}.`);
  for (const x of r.rejected) lines.push(`${x.fileName}: ${x.reason}`);
  return lines;
}

/** A popover to pick an icon from any pack; the Custom tab also uploads and deletes the user's icons. */
export function IconPicker({
  anchor,
  onClose,
  onPick,
  onClosed,
  testId = 'icons',
}: {
  anchor: HTMLElement | null;
  onClose: () => void;
  /** Called with the icon key, such as "star" or "custom/boss". */
  onPick: (key: string) => void;
  /** Runs once the picker has fully closed; with it, the caller owns focus: none is trapped or restored. */
  onClosed?: () => void;
  testId?: string;
}) {
  const packs = useIconPacks();
  const [packId, setPackId] = useState(packs[0]!.id);
  const [query, setQuery] = useState('');
  const pack = packs.find((p) => p.id === packId) ?? packs[0]!;
  const found = pack.icons.filter((i) => matchesSearch(query, label(i.name), i.words));
  const shown = found.slice(0, MAX_SHOWN);

  return (
    <Popover
      open={anchor !== null}
      anchorEl={anchor}
      onClose={onClose}
      disableRestoreFocus={onClosed !== undefined}
      disableEnforceFocus={onClosed !== undefined}
      anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
      slotProps={{
        transition: {
          onExited: () => {
            setQuery('');
            onClosed?.();
          },
        },
        paper: {
          'data-testid': testId,
          sx: { width: 328, p: 2, mt: 0.75, borderRadius: 'var(--ek-r-panel)' },
        } as object,
      }}
    >
      <Typography variant="h3" sx={{ mb: 0.5 }}>
        Icon
      </Typography>
      <Tabs
        value={pack.id}
        onChange={(_e, v: string) => setPackId(v)}
        aria-label="Icon pack"
        sx={{ minHeight: 40, mb: 1 }}
      >
        {packs.map((p) => (
          <Tab
            key={p.id}
            value={p.id}
            label={p.name}
            data-testid={`${testId}-pack-${p.id}`}
            sx={{ minWidth: 0, px: 1, mr: 2 }}
          />
        ))}
      </Tabs>
      <SearchField
        value={query}
        onChange={setQuery}
        placeholder={`Search ${pack.name.toLowerCase()} icons`}
        testId={`${testId}-search`}
        autoFocus
      />
      {pack.id === CUSTOM_PACK && <Upload testId={testId} />}
      <Box
        data-testid={`${testId}-grid`}
        sx={{
          display: 'grid',
          gridTemplateColumns: `repeat(${COLS}, 1fr)`,
          gap: 0.5,
          mt: 1.5,
          height: 196,
          overflowY: 'auto',
          alignContent: 'start',
        }}
      >
        {shown.map((icon) => (
          <Tile
            key={icon.name}
            icon={icon}
            testId={`${testId}-${iconKey(pack.id, icon.name).replace('/', '-')}`}
            onPick={() => onPick(iconKey(pack.id, icon.name))}
            onDelete={pack.id === CUSTOM_PACK ? () => void invoke('icons:remove', icon.name) : undefined}
          />
        ))}
        {found.length === 0 && (
          <Box sx={{ gridColumn: '1 / -1' }}>
            <Empty>
              {pack.icons.length === 0 ? 'No icons yet. Upload your own images.' : 'No icon matches.'}
            </Empty>
          </Box>
        )}
      </Box>
      <Typography
        variant="caption"
        color="text.secondary"
        component="div"
        data-testid={`${testId}-footer`}
        sx={{ mt: 1, minHeight: '1.5em' }}
      >
        {found.length > shown.length
          ? `Showing ${shown.length} of ${found.length.toLocaleString('en')}. Search to find more.`
          : `${pack.name} · ${pack.license}`}
      </Typography>
    </Popover>
  );
}

/** One icon button; on the Custom tab a small cross deletes it after a second click. */
function Tile({
  icon,
  testId,
  onPick,
  onDelete,
}: {
  icon: PackIcon;
  testId: string;
  onPick: () => void;
  onDelete?: () => void;
}) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), ARM_MS);
    return () => clearTimeout(t);
  }, [armed]);
  return (
    <Box
      sx={{
        position: 'relative',
        '&:hover .icon-delete, &:focus-within .icon-delete': { opacity: 1 },
      }}
    >
      <Tooltip title={label(icon.name)}>
        <ButtonBase
          aria-label={label(icon.name)}
          data-testid={testId}
          onClick={onPick}
          sx={{
            width: '100%',
            height: 36,
            borderRadius: 'var(--ek-r-inner)',
            color: 'text.primary',
            fontSize: 20,
            boxShadow: armed ? '0 0 0 2px var(--ek-crit)' : 'none',
            '&:hover, &.Mui-focusVisible': { bgcolor: 'var(--ek-obs3)' },
          }}
        >
          <IconView icon={icon} label={label(icon.name)} />
        </ButtonBase>
      </Tooltip>
      {onDelete && (
        <Tooltip title={armed ? 'Click again to delete' : 'Delete'}>
          <ButtonBase
            className="icon-delete"
            aria-label={armed ? `Click again to delete ${label(icon.name)}` : `Delete ${label(icon.name)}`}
            data-testid={`${testId}-delete`}
            onClick={() => (armed ? onDelete() : setArmed(true))}
            sx={{
              position: 'absolute',
              top: -4,
              right: -4,
              width: 18,
              height: 18,
              borderRadius: '50%',
              opacity: armed ? 1 : 0,
              bgcolor: armed ? 'var(--ek-crit)' : 'var(--ek-obs4)',
              color: 'text.primary',
              transition: 'opacity 120ms',
            }}
          >
            <CloseRounded sx={{ fontSize: 12 }} />
          </ButtonBase>
        </Tooltip>
      )}
    </Box>
  );
}

/** The upload button for the Custom tab and what the last upload did. */
function Upload({ testId }: { testId: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string[]>([]);
  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (!files.length) return;
    setBusy(true);
    try {
      const r = await invoke('icons:add', await Promise.all(files.map(readFile)));
      setMessage(uploadMessage(r));
    } catch {
      setMessage(['The icons could not be added.']);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Box sx={{ mt: 1.25 }}>
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Button
          variant="outlined"
          size="small"
          startIcon={<UploadRounded fontSize="small" />}
          disabled={busy}
          onClick={() => input.current?.click()}
          data-testid={`${testId}-upload`}
        >
          Upload
        </Button>
        <Typography variant="caption" color="text.secondary">
          SVG, PNG or WebP, max 64 KB
        </Typography>
        <input
          ref={input}
          type="file"
          accept=".svg,.png,.webp,image/svg+xml,image/png,image/webp"
          multiple
          hidden
          onChange={(e) => void pick(e)}
          data-testid={`${testId}-file`}
        />
      </Box>
      {message.length > 0 && (
        <Box data-testid={`${testId}-upload-message`} sx={{ mt: 0.75 }}>
          {message.map((m, i) => (
            <Typography
              key={i}
              variant="caption"
              component="div"
              color={i === 0 && m.startsWith('Added') ? 'text.primary' : 'text.secondary'}
            >
              {m}
            </Typography>
          ))}
        </Box>
      )}
    </Box>
  );
}
