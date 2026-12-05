// @vitest-environment jsdom

import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TAB_IDS } from '../config/workspace.js';
import { getCopy } from '../i18n/copy.js';
import { fetchRecentMatchDetail } from '../services/opendota.js';
import { invalidateOpenDotaCache } from '../services/opendotaClient.js';
import { useMatchDetail } from './useMatchDetail.js';

vi.mock('../services/opendota.js', () => ({
  fetchRecentMatchDetail: vi.fn(),
}));

vi.mock('../services/opendotaClient.js', () => ({
  invalidateOpenDotaCache: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const baseMatch = {
  matchId: 777001,
  heroId: 2,
  hero: 'Axe',
  heroAvatar: '/assets/heroes/axe.png',
  playerSlot: 0,
  startTime: 1700000000,
  durationSec: 2100,
  result: 'win',
  kills: 8,
  deaths: 3,
  assists: 12,
  kda: 6.67,
  goldPerMin: 520,
  xpPerMin: 640,
  heroDamage: 22000,
  gameMode: 'All Pick',
  laneRole: 'Off Lane',
  rank: 'Ancient',
};

describe('useMatchDetail', () => {
  it('loads mock match detail immediately and closes when switching to an unrelated tab', async () => {
    const copy = getCopy('en');
    const matchesById = new Map([[baseMatch.matchId, baseMatch]]);
    const { result, rerender } = renderHook(
      ({ activeTab }) =>
        useMatchDetail({
          selectableMatchesById: matchesById,
          dashboard: { source: 'mock', playerName: 'Demo', playerAvatar: '' },
          queryAccountId: '',
          days: 30,
          reloadKey: 0,
          lang: 'en',
          copy,
          activeTab,
        }),
      { initialProps: { activeTab: TAB_IDS.recentMatches } }
    );

    act(() => {
      result.current.handleOpenRecentMatchDetail(baseMatch);
    });

    await waitFor(() => expect(result.current.recentMatchDetail?.matchId).toBe(baseMatch.matchId));
    expect(result.current.recentMatchDetailLoading).toBe(false);
    expect(fetchRecentMatchDetail).not.toHaveBeenCalled();

    rerender({ activeTab: TAB_IDS.trend });
    await waitFor(() => expect(result.current.selectedRecentMatchId).toBeNull());
    expect(result.current.recentMatchDetail).toBeNull();
  });

  it('loads live match detail, handles retryable errors with cache invalidation, and ignores non-retryable retries', async () => {
    const copy = getCopy('en');
    const matchesById = new Map([[baseMatch.matchId, baseMatch]]);
    const retryableError = Object.assign(new Error('Rate limited'), {
      code: 'RATE_LIMITED',
      status: 429,
      retryable: true,
      retryAfter: 5,
    });
    fetchRecentMatchDetail
      .mockRejectedValueOnce(retryableError)
      .mockResolvedValueOnce({ matchId: baseMatch.matchId, hero: 'Axe', overview: { result: 'win' } });

    const { result } = renderHook(() =>
      useMatchDetail({
        selectableMatchesById: matchesById,
        dashboard: { source: 'opendota', playerName: 'LivePlayer', playerAvatar: '' },
        queryAccountId: '42',
        days: 30,
        reloadKey: 0,
        lang: 'en',
        copy,
        activeTab: TAB_IDS.overview,
      })
    );

    act(() => {
      result.current.handleOpenRecentMatchDetail(baseMatch);
    });

    await waitFor(() => expect(result.current.recentMatchDetailError?.code).toBe('RATE_LIMITED'));
    expect(result.current.recentMatchDetailError?.retryAfter).toBe(5);
    expect(result.current.recentMatchDetailLoading).toBe(false);

    act(() => {
      result.current.handleRetryRecentMatchDetail();
    });

    expect(invalidateOpenDotaCache).toHaveBeenCalledWith({ matchId: baseMatch.matchId });
    await waitFor(() => expect(result.current.recentMatchDetail?.matchId).toBe(baseMatch.matchId));
    expect(result.current.recentMatchDetailError).toBeNull();

    act(() => {
      result.current.handleCloseRecentMatchDetail();
    });
    expect(result.current.selectedRecentMatchId).toBeNull();
    expect(result.current.recentMatchDetail).toBeNull();
  });

  it('does not retry when the match detail error is non-retryable', async () => {
    const copy = getCopy('en');
    const matchesById = new Map([[baseMatch.matchId, baseMatch]]);
    const fatalError = Object.assign(new Error('Match not found'), {
      code: 'MATCH_NOT_FOUND',
      status: 404,
      retryable: false,
    });
    fetchRecentMatchDetail.mockRejectedValueOnce(fatalError);

    const { result } = renderHook(() =>
      useMatchDetail({
        selectableMatchesById: matchesById,
        dashboard: { source: 'opendota', playerName: 'LivePlayer', playerAvatar: '' },
        queryAccountId: '42',
        days: 30,
        reloadKey: 0,
        lang: 'en',
        copy,
        activeTab: TAB_IDS.heroes,
      })
    );

    act(() => {
      result.current.handleOpenRecentMatchDetail(baseMatch);
    });

    await waitFor(() => expect(result.current.recentMatchDetailError?.code).toBe('MATCH_NOT_FOUND'));
    act(() => {
      result.current.handleRetryRecentMatchDetail();
    });
    expect(invalidateOpenDotaCache).not.toHaveBeenCalled();
    expect(fetchRecentMatchDetail).toHaveBeenCalledTimes(1);
  });
});
