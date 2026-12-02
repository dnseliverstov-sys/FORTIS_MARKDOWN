export const INLINE_FORMAT_TAGS = new Set(['font', 'span', 'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'del', 'mark', 'sub', 'sup', 'small']);
const STYLE_PROPERTIES = ['color', 'background-color', 'font-family', 'font-size', 'font-weight', 'font-style', 'text-decoration', 'text-decoration-line', 'vertical-align'];

/** Inline formatting must never bring layout rules or network resources into the editor. */
export function safeInlineStyle(value: string): string {
  const parsed = document.createElement('span').style;
  parsed.cssText = value;
  const safe = document.createElement('span').style;
  for (const property of STYLE_PROPERTIES) {
    const content = parsed.getPropertyValue(property);
    if (content && !/(?:url\s*\(|expression\s*\(|@import|javascript:)/iu.test(content)) safe.setProperty(property, content);
  }
  return safe.cssText;
}

export interface InlineHtmlTag {
  tag: string;
  closing: boolean;
  style: string;
}

export function parseInlineHtmlTag(html: string): InlineHtmlTag | null {
  const closing = html.match(/^<\/([a-z]+)\s*>$/iu);
  if (closing) return INLINE_FORMAT_TAGS.has(closing[1].toLowerCase()) ? {tag: closing[1].toLowerCase(), closing: true, style: ''} : null;
  const opening = html.match(/^<([a-z]+)(?:\s[^<>]*)?>$/iu);
  if (!opening || !INLINE_FORMAT_TAGS.has(opening[1].toLowerCase()) || /\/\s*>$/u.test(html)) return null;
  const tag = opening[1].toLowerCase();
  const template = document.createElement('template');
  template.innerHTML = html;
  const element = template.content.firstElementChild as HTMLElement | null;
  if (!element || element.tagName.toLowerCase() !== tag || element.childNodes.length) return null;
  const style = document.createElement('span').style;
  if (tag === 'b' || tag === 'strong') style.fontWeight = 'bold';
  if (tag === 'i' || tag === 'em') style.fontStyle = 'italic';
  if (tag === 'u') style.textDecorationLine = 'underline';
  if (['s', 'strike', 'del'].includes(tag)) style.textDecorationLine = 'line-through';
  if (tag === 'mark') {style.backgroundColor = 'yellow'; style.color = 'black';}
  if (tag === 'sub' || tag === 'sup') {style.verticalAlign = tag === 'sub' ? 'sub' : 'super'; style.fontSize = 'smaller';}
  if (tag === 'small') style.fontSize = 'smaller';
  if (tag === 'font') {
    style.color = element.getAttribute('color') || '';
    style.fontFamily = element.getAttribute('face') || '';
    const size = element.getAttribute('size')?.trim();
    if (size && /^[+-]?\d+$/u.test(size)) {
      const index = /^[+-]/u.test(size) ? 3 + Number(size) : Number(size);
      style.fontSize = `${[10, 13, 16, 18, 24, 32, 48][Math.max(1, Math.min(7, index)) - 1]}px`;
    }
  }
  const explicit = document.createElement('span').style;
  explicit.cssText = safeInlineStyle(element.getAttribute('style') || '');
  for (const property of STYLE_PROPERTIES) {
    const value = explicit.getPropertyValue(property);
    if (value) style.setProperty(property, value);
  }
  return {tag, closing: false, style: safeInlineStyle(style.cssText)};
}
