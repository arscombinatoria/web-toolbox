// @vitest-environment jsdom
import { ArrowLeftRight, Braces, Database, CalendarDays, Clock, createElement, Globe, Image, ImageDown, KeyRound, Monitor, Search, ShieldCheck, Table, Workflow } from 'lucide';
import { expect, it, vi } from 'vitest';
import { categories, tools } from '../registry';
import { mountHome } from './home';

it('Registry順の名前・説明・URLと装飾アイコンでカードを生成し、ツールは読み込まない', () => {
  const icons = new Map([
    ['ip-address', Globe],
    ['rdap-lookup', Search],
    ['system-info', Monitor],
    ['width-converter', ArrowLeftRight],
    ['markdown-table', Table],
    ['sql-formatter', Database],
    ['json-formatter', Braces],
    ['regex-visualizer', Workflow],
    ['jwt-debugger', ShieldCheck],
    ['password-generator', KeyRound],
    ['datetime', Clock],
    ['japanese-calendar', CalendarDays],
    ['image-converter', Image],
    ['mermaid-image', ImageDown],
  ]);
  const loads = tools.map(tool => vi.spyOn(tool, 'load'));
  const container = document.createElement('div');
  const dispose = mountHome(container);
  const links = [...container.querySelectorAll<HTMLAnchorElement>('.tool-card')];
  expect(links).toHaveLength(tools.length);
  const groups = [...container.querySelectorAll('section')];
  const expected = categories.filter(category => tools.some(tool => tool.category === category.id));
  expect(groups.map(group => group.querySelector('h2')?.textContent)).toEqual(expected.map(category => category.name));
  groups.forEach((group, i) => {
    expect(group.querySelector('ul')?.getAttribute('aria-labelledby')).toBe(group.querySelector('h2')?.id);
    expect([...group.querySelectorAll('a')].map(link => link.dataset.toolId))
      .toEqual(tools.filter(tool => tool.category === expected[i]?.id).map(tool => tool.id));
  });
  tools.forEach((tool, i) => {
    const link = links.find(entry => entry.dataset.toolId === tool.id)!;
    expect(link.querySelector('h3')?.textContent).toBe(tool.name);
    expect(link.querySelector('p')?.textContent).toBe(tool.description);
    const icon = link.querySelector('h3 > svg');
    expect(icon?.innerHTML).toBe(createElement(icons.get(tool.id)!).innerHTML);
    expect(icon?.getAttribute('stroke')).toBe('currentColor');
    expect(icon?.getAttribute('aria-hidden')).toBe('true');
    expect(icon?.getAttribute('focusable')).toBe('false');
    expect(new URL(link.href).searchParams.get('tool')).toBe(tool.id);
    expect(loads[i]).not.toHaveBeenCalled();
  });
  expect(container.querySelector('h1')?.tabIndex).toBe(-1);
  dispose();
  expect(container.childElementCount).toBe(0);
  vi.restoreAllMocks();
});
