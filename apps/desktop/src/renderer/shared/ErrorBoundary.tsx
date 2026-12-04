import { Box, Typography } from '@mui/material';
import { Component, type ErrorInfo, type ReactNode } from 'react';

/** Keeps one broken panel or page from taking down the whole window. */
export class ErrorBoundary extends Component<
  { scope: string; children: ReactNode },
  { error: Error | null }
> {
  override state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error(`[${this.props.scope}]`, error, info.componentStack);
  }

  override render() {
    if (!this.state.error) return this.props.children;
    return (
      <Box sx={{ p: 2 }} role="alert">
        <Typography variant="body2" sx={{ color: 'var(--ek-crit)', fontWeight: 700 }}>
          This part stopped working.
        </Typography>
        <Typography variant="caption" component="div" sx={{ mt: 0.5, wordBreak: 'break-word' }}>
          {this.state.error.message}
        </Typography>
      </Box>
    );
  }
}
