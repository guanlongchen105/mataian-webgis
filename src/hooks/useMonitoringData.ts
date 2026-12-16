import { useCallback, useEffect, useState } from "react";
import { fetchMonitoringBundle } from "../services/monitoringService";
import type { StationWithLatest } from "../types/disaster";

const POLL_INTERVAL_MS = 5 * 60 * 1000; // 依實作計畫第 5 頁：前端每 5 分鐘讀取最新數值

export function useMonitoringData(active: boolean) {
  const [stations, setStations] = useState<StationWithLatest[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [backendReady, setBackendReady] = useState(false);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const bundle = await fetchMonitoringBundle();
      setStations(bundle.stations);
      setBackendReady(bundle.backendReady);
      setNotice(bundle.notice);
      setLastRefreshedAt(new Date().toISOString());
    } catch (err) {
      console.error("讀取即時水情失敗:", err);
      setError(err instanceof Error ? err.message : "讀取水情資料時發生錯誤");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!active) return;
    void refresh();
    const id = window.setInterval(() => {
      void refresh();
    }, POLL_INTERVAL_MS);
    return () => window.clearInterval(id);
  }, [active, refresh]);

  return {
    stations,
    loading,
    error,
    notice,
    backendReady,
    lastRefreshedAt,
    refresh,
  };
}
