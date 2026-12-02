import {describe, expect, it} from 'vitest';
import {buildExportHtml, renderMarkdown, sanitizeHtml} from './pipeline';
import {resolveNavigation} from './navigation';

describe('portable markdown pipeline', () => {
  it('resolves VS Code TOC fragments with Cyrillic, punctuation, inline code and repeated headings', () => {
    const md = [
      '# Правила оформления реестров миграции схем (TARGET-PLAN)',
      '## 2\\. ASCII-диаграмма структуры',
      '### 2\\.1. Синтаксис полей',
      '### 2.6. Старое состояние поля `| Было: ...`',
      '### Шаг 1. Текущая схема: `original/<MODEL>-request-schema.json`',
      '## Повтор', '## Повтор',
    ].join('\n\n');
    const result = renderMarkdown(md);
    const ids = ['правила-оформления-реестров-миграции-схем-target-plan', '2-ascii-диаграмма-структуры',
      '21-синтаксис-полей', '26-старое-состояние-поля--было-',
      'шаг-1-текущая-схема-originalmodel-request-schemajson', 'повтор', 'повтор-1'];
    const dom = new DOMParser().parseFromString(result.html, 'text/html');
    ids.forEach((id, index) => {
      expect(resolveNavigation(md, result.headings, {headingId: encodeURIComponent(id)})).toMatchObject({line: index * 2, headingIndex: index});
      expect(dom.getElementById(id)).not.toBeNull();
    });
    expect(result.headings[0].title).toBe('Правила оформления реестров миграции схем (TARGET-PLAN)');
  });
  it('locates repeated Cyrillic and Setext headings and explicit anchors', () => {
    const md = '# Заголовок\n\n## Повтор\n\nтекст\n\n<a id="явный"></a>\n\nПовтор\n------\n';
    const headings = renderMarkdown(md).headings;
    expect(headings.map((item) => item.line)).toEqual([0, 2, 8]);
    expect(headings.map((item) => item.headingIndex)).toEqual([0, 1, 2]);
    expect(new Set(headings.map((item) => item.href)).size).toBe(3);
    expect(resolveNavigation(md, headings, {headingId: encodeURIComponent('явный')})).toMatchObject({line: 6, headingIndex: 2});
    expect(resolveNavigation(md, headings, {headingId: headings[2].href.slice(1)})).toMatchObject({line: 8, headingIndex: 2});
  });
  it('renders GFM alerts, Jira keys, tasks and formulas without producing YFM markup', () => {
    const markdown = `# Проверка\n\n> [!NOTE]\n> Важно для DOCS-42\n\n- [x] Готово\n\n$E=mc^2$\n`;
    const result = renderMarkdown(markdown, 'https://jira.example');
    expect(result.html).toContain('data-alert="NOTE"');
    expect(result.html).toContain('https://jira.example/browse/DOCS-42');
    expect(result.html).toContain('katex');
    expect(markdown).not.toMatch(/#\||\{%/);
    expect(result.headings[0].title).toBe('Проверка');
  });

  it('removes executable HTML but retains portable table attributes', () => {
    const clean = sanitizeHtml('<table><tr><td rowspan="2" style="width:30%;background:url(javascript:bad)" onclick="bad()">A</td></tr></table><p width="9" style="color:red">B</p><script>alert(1)</script>');
    expect(clean).toContain('rowspan="2"');
    expect(clean).not.toContain('background');
    expect(clean).not.toContain('<p width=');
    expect(clean).not.toContain('color:red');
    expect(clean).not.toContain('onclick');
    expect(clean).not.toContain('<script');
  });

  it('builds self-contained HTML with inlined fonts, diagrams and relative images', async () => {
    const html = await buildExportHtml('![Схема](images/a.png)\n\n$E=mc^2$', 'Тест', {
      assetResolver: {resolve: async (source) => source === 'images/a.png' ? 'data:image/png;base64,AA==' : null},
    });
    expect(html).toContain('data:image/png;base64,AA==');
    expect(html).toContain('data:font/woff2;base64,');
    expect(html).toContain('katex');
    expect(html).toContain("default-src 'none'");
    expect(html).not.toMatch(/<(?:img|script|link)\b[^>]*(?:src|href)=["']https?:/iu);
    expect(html).not.toMatch(/url\(["']?https?:/iu);
  });

  it('keeps only table layout CSS from user HTML and drops active or global styling', () => {
    const clean = sanitizeHtml('<style>body{display:none}</style><div style="color:red">x</div><table style="width:75%;background:url(https://bad)"><tr><td rowspan="2" style="text-align:center;color:red" onclick="bad()">ok</td></tr></table>');
    expect(clean).not.toContain('<style');
    expect(clean).not.toContain('color:red');
    expect(clean).not.toContain('url(');
    expect(clean).not.toContain('onclick');
    expect(clean).toContain('style="width:75%"');
    expect(clean).toContain('rowspan="2"');
    expect(clean).toContain('style="text-align:center"');
  });

  it('keeps safe table colors but rejects arbitrary background CSS', () => {
    const clean = sanitizeHtml('<table><tr><td style="background-color:#f4f5f7;color:rgb(0,51,102)">ok</td><td style="background:url(https://bad);color:expression(bad)">bad</td></tr></table>');
    expect(clean).toContain('background-color:#f4f5f7');
    expect(clean).toContain('color:rgb(0,51,102)');
    expect(clean).not.toMatch(/url\(|expression|https:\/\/bad/iu);
  });

  it('preserves safe inline formatting in preview and export without allowing active HTML', async () => {
    const markdown = '## Request <font color="red">/api/v1/strategies/compare/batch</font>\n\nText <span style="color:blue;position:fixed;background:url(https://bad)" onclick="bad()">blue</span>\n';
    for (const html of [renderMarkdown(markdown).html, await buildExportHtml(markdown, 'HTML')]) {
      expect(html).toContain('<font color="red">');
      expect(html).toContain('style="color: blue;');
      expect(html).not.toMatch(/onclick|position:fixed|https:\/\/bad/iu);
    }
  });

  it('retains generated math layout styles while sanitizing user inline HTML', () => {
    const dom = new DOMParser().parseFromString(renderMarkdown('$\\frac{a}{b}$').html, 'text/html');
    expect(Array.from(dom.querySelectorAll<HTMLElement>('.katex span[style]')).some((span) => span.style.height || span.style.top)).toBe(true);
  });
});
