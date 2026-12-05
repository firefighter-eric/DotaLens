import { useId, useRef } from 'react';
import { useModalDialog } from './useModalDialog.js';
import { FEATURED_PRO_PLAYERS } from '../config/workspace.js';
import { getCopy } from '../i18n/copy.js';

const fallbackCopy = getCopy('zh').query;

const getAvatarInitial = (value, fallback = '?') => {
  const text = String(value ?? '').trim();
  return text ? text.slice(0, 1).toUpperCase() : fallback;
};

const callCopy = (value, fallback, ...args) => {
  const formatter = typeof value === 'function' ? value : fallback;
  return typeof formatter === 'function' ? formatter(...args) : formatter;
};

function AccountModal({
  open = false,
  copy = fallbackCopy,
  inputAccountId = '',
  onInputChange,
  onSubmit,
  loading = false,
  inputError = '',
  savedAccounts = [],
  activeAccountId = '',
  activeRawId = '',
  maxSavedAccounts = 5,
  onSwitchAccount,
  onRemoveAccount,
  searchResults = [],
  searchLoading = false,
  onSelectSearchResult,
  days = 30,
  onDaysChange,
  onClose,
}) {
  const titleId = useId();
  const descriptionId = useId();
  const inputHintId = useId();
  const inputErrorId = useId();
  const inputRef = useRef(null);
  const accountButtonRefs = useRef(new Map());
  const dialogRef = useModalDialog({ open, onClose, initialFocusRef: inputRef });
  const effectiveCopy = { ...fallbackCopy, ...copy };
  const handleRemoveAccount = (account, index) => {
    const nextAccount = savedAccounts[index + 1] ?? savedAccounts[index - 1] ?? null;
    onRemoveAccount?.(account);
    queueMicrotask(() => {
      const target = nextAccount
        ? accountButtonRefs.current.get(nextAccount.accountId)
        : inputRef.current;
      target?.focus();
    });
  };

  return (
    <dialog
      ref={dialogRef}
      className="account-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose?.();
        }
      }}
    >
      <section className="query-panel account-modal">
        <div className="account-modal-header">
          <div>
            <h2 id={titleId} className="account-panel-title">
              {effectiveCopy.accountModalTitle}
            </h2>
            <p id={descriptionId} className="account-modal-description">
              {effectiveCopy.localProfileHint}
            </p>
          </div>
          <button
            type="button"
            className="account-modal-close"
            onClick={onClose}
            aria-label={effectiveCopy.closeAccountModal}
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>

        <form className="query-form" onSubmit={onSubmit} noValidate aria-busy={loading}>
          <label htmlFor="account-id-input">{effectiveCopy.accountIdLabel}</label>
          <p id={inputHintId} className="field-hint">
            {effectiveCopy.accountIdHint}
          </p>
          {effectiveCopy.accountIdHelp ? <details className="account-id-help"><summary>{effectiveCopy.accountIdHelpTitle}</summary><p>{effectiveCopy.accountIdHelp}</p></details> : null}
          <div className="query-controls">
            <input
              ref={inputRef}
              id="account-id-input"
              type="text"
              autoComplete="off"
              spellCheck="false"
              placeholder={effectiveCopy.accountIdPlaceholder}
              value={inputAccountId}
              onChange={(event) => onInputChange?.(event.target.value)}
              aria-invalid={Boolean(inputError)}
              aria-describedby={`${inputHintId}${inputError ? ` ${inputErrorId}` : ''}`}
              aria-errormessage={inputError ? inputErrorId : undefined}
            />
            <button type="submit">
              {effectiveCopy.submit}
            </button>
          </div>
          {inputError ? (
            <p id={inputErrorId} className="field-error" role="alert">
              {inputError}
            </p>
          ) : null}
          {searchLoading || searchResults.length > 0 ? (
            <div className="player-search-results" role="region" aria-label={effectiveCopy.searchResultsLabel ?? '搜索结果'}>
              {searchLoading ? (
                <p className="player-search-status" role="status">{effectiveCopy.searchingPlayers ?? '正在搜索玩家…'}</p>
              ) : (
                <ul className="player-search-list">
                  {searchResults.map((player) => (
                    <li key={player.accountId}>
                      <button
                        type="button"
                        className="player-search-item"
                        onClick={() => onSelectSearchResult?.(player)}
                      >
                        {player.avatar ? (
                          <img referrerPolicy="no-referrer" src={player.avatar} alt="" className="account-avatar account-avatar--saved" loading="lazy" />
                        ) : (
                          <span className="account-avatar account-avatar--saved is-fallback" aria-hidden="true">
                            {getAvatarInitial(player.nickname)}
                          </span>
                        )}
                        <span className="saved-account-text">
                          <span className="saved-account-name">{player.nickname}</span>
                          <span className="saved-account-meta">{effectiveCopy.steamLabel} · {player.accountId}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : null}

          <div className="pro-presets">
            <span className="pro-presets__label">{effectiveCopy.proPresetsLabel}</span>
            <div className="pro-presets__list">
              {FEATURED_PRO_PLAYERS.map((player) => (
                <button
                  key={player.accountId}
                  type="button"
                  className="pro-preset-chip"
                  onClick={() => onSelectSearchResult?.({ ...player, avatar: '' })}
                >
                  {player.nickname}
                </button>
              ))}
            </div>
          </div>

          <div className="saved-accounts-head">
            <span>{callCopy(effectiveCopy.savedAccounts, fallbackCopy.savedAccounts, savedAccounts.length, maxSavedAccounts)}</span>
            <span>{effectiveCopy.savedAccountsHint}</span>
          </div>
          <div className="saved-accounts" role="list" aria-label={effectiveCopy.savedAccountsAriaLabel}>
            {savedAccounts.map((account, index) => {
              const isActive = account.accountId === activeAccountId && account.rawId === activeRawId;
              const accountName = account.nickname || account.rawId;
              const accountAvatarFallback = getAvatarInitial(accountName);

              return (
                <div
                  key={`${account.rawId}:${account.accountId}`}
                  className={`saved-account-item ${isActive ? 'is-active' : ''}`}
                  role="listitem"
                >
                  <button
                    ref={(node) => {
                      if (node) {
                        accountButtonRefs.current.set(account.accountId, node);
                      } else {
                        accountButtonRefs.current.delete(account.accountId);
                      }
                    }}
                    type="button"
                    className="saved-account-btn"
                    onClick={() => onSwitchAccount?.(account)}
                    aria-pressed={isActive}
                    aria-label={callCopy(effectiveCopy.switchSavedAccount, fallbackCopy.switchSavedAccount, accountName)}
                  >
                    <span className="saved-account-main">
                      {account.avatar ? (
                        <img referrerPolicy="no-referrer" src={account.avatar} alt="" className="account-avatar account-avatar--saved" loading="lazy" />
                      ) : (
                        <span className="account-avatar account-avatar--saved is-fallback" aria-hidden="true">
                          {accountAvatarFallback}
                        </span>
                      )}
                      <span className="saved-account-text">
                        <span className="saved-account-name">{accountName}</span>
                        <span className="saved-account-meta">
                          {effectiveCopy.steamLabel} · {account.rawId}
                        </span>
                      </span>
                    </span>
                  </button>
                  <button
                    type="button"
                    className="saved-account-remove"
                    onClick={() => handleRemoveAccount(account, index)}
                    aria-label={callCopy(
                      effectiveCopy.removeSavedAccountNamed,
                      fallbackCopy.removeSavedAccountNamed,
                      accountName
                    )}
                    title={callCopy(
                      effectiveCopy.removeSavedAccountNamed,
                      fallbackCopy.removeSavedAccountNamed,
                      accountName
                    )}
                  >
                    <span aria-hidden="true">×</span>
                  </button>
                </div>
              );
            })}
          </div>

          <div className="range-field">
            <span className="range-field-label">{effectiveCopy.rangeAriaLabel}</span>
            <div className="range-switch" role="group" aria-label={effectiveCopy.rangeAriaLabel}>
              <button
                type="button"
                className={days === 30 ? 'is-active' : ''}
                onClick={() => onDaysChange?.(30)}
                aria-pressed={days === 30}
              >
                {effectiveCopy.day30}
              </button>
              <button
                type="button"
                className={days === 365 ? 'is-active' : ''}
                onClick={() => onDaysChange?.(365)}
                aria-pressed={days === 365}
              >
                {effectiveCopy.day365}
              </button>
            </div>
          </div>
        </form>
      </section>
    </dialog>
  );
}

export default AccountModal;
