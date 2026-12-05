import { formatUnixDateTime as formatDateTime } from '../utils/date.js';
import { useId, useState } from 'react';
import { getCopy } from '../i18n/copy.js';
import { formatHeroWinRate } from '../utils/metrics.js';
import {
  formatDuration,
  formatKdaLine,
  formatNumber,
  getRankPresentation,
  getResultTone,
  resolveMatchTimeTag,
} from '../utils/matchFormatters.js';

const fallbackCopy = getCopy('zh').table;
const fallbackRecentCopy = getCopy('zh').recentMatches;

const HERO_SORT_KEYS = [
  'impact',
  'attribute',
  'matches',
  'winRate',
  'avgKda',
  'avgGpm',
  'avgXpm',
  'hero',
];

const ATTRIBUTE_TONE_MAP = {
  str: 'strength',
  strength: 'strength',
  力量: 'strength',
  agi: 'agility',
  agility: 'agility',
  敏捷: 'agility',
  int: 'intelligence',
  intelligence: 'intelligence',
  智力: 'intelligence',
  all: 'universal',
  universal: 'universal',
  全才: 'universal',
};

const resolveAttributeTone = (attribute) => {
  if (typeof attribute !== 'string') {
    return 'unknown';
  }

  const normalized = attribute.trim().toLowerCase();
  return ATTRIBUTE_TONE_MAP[normalized] ?? 'unknown';
};

function HeroPerformanceTable({
  heroes,
  attributes = [],
  controls,
  onSortKeyChange,
  onSortDirChange,
  onAttributeFilterChange,
  onMinMatchesChange,
  onExport,
  heroMatchesMap = new Map(),
  selectedHeroId = null,
  onSelectHero,
  selectedMatchId = null,
  onSelectMatch,
  recentCopy = fallbackRecentCopy,
  lang = 'zh',
  copy = fallbackCopy,
}) {
  const titleId = useId();
  const filterId = useId();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const activeControls = controls ?? {
    sortKey: 'winRate',
    sortDir: 'desc',
    attributeFilter: 'all',
    minMatches: 2,
  };
  const locale = lang === 'en' ? 'en-US' : 'zh-CN';
  const effectiveRecentCopy = {
    ...fallbackRecentCopy,
    ...recentCopy,
    headers: {
      ...fallbackRecentCopy.headers,
      ...(recentCopy?.headers ?? {}),
    },
    result: {
      ...fallbackRecentCopy.result,
      ...(recentCopy?.result ?? {}),
    },
    timeTags: {
      ...(lang === 'en'
        ? {
            today: 'Today',
            yesterday: 'Yesterday',
            within3Days: 'Within 3 Days',
            within7Days: 'Within 7 Days',
            within30Days: 'Within 30 Days',
          }
        : fallbackRecentCopy.timeTags),
      ...(recentCopy?.timeTags ?? {}),
    },
  };
  const timeBoundaries = { today: new Date() };
  const toggleSort = (nextKey) => {
    if (activeControls.sortKey === nextKey) {
      onSortDirChange?.(activeControls.sortDir === 'desc' ? 'asc' : 'desc');
      return;
    }
    onSortKeyChange?.(nextKey);
    onSortDirChange?.(nextKey === 'hero' || nextKey === 'attribute' ? 'asc' : 'desc');
  };
  const renderSortIndicator = (key) => {
    if (activeControls.sortKey !== key) {
      return null;
    }
    return (
      <span aria-hidden="true" className="sort-indicator">
        {activeControls.sortDir === 'desc' ? '↓' : '↑'}
      </span>
    );
  };
  const resolveAriaSort = (key) => {
    if (activeControls.sortKey !== key) {
      return 'none';
    }
    return activeControls.sortDir === 'desc' ? 'descending' : 'ascending';
  };
  const resolveSortLabel = (key) => {
    const label = copy.headers[key];
    return typeof copy.sortColumn === 'function' ? copy.sortColumn(label) : fallbackCopy.sortColumn(label);
  };
  const controlCopy = copy.controls ?? fallbackCopy.controls;
  const sortOptions = {
    ...fallbackCopy.controls.sortOptions,
    ...(controlCopy.sortOptions ?? {}),
  };
  const directionOptions = {
    ...fallbackCopy.controls.directionOptions,
    ...(controlCopy.directionOptions ?? {}),
  };

  return (
    <section className="panel table-panel" aria-labelledby={titleId}>
      <div className="panel-header">
        <h2 id={titleId}>{copy.title}</h2>
        <div className="recent-panel-actions">
          <span className="panel-tag" role="status" aria-live="polite">
            {copy.controls.resultCount(heroes.length)}
          </span>
          <span className="panel-tag panel-tag--subtle">{copy.openHint || fallbackCopy.openHint}</span>
        </div>
      </div>
      <div className="table-controls" role="group" aria-label={copy.title}>
        <div className="mobile-sort-controls">
          <label>
            <span>{controlCopy.sortLabel}</span>
            <select
              value={activeControls.sortKey}
              onChange={(event) => onSortKeyChange?.(event.target.value)}
            >
              {HERO_SORT_KEYS.map((key) => (
                <option key={key} value={key}>
                  {sortOptions[key]}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>{controlCopy.sortDirectionLabel}</span>
            <select
              value={activeControls.sortDir}
              onChange={(event) => onSortDirChange?.(event.target.value)}
            >
              <option value="desc">{directionOptions.desc}</option>
              <option value="asc">{directionOptions.asc}</option>
            </select>
          </label>
        </div>
        <button type="button" className="hero-filter-toggle" aria-expanded={filtersOpen} aria-controls={filterId} onClick={() => setFiltersOpen((value) => !value)}>
          {controlCopy.filters ?? 'Filters'} · {attributes.find((item) => item.value === activeControls.attributeFilter)?.label ?? copy.controls.attributeAll} · {copy.controls.minMatchesLabel} {activeControls.minMatches}
        </button>
        <div id={filterId} className={`hero-filter-options ${filtersOpen ? 'is-open' : ''}`}>
        <label>
          <span>{copy.controls.attributeLabel}</span>
          <select
            value={activeControls.attributeFilter}
            onChange={(event) => onAttributeFilterChange?.(event.target.value)}
          >
            <option value="all">{copy.controls.attributeAll}</option>
            {attributes.map((attribute) => (
              <option key={attribute.value ?? attribute} value={attribute.value ?? attribute}>
                {attribute.label ?? attribute}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span>{copy.controls.minMatchesLabel}</span>
          <input
            type="number"
            min="0"
            step="1"
            value={activeControls.minMatches}
            onChange={(event) => onMinMatchesChange?.(event.target.value)}
          />
        </label>
        <button type="button" className="table-export-btn" onClick={onExport} disabled={heroes.length === 0}>
          {copy.controls.export}
        </button>
        </div>
      </div>
      <div
        className="table-wrap desktop-data-table"
        role="region"
        aria-label={copy.tableAriaLabel || fallbackCopy.tableAriaLabel}
        tabIndex={0}
      >
        <table>
          <caption className="sr-only">{copy.tableAriaLabel || fallbackCopy.tableAriaLabel}</caption>
          <thead>
            <tr>
              <th scope="col" aria-sort={resolveAriaSort('hero')}>
                <button type="button" className="sort-th-btn" onClick={() => toggleSort('hero')} aria-label={resolveSortLabel('hero')}>
                  {copy.headers.hero}
                  {renderSortIndicator('hero')}
                </button>
              </th>
              <th scope="col" aria-sort={resolveAriaSort('attribute')}>
                <button
                  type="button"
                  className="sort-th-btn"
                  onClick={() => toggleSort('attribute')}
                  aria-label={resolveSortLabel('attribute')}
                >
                  {copy.headers.attribute}
                  {renderSortIndicator('attribute')}
                </button>
              </th>
              <th scope="col" aria-sort={resolveAriaSort('matches')}>
                <button
                  type="button"
                  className="sort-th-btn"
                  onClick={() => toggleSort('matches')}
                  aria-label={resolveSortLabel('matches')}
                >
                  {copy.headers.matches}
                  {renderSortIndicator('matches')}
                </button>
              </th>
              <th scope="col" aria-sort={resolveAriaSort('winRate')}>
                <button
                  type="button"
                  className="sort-th-btn"
                  onClick={() => toggleSort('winRate')}
                  aria-label={resolveSortLabel('winRate')}
                >
                  {copy.headers.winRate}
                  {renderSortIndicator('winRate')}
                </button>
              </th>
              <th scope="col" aria-sort={resolveAriaSort('avgKda')}>
                <button
                  type="button"
                  className="sort-th-btn"
                  onClick={() => toggleSort('avgKda')}
                  aria-label={resolveSortLabel('avgKda')}
                >
                  {copy.headers.avgKda}
                  {renderSortIndicator('avgKda')}
                </button>
              </th>
              <th scope="col" aria-sort={resolveAriaSort('avgGpm')}>
                <button
                  type="button"
                  className="sort-th-btn"
                  onClick={() => toggleSort('avgGpm')}
                  aria-label={resolveSortLabel('avgGpm')}
                >
                  {copy.headers.avgGpm}
                  {renderSortIndicator('avgGpm')}
                </button>
              </th>
              <th scope="col" aria-sort={resolveAriaSort('avgXpm')}>
                <button
                  type="button"
                  className="sort-th-btn"
                  onClick={() => toggleSort('avgXpm')}
                  aria-label={resolveSortLabel('avgXpm')}
                >
                  {copy.headers.avgXpm}
                  {renderSortIndicator('avgXpm')}
                </button>
              </th>
              <th scope="col" aria-sort={resolveAriaSort('impact')}>
                <button
                  type="button"
                  className="sort-th-btn"
                  onClick={() => toggleSort('impact')}
                  aria-label={resolveSortLabel('impact')}
                >
                  {copy.headers.impact}
                  {renderSortIndicator('impact')}
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {heroes.length > 0 ? (
              heroes.map((hero) => {
                const rowId = hero.heroId ?? hero.hero;
                const isSelected = selectedHeroId === rowId;
                const winRate = formatHeroWinRate(hero, effectiveRecentCopy.emptyValue);
                const impact = Number.isFinite(hero.impact)
                  ? hero.impact
                  : effectiveRecentCopy.emptyValue;
                const unknownOutcomeMatches = Number.isFinite(hero.unknownOutcomeMatches)
                  ? Math.max(0, hero.unknownOutcomeMatches)
                  : Number.isFinite(hero.unknownOutcomes)
                    ? Math.max(0, hero.unknownOutcomes)
                    : Math.max(0, (hero.matches ?? 0) - (hero.outcomeMatches ?? hero.matches ?? 0));
                const unknownOutcomeLabel =
                  typeof copy.unknownOutcomeMatches === 'function'
                    ? copy.unknownOutcomeMatches(unknownOutcomeMatches)
                    : fallbackCopy.unknownOutcomeMatches(unknownOutcomeMatches);
                const avgGpm = Number.isFinite(hero.avgGpm) ? hero.avgGpm : '-';
                const avgXpm = Number.isFinite(hero.avgXpm) ? hero.avgXpm : '-';
                const avgKda = Number.isFinite(hero.avgKda) ? hero.avgKda : '-';
                const heroMatches = heroMatchesMap.get(rowId) ?? [];
                const attributeTone = resolveAttributeTone(hero.attribute);
                const attributeLabel = hero.attribute || '-';
                const detailId = `hero-detail-${String(rowId).replace(/[^a-zA-Z0-9_-]/g, '-')}`;
                const expandLabel =
                  typeof copy.expandHero === 'function' ? copy.expandHero(hero.hero) : fallbackCopy.expandHero(hero.hero);
                const collapseLabel =
                  typeof copy.collapseHero === 'function' ? copy.collapseHero(hero.hero) : fallbackCopy.collapseHero(hero.hero);

                return [
                  <tr
                    key={`hero-row-${rowId}`}
                    className={`hero-row ${isSelected ? 'is-selected' : ''}`}
                  >
                    <td>
                      <button
                        type="button"
                        className="hero-expand-btn"
                        onClick={() => onSelectHero?.(hero)}
                        aria-expanded={isSelected}
                        aria-controls={detailId}
                        aria-label={isSelected ? collapseLabel : expandLabel}
                      >
                        <span className="hero-name-cell">
                          {hero.heroAvatar ? <img src={hero.heroAvatar} alt="" className="hero-avatar" loading="lazy" /> : null}
                          <span>{hero.hero}</span>
                        </span>
                        <span className="hero-expand-indicator" aria-hidden="true">
                          {isSelected ? '−' : '+'}
                        </span>
                      </button>
                    </td>
                    <td>
                      <span className={`attribute-tag is-${attributeTone}`}>{attributeLabel}</span>
                    </td>
                    <td>
                      {hero.matches}
                      {unknownOutcomeMatches > 0 ? (
                        <span className="unknown-outcome-note" title={unknownOutcomeLabel} aria-label={unknownOutcomeLabel}>
                          +?
                        </span>
                      ) : null}
                    </td>
                    <td className="tabular-number">
                      <div className="winrate-meter">
                        <span>{winRate}</span>
                        {Number.isFinite(hero.winRate) ? (
                          <span
                            className={`winrate-meter__track ${hero.winRate >= 55 ? 'is-strong' : hero.winRate < 45 ? 'is-weak' : 'is-neutral'}`}
                            aria-hidden="true"
                          >
                            <i style={{ width: `${Math.max(4, Math.min(100, hero.winRate))}%` }} />
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td>{avgKda}</td>
                    <td>{avgGpm}</td>
                    <td>{avgXpm}</td>
                    <td>
                      <div className="impact-cell">
                        <span>{impact}</span>
                        {Number.isFinite(hero.impact) ? (
                          <div className="impact-bar">
                            <i style={{ width: `${hero.impact}%` }} />
                          </div>
                        ) : null}
                      </div>
                    </td>
                  </tr>,
                  isSelected ? (
                    <tr key={`hero-row-detail-${rowId}`} id={detailId} className="hero-row-detail">
                      <td colSpan={8}>
                        {heroMatches.length > 0 ? (
                          <div
                            className="hero-match-table-wrap"
                            role="region"
                            aria-label={
                              typeof copy.heroMatchesTableAriaLabel === 'function'
                                ? copy.heroMatchesTableAriaLabel(hero.hero)
                                : fallbackCopy.heroMatchesTableAriaLabel(hero.hero)
                            }
                            tabIndex={0}
                          >
                            <table className="hero-match-table">
                              <caption className="sr-only">
                                {typeof copy.heroMatchesTableAriaLabel === 'function'
                                  ? copy.heroMatchesTableAriaLabel(hero.hero)
                                  : fallbackCopy.heroMatchesTableAriaLabel(hero.hero)}
                              </caption>
                              <thead>
                                <tr>
                                  <th>{effectiveRecentCopy.headers.date}</th>
                                  <th>{effectiveRecentCopy.headers.result}</th>
                                  <th>{effectiveRecentCopy.headers.kda}</th>
                                  <th>{effectiveRecentCopy.headers.gpmXpm}</th>
                                  <th>{effectiveRecentCopy.headers.heroDamage}</th>
                                  <th>{effectiveRecentCopy.headers.duration}</th>
                                  <th>{effectiveRecentCopy.headers.rank}</th>
                                  <th>{effectiveRecentCopy.headers.matchId}</th>
                                  <th>
                                    <span className="sr-only">{effectiveRecentCopy.openMatch}</span>
                                  </th>
                                </tr>
                              </thead>
                              <tbody>
                                {heroMatches.map((match) => {
                                  const kdaLine = formatKdaLine(match, effectiveRecentCopy.emptyValue);
                                  const gpm = Number.isFinite(match.goldPerMin) ? match.goldPerMin : effectiveRecentCopy.emptyValue;
                                  const xpm = Number.isFinite(match.xpPerMin) ? match.xpPerMin : effectiveRecentCopy.emptyValue;
                                  const heroDamage = formatNumber(match.heroDamage, locale, effectiveRecentCopy.emptyValue);
                                  const timeTag = resolveMatchTimeTag(match.startTime, timeBoundaries, effectiveRecentCopy.timeTags);
                                  const dateText = formatDateTime(match.startTime, locale, effectiveRecentCopy.emptyValue);
                                  const resultText = effectiveRecentCopy.result[match.result] ?? effectiveRecentCopy.emptyValue;
                                  const rankPresentation = getRankPresentation(match, effectiveRecentCopy, fallbackRecentCopy);
                                  const openAriaLabel =
                                    typeof effectiveRecentCopy.openMatchAriaLabel === 'function'
                                      ? effectiveRecentCopy.openMatchAriaLabel({
                                          hero: hero.hero,
                                          result: resultText,
                                          date: dateText,
                                        })
                                      : fallbackRecentCopy.openMatchAriaLabel({
                                          hero: hero.hero,
                                          result: resultText,
                                          date: dateText,
                                        });

                                  return (
                                    <tr key={match.matchId} className={selectedMatchId === match.matchId ? 'is-selected' : ''}>
                                      <td>
                                        <div className="recent-date-cell">
                                          <span>{dateText}</span>
                                          {timeTag ? <span className={`recent-time-tag is-${timeTag.key}`}>{timeTag.label}</span> : null}
                                        </div>
                                      </td>
                                      <td>
                                        <span className={`result-pill ${getResultTone(match.result)}`}>
                                          {resultText}
                                        </span>
                                      </td>
                                      <td>
                                        {kdaLine}
                                      </td>
                                      <td>
                                        {gpm} / {xpm}
                                      </td>
                                      <td>{heroDamage}</td>
                                      <td>{formatDuration(match.durationSec, effectiveRecentCopy.emptyValue)}</td>
                                      <td>
                                        <span title={rankPresentation.kind} aria-label={rankPresentation.ariaLabel}>
                                          {rankPresentation.value}
                                        </span>
                                      </td>
                                      <td>{match.matchId}</td>
                                      <td className="table-action-cell">
                                        <button
                                          type="button"
                                          className="table-row-action"
                                          onClick={() => onSelectMatch?.(match)}
                                          aria-label={openAriaLabel}
                                          aria-pressed={selectedMatchId === match.matchId}
                                        >
                                          {effectiveRecentCopy.openMatch}
                                        </button>
                                      </td>
                                    </tr>
                                  );
                                })}
                              </tbody>
                            </table>
                          </div>
                        ) : (
                          <p className="empty-text hero-match-empty">{copy.heroMatchesEmpty ?? fallbackCopy.heroMatchesEmpty}</p>
                        )}
                      </td>
                    </tr>
                  ) : null,
                ];
              })
            ) : (
              <tr>
                <td colSpan={8} className="empty-cell">
                  {copy.empty}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="hero-mobile-list" aria-label={copy.tableAriaLabel || fallbackCopy.tableAriaLabel}>
        {heroes.length > 0 ? (
          heroes.map((hero) => {
            const rowId = hero.heroId ?? hero.hero;
            const isSelected = selectedHeroId === rowId;
            const detailId = `hero-mobile-detail-${String(rowId).replace(/[^a-zA-Z0-9_-]/g, '-')}`;
            const heroMatches = heroMatchesMap.get(rowId) ?? [];
            const winRate = formatHeroWinRate(hero, effectiveRecentCopy.emptyValue);
            const impact = Number.isFinite(hero.impact)
              ? hero.impact
              : effectiveRecentCopy.emptyValue;
            const avgKda = Number.isFinite(hero.avgKda)
              ? hero.avgKda
              : effectiveRecentCopy.emptyValue;
            const unknownOutcomeMatches = Number.isFinite(hero.unknownOutcomeMatches)
              ? Math.max(0, hero.unknownOutcomeMatches)
              : Number.isFinite(hero.unknownOutcomes)
                ? Math.max(0, hero.unknownOutcomes)
                : Math.max(0, (hero.matches ?? 0) - (hero.outcomeMatches ?? hero.matches ?? 0));
            const unknownOutcomeLabel =
              typeof copy.unknownOutcomeMatches === 'function'
                ? copy.unknownOutcomeMatches(unknownOutcomeMatches)
                : fallbackCopy.unknownOutcomeMatches(unknownOutcomeMatches);
            const attributeTone = resolveAttributeTone(hero.attribute);
            const expandLabel =
              typeof copy.expandHero === 'function' ? copy.expandHero(hero.hero) : fallbackCopy.expandHero(hero.hero);
            const collapseLabel =
              typeof copy.collapseHero === 'function' ? copy.collapseHero(hero.hero) : fallbackCopy.collapseHero(hero.hero);

            return (
              <article key={`hero-mobile-${rowId}`} className={`hero-mobile-item ${isSelected ? 'is-selected' : ''}`}>
                <button
                  type="button"
                  className="hero-mobile-card"
                  onClick={() => onSelectHero?.(hero)}
                  aria-expanded={isSelected}
                  aria-controls={detailId}
                  aria-label={isSelected ? collapseLabel : expandLabel}
                >
                  <span className="hero-mobile-card__head">
                    <span className="hero-name-cell">
                      {hero.heroAvatar ? <img src={hero.heroAvatar} alt="" className="hero-avatar" loading="lazy" /> : null}
                      <strong>{hero.hero}</strong>
                    </span>
                    <span className={`attribute-tag is-${attributeTone}`}>{hero.attribute || '-'}</span>
                  </span>
                  <span className="hero-mobile-card__metrics">
                    <span>
                      <em>{copy.headers.matches}</em>
                      <strong>
                        {hero.matches}
                        {unknownOutcomeMatches > 0 ? (
                          <span className="unknown-outcome-note" title={unknownOutcomeLabel} aria-label={unknownOutcomeLabel}>
                            +?
                          </span>
                        ) : null}
                      </strong>
                    </span>
                    <span>
                      <em>{copy.headers.winRate}</em>
                      <strong>{winRate}</strong>
                    </span>
                    <span>
                      <em>{copy.headers.avgKda}</em>
                      <strong>{avgKda}</strong>
                    </span>
                    <span>
                      <em>{copy.headers.impact}</em>
                      <strong>{impact}</strong>
                    </span>
                  </span>
                </button>

                {isSelected ? (
                  <div id={detailId} className="hero-mobile-detail">
                    {heroMatches.length > 0 ? (
                      <div className="hero-mobile-match-list">
                        {heroMatches.map((match) => {
                          const dateText = formatDateTime(match.startTime, locale, effectiveRecentCopy.emptyValue);
                          const resultText = effectiveRecentCopy.result[match.result] ?? effectiveRecentCopy.emptyValue;
                          const openAriaLabel =
                            typeof effectiveRecentCopy.openMatchAriaLabel === 'function'
                              ? effectiveRecentCopy.openMatchAriaLabel({
                                  hero: hero.hero,
                                  result: resultText,
                                  date: dateText,
                                })
                              : fallbackRecentCopy.openMatchAriaLabel({
                                  hero: hero.hero,
                                  result: resultText,
                                  date: dateText,
                                });

                          return (
                            <button
                              key={`hero-mobile-match-${match.matchId}`}
                              type="button"
                              className={`hero-mobile-match ${selectedMatchId === match.matchId ? 'is-selected' : ''}`}
                              onClick={() => onSelectMatch?.(match)}
                              aria-label={openAriaLabel}
                              aria-pressed={selectedMatchId === match.matchId}
                            >
                              <span>
                                <strong>{dateText}</strong>
                                <span className={`result-pill ${getResultTone(match.result)}`}>{resultText}</span>
                              </span>
                              <span>
                                {effectiveRecentCopy.headers.kda}: {formatKdaLine(match, effectiveRecentCopy.emptyValue)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="empty-text hero-match-empty">{copy.heroMatchesEmpty ?? fallbackCopy.heroMatchesEmpty}</p>
                    )}
                  </div>
                ) : null}
              </article>
            );
          })
        ) : (
          <p className="empty-text">{copy.empty}</p>
        )}
      </div>
    </section>
  );
}

export default HeroPerformanceTable;
