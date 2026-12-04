import CloseRounded from '@mui/icons-material/CloseRounded';
import PlayArrowRounded from '@mui/icons-material/PlayArrowRounded';
import { Box } from '@mui/material';
import type { PageProps } from '@divbelt/plugin-api/ui';
import { Card, CardGrid, Chip, Empty, IconAction, Page, Trunc, usePluginData } from '@divbelt/ui';
import { classLine } from '../shared/classes';
import type { BuildView, ImportState } from '../shared/types';
import { LIST_HEIGHT, ListRow, NameCell, Note, PLUGIN, ROW_HEIGHT, useAction, when } from './parts';
import { AccountSource, NinjaSource, PasteSource } from './sources';
import { ActiveBuild, BuildContents } from './summary';

/** The page: the active build and all it holds, the import sources and the recent imports. */
export function ImportPage(_props: PageProps) {
  const live = usePluginData<ImportState>(PLUGIN, 'state', [], ['changed']);
  const st = live.data;
  const active = st?.active ?? null;
  return (
    <Page title="Build import" sub="Import a build once and every tool reads it">
      <ActiveBuild build={active} loading={!st} />
      {active && <BuildContents build={active} />}
      <CardGrid cols={2}>
        <PasteSource />
        <AccountSource />
      </CardGrid>
      <NinjaSource />
      <History list={st?.history ?? []} />
    </Page>
  );
}

const sourceText = (b: BuildView) => (b.source === 'pob' ? 'Path of Building' : b.origin);

function History({ list }: { list: Array<BuildView & { active: boolean }> }) {
  const act = useAction();
  return (
    <Card
      title="Recent imports"
      count={list.length}
      hint="The last ten imports; pick one to make it active"
      testId="bi-history"
    >
      <Box sx={{ height: Math.min(LIST_HEIGHT + 2 * ROW_HEIGHT, 10 * ROW_HEIGHT), overflowY: 'auto' }}>
        {list.length === 0 ? (
          <Empty>Builds you import show here.</Empty>
        ) : (
          list.map((b) => (
            <ListRow key={b.key} testId="bi-history-row">
              <NameCell name={b.character || 'Unnamed character'} sub={classLine(b)} />
              <Box sx={{ width: 220, flexShrink: 0, minWidth: 0 }}>
                <Trunc variant="caption" color="text.secondary">
                  {sourceText(b)}
                </Trunc>
                <Trunc variant="caption" color="text.secondary">
                  {when(b.importedAt)}
                </Trunc>
              </Box>
              <Box sx={{ width: 72, flexShrink: 0, display: 'flex', justifyContent: 'center' }}>
                {b.active ? (
                  <Chip tone="good" title="Every tool reads this build">
                    Active
                  </Chip>
                ) : (
                  <IconAction
                    title="Make this the active build"
                    onClick={() => void act.run(b.key, 'activate', [b.key])}
                    disabled={act.busy !== null}
                    testId="bi-activate"
                  >
                    <PlayArrowRounded fontSize="small" />
                  </IconAction>
                )}
              </Box>
              <IconAction
                title="Remove from the list"
                onClick={() => void act.run(b.key, 'remove', [b.key])}
                disabled={act.busy !== null}
                testId="bi-remove"
              >
                <CloseRounded fontSize="small" />
              </IconAction>
            </ListRow>
          ))
        )}
      </Box>
      <Note msg={act.msg} testId="bi-history-note" />
    </Card>
  );
}
