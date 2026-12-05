import { useEffect, useState } from 'react';
import { createOpenDotaClient } from '../services/opendotaClient.js';

const shouldRunNicknameSearch = (value) => {
  const trimmed = String(value ?? '').trim();
  if (trimmed.length < 2) return false;
  if (/^\d+$/.test(trimmed)) return false;
  if (/^https?:\/\//i.test(trimmed)) return false;
  return true;
};

export function usePlayerSearch({ query, open, lang }) {
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !shouldRunNicknameSearch(query)) {
      setResults([]);
      setLoading(false);
      return undefined;
    }

    const controller = new AbortController();
    setLoading(true);
    const timer = window.setTimeout(async () => {
      try {
        const client = createOpenDotaClient(lang);
        const matches = await client.searchPlayers(query, controller.signal);
        if (!controller.signal.aborted) {
          setResults(matches);
          setLoading(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          setResults([]);
          setLoading(false);
        }
      }
    }, 320);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [lang, open, query]);

  return { results, loading };
}
