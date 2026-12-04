/** The message of an error from the main side, without the prefixes the bridge adds. */
export const errorText = (e: unknown): string =>
  (e instanceof Error ? e.message : String(e))
    .replace(/^Error invoking remote method '[^']*': /, '')
    .replace(/^(\w*Error: )+/, '');
