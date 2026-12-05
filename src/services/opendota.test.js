import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchRecentMatchDetail, openDotaTesting } from './opendota.js';
import { invalidateOpenDotaCache } from './opendotaClient.js';

const {
  buildAchievementTotalsFromMatches,
  buildDailyKdaTrend,
  buildDailyWinRate,
  buildHeroPerformance,
  buildMatchRows,
  buildRankDistribution,
  createWindowBoundary,
  mergeAchievementTotals,
  resolveCurrentPlayer,
  resolveImpactScore,
  resolveMatchOutcome,
  resolveOwnedItemTiming,
  summarizeKnownOutcomeDashboard,
} = openDotaTesting;

const zhLocale = {
  rankTierMap: {
    1: '先锋',
    2: '卫士',
    3: '中军',
    4: '统帅',
    5: '传奇',
    6: '万古流芳',
    7: '超凡入圣',
    8: '冠绝一世',
  },
  skillMap: {
    1: '普通',
    2: '高端',
    3: '超高端',
  },
};

const toStartTime = (year, month, day, hour = 12) =>
  Math.floor(new Date(year, month, day, hour).getTime() / 1000);

describe('OpenDota aggregation contracts', () => {
  it('keeps outcome-dependent impact unavailable when the match result is unknown', () => {
    expect(resolveImpactScore('unknown', 5, 600, 70)).toBeNull();
    expect(resolveImpactScore('win', 5, 600, 70)).toBeGreaterThan(
      resolveImpactScore('loss', 5, 600, 70)
    );
  });

  it('does not score an all-unknown hero as a zero-percent performer', () => {
    const [hero] = buildHeroPerformance(
      [
        {
          hero_id: 1,
          player_slot: null,
          radiant_win: true,
          kills: 3,
          deaths: 2,
          assists: 4,
          gold_per_min: 500,
          xp_per_min: 600,
        },
      ],
      new Map([
        [
          1,
          {
            name: 'Axe',
            primaryAttr: 'str',
          },
        ],
      ]),
      {
        ...zhLocale,
        laneRoleMap: {},
        attributeMap: { str: '力量' },
        unknownRole: '未标注',
        unknownAttribute: '未标注',
      }
    );

    expect(hero).toMatchObject({
      matches: 1,
      outcomeMatches: 0,
      unknownOutcomes: 1,
      wins: 0,
      losses: 0,
      winRate: null,
      impact: null,
    });
  });

  it('keeps incomplete KDA samples out of aggregates and trend denominators', () => {
    const [hero] = buildHeroPerformance(
      [
        {
          hero_id: 1,
          player_slot: 0,
          radiant_win: true,
          kills: 3,
          deaths: null,
          assists: 4,
        },
      ],
      new Map(),
      {
        ...zhLocale,
        laneRoleMap: {},
        attributeMap: {},
        unknownRole: '未标注',
        unknownAttribute: '未标注',
      }
    );

    expect(hero).toMatchObject({
      matches: 1,
      kdaMatches: 0,
      avgKda: null,
      impact: null,
    });

    const boundary = createWindowBoundary(30, new Date(2026, 6, 31, 12));
    const point = buildDailyKdaTrend(
      [
        {
          start_time: toStartTime(2026, 6, 31),
          kills: 3,
          deaths: null,
          assists: 4,
        },
      ],
      boundary
    ).find((entry) => entry.date === '2026-07-31');

    expect(point).toMatchObject({
      value: null,
      sampleCount: 0,
      observedMatches: 1,
      isGap: true,
    });
  });

  it('drops malformed timestamps before creating renderable match rows', () => {
    const rows = buildMatchRows(
      [
        { match_id: 1, start_time: 'broken', hero_id: 1 },
        { match_id: 2, start_time: Number.MAX_VALUE, hero_id: 1 },
        { match_id: 3, start_time: '1710000000', hero_id: 1 },
      ],
      new Map(),
      {
        ...zhLocale,
        laneRoleMap: {},
        gameModeMap: {},
        lobbyTypeMap: {},
        unknownRole: '未标注',
        unknownMode: '未知模式',
        unknownQueue: '未知队列',
        unknownRank: '未知',
      }
    );

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      matchId: 3,
      startTime: 1710000000,
    });
  });

  it('requires at least two known outcomes for rate-ranked hero claims', () => {
    const hero = {
      hero: 'Axe',
      heroAvatar: '',
      matches: 10,
      outcomeMatches: 1,
      unknownOutcomes: 9,
      wins: 1,
      losses: 0,
      winRate: 100,
      kills: 5,
      deaths: 2,
      assists: 8,
      kdaMatches: 1,
      avgKda: 6.5,
      avgGpm: 500,
      gpmMatches: 1,
      avgXpm: 600,
      xpmMatches: 1,
      impact: 99,
    };
    const metrics = summarizeKnownOutcomeDashboard(
      [hero],
      [
        { result: 'win' },
        ...Array.from({ length: 9 }, () => ({ result: 'unknown' })),
      ]
    );

    expect(metrics.mostPlayedHero).toMatchObject({
      hero: 'Axe',
      matches: 10,
      outcomeMatches: 1,
      winRate: '100.0',
    });
    expect(metrics.worstHero.hero).toBe('-');
    expect(metrics.signatureHero.hero).toBe('-');
    expect(metrics.antiSignatureHero.hero).toBe('-');
  });

  it('keeps nullable outcomes unknown and excludes them from win-rate samples', () => {
    expect(resolveMatchOutcome(0, true)).toBe('win');
    expect(resolveMatchOutcome(0, false)).toBe('loss');
    expect(resolveMatchOutcome(128, false)).toBe('win');
    expect(resolveMatchOutcome(128, true)).toBe('loss');
    expect(resolveMatchOutcome(0, null)).toBe('unknown');
    expect(resolveMatchOutcome(null, true)).toBe('unknown');
  });

  it('preserves empty-day gaps and computes rolling win rate from match-weighted totals', () => {
    const boundary = createWindowBoundary(30, new Date(2026, 6, 31, 12));
    const series = buildDailyWinRate(
      [
        { start_time: toStartTime(2026, 6, 29), player_slot: 0, radiant_win: true },
        { start_time: toStartTime(2026, 6, 29), player_slot: 0, radiant_win: false },
        { start_time: toStartTime(2026, 6, 31), player_slot: 0, radiant_win: true },
        { start_time: toStartTime(2026, 6, 31, 13), player_slot: 0, radiant_win: null },
      ],
      boundary
    );

    const july29 = series.find((point) => point.date === '2026-07-29');
    const july30 = series.find((point) => point.date === '2026-07-30');
    const july31 = series.find((point) => point.date === '2026-07-31');

    expect(july29).toMatchObject({
      value: 50,
      rawValue: 50,
      sampleCount: 2,
      windowSampleCount: 2,
      isGap: false,
    });
    expect(july30).toMatchObject({
      value: null,
      rawValue: null,
      sampleCount: 0,
      isGap: true,
    });
    expect(july31).toMatchObject({
      value: 67,
      rawValue: 100,
      sampleCount: 1,
      windowSampleCount: 3,
      observedMatches: 2,
      unknownOutcomeCount: 1,
      rollingWindow: 3,
      isGap: false,
    });
  });

  it('reports achievement coverage instead of treating one populated row as complete', () => {
    const fromMatches = buildAchievementTotalsFromMatches([
      {
        multi_kills: { 5: 1 },
        kill_streaks: { 9: 1 },
      },
      {},
    ]);
    const totals = mergeAchievementTotals(null, fromMatches);

    expect(totals).toMatchObject({
      rampage: 1,
      godlike: 1,
      rampageDataAvailable: false,
      godlikeDataAvailable: false,
      rampagePartialDataAvailable: true,
      godlikePartialDataAvailable: true,
    });
    expect(totals.rampageCoverage).toEqual({
      availableMatches: 1,
      totalMatches: 2,
      ratio: 0.5,
      complete: false,
    });
  });

  it('identifies the current player by account, then slot, then a unique hero', () => {
    const players = [
      { account_id: 11, player_slot: 0, hero_id: 1 },
      { account_id: 22, player_slot: 1, hero_id: 2 },
    ];

    expect(resolveCurrentPlayer(players, { accountId: 22, playerSlot: 0, heroId: 1 })).toMatchObject({
      player: players[1],
      matchedBy: 'accountId',
      ambiguous: false,
    });
    expect(resolveCurrentPlayer(players, { accountId: 99, playerSlot: 0, heroId: 2 })).toMatchObject({
      player: players[0],
      matchedBy: 'playerSlot',
      ambiguous: false,
    });
    expect(
      resolveCurrentPlayer(
        [
          ...players,
          { account_id: null, player_slot: 2, hero_id: 2 },
        ],
        { accountId: 99, heroId: 2 }
      )
    ).toMatchObject({
      player: null,
      matchedBy: null,
      ambiguous: true,
    });
  });

  it('does not turn an owned-but-untimed scepter or shard into a 00:00 purchase', () => {
    expect(resolveOwnedItemTiming([], ['aghanims_scepter'], true)).toEqual({
      owned: true,
      acquiredAt: null,
      timingAvailable: false,
      timingSource: 'unknown',
    });
    expect(
      resolveOwnedItemTiming(
        [{ rawKey: 'aghanims_shard', timeSec: 1432 }],
        ['aghanims_shard'],
        false
      )
    ).toEqual({
      owned: true,
      acquiredAt: 1432,
      timingAvailable: true,
      timingSource: 'purchase_log',
    });
  });

  it('keeps match-average rank and skill bracket as separate distributions', () => {
    const rankData = buildRankDistribution(
      [
        { average_rank: 54, rank_tier: 80, skill: 3 },
        { average_rank: null, rank_tier: 80, skill: 2 },
      ],
      zhLocale
    );

    expect(rankData.matchAverageRankDistribution).toEqual([
      { tier: '传奇', count: 1, ratio: 100 },
    ]);
    expect(rankData.matchAverageRankCoverage).toMatchObject({
      availableMatches: 1,
      totalMatches: 2,
      ratio: 0.5,
    });
    expect(rankData.skillBracketDistribution).toEqual([
      { tier: '超高端', count: 1, ratio: 50 },
      { tier: '高端', count: 1, ratio: 50 },
    ]);
  });
});

describe('fetchRecentMatchDetail', () => {
  afterEach(() => {
    invalidateOpenDotaCache();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('assembles full match detail including scoreboard, timings, skill build, and partial profile warnings', async () => {
    const fetchMock = vi.fn(async (input) => {
      const url = new URL(input);
      if (url.pathname === '/api/matches/88001') {
        return Response.json({
          match_id: 88001,
          start_time: 1700000000,
          duration: 2400,
          game_mode: 22,
          lobby_type: 7,
          radiant_win: true,
          average_rank: 62,
          players: [
            {
              account_id: 42,
              personaname: 'HeroMain',
              avatarfull: 'https://avatars.steamstatic.com/hero_full.jpg',
              player_slot: 0,
              hero_id: 2,
              rank_tier: 64,
              lane_role: 3,
              kills: 10,
              deaths: 2,
              assists: 10,
              gold_per_min: 550,
              xp_per_min: 700,
              hero_damage: 30000,
              tower_damage: 4500,
              hero_healing: 0,
              stuns: 42.5,
              last_hits: 210,
              denies: 12,
              net_worth: 22000,
              level: 25,
              item_0: 1,
              item_neutral: 0,
              aghanims_scepter: 1,
              aghanims_shard: 1,
              purchase_log: [
                { key: 'blink', time: 720 },
                { key: 'ultimate_scepter', time: 1500 },
              ],
              ability_upgrades_arr: [5007, 5008],
            },
            {
              account_id: 99,
              player_slot: 1,
              hero_id: 1,
              kills: 10,
              deaths: 4,
              assists: 8,
              gold_per_min: 600,
              xp_per_min: 650,
              hero_damage: 20000,
              net_worth: 24000,
            },
            {
              account_id: null,
              player_slot: 128,
              hero_id: 3,
              kills: 6,
              deaths: 10,
              assists: 5,
              gold_per_min: 390,
              xp_per_min: 480,
              hero_damage: 15000,
              net_worth: 13000,
            },
          ],
        });
      }
      if (url.pathname === '/api/constants/ability_ids') {
        return Response.json({ 5007: 'axe_berserkers_call', 5008: 'axe_battle_hunger' });
      }
      throw new Error(`Unexpected endpoint: ${url.pathname}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    const detail = await fetchRecentMatchDetail('42', 88001, undefined, 'en', {
      playerName: 'HeroMain',
      playerSlot: 0,
      heroId: 2,
    });

    expect(detail.matchId).toBe(88001);
    expect(detail.overview).toMatchObject({
      result: 'win',
      durationSec: 2400,
      killParticipation: 100,
      kills: 10,
      deaths: 2,
      assists: 10,
      kda: 10,
      rankKind: 'playerRank',
    });
    expect(detail.build.scepterOwned).toBe(true);
    expect(detail.build.scepterTimeSec).toBe(1500);
    expect(detail.build.shardOwned).toBe(true);
    expect(detail.build.shardTimeSec).toBeNull();
    expect(detail.build.shardTimingSource).toBe('unknown');
    expect(detail.build.skillBuild).toHaveLength(2);
    expect(detail.build.skillBuild[0].ability).toBe('Axe Berserkers Call');
    expect(detail.allPlayers).toHaveLength(3);
    expect(detail.allPlayers[0]).toMatchObject({
      isCurrentPlayer: true,
      damageShare: 60,
      killParticipation: 100,
    });
    expect(detail.partial).toBe(true);
    expect(detail.accessIssues).toEqual([
      expect.objectContaining({
        slice: 'playerProfiles',
        code: 'PLAYER_PROFILES_PARTIAL',
      }),
    ]);
  });

  it('throws non-retryable MATCH_PLAYER_NOT_FOUND when the player cannot be identified in the match', async () => {
    const fetchMock = vi.fn(async (input) => {
      const url = new URL(input);
      if (url.pathname === '/api/matches/88002') {
        return Response.json({
          match_id: 88002,
          start_time: 1700000000,
          duration: 1800,
          radiant_win: false,
          players: [{ account_id: 100, player_slot: 0, hero_id: 5 }],
        });
      }
      if (url.pathname === '/api/constants/ability_ids') {
        return Response.json({});
      }
      throw new Error(`Unexpected endpoint: ${url.pathname}`);
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(
      fetchRecentMatchDetail('42', 88002, undefined, 'en')
    ).rejects.toMatchObject({
      code: 'MATCH_PLAYER_NOT_FOUND',
      retryable: false,
    });
  });
});
