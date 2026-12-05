import { differenceInLocalCalendarDays, toValidUnixDate } from './date.js';

export const formatDuration = (durationSec, fallback) => {
  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    return fallback;
  }
  const minutes = Math.floor(durationSec / 60);
  const seconds = Math.max(0, Math.floor(durationSec % 60));
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
};

export const formatNumber = (value, locale, fallback) => {
  if (!Number.isFinite(value)) {
    return fallback;
  }
  return new Intl.NumberFormat(locale).format(value);
};

export const formatKdaLine = (match, fallback) => {
  const part = (value) => (Number.isFinite(value) ? value : fallback);
  const kda = Number.isFinite(match.kda) ? match.kda.toFixed(2) : fallback;
  return `${part(match.kills)}/${part(match.deaths)}/${part(match.assists)} (${kda})`;
};

export const getRankPresentation = (match, copy, fallbackCopy) => {
  const value = match.rank || copy.emptyValue;
  const rankKinds = copy.rankKinds || fallbackCopy.rankKinds;
  const kind = rankKinds[match.rankKind] || rankKinds.unknown;
  const ariaLabel =
    typeof copy.rankAriaLabel === 'function'
      ? copy.rankAriaLabel({ value, kind })
      : fallbackCopy.rankAriaLabel({ value, kind });
  return { value, kind, ariaLabel };
};

export const getResultTone = (result) => {
  if (result === 'win') {
    return 'is-win';
  }
  if (result === 'loss') {
    return 'is-loss';
  }
  return 'is-unknown';
};

export const resolveMatchTimeTag = (startTime, boundaries, labels) => {
  const startDate = toValidUnixDate(startTime);
  if (!startDate || !labels) {
    return null;
  }

  const startMs = startDate.getTime();
  if (!Number.isFinite(startMs)) {
    return null;
  }

  const diffDays = differenceInLocalCalendarDays(
    boundaries.today,
    new Date(startMs)
  );
  if (!Number.isFinite(diffDays) || diffDays < 0) {
    return null;
  }
  if (diffDays === 0) {
    return { key: 'today', label: labels.today };
  }
  if (diffDays === 1) {
    return { key: 'yesterday', label: labels.yesterday };
  }
  if (diffDays <= 3) {
    return { key: 'within3Days', label: labels.within3Days };
  }
  if (diffDays <= 7) {
    return { key: 'within7Days', label: labels.within7Days };
  }
  if (diffDays <= 30) {
    return { key: 'within30Days', label: labels.within30Days };
  }

  return null;
};
