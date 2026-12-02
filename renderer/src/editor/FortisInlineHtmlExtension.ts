import type {ExtensionAuto} from '@gravity-ui/markdown-editor';
import type Token from 'markdown-it/lib/token';
import {parseInlineHtmlTag, safeInlineStyle, type InlineHtmlTag} from '../markdown/inlineHtml';

const INLINE_HTML = 'html_inline';
const HTML_CONTENT = 'html-content';
const INLINE_BREAK = /^<br\s*\/?\s*>$/iu;
const HTML_MARK = 'fortis_inline_html';

interface HtmlPair {open: number; close: number; style: string}

/** Turn paired inline HTML into editable marks; leave unknown/unmatched tags literal. */
export function formatInlineHtml(tokens: Token[], TokenConstructor: new(type: string, tag: string, nesting: -1 | 0 | 1) => Token): Token[] {
  const stack: Array<{index: number; tag: InlineHtmlTag}> = [];
  const pairs = new Map<number, HtmlPair>();
  const endings = new Map<number, HtmlPair>();
  tokens.forEach((token, index) => {
    if (token.type !== INLINE_HTML) return;
    const tag = parseInlineHtmlTag(token.content);
    if (!tag) return;
    if (!tag.closing) stack.push({index, tag});
    else if (stack.at(-1)?.tag.tag === tag.tag) {
      const open = stack.pop()!;
      const pair = {open: open.index, close: index, style: open.tag.style};
      pairs.set(open.index, pair);
      endings.set(index, pair);
    }
  });
  const active: HtmlPair[] = [];
  const result: Token[] = [];
  tokens.forEach((token, index) => {
    const open = pairs.get(index);
    const close = endings.get(index);
    if (!open && !close) {result.push(token); return;}
    if (active.length) result.push(new TokenConstructor(`${HTML_MARK}_close`, 'span', -1));
    if (open) active.push(open);
    else active.splice(active.indexOf(close!), 1);
    if (active.length) {
      const mark = new TokenConstructor(`${HTML_MARK}_open`, 'span', 1);
      mark.attrSet('opening', active.map((pair) => tokens[pair.open].content).join(''));
      mark.attrSet('closing', [...active].reverse().map((pair) => tokens[pair.close].content).join(''));
      mark.attrSet('style', safeInlineStyle(active.map((pair) => pair.style).join(';')));
      result.push(mark);
    }
  });
  return result;
}

export function renderInlineBreakHtml(html: string): HTMLElement | null {
  if (!INLINE_BREAK.test(html.trim())) return null;
  const element = document.createElement('span');
  element.setAttribute('data-html', '');
  element.setAttribute('data-fortis-inline-break', html);
  element.contentEditable = 'false';
  element.append(document.createElement('br'));
  return element;
}

export const FortisInlineHtmlExtension: ExtensionAuto = (builder) => {
  builder.configureMd((md) => {
    md.core.ruler.after('inline', 'fortis_inline_html', (state) => {
      for (const token of state.tokens) {
        if (token.children) token.children = formatInlineHtml(token.children, state.Token);
      }
    });
    return md;
  });
  builder.addMarkSpec(HTML_MARK, () => ({
    attrs: {opening: {default: ''}, closing: {default: ''}, style: {default: ''}},
    parseDOM: [{
      tag: 'span[data-fortis-inline-html]',
      priority: 100,
      getAttrs: (dom) => ({
        opening: (dom as HTMLElement).getAttribute('data-fortis-inline-html') || '',
        closing: (dom as HTMLElement).getAttribute('data-fortis-inline-html-close') || '',
        style: safeInlineStyle((dom as HTMLElement).getAttribute('style') || ''),
      }),
    }],
    toDOM: (mark) => ['span', {
      'data-fortis-inline-html': mark.attrs.opening,
      'data-fortis-inline-html-close': mark.attrs.closing,
      style: safeInlineStyle(String(mark.attrs.style)),
    }, 0],
  }));
  builder.addMarkdownTokenParserSpec(HTML_MARK, () => ({
    name: HTML_MARK,
    type: 'mark',
    getAttrs: (token) => ({opening: token.attrGet('opening'), closing: token.attrGet('closing'), style: token.attrGet('style')}),
  }));
  builder.addMarkSerializerSpec(HTML_MARK, () => ({
    open: (_state, mark) => String(mark.attrs.opening),
    close: (_state, mark) => String(mark.attrs.closing),
    mixable: true,
    expelEnclosingWhitespace: false,
  }));
  builder.overrideNodeSpec(INLINE_HTML, (previous) => {
    const previousToDom = previous.toDOM;
    return {
      ...previous,
      parseDOM: [{
        tag: 'span[data-fortis-inline-break]',
        getAttrs: (dom) => ({
          [HTML_CONTENT]: (dom as HTMLElement).getAttribute('data-fortis-inline-break') || '<br>',
        }),
      }, ...(previous.parseDOM || [])],
      toDOM(node) {
        const html = String(node.attrs[HTML_CONTENT] || '');
        return renderInlineBreakHtml(html)
          || previousToDom?.(node)
          || ['span', {'data-html': ''}, html];
      },
    };
  });
};
