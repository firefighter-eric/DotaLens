import { describe, expect, it } from 'vitest';
import { filterDashboardByQueue, matchesQueueFilter } from './queueFilter.js';

describe('queueFilter', () => {
  const sampleDashboard = {
    totalMatches: 3,
    heroPerformance: [
      { heroId: 1, hero: 'Axe', attribute: 'Strength', role: 'Off Lane', matches: 2 },
      { heroId: 2, hero: 'Lion', attribute: 'Intelligence', role: 'Support', matches: 1 },
    ],
    windowMatches: [
      { matchId: 1, heroId: 1, hero: 'Axe', result: 'win', kills: 10, deaths: 2, assists: 8, goldPerMin: 550, xpPerMin: 700, lobbyType: 7, gameModeId: 22, gameMode: 'All Draft' },
      { matchId: 2, heroId: 1, hero: 'Axe', result: 'loss', kills: 3, deaths: 7, assists: 5, goldPerMin: 400, xpPerMin: 500, lobbyType: 0, gameModeId: 23, gameMode: 'Turbo' },
      { matchId: 3, heroId: 2, hero: 'Lion', result: 'win', kills: 4, deaths: 4, assists: 16, goldPerMin: 350, xpPerMin: 480, lobbyType: 7, gameModeId: 22, gameMode: 'All Draft' },
    ],
    metrics: { totalMatches: 3, overallWinRate: '66.7' },
  };

  it('matches ranked and turbo queues accurately', () => {
    expect(matchesQueueFilter(sampleDashboard.windowMatches[0], 'ranked')).toBe(true);
    expect(matchesQueueFilter(sampleDashboard.windowMatches[1], 'ranked')).toBe(false);
    expect(matchesQueueFilter(sampleDashboard.windowMatches[1], 'turbo')).toBe(true);
    expect(matchesQueueFilter(sampleDashboard.windowMatches[0], 'all')).toBe(true);
  });

  it('recomputes heroPerformance and summary metrics for ranked and turbo filters', () => {
    expect(filterDashboardByQueue(sampleDashboard, 'all')).toBe(sampleDashboard);

    const ranked = filterDashboardByQueue(sampleDashboard, 'ranked');
    expect(ranked.totalMatches).toBe(2);
    expect(ranked.metrics.overallWinRate).toBe('100.0');
    expect(ranked.heroPerformance).toHaveLength(2);

    const turbo = filterDashboardByQueue(sampleDashboard, 'turbo');
    expect(turbo.totalMatches).toBe(1);
    expect(turbo.metrics.overallWinRate).toBe('0.0');
    expect(turbo.heroPerformance[0].hero).toBe('Axe');
  });
});
