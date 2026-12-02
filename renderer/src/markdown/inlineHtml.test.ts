import {describe, expect, it} from 'vitest';
import {parseInlineHtmlTag, safeInlineStyle} from './inlineHtml';

describe('portable inline HTML formatting', () => {
  it('supports font attributes, semantic tags and safe span styles', () => {
    expect(parseInlineHtmlTag('<FONT color="red" face="serif" size="4">')).toMatchObject({tag: 'font', closing: false});
    expect(parseInlineHtmlTag('<font color="red" face="serif" size="4">')?.style).toContain('font-size: 18px');
    expect(parseInlineHtmlTag('<strong>')?.style).toContain('font-weight: bold');
    expect(parseInlineHtmlTag('<span style="color:blue;font-weight:600">')?.style).toContain('color: blue');
    expect(parseInlineHtmlTag('</FONT>')).toEqual({tag: 'font', closing: true, style: ''});
    expect(parseInlineHtmlTag('<script>')).toBeNull();
  });

  it('does not apply active attributes, layout rules or resource URLs', () => {
    const tag = parseInlineHtmlTag('<span onclick="bad()" style="color:red;position:fixed;display:none;background:url(https://bad);font-family:url(https://bad)">');
    expect(tag?.style).toContain('color: red;');
    expect(tag?.style).not.toMatch(/onclick|position|display|url\(|https:/iu);
    expect(safeInlineStyle('color:expression(bad);background-image:url(https://bad);width:100vw')).toBe('');
  });
});
