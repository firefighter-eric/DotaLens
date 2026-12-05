import { useEffect, useState } from 'react';
import {
  isSameAccount,
  loadAccountSession,
  MAX_SAVED_ACCOUNTS,
  parsePlayerInput,
  readSessionFromUrl,
  saveAccountSession,
} from '../utils/accountSession.js';

const loadInitialSession = () => {
  const saved = loadAccountSession();
  const fromUrl = readSessionFromUrl(typeof window !== 'undefined' ? window.location.search : '');
  const days = fromUrl.days ?? saved.days;
  const queueFilter = fromUrl.queue ?? 'all';
  if (!fromUrl.accountId) {
    return { ...saved, days, queueFilter };
  }
  const existing = saved.savedAccounts.find((item) => item.accountId === fromUrl.accountId);
  const urlAccount = existing ?? {
    rawId: fromUrl.accountId,
    accountId: fromUrl.accountId,
    nickname: fromUrl.accountId,
    avatar: '',
  };
  const savedAccounts = existing
    ? saved.savedAccounts
    : [urlAccount, ...saved.savedAccounts].slice(0, MAX_SAVED_ACCOUNTS);
  return {
    inputAccountId: urlAccount.rawId,
    savedAccounts,
    queryAccountId: urlAccount.accountId,
    queryRawId: urlAccount.rawId,
    days,
    queueFilter,
  };
};

export function useAccountSession(copy) {
  const [sessionSeed] = useState(loadInitialSession);
  const [inputAccountId, setInputAccountId] = useState(sessionSeed.inputAccountId);
  const [savedAccounts, setSavedAccounts] = useState(sessionSeed.savedAccounts);
  const [isAccountModalOpen, setIsAccountModalOpen] = useState(false);
  const [queryAccountId, setQueryAccountId] = useState(sessionSeed.queryAccountId);
  const [queryRawId, setQueryRawId] = useState(sessionSeed.queryRawId);
  const [reloadKey, setReloadKey] = useState(0);
  const [days, setDays] = useState(sessionSeed.days);
  const [queueFilter, setQueueFilter] = useState(sessionSeed.queueFilter);
  const [showSample, setShowSample] = useState(() => !sessionSeed.queryAccountId);
  const [inputError, setInputError] = useState('');
  useEffect(() => {
    saveAccountSession({
      savedAccounts,
      queryRawId,
      queryAccountId,
      days,
    });
  }, [savedAccounts, queryAccountId, queryRawId, days]);
  const switchToAccount = (account, forceRefresh = false) => {
    setInputAccountId(account.rawId);
    setInputError('');
    setShowSample(false);

    if (account.accountId === queryAccountId && account.rawId === queryRawId) {
      if (forceRefresh) {
        setReloadKey((value) => value + 1);
      }
      return;
    }

    setQueryAccountId(account.accountId);
    setQueryRawId(account.rawId);
  };

  const selectOrSaveAccount = (nextAccount, forceRefresh = true) => {
    const hasSaved = savedAccounts.some((item) => isSameAccount(item, nextAccount));
    if (!hasSaved && savedAccounts.length >= MAX_SAVED_ACCOUNTS) {
      setInputError(copy.errors.accountLimit(MAX_SAVED_ACCOUNTS));
      return false;
    }

    if (!hasSaved) {
      setSavedAccounts((prev) => [nextAccount, ...prev].slice(0, MAX_SAVED_ACCOUNTS));
    }

    setInputError('');
    switchToAccount(nextAccount, forceRefresh);
    setIsAccountModalOpen(false);
    return true;
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    const normalizedId = inputAccountId.trim();

    const parseResult = parsePlayerInput(normalizedId, copy.errors);
    if (!parseResult.valid) {
      setInputError(parseResult.message);
      return;
    }

    const { accountId } = parseResult;
    selectOrSaveAccount(
      {
        rawId: accountId,
        accountId,
        nickname: accountId,
        avatar: '',
      },
      true
    );
  };

  const handleSelectSearchedPlayer = (player) => {
    if (!player?.accountId) {
      return;
    }
    selectOrSaveAccount(
      {
        rawId: player.accountId,
        accountId: player.accountId,
        nickname: player.nickname || player.accountId,
        avatar: player.avatar || '',
      },
      true
    );
  };

  const handleSwitchAccount = (account) => {
    switchToAccount(account, false);
    setIsAccountModalOpen(false);
  };

  const handleRemoveSavedAccount = (account) => {
    const next = savedAccounts.filter((item) => !isSameAccount(item, account));
    if (next.length === savedAccounts.length) {
      return;
    }

    setSavedAccounts(next);
    const activeAccount = { rawId: queryRawId, accountId: queryAccountId };
    if (isSameAccount(account, activeAccount)) {
      if (next.length > 0) {
        switchToAccount(next[0], false);
      } else {
        setInputAccountId('');
        setQueryAccountId('');
        setQueryRawId('');
        setInputError('');
        setShowSample(true);
      }
    }
  };

  return { inputAccountId, setInputAccountId, savedAccounts, setSavedAccounts, isAccountModalOpen, setIsAccountModalOpen, queryAccountId, queryRawId, reloadKey, setReloadKey, days, setDays, queueFilter, setQueueFilter, showSample, setShowSample, inputError, setInputError, handleSubmit, handleSelectSearchedPlayer, handleSwitchAccount, handleRemoveSavedAccount };
}
