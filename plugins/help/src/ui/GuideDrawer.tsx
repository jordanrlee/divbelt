import CloseRounded from '@mui/icons-material/CloseRounded';
import { Box, Button, Drawer, Typography } from '@mui/material';
import type { AppLayerProps } from '@divbelt/plugin-api/ui';
import { IconAction, providePageHelp } from '@divbelt/ui';
import { useEffect, useRef, useState } from 'react';
import { guideIdForPage } from '../shared/guides';
import { HELP_PAGE } from '../shared/tour';
import { TOOL_GUIDES } from './guide-files';
import { showGuideOnHelpPage } from './guide-store';
import { Markdown } from './Markdown';
import { isOnPage, ringControl } from './show-me';
import { GUIDE_VIDEOS } from './videos';

const WIDTH = 560;
// the drawer finishes its close motion before the ring is drawn
const CLOSE_MS = 300;

const guideFor = (page: string) => {
  const id = guideIdForPage(page);
  return id ? (TOOL_GUIDES.find((g) => g.id === id) ?? null) : null;
};

/** The guide of the shown tool in a side drawer, opened by the help icon in the page header. */
export function GuideDrawer({ page, navigate }: AppLayerProps) {
  const [openOn, setOpenOn] = useState<string | null>(null);
  useEffect(
    () =>
      providePageHelp({
        has: (p) => guideFor(p) !== null,
        open: (p) => setOpenOn(p),
      }),
    [],
  );
  // the drawer belongs to one page and closes when the window shows another
  const pageRef = useRef(page);
  useEffect(() => {
    if (pageRef.current !== page) setOpenOn(null);
    pageRef.current = page;
  }, [page]);

  const guide = openOn === page ? guideFor(page) : null;
  const video = guide ? GUIDE_VIDEOS[guide.id] : undefined;
  const close = () => setOpenOn(null);
  const showMe = (testId: string) => {
    if (!isOnPage(testId)) return false;
    close();
    window.setTimeout(() => ringControl(testId), CLOSE_MS);
    return true;
  };
  const openInHelp = () => {
    if (!guide) return;
    showGuideOnHelpPage(guide.id);
    close();
    navigate(HELP_PAGE);
  };

  return (
    <Drawer
      anchor="right"
      open={guide !== null}
      onClose={close}
      slotProps={{
        backdrop: { sx: { bgcolor: 'var(--ek-scrim)' } },
        paper: {
          sx: {
            width: WIDTH,
            maxWidth: '100vw',
            bgcolor: 'background.paper',
            backgroundImage: 'none',
          },
        },
      }}
    >
      {guide && (
        <Box
          role="dialog"
          aria-labelledby="ek-guide-title"
          data-testid="guide-drawer"
          sx={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 }}
        >
          <Box
            component="header"
            sx={{
              display: 'flex',
              alignItems: 'center',
              gap: 1,
              px: 3,
              minHeight: 72,
              borderBottom: 1,
              borderColor: 'divider',
              flexShrink: 0,
            }}
          >
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography id="ek-guide-title" variant="h2" noWrap>
                {guide.title}
              </Typography>
              <Typography variant="caption" component="div" noWrap>
                How to use this tool
              </Typography>
            </Box>
            <Button variant="outlined" size="small" onClick={openInHelp} data-testid="guide-open-help">
              Open in Help
            </Button>
            <Box sx={{ mr: -1 }}>
              <IconAction title="Close" onClick={close} testId="guide-close" size="medium">
                <CloseRounded />
              </IconAction>
            </Box>
          </Box>
          <Box
            sx={{ flex: 1, minHeight: 0, overflowY: 'auto', px: 3, pt: 2, pb: 3 }}
            data-testid="guide-body"
          >
            {video && (
              <Box
                component="video"
                src={video}
                controls
                preload="metadata"
                data-testid="guide-video"
                sx={{
                  display: 'block',
                  width: '100%',
                  aspectRatio: '16 / 9',
                  bgcolor: 'var(--ek-well)',
                  borderRadius: 'var(--ek-r-inner)',
                  mb: 2,
                }}
              />
            )}
            <Markdown blocks={guide.blocks} onShow={showMe} />
          </Box>
        </Box>
      )}
    </Drawer>
  );
}
