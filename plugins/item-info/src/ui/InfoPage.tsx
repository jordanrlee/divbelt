import { Box, Typography } from '@mui/material';
import type { PageProps } from '@divbelt/plugin-api/ui';
import { Card, CardGrid, Empty, invoke, Page, TextInput, Trunc, usePlugin } from '@divbelt/ui';
import { useEffect, useRef, useState } from 'react';
import type { InfoResult, SearchHit } from '../shared/types';
import { InfoView, PLUGIN, useDisplay } from './InfoView';

/** The lookup page: search a base or unique by name and see its info. */
export function InfoPage(_props: PageProps) {
  const api = usePlugin(PLUGIN);
  const display = useDisplay();
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<{ query: string; hits: SearchHit[] }>({ query: '', hits: [] });
  const [picked, setPicked] = useState<SearchHit | null>(null);
  const [result, setResult] = useState<InfoResult | null>(null);
  const [loading, setLoading] = useState(false);
  // only the newest lookup may show, when the user picks again before one returns
  const asked = useRef(0);

  useEffect(() => {
    let alive = true;
    const t = setTimeout(() => {
      if (!query.trim()) return setFound({ query, hits: [] });
      invoke('plugin:invoke', PLUGIN, 'search', [query]).then(
        (h) => alive && setFound({ query, hits: h as SearchHit[] }),
        () => alive && setFound({ query, hits: [] }),
      );
    }, 150);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [query]);

  const hits = query.trim() ? found.hits : [];
  const open = (h: SearchHit) => {
    setPicked(h);
    setResult(null);
    setLoading(true);
    const ask = ++asked.current;
    void api.invoke<InfoResult>('lookup', h.kind, h.name).then(
      (r) => {
        if (ask !== asked.current) return;
        setResult(r);
        setLoading(false);
      },
      () => ask === asked.current && setLoading(false),
    );
  };
  const isPicked = (h: SearchHit) => picked?.kind === h.kind && picked.name === h.name;

  return (
    <Page title="Item info" sub="Look up a base item or a unique by name">
      <CardGrid cols="2:1">
        <Card title="Details" testId="info-details">
          <Box sx={{ height: 640, bgcolor: 'var(--ek-panel)', borderRadius: 'var(--ek-r-inner)' }}>
            {result ? (
              <InfoView result={result} display={display} />
            ) : (
              <Box sx={{ p: 2 }} data-testid={loading ? 'info-page-loading' : undefined}>
                <Empty>
                  {loading ? 'Loading the item' : 'Search for an item and pick it from the list.'}
                </Empty>
              </Box>
            )}
          </Box>
        </Card>
        <Card title="Search" count={hits.length} hint="Bases and uniques">
          <TextInput
            value={query}
            onChange={setQuery}
            placeholder="Item name"
            width="100%"
            testId="info-search"
            onEnter={() => hits[0] && open(hits[0])}
          />
          <Box sx={{ mt: 1.5, height: 560, overflowY: 'auto' }} data-testid="info-hits">
            {query.trim() && found.query === query && hits.length === 0 && (
              <Empty>No item matches that name.</Empty>
            )}
            {hits.map((h) => (
              <Box
                key={`${h.kind}:${h.name}`}
                role="button"
                tabIndex={0}
                aria-pressed={isPicked(h)}
                onClick={() => open(h)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    open(h);
                  }
                }}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1,
                  height: 36,
                  px: 1.5,
                  borderRadius: 'var(--ek-r-inner)',
                  cursor: 'pointer',
                  outline: 'none',
                  bgcolor: isPicked(h) ? 'var(--ek-obs3)' : 'transparent',
                  '&:hover': { bgcolor: isPicked(h) ? 'var(--ek-obs3)' : 'var(--ek-obs2)' },
                  '&:focus-visible': { bgcolor: 'var(--ek-obs3)' },
                }}
              >
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Trunc
                    variant="body2"
                    color={h.kind === 'unique' ? 'var(--ek-item-unique)' : 'var(--ek-item-normal)'}
                  >
                    {h.name}
                  </Trunc>
                </Box>
                <Typography
                  variant="caption"
                  color="text.secondary"
                  noWrap
                  sx={{ width: 96, textAlign: 'right' }}
                >
                  {h.itemClass}
                </Typography>
              </Box>
            ))}
          </Box>
        </Card>
      </CardGrid>
    </Page>
  );
}
