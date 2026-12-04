import { TOOL_NAME, type ToolDef, type ToolFn } from '@divbelt/plugin-api';
import { toJSONSchema, type z } from 'zod';

export interface RegisteredTool {
  /** The full name Claude sees, such as "pob_edit". */
  name: string;
  pluginId: string;
  def: ToolDef;
  fn: ToolFn<z.ZodObject>;
  /** The input as JSON Schema, for tools/list. */
  schema: Record<string, unknown>;
}

/** The prefix a plugin's tools get; "-" is not allowed in a tool name. */
export const toolPrefix = (pluginId: string): string => pluginId.replace(/-/g, '_');

/** Every tool of every enabled plugin and of the app itself. */
export class ToolRegistry {
  private readonly tools = new Map<string, RegisteredTool>();
  private readonly listeners = new Set<() => void>();

  /** Adds a tool and returns the function that removes it; a bad or taken name throws. */
  add<S extends z.ZodObject>(pluginId: string, def: ToolDef<S>, fn: ToolFn<S>): () => void {
    if (!TOOL_NAME.test(def.name)) throw new Error(`bad tool name "${def.name}"`);
    const name = `${toolPrefix(pluginId)}_${def.name}`;
    if (this.tools.has(name)) throw new Error(`tool "${name}" is already registered`);
    const schema = toJSONSchema(def.input, { io: 'input', unrepresentable: 'any' }) as Record<
      string,
      unknown
    >;
    delete schema.$schema;
    this.tools.set(name, {
      name,
      pluginId,
      def: def as unknown as ToolDef,
      fn: fn as ToolFn<z.ZodObject>,
      schema,
    });
    this.changed();
    return () => {
      if (this.tools.get(name)?.fn === fn) {
        this.tools.delete(name);
        this.changed();
      }
    };
  }

  get(name: string): RegisteredTool | undefined {
    return this.tools.get(name);
  }

  /** Tools in name order. */
  list(): RegisteredTool[] {
    return [...this.tools.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private changed() {
    for (const fn of this.listeners) fn();
  }
}
