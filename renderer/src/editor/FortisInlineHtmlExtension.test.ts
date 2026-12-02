import {describe, expect, it} from 'vitest';
import MarkdownIt from 'markdown-it';
import Token from 'markdown-it/lib/token';
import {formatInlineHtml, renderInlineBreakHtml} from './FortisInlineHtmlExtension';

const inlineTokens = (markdown: string) => new MarkdownIt({html: true}).parseInline(markdown, {})[0].children!;

describe('visual inline HTML', () => {
  it('renders portable br tags as line breaks instead of source text', () => {
    const rendered = renderInlineBreakHtml(' <BR /> ');
    expect(rendered?.matches('span[data-html][data-fortis-inline-break]')).toBe(true);
    expect(rendered?.querySelector('br')).not.toBeNull();
    expect(rendered?.textContent).toBe('');
  });

  it('leaves other inline HTML to the editor HTML node', () => {
    expect(renderInlineBreakHtml('<strong>')).toBeNull();
  });

  it('turns the client heading HTML into editable colored text', () => {
    const tokens = formatInlineHtml(inlineTokens('Request <font color="red">/api/v1/strategies/compare/batch</font>'), Token);
    expect(tokens.map((token) => token.type)).toEqual(['text', 'fortis_inline_html_open', 'text', 'fortis_inline_html_close']);
    expect(tokens[1].attrGet('opening')).toBe('<font color="red">');
    expect(tokens[1].attrGet('closing')).toBe('</font>');
    expect(tokens[1].attrGet('style')).toContain('color: red');
    expect(tokens[2].content).toBe('/api/v1/strategies/compare/batch');
  });

  it('restores outer formatting after nested HTML and keeps Markdown marks', () => {
    const tokens = formatInlineHtml(inlineTokens('<font color="red">outer <span style="color:blue">**inner**</span> outer</font>'), Token);
    const openings = tokens.filter((token) => token.type === 'fortis_inline_html_open');
    expect(openings.map((token) => token.attrGet('style'))).toEqual(['color: red;', 'color: blue;', 'color: red;']);
    expect(openings[1].attrGet('opening')).toBe('<font color="red"><span style="color:blue">');
    expect(openings[1].attrGet('closing')).toBe('</span></font>');
    expect(tokens.some((token) => token.type === 'strong_open')).toBe(true);
    expect(tokens.filter((token) => token.type === 'fortis_inline_html_close')).toHaveLength(3);
  });

  it('leaves code, unsupported and unmatched tags unchanged', () => {
    const original = inlineTokens('`<font color="red">literal</font>` <img src="x"> <font color="red">unclosed');
    expect(formatInlineHtml(original, Token)).toEqual(original);
  });
});
