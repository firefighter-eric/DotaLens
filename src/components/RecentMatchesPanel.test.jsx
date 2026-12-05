// @vitest-environment jsdom

import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import RecentMatchesPanel from './RecentMatchesPanel.jsx';
import { getCopy } from '../i18n/copy.js';

afterEach(() => {
  cleanup();
});

const buildSampleMatches = () => {
  const nowSec = Math.floor(Date.now() / 1000);
  return [
    {
      matchId: 9001,
      startTime: nowSec - 1800,
      hero: 'Axe',
      heroAvatar: '/assets/heroes/axe.png',
      result: 'win',
      kills: 10,
      deaths: 2,
      assists: 14,
      kda: 12,
      goldPerMin: 560,
      xpPerMin: 710,
      heroDamage: 24500,
      durationSec: 2135,
      rank: 'Ancient',
      rankKind: 'matchAverageRank',
    },
    {
      matchId: 9002,
      startTime: nowSec - 86400 * 2,
      hero: 'Lion',
      heroAvatar: '',
      result: 'loss',
      kills: 2,
      deaths: 8,
      assists: 11,
      kda: 1.63,
      goldPerMin: 310,
      xpPerMin: 420,
      heroDamage: null,
      durationSec: 1805,
      rank: 'High',
      rankKind: 'skillBracket',
    },
    {
      matchId: 9003,
      startTime: nowSec - 86400 * 10,
      hero: 'Puck',
      heroAvatar: '',
      result: 'unknown',
      kills: null,
      deaths: null,
      assists: null,
      kda: null,
      goldPerMin: null,
      xpPerMin: null,
      heroDamage: null,
      durationSec: null,
      rank: '',
      rankKind: 'unknown',
    },
  ];
};

describe('RecentMatchesPanel', () => {
  it('renders summary metrics, desktop rows, mobile cards, pagination, and row selection', async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    const onSelectMatch = vi.fn();
    const copy = getCopy('en').recentMatches;
    const matches = buildSampleMatches();

    render(
      <RecentMatchesPanel
        matches={matches}
        summary={{
          total: 60,
          ratedTotal: 58,
          winRate: 55.2,
          avgKda: 4.12,
          avgGpm: 510,
          avgDurationMin: 38,
        }}
        copy={copy}
        lang="en"
        page={2}
        pageSize={30}
        totalCount={60}
        totalPages={3}
        onPageChange={onPageChange}
        selectedMatchId={9001}
        onSelectMatch={onSelectMatch}
      />
    );

    expect(screen.getByText('55.2%')).toBeTruthy();
    expect(screen.getByText('4.12')).toBeTruthy();
    expect(screen.getByText('510')).toBeTruthy();
    expect(screen.getByText('38m')).toBeTruthy();

    const prevButton = screen.getByRole('button', { name: copy.prevPage });
    const nextButton = screen.getByRole('button', { name: copy.nextPage });
    expect(prevButton.disabled).toBe(false);
    expect(nextButton.disabled).toBe(false);

    await user.click(prevButton);
    expect(onPageChange).toHaveBeenCalledWith(1);
    await user.click(nextButton);
    expect(onPageChange).toHaveBeenCalledWith(3);

    const table = screen.getByRole('table');
    const selectedRow = within(table).getByText('9001').closest('tr');
    expect(selectedRow?.className).toContain('is-selected');

    const rowActionButton = within(selectedRow).getByRole('button');
    expect(rowActionButton.getAttribute('aria-pressed')).toBe('true');
    await user.click(rowActionButton);
    expect(onSelectMatch).toHaveBeenCalledWith(matches[0]);

    const mobileCards = screen.getAllByRole('button', { name: /Lion/i });
    await user.click(mobileCards[mobileCards.length - 1]);
    expect(onSelectMatch).toHaveBeenCalledWith(matches[1]);
  });

  it('renders loading, error retry, and empty state with disabled pagination boundaries', async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    const copy = getCopy('zh').recentMatches;

    render(
      <RecentMatchesPanel
        matches={[]}
        copy={copy}
        lang="zh"
        page={1}
        totalCount={0}
        totalPages={1}
        loading
        error="无法加载最近比赛"
        onRetry={onRetry}
      />
    );

    expect(screen.getByRole('status')).toBeTruthy();
    expect(screen.getByRole('alert').textContent).toContain('无法加载最近比赛');
    expect(screen.getByText(copy.noDataText)).toBeTruthy();

    expect(screen.getByRole('button', { name: copy.prevPage }).disabled).toBe(true);
    expect(screen.getByRole('button', { name: copy.nextPage }).disabled).toBe(true);

    await user.click(screen.getByRole('button', { name: copy.retry }));
    expect(onRetry).toHaveBeenCalledOnce();
  });
});
