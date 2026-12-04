import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import { Box, Button } from '@mui/material';
import type { PageProps } from '@divbelt/plugin-api/ui';
import { Card, CardGrid, Page, Row, Select, Trunc } from '@divbelt/ui';
import { activeText, ascendancyOptions, CLASS_OPTIONS, leagueOptions, Note, useHeatmap } from './parts';

const SELECT_WIDTH = 260;

/** The page: class, ascendancy and league picks that open the poe.ninja heatmap, and the active build. */
export function HeatmapPage(_props: PageProps) {
  const h = useHeatmap();
  const active = h.state?.active ?? null;
  return (
    <Page title="Heatmap" sub="Open the poe.ninja passive tree heatmap of a class in your browser">
      <CardGrid cols="2:1">
        <Card
          title="Class and league"
          hint="The tool remembers your last picks"
          testId="hm-picks"
          foot={
            <Button
              variant="contained"
              startIcon={<OpenInNewRounded />}
              onClick={() => void h.run('open')}
              data-testid="hm-open"
            >
              Open heatmap
            </Button>
          }
        >
          <Row label="Class">
            <Select
              value={h.picks.className}
              options={CLASS_OPTIONS}
              onChange={(v) => h.set({ className: v })}
              width={SELECT_WIDTH}
              testId="hm-class"
            />
          </Row>
          <Row label="Ascendancy" hint="Any ascendancy shows every build of the class">
            <Select
              value={h.picks.ascendancy}
              options={ascendancyOptions(h.picks.className)}
              onChange={(v) => h.set({ ascendancy: v })}
              width={SELECT_WIDTH}
              testId="hm-ascendancy"
            />
          </Row>
          <Row label="League" hint="The app league follows the app settings">
            <Select
              value={h.picks.league}
              options={leagueOptions(h.state)}
              onChange={(v) => h.set({ league: v })}
              width={SELECT_WIDTH}
              testId="hm-league"
            />
          </Row>
          <Note text={h.error} testId="hm-error" />
        </Card>
        <Card
          title="Active build"
          hint="Open the heatmap of the build you imported"
          testId="hm-active"
          foot={
            <Button
              variant="outlined"
              startIcon={<OpenInNewRounded />}
              onClick={() => void h.run('open-active')}
              disabled={!active}
              data-testid="hm-open-active"
            >
              Open for this build
            </Button>
          }
        >
          <Box sx={{ minHeight: 56, display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
            <Trunc variant="body2" sx={{ fontWeight: 700 }}>
              {active?.character || activeText(active)}
            </Trunc>
            <Trunc variant="caption" color="text.secondary">
              {active ? activeText(active) : 'Import a build to open its class here'}
            </Trunc>
          </Box>
        </Card>
      </CardGrid>
      <Trunc variant="caption" color="text.secondary">
        poe.ninja does not allow its pages inside other apps, so the heatmap opens in your browser.
      </Trunc>
    </Page>
  );
}
