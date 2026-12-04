import type { ToolDef, ToolFn } from './tools';
import type { z } from 'zod';

/** Collects a plugin's tools in a test and calls them as the host does: input parsed by the schema first. */
export function toolSink() {
  const tools = new Map<string, { def: ToolDef; fn: ToolFn<z.ZodObject> }>();
  return {
    tool: <S extends z.ZodObject>(def: ToolDef<S>, fn: ToolFn<S>) =>
      void tools.set(def.name, { def: def as unknown as ToolDef, fn: fn as ToolFn<z.ZodObject> }),
    names: () => [...tools.keys()].sort(),
    def: (name: string) => tools.get(name)!.def,
    call: async <T = unknown>(name: string, input: unknown = {}): Promise<T> => {
      const t = tools.get(name);
      if (!t) throw new Error(`no tool ${name}`);
      return (await t.fn(t.def.input.parse(input))) as T;
    },
  };
}
