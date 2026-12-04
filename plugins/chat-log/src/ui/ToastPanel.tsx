import ContentPasteRounded from '@mui/icons-material/ContentPasteRounded';
import { Box } from '@mui/material';
import type { PanelProps } from '@divbelt/plugin-api/ui';
import { Trunc } from '@divbelt/ui';

/** A short note over the game after a copy; it lets every click through. */
export function ToastPanel({ props }: PanelProps) {
  const text = (props as { text?: unknown } | null)?.text;
  return (
    <Box
      data-testid="chat-toast"
      sx={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 1, px: 2 }}
    >
      <ContentPasteRounded fontSize="small" sx={{ color: 'text.secondary', flexShrink: 0 }} />
      <Box sx={{ minWidth: 0 }}>
        <Trunc variant="body2" sx={{ fontWeight: 700 }}>
          {typeof text === 'string' ? text : ''}
        </Trunc>
      </Box>
    </Box>
  );
}
