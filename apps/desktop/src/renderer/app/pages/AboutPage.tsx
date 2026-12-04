import FolderOpenRounded from '@mui/icons-material/FolderOpenRounded';
import { Box, Typography } from '@mui/material';
import type { AppInfo } from '@divbelt/plugin-api/ui';
import { Card, CardGrid, IconAction, invoke, Page, Row, Trunc } from '@divbelt/ui';
import { useEffect, useState } from 'react';
import { useUpdateState } from '../UpdateReady';

/** Version, where data lives, and the rules the app follows. */
export function AboutPage() {
  const [info, setInfo] = useState<AppInfo | null>(null);
  const update = useUpdateState();
  useEffect(() => {
    void invoke('app:info').then(setInfo);
  }, []);
  if (!info) return null;
  return (
    <Page title="About" sub="Free and open source. No accounts, no tiers, no tracking.">
      <CardGrid cols={2}>
        <Card title="DivBelt" hint={`Version ${info.version}`}>
          <Row label="Electron">
            <Typography variant="body2">{info.electron}</Typography>
          </Row>
          <Row label="Node">
            <Typography variant="body2">{info.node}</Typography>
          </Row>
          <Row label="Platform">
            <Typography variant="body2">{info.platform}</Typography>
          </Row>
          <Row label="Your data">
            <Box sx={{ maxWidth: 260 }}>
              <Trunc variant="body2">{info.userData}</Trunc>
            </Box>
          </Row>
          <Row label="Crash reports" hint="Kept on this computer only">
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Typography variant="body2" data-testid="about-crashes">
                {info.crashes.count === 0 ? 'None' : info.crashes.count}
              </Typography>
              <IconAction
                title="Open the crash reports folder"
                onClick={() => void invoke('app:open-crashes')}
                testId="about-open-crashes"
              >
                <FolderOpenRounded fontSize="small" />
              </IconAction>
            </Box>
          </Row>
          <Row label="Updates">
            <Box sx={{ maxWidth: 260 }} data-testid="about-updates">
              <Trunc variant="body2" lines={2} sx={{ textAlign: 'right' }}>
                {update?.text ?? info.updates}
              </Trunc>
            </Box>
          </Row>
        </Card>
        <Card title="Fair play" hint="How DivBelt stays within the game's rules">
          {[
            'One game action per key press. No macros.',
            'It never reads or changes game memory.',
            'It reads the clipboard, Client.txt, the screen and public websites only.',
            'Prices come from poe.ninja and the official trade site.',
          ].map((t) => (
            <Typography key={t} variant="body2" sx={{ py: 0.75 }}>
              {t}
            </Typography>
          ))}
        </Card>
      </CardGrid>
      <Typography variant="caption">
        DivBelt is a fan project, not affiliated with or endorsed by Grinding Gear Games. Path of Exile is a
        trademark of Grinding Gear Games.
      </Typography>
    </Page>
  );
}
