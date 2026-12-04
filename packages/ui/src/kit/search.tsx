import CloseRounded from '@mui/icons-material/CloseRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import { IconButton, InputAdornment, TextField } from '@mui/material';

export { matchesSearch, searchWords } from '@divbelt/core';

/**
 * A search box for long lists: a search icon, a clear button that appears with text, and Escape to clear.
 * The placeholder doubles as its accessible name.
 */
export function SearchField({
  value,
  onChange,
  placeholder,
  testId,
  width = '100%',
  maxLength = 100,
  onEnter,
  autoFocus,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  testId?: string;
  width?: number | string;
  maxLength?: number;
  onEnter?: () => void;
  autoFocus?: boolean;
}) {
  return (
    <TextField
      size="small"
      value={value}
      placeholder={placeholder}
      autoFocus={autoFocus}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onEnter?.();
        else if (e.key === 'Escape' && value) {
          e.stopPropagation();
          onChange('');
        }
      }}
      sx={{ width, flexShrink: 0 }}
      slotProps={{
        htmlInput: { maxLength, 'data-testid': testId, spellCheck: false, 'aria-label': placeholder },
        input: {
          startAdornment: (
            <InputAdornment position="start">
              <SearchRounded fontSize="small" sx={{ color: 'text.secondary' }} />
            </InputAdornment>
          ),
          endAdornment: (
            <InputAdornment position="end" sx={{ visibility: value ? 'visible' : 'hidden' }}>
              <IconButton
                size="small"
                edge="end"
                aria-label="Clear the search"
                title="Clear the search"
                onClick={() => onChange('')}
                data-testid={testId ? `${testId}-clear` : undefined}
                tabIndex={value ? 0 : -1}
              >
                <CloseRounded fontSize="small" />
              </IconButton>
            </InputAdornment>
          ),
        },
      }}
    />
  );
}
