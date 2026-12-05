import { summarizeDashboard } from './metrics.js';

export const QUEUE_FILTERS = ['all', 'ranked', 'turbo'];

export const matchesQueueFilter = (match, queueFilter) => {
  if (!queueFilter || queueFilter === 'all') {
    return true;
  }
  if (queueFilter === 'turbo') {
    return match?.gameModeId === 23 || /turbo|快速模式/i.test(String(match?.gameMode ?? ''));
  }
  if (queueFilter === 'ranked') {
    return match?.lobbyType === 7;
  }
  return true;
};

const rebuildHeroPerformanceFromMatches = (matches, existingHeroes = []) => {
  const metaByHeroId = new Map(existingHeroes.map((h) => [h.heroId ?? h.hero, h]));
  const aggregate = new Map();

  matches.forEach((match) => {
    const key = match.heroId ?? match.hero;
    const prev = metaByHeroId.get(key);
    const record = aggregate.get(key) ?? {
      heroId: match.heroId ?? prev?.heroId,
      hero: match.hero ?? prev?.hero ?? '-',
      heroAvatar: match.heroAvatar || prev?.heroAvatar || '',
      attribute: prev?.attribute ?? '',
      role: prev?.role ?? match.laneRole ?? '',
      matches: 0,
      outcomeMatches: 0,
      wins: 0,
      losses: 0,
      unknownOutcomes: 0,
      kills: 0,
      deaths: 0,
      assists: 0,
      kdaMatches: 0,
      gpm: 0,
      gpmMatches: 0,
      xpm: 0,
      xpmMatches: 0,
    };

    record.matches += 1;
    if (match.result === 'win' || match.result === 'loss') {
      record.outcomeMatches += 1;
      record.wins += match.result === 'win' ? 1 : 0;
      record.losses += match.result === 'loss' ? 1 : 0;
    } else {
      record.unknownOutcomes += 1;
    }
    if (Number.isFinite(match.kills) && Number.isFinite(match.deaths) && Number.isFinite(match.assists)) {
      record.kills += match.kills;
      record.deaths += match.deaths;
      record.assists += match.assists;
      record.kdaMatches += 1;
    }
    if (Number.isFinite(match.goldPerMin)) {
      record.gpm += match.goldPerMin;
      record.gpmMatches += 1;
    }
    if (Number.isFinite(match.xpPerMin)) {
      record.xpm += match.xpPerMin;
      record.xpmMatches += 1;
    }
    aggregate.set(key, record);
  });

  return Array.from(aggregate.values())
    .map((r) => {
      const avgKda = r.kdaMatches > 0 ? (r.kills + r.assists) / Math.max(1, r.deaths) : null;
      const avgGpm = r.gpmMatches > 0 ? Math.round(r.gpm / r.gpmMatches) : null;
      const avgXpm = r.xpmMatches > 0 ? Math.round(r.xpm / r.xpmMatches) : null;
      const winRate = r.outcomeMatches > 0 ? (r.wins / r.outcomeMatches) * 100 : null;
      const impact =
        winRate === null || avgKda === null
          ? null
          : Math.max(0, Math.min(99, Math.round(winRate * 0.55 + avgKda * 8 + (avgGpm === null ? 0 : avgGpm / 24))));
      return {
        ...r,
        winRate: winRate === null ? null : Number(winRate.toFixed(1)),
        avgKda: avgKda === null ? null : Number(avgKda.toFixed(2)),
        avgGpm,
        avgXpm,
        impact,
      };
    })
    .sort((a, b) => b.matches - a.matches);
};

export const filterDashboardByQueue = (dashboard, queueFilter) => {
  if (!dashboard || !queueFilter || queueFilter === 'all') {
    return dashboard;
  }
  const filteredMatches = (dashboard.windowMatches ?? []).filter((m) =>
    matchesQueueFilter(m, queueFilter)
  );
  const heroPerformance = rebuildHeroPerformanceFromMatches(
    filteredMatches,
    dashboard.heroPerformance
  );
  const baseMetrics = summarizeDashboard(heroPerformance, filteredMatches);
  const decided = filteredMatches.filter((m) => m.result === 'win' || m.result === 'loss');
  const wins = decided.reduce((sum, m) => sum + (m.result === 'win' ? 1 : 0), 0);
  const metrics = {
    ...baseMetrics,
    totalMatches: filteredMatches.length,
    outcomeMatches: decided.length,
    unknownOutcomeMatches: filteredMatches.length - decided.length,
    overallWinRate: decided.length > 0 ? ((wins / decided.length) * 100).toFixed(1) : null,
  };
  return {
    ...dashboard,
    windowMatches: filteredMatches,
    heroPerformance,
    metrics,
    totalMatches: filteredMatches.length,
    outcomeMatches: metrics.outcomeMatches,
    unknownOutcomeMatches: metrics.unknownOutcomeMatches,
  };
};
