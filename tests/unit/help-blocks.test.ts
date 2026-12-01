// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { setLanguage } from '../../src/ui/shared/i18n';
import {
  chipRow,
  createDisclosure,
  createHelpToggle,
  helpField,
  stepSection,
  uniqueId,
} from '../../src/ui/shared/help';

beforeEach(() => {
  document.body.replaceChildren();
  setLanguage('de');
});

describe('help toggle (i)', () => {
  it('starts closed, names the field and opens the text inline', () => {
    const toggle = createHelpToggle('Wiederholen', 'Erklärung');
    document.body.append(toggle.button, toggle.panel);
    expect(toggle.panel.hidden).toBe(true);
    expect(toggle.button.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.button.getAttribute('aria-label')).toBe('Hilfe: Wiederholen');
    expect(toggle.button.getAttribute('aria-controls')).toBe(toggle.panel.id);
    toggle.button.click();
    expect(toggle.panel.hidden).toBe(false);
    expect(toggle.button.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.panel.textContent).toBe('Erklärung');
    toggle.button.click();
    expect(toggle.panel.hidden).toBe(true);
  });

  it('can be opened and closed from code', () => {
    const toggle = createHelpToggle('A', 'B');
    toggle.setOpen(true);
    expect(toggle.panel.hidden).toBe(false);
    toggle.setOpen(false);
    expect(toggle.button.getAttribute('aria-expanded')).toBe('false');
  });

  it('is announced in English when the language is English', () => {
    setLanguage('en');
    expect(createHelpToggle('Repeat', 'x').button.getAttribute('aria-label')).toBe('Help: Repeat');
  });

  it('never turns the text into markup', () => {
    const toggle = createHelpToggle('A', '<img src=x onerror=alert(1)>');
    expect(toggle.panel.querySelector('img')).toBeNull();
  });
});

describe('help field', () => {
  it('links label and control and adds the button and text only when help is given', () => {
    const select = document.createElement('select');
    const field = helpField('Wiederholen', select, 'Hilfe-Text');
    document.body.append(field.element);
    const label = field.element.querySelector('label');
    expect(label?.htmlFor).toBe(select.id);
    expect(select.id).not.toBe('');
    expect(field.help).not.toBeNull();
    expect(field.element.querySelectorAll('button')).toHaveLength(1);

    const plain = helpField('Name', document.createElement('input'));
    expect(plain.help).toBeNull();
    expect(plain.element.querySelectorAll('button')).toHaveLength(0);
  });

  it('keeps an id the control already has', () => {
    const input = document.createElement('input');
    input.id = 'mine';
    helpField('X', input);
    expect(input.id).toBe('mine');
  });

  it('creates unique ids', () => {
    expect(uniqueId('a')).not.toBe(uniqueId('a'));
  });
});

describe('disclosure', () => {
  it('is closed by default, keeps the summary visible and shows a badge for deviations', () => {
    const disclosure = createDisclosure('Wiedergabe – erweitert');
    document.body.append(disclosure.element);
    expect(disclosure.isOpen()).toBe(false);
    disclosure.setSummary('Wiederholen: Standard');
    expect(disclosure.element.querySelector('summary')?.textContent).toContain(
      'Wiederholen: Standard',
    );
    const badge = disclosure.element.querySelector('summary span span:nth-child(2)') as HTMLElement;
    expect(badge.hidden).toBe(true);
    disclosure.setCount(1);
    expect(badge.hidden).toBe(false);
    expect(badge.textContent).toBe('1 eigene');
    disclosure.setCount(3);
    expect(badge.textContent).toBe('3 eigene');
    disclosure.setCount(0);
    expect(badge.hidden).toBe(true);
    expect(badge.textContent).toBe('');
  });

  it('opens and closes from code and holds the content', () => {
    const disclosure = createDisclosure('T');
    disclosure.body.append('Inhalt');
    disclosure.setOpen(true);
    expect(disclosure.isOpen()).toBe(true);
    expect(disclosure.element.open).toBe(true);
    expect(disclosure.body.textContent).toBe('Inhalt');
  });

  it('counts in English', () => {
    setLanguage('en');
    const disclosure = createDisclosure('T');
    disclosure.setCount(2);
    expect(disclosure.element.textContent).toContain('2 custom');
  });
});

describe('step section', () => {
  it('numbers the step in a heading and holds the content', () => {
    const step = stepSection(2, 'Aussehen');
    step.body.append('Inhalt');
    expect(step.element.querySelector('h3')?.textContent).toBe('2 · Aussehen');
    expect(step.element.textContent).toContain('Inhalt');
  });
});

describe('chip row', () => {
  it('renders one chip per text', () => {
    const row = chipRow(['endlos', 'zufällig']);
    expect([...row.children].map((c) => c.textContent)).toEqual(['endlos', 'zufällig']);
    expect(chipRow([]).children).toHaveLength(0);
  });
});
