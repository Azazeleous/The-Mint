// src/hooks/useMiningEngine.ts
import { useEffect, useState, useMemo } from 'react';

export function useMiningEngine(prime: string) {
  const [dataPoints, setDataPoints] = useState<any[]>([]);

  const miningWorker = useMemo(() => {
    return new Worker(new URL('../workers/cryptoMiningWorker.ts', import.meta.url), { type: 'module' });
  }, []);

  useEffect(() => {
    if (!prime) return;
    
    miningWorker.postMessage({ type: 'START_MINING', prime: prime });

    miningWorker.onmessage = (event) => {
      if (event.data.type === 'MINING_DATA') {
        setDataPoints((prev) => [...prev.slice(-50), event.data.payload]);
      }
    };

    return () => {
      miningWorker.terminate();
    };
  }, [miningWorker, prime]);

  return dataPoints;
}
