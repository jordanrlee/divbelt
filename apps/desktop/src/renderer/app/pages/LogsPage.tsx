import { Box, Typography } from '@mui/material';
import type { LogEntry } from '@divbelt/plugin-api/ui';
import { Card, Empty, invoke, matchesSearch, Page, SearchField, Select, useEvent } from '@divbelt/ui';
import { useEffect, useState } from 'react';

const LEVELS = [
  { value: 'info', label: 'Info and above' },
  { value: 'warn', label: 'Warnings and errors' },
  { value: 'error', label: 'Errors only' },
  { value: 'debug', label: 'Everything' },
];
const RANK: Record<LogEntry['level'], number> = { debug: 0, info: 1, warn: 2, error: 3 };

/** The recent log, newest first, for finding out why something did not work. */
export function LogsPage() {
  const [entries, setEntries] = useState<LogEntry[]>([]);
  const [level, setLevel] = useState<LogEntry['level']>('info');
  const [query, setQuery] = useState('');
  useEffect(() => {
    void invoke('app:logs').then(setEntries);
  }, []);
  useEvent('log:entry', (e) => setEntries((old) => [...old.slice(-999), e]));
  const leveled = entries.filter((e) => RANK[e.level] >= RANK[level]);
  const shown = leveled.filter((e) => matchesSearch(query, e.message, e.scope)).reverse();
  return (
    <Page
      title="Logs"
      sub="What the app did recently; nothing leaves your computer"
      actions={
        <>
          <SearchField
            value={query}
            onChange={setQuery}
            placeholder="Search the log"
            testId="log-search"
            width={240}
          />
          <Select value={level} options={LEVELS} onChange={(v) => setLevel(v as LogEntry['level'])} />
        </>
      }
    >
      <Card title="Entries" count={shown.length}>
        <Box sx={{ height: 'calc(100vh - 260px)', minHeight: 240, overflowY: 'auto' }} data-testid="log-list">
          {shown.length === 0 && (
            <Empty fill>
              {leveled.length === 0 ? 'No entries at this level.' : 'Nothing matches the search.'}
            </Empty>
          )}
          {shown.slice(0, 500).map((e, i) => (
            <Box
              key={`${e.at}-${i}`}
              sx={{
                fontFamily: 'var(--ek-mono)',
                fontSize: 12,
                display: 'grid',
                gridTemplateColumns: '84px 56px 120px 1fr',
                gap: 1.5,
                py: 0.5,
                alignItems: 'baseline',
              }}
            >
              <Typography component="span" sx={{ font: 'inherit', color: 'text.secondary' }}>
                {new Date(e.at).toLocaleTimeString()}
              </Typography>
              <Typography
                component="span"
                sx={{
                  font: 'inherit',
                  fontWeight: 700,
                  color:
                    e.level === 'error'
                      ? 'var(--ek-crit)'
                      : e.level === 'warn'
                        ? 'var(--ek-warn)'
                        : 'text.secondary',
                }}
              >
                {e.level}
              </Typography>
              <Typography
                component="span"
                noWrap
                sx={{ font: 'inherit', color: 'text.secondary' }}
                title={e.scope}
              >
                {e.scope}
              </Typography>
              <Typography component="span" sx={{ font: 'inherit', wordBreak: 'break-word' }}>
                {e.message}
              </Typography>
            </Box>
          ))}
        </Box>
      </Card>
    </Page>
  );
}
