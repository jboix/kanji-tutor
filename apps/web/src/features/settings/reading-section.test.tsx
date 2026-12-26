import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMemoryRepos } from '../../test/memory-repos.ts';
import { fakeServices } from '../../test/render.tsx';
import { renderSettingsSection } from '../../test/settings-section.tsx';

function setup(section: 'sessions' | 'tutor' = 'sessions') {
  const repos = createMemoryRepos();
  renderSettingsSection(section, { services: fakeServices({ repos }) });
  return repos;
}

describe('Reading settings', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('sets the furigana default (R4)', async () => {
    const repos = setup();
    const group = await screen.findByRole('group', { name: 'Furigana' });
    expect(within(group).getByLabelText('New words only')).toHaveProperty('checked', true);
    await userEvent.click(within(group).getByLabelText('All words'));
    expect((await repos.settings.get()).furigana).toBe('all');
  });

  it('has no sound field: Sound moved to Appearance', async () => {
    setup();
    await screen.findByRole('group', { name: 'Furigana' });
    expect(screen.queryByRole('group', { name: 'Sound' })).toBeNull();
  });

  it('sets the session length, 5 minutes by default (L6)', async () => {
    const repos = setup();
    const group = await screen.findByRole('group', { name: 'Session length' });
    expect(within(group).getByLabelText('5 min')).toHaveProperty('checked', true);
    await userEvent.click(within(group).getByLabelText('15 min'));
    expect((await repos.settings.get()).sessionMinutes).toBe(15);
  });

  it('turns "Explain new grammar first" off on its own, on by default (L7)', async () => {
    const repos = setup();
    const grammar = await screen.findByRole('group', { name: 'Explain new grammar first' });
    const kanji = screen.getByRole('group', { name: 'Explain new kanji first' });
    expect(within(grammar).getByLabelText('On')).toHaveProperty('checked', true);
    expect(within(kanji).getByLabelText('On')).toHaveProperty('checked', true);
    await userEvent.click(within(grammar).getByLabelText('Off'));
    const saved = await repos.settings.get();
    expect(saved.explainGrammar).toBe(false);
    expect(saved.explainKanji).toBeUndefined();
    expect(screen.getByText(/Tap its “New grammar” chip/)).toBeTruthy();
  });

  it('starts both from the former single setting', async () => {
    const repos = createMemoryRepos();
    await repos.settings.patch({ explainFirst: false });
    renderSettingsSection('sessions', { services: fakeServices({ repos }) });
    const grammar = await screen.findByRole('group', { name: 'Explain new grammar first' });
    const kanji = screen.getByRole('group', { name: 'Explain new kanji first' });
    expect(within(grammar).getByLabelText('Off')).toHaveProperty('checked', true);
    expect(within(kanji).getByLabelText('Off')).toHaveProperty('checked', true);
  });

  it('switches "Write the kanji" from drawn to typed, drawn by default', async () => {
    const repos = setup();
    const group = await screen.findByRole('group', { name: 'Write the kanji' });
    expect(within(group).getByLabelText('Draw')).toHaveProperty('checked', true);
    await userEvent.click(within(group).getByLabelText('Type'));
    expect((await repos.settings.get()).writeKanji).toBe('type');
  });

  it('turns listening exercises off, on by default', async () => {
    const repos = setup();
    const group = await screen.findByRole('group', { name: 'Listening exercises' });
    expect(within(group).getByLabelText('On')).toHaveProperty('checked', true);
    await userEvent.click(within(group).getByLabelText('Off'));
    expect((await repos.settings.get()).listening).toBe(false);
  });

  it('keeps each explanation behind its ? until asked for', async () => {
    setup();
    const help = await screen.findByRole('button', { name: 'About Write the kanji' });
    const hint = screen.getByText(/Draw each kanji with your finger/);
    expect(hint.closest('[hidden]')).toBeTruthy();
    await userEvent.click(help);
    expect(help.getAttribute('aria-expanded')).toBe('true');
    expect(hint.closest('[hidden]')).toBeNull();
  });

  it('saves the current lesson and shows its Japanese in Japanese type (K5, issue 57)', async () => {
    const repos = setup();
    const field = await screen.findByLabelText('Current lesson');
    await userEvent.type(field, 'Tobira 第4課');
    const section = screen.getByRole('region', { name: 'Reading' });
    await userEvent.click(within(section).getByRole('button', { name: 'Save' }));
    expect((await repos.settings.get()).currentLesson).toBe('Tobira 第4課');
    const tag = await screen.findByText('第4課', { selector: '[lang="ja"]' });
    expect(tag.parentElement?.textContent).toContain('Tobira 第4課');
    expect(screen.getByText(/Tobira/).closest('[lang="ja"]')).toBeNull();
  });

  it('picks a listed fast model or takes any ID (N3, A12)', async () => {
    const repos = setup('tutor');
    const list = await screen.findByLabelText('Fast model');
    expect(screen.queryByLabelText('Fast model: ID')).toBeNull();
    await userEvent.selectOptions(list, 'Gemini 4 Carbon');
    expect((await repos.settings.get()).modelId).toBe('gemini-4-carbon');
    expect(await screen.findByText(/\$4\.00 in and \$20\.00 out.*Needs a paid key/)).toBeTruthy();
    await userEvent.selectOptions(list, 'Other model…');
    const field = screen.getByLabelText('Fast model: ID');
    await userEvent.clear(field);
    await userEvent.type(field, 'gemini-3.7-flash');
    await userEvent.click(screen.getByRole('button', { name: 'Use' }));
    expect((await repos.settings.get()).modelId).toBe('gemini-3.7-flash');
    expect(await screen.findByText(/estimates use the Flash-Lite price/)).toBeTruthy();
  });

  it('keeps the teacher on the fast model until unchecked, then sets it apart (A12)', async () => {
    // The launch price ends with 2026: only the date is pinned, so the timers still run.
    vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-11-01T09:00:00Z') });
    const repos = setup('tutor');
    const same = await screen.findByRole('checkbox', { name: 'Same as the fast model' });
    expect(same).toHaveProperty('checked', true);
    expect(screen.queryByLabelText('Teacher model')).toBeNull();
    await userEvent.click(same);
    const list = await screen.findByLabelText('Teacher model');
    expect(list).toHaveProperty('value', 'gemini-3.5-flash-lite');
    await userEvent.selectOptions(list, 'Gemini 3.8 Flash');
    const settings = await repos.settings.get();
    expect([settings.teacherModelId, settings.modelId]).toEqual([
      'gemini-3.8-flash',
      'gemini-3.5-flash-lite',
    ]);
    expect(await screen.findByText(/then \$1\.50 and \$7\.50/)).toBeTruthy();
    await userEvent.click(same);
    await waitFor(() => expect(screen.queryByLabelText('Teacher model')).toBeNull());
    expect((await repos.settings.get()).teacherModelId).toBeFalsy();
  });
});
