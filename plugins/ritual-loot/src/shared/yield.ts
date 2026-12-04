/** Gives other work a turn; long loops call it often. */
export type Yield = () => Promise<void>;

export const noYield: Yield = async () => {};
