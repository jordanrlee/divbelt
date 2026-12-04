/** Where a replay stands: the craft and the index of the current step. */
export interface ReplayState {
  id: number;
  step: number;
}

/** Moves one step forward or back, staying inside the craft's steps. */
export function moveStep(state: ReplayState, delta: 1 | -1, total: number): ReplayState {
  const last = Math.max(0, total - 1);
  const step = Math.min(last, Math.max(0, state.step + delta));
  return step === state.step ? state : { ...state, step };
}

/** Keeps a stored step valid after the craft changes length. */
export function clampStep(state: ReplayState, total: number): ReplayState {
  const step = Math.min(Math.max(0, total - 1), Math.max(0, state.step));
  return step === state.step ? state : { ...state, step };
}

/** "3 of 8" progress text. */
export const progressText = (step: number, total: number): string => `${step + 1} of ${total}`;
