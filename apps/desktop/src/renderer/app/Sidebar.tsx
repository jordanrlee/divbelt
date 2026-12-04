import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded';
import HomeRounded from '@mui/icons-material/HomeRounded';
import InfoRounded from '@mui/icons-material/InfoRounded';
import ReceiptLongRounded from '@mui/icons-material/ReceiptLongRounded';
import SettingsRounded from '@mui/icons-material/SettingsRounded';
import {
  Box,
  ButtonBase,
  Collapse,
  Divider,
  List,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Typography,
} from '@mui/material';
import { PAGE_GROUPS, type PageGroup } from '@divbelt/core';
import { useEffect, useState, type ReactNode } from 'react';
import logo from '../shared/logo.png';

export interface NavItem {
  key: string;
  label: string;
  icon: ReactNode;
}

export interface ToolNavItem extends NavItem {
  group: PageGroup;
  pinned: boolean;
}

const NAV_WIDTH = 248;
const COLLAPSED_KEY = 'divbelt.nav.collapsed';

function loadCollapsed(): Set<PageGroup> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? '[]');
    return new Set(Array.isArray(raw) ? (raw.filter((g) => typeof g === 'string') as PageGroup[]) : []);
  } catch {
    return new Set();
  }
}

/** Groups the tool pages in sidebar order, each group sorted by label; empty groups are left out. */
export function groupTools(
  tools: ToolNavItem[],
): Array<{ id: PageGroup; title: string; items: ToolNavItem[] }> {
  return PAGE_GROUPS.map((g) => ({
    ...g,
    items: tools.filter((t) => t.group === g.id).sort((a, b) => a.label.localeCompare(b.label)),
  })).filter((g) => g.items.length > 0);
}

export function Sidebar({
  tools,
  page,
  onPick,
  notice,
}: {
  tools: ToolNavItem[];
  page: string;
  onPick: (key: string) => void;
  /** Shown above the footer, such as the update card. */
  notice?: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(loadCollapsed);
  const activeGroup = tools.find((t) => t.key === page && !t.pinned)?.group;

  // Opening a page from elsewhere, such as Home or the tour, shows it in the list.
  const [shownGroup, setShownGroup] = useState<PageGroup>();
  if (activeGroup !== shownGroup) {
    setShownGroup(activeGroup);
    if (activeGroup && collapsed.has(activeGroup)) setCollapsed(withToggled(collapsed, activeGroup));
  }
  useEffect(() => {
    localStorage.setItem(COLLAPSED_KEY, JSON.stringify([...collapsed]));
  }, [collapsed]);

  const home: NavItem[] = [{ key: 'home', label: 'Home', icon: <HomeRounded /> }];
  const footer: NavItem[] = [
    ...tools.filter((t) => t.pinned),
    { key: 'settings', label: 'Settings', icon: <SettingsRounded /> },
    { key: 'logs', label: 'Logs', icon: <ReceiptLongRounded /> },
    { key: 'about', label: 'About', icon: <InfoRounded /> },
  ];
  const groups = groupTools(tools.filter((t) => !t.pinned));

  return (
    <Box
      component="nav"
      sx={{
        width: NAV_WIDTH,
        flexShrink: 0,
        display: 'flex',
        flexDirection: 'column',
        bgcolor: 'var(--ek-panel)',
        px: 1.5,
        py: 2,
      }}
    >
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, px: 1.5, pb: 2 }}>
        <Box
          component="img"
          src={logo}
          alt=""
          sx={{ width: 32, height: 32, display: 'block', flexShrink: 0 }}
          data-testid="app-logo"
        />
        <Typography variant="h3">DivBelt</Typography>
      </Box>
      <NavList items={home} page={page} onPick={onPick} />
      <Box sx={{ flex: 1, overflowY: 'auto', minHeight: 0, pt: 1 }} data-testid="nav-tools">
        {groups.map((g) => {
          const open = !collapsed.has(g.id);
          const holdsActive = !open && g.id === activeGroup;
          return (
            <Box key={g.id} sx={{ pt: 0.5 }}>
              <ButtonBase
                onClick={() => setCollapsed((c) => withToggled(c, g.id))}
                aria-expanded={open}
                data-testid={`nav-group-${g.id}`}
                sx={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 0.75,
                  px: 1.5,
                  py: 0.75,
                  borderRadius: 'var(--ek-r-inner)',
                  color: holdsActive ? 'text.primary' : 'text.secondary',
                  '&:hover': { color: 'text.primary' },
                  '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main' },
                }}
              >
                <ExpandMoreRounded
                  sx={{
                    fontSize: 18,
                    transform: open ? 'none' : 'rotate(-90deg)',
                    transition: 'transform 150ms',
                  }}
                />
                <Typography
                  variant="caption"
                  sx={{
                    flex: 1,
                    textAlign: 'left',
                    fontWeight: 700,
                    color: 'inherit',
                    textTransform: 'uppercase',
                  }}
                >
                  {g.title}
                </Typography>
                {!open && (
                  <Typography variant="caption" sx={{ color: 'inherit', fontVariantNumeric: 'tabular-nums' }}>
                    {g.items.length}
                  </Typography>
                )}
              </ButtonBase>
              <Collapse in={open} timeout={150} unmountOnExit>
                <NavList items={g.items} page={page} onPick={onPick} />
              </Collapse>
            </Box>
          );
        })}
      </Box>
      {notice}
      <Divider sx={{ mt: 1, mb: 1 }} />
      <NavList items={footer} page={page} onPick={onPick} />
    </Box>
  );
}

function withToggled(set: Set<PageGroup>, id: PageGroup): Set<PageGroup> {
  const next = new Set(set);
  if (!next.delete(id)) next.add(id);
  return next;
}

function NavList({ items, page, onPick }: { items: NavItem[]; page: string; onPick: (k: string) => void }) {
  return (
    <List dense disablePadding sx={{ display: 'flex', flexDirection: 'column', gap: 0.25 }}>
      {items.map((it) => (
        <ListItemButton
          key={it.key}
          selected={page === it.key}
          onClick={() => onPick(it.key)}
          data-testid={`nav-${it.key}`}
          sx={{ minHeight: 40 }}
        >
          <ListItemIcon sx={{ minWidth: 34, color: page === it.key ? 'text.primary' : 'text.secondary' }}>
            {it.icon}
          </ListItemIcon>
          <ListItemText
            primary={it.label}
            slotProps={{ primary: { noWrap: true, sx: { fontWeight: 700, fontSize: 14 } } }}
          />
        </ListItemButton>
      ))}
    </List>
  );
}
