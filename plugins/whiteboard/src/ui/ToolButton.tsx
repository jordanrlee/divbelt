import { ButtonBase, SvgIcon, Tooltip, type SvgIconProps } from '@mui/material';
import type { ReactNode } from 'react';

/** A fixed-size toolbar button with a tooltip; the selected one shows with a background fill. */
export function ToolButton({
  title,
  selected,
  disabled,
  onClick,
  children,
  testId,
}: {
  title: string;
  selected?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: ReactNode;
  testId?: string;
}) {
  return (
    <Tooltip title={title}>
      <span style={{ display: 'inline-flex' }}>
        <ButtonBase
          aria-label={title}
          aria-pressed={selected}
          disabled={disabled}
          onClick={onClick}
          data-testid={testId}
          sx={{
            width: 36,
            height: 36,
            flexShrink: 0,
            borderRadius: 'var(--ek-r-inner)',
            color: selected ? 'text.primary' : 'text.secondary',
            bgcolor: selected ? 'var(--ek-obs4)' : 'transparent',
            '&:hover': { bgcolor: selected ? 'var(--ek-obs4)' : 'var(--ek-obs3)', color: 'text.primary' },
            '&.Mui-disabled': { opacity: 0.35 },
            '&.Mui-focusVisible': { bgcolor: 'var(--ek-obs3)' },
          }}
        >
          {children}
        </ButtonBase>
      </span>
    </Tooltip>
  );
}

/** An eraser block on its side, drawn as an outline. */
export function EraserIcon(props: SvgIconProps) {
  return (
    <SvgIcon {...props}>
      <path
        d="M14 4.5 20 10.5 11.5 19H7.5L4 15.5ZM8.5 10l6 6M12 19h8"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </SvgIcon>
  );
}
