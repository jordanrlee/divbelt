import FolderOpenRounded from '@mui/icons-material/FolderOpenRounded';
import { Box, Button, Typography } from '@mui/material';
import type { AppInfo } from '@divbelt/plugin-api/ui';
import { Card, CardGrid, IconAction, invoke, Row, Trunc } from '@divbelt/ui';
import { useEffect, useState } from 'react';

const INCLUDE = [
  'What you did, step by step.',
  'What you expected, and what happened instead.',
  'The tool you used. For an item tool, the item text: hover the item in the game, press Ctrl+C and paste it.',
  'The app version and your Windows version.',
  'A screenshot when the problem shows on screen.',
  'The log lines from the time of the problem.',
];

const SEND = [
  'Open an issue on the project page and pick the bug report form.',
  'Remove your account name and other personal details from logs and screenshots first.',
  'For a security problem, do not open a public issue. Follow the security policy of the project.',
];

const go = (page: string) => void invoke('app:show-window', page);

/** What a good problem report holds and where the app keeps logs and crash reports. */
export function ReportTab() {
  const [info, setInfo] = useState<AppInfo | null>(null);
  useEffect(() => {
    let alive = true;
    void invoke('app:info').then((i) => alive && setInfo(i));
    return () => {
      alive = false;
    };
  }, []);
  return (
    <>
      <CardGrid cols={2}>
        <Card title="What to include" hint="A clear report gets a fix sooner" testId="help-report">
          <Lines items={INCLUDE} />
        </Card>
        <Card title="Where to find it" hint="Everything stays on this computer">
          <Row label="Logs" hint="The latest lines, with warnings and errors">
            <Button size="small" onClick={() => go('logs')} data-testid="help-open-logs">
              Open Logs
            </Button>
          </Row>
          <Row
            label="Crash reports"
            hint={
              !info
                ? ' '
                : info.crashes.count === 0
                  ? 'None so far'
                  : info.crashes.count === 1
                    ? 'One report'
                    : `${info.crashes.count} reports`
            }
          >
            <IconAction
              title="Open the crash reports folder"
              onClick={() => void invoke('app:open-crashes')}
              testId="help-open-crashes"
            >
              <FolderOpenRounded fontSize="small" />
            </IconAction>
          </Row>
          <Row label="Version" hint="The About page has the full details">
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Typography variant="body2" sx={{ fontVariantNumeric: 'tabular-nums' }}>
                {info?.version ?? ''}
              </Typography>
              <Button size="small" onClick={() => go('about')} data-testid="help-open-about">
                Open About
              </Button>
            </Box>
          </Row>
          <Row label="Your data" hint="Settings and notes">
            <Box sx={{ maxWidth: 260 }}>
              <Trunc variant="body2">{info?.userData ?? ''}</Trunc>
            </Box>
          </Row>
        </Card>
      </CardGrid>
      <Card title="Where to send it" hint="Reports go to the project page">
        <Lines items={SEND} />
      </Card>
    </>
  );
}

function Lines({ items }: { items: string[] }) {
  return (
    <Box component="ul" sx={{ m: 0, pl: 2.75, display: 'flex', flexDirection: 'column', gap: 0.75 }}>
      {items.map((t) => (
        <Typography key={t} component="li" variant="body2" sx={{ color: 'text.secondary', lineHeight: 1.65 }}>
          {t}
        </Typography>
      ))}
    </Box>
  );
}
