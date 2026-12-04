/** One XML element: its name, attributes, child elements and its own text. */
export interface XmlElement {
  name: string;
  attrs: Record<string, string>;
  children: XmlElement[];
  /** Text directly inside the element, entities decoded, not trimmed. */
  text: string;
}

export class XmlError extends Error {}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** Replaces the XML entities and numeric character references in a text. */
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#')
      return String.fromCodePoint(
        e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1)),
      );
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** Escapes text for an XML attribute or element. */
export const encodeEntities = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const ATTR = /([A-Za-z_][\w.:-]*)\s*=\s*("([^"]*)"|'([^']*)')/g;

/** Parses a document with elements, attributes, text, comments and CDATA; throws XmlError when it is not well formed. */
export function parseXml(src: string): XmlElement {
  const root: XmlElement = { name: '#document', attrs: {}, children: [], text: '' };
  const stack: XmlElement[] = [root];
  let i = 0;
  while (i < src.length) {
    const lt = src.indexOf('<', i);
    const top = stack[stack.length - 1]!;
    if (lt < 0) {
      top.text += decodeEntities(src.slice(i));
      break;
    }
    if (lt > i) top.text += decodeEntities(src.slice(i, lt));
    if (src.startsWith('<!--', lt)) {
      const end = src.indexOf('-->', lt + 4);
      if (end < 0) throw new XmlError('A comment is not closed.');
      i = end + 3;
    } else if (src.startsWith('<![CDATA[', lt)) {
      const end = src.indexOf(']]>', lt + 9);
      if (end < 0) throw new XmlError('A CDATA section is not closed.');
      top.text += src.slice(lt + 9, end);
      i = end + 3;
    } else if (src.startsWith('<?', lt) || src.startsWith('<!', lt)) {
      const end = src.indexOf('>', lt);
      if (end < 0) throw new XmlError('A declaration is not closed.');
      i = end + 1;
    } else if (src[lt + 1] === '/') {
      const end = src.indexOf('>', lt);
      if (end < 0) throw new XmlError('A closing tag is not closed.');
      const name = src.slice(lt + 2, end).trim();
      if (stack.length < 2 || top.name !== name) throw new XmlError(`Unexpected closing tag </${name}>.`);
      stack.pop();
      i = end + 1;
    } else {
      let end = lt + 1;
      let quote = '';
      for (; end < src.length; end++) {
        const ch = src[end];
        if (quote) {
          if (ch === quote) quote = '';
        } else if (ch === '"' || ch === "'") quote = ch;
        else if (ch === '>') break;
      }
      if (end >= src.length) throw new XmlError('A tag is not closed.');
      let body = src.slice(lt + 1, end);
      const selfClosing = body.endsWith('/');
      if (selfClosing) body = body.slice(0, -1);
      const name = /^[A-Za-z_][\w.:-]*/.exec(body)?.[0];
      if (!name) throw new XmlError('A tag has no name.');
      const attrs: Record<string, string> = {};
      for (const m of body.slice(name.length).matchAll(ATTR))
        attrs[m[1]!] = decodeEntities(m[3] ?? m[4] ?? '');
      const el: XmlElement = { name, attrs, children: [], text: '' };
      top.children.push(el);
      if (!selfClosing) stack.push(el);
      i = end + 1;
    }
  }
  if (stack.length !== 1) throw new XmlError(`The element <${stack[stack.length - 1]!.name}> is not closed.`);
  const doc = root.children[0];
  if (!doc || root.children.length !== 1) throw new XmlError('The document needs exactly one root element.');
  return doc;
}

/** The first child element with this name, or null. */
export const child = (el: XmlElement | null | undefined, name: string): XmlElement | null =>
  el?.children.find((c) => c.name === name) ?? null;

/** Every child element with this name. */
export const childrenOf = (el: XmlElement | null | undefined, name: string): XmlElement[] =>
  el?.children.filter((c) => c.name === name) ?? [];
