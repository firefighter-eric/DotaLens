import { useEffect, useState } from 'react';

export function useRetryCountdown(retryAfter, active = true) {
  const [retryDelaySeconds, setRetryDelaySeconds] = useState(0);

  useEffect(() => {
    const delay = Number(retryAfter);
    if (!active || !Number.isFinite(delay) || delay <= 0) {
      setRetryDelaySeconds(0);
      return undefined;
    }

    setRetryDelaySeconds(Math.ceil(delay));
    const timer = window.setInterval(() => {
      setRetryDelaySeconds((current) => {
        if (current <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return current - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [active, retryAfter]);

  return retryDelaySeconds;
}
