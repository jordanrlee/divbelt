import type { BuildSnapshot } from '@divbelt/build';
import { ASCENDANCY_CLASS } from '@divbelt/characters';

/** Splits a class field that holds an ascendancy, such as "Titan", into base class and ascendancy. */
export function splitClass(name: string): { className: string; ascendancy: string } {
  const base = Object.hasOwn(ASCENDANCY_CLASS, name) ? ASCENDANCY_CLASS[name] : undefined;
  return base ? { className: base, ascendancy: name } : { className: name, ascendancy: '' };
}

/** The build with its class field split into base class and ascendancy when it names an ascendancy. */
export function withAscendancy(build: BuildSnapshot): BuildSnapshot {
  if (build.ascendancy) return build;
  const { className, ascendancy } = splitClass(build.className);
  return ascendancy ? { ...build, className, ascendancy } : build;
}

/** The ascendancy, or the class when none is chosen, with the level, such as "Titan, level 92". */
export function classLine(b: { className: string; ascendancy: string; level: number }): string {
  return `${b.ascendancy || b.className || 'Unknown class'}, level ${b.level}`;
}
