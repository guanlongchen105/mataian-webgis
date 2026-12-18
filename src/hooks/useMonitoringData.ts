import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FRESHNESS_RULES, RAIN_REFRESH_MS, WATER_LEVEL_REFRESH_MS, WATER_STATIONS } from "../config/monitoring";
import {
  alertOf,
  fetchCwaRainStations,
  fetchUpstreamRain,
  fetchWaterLevels,
  freshnessOf,
  type CwaRainStation,
} from "../services/monitoringService";
import type { CatchmentRain, StationSnapshot, WaterLevelReading } from "../types/disaster";

type LoadState = "idle" | "loading" | "ok" | "error";

/**
 * 定期讀取即時水情：水位每 5 分鐘、集水區雨量每 15 分鐘（雨量檔案較大，開啟水情分頁後才開始讀）。
 * 失敗時保留上一次成功的資料並標示錯誤，不把舊資料當成即時觀測。
 */
export function useMonitoringData({ enabled, includeRain }: { enabled: boolean; includeRain: boolean }) {
  const [levels, setLevels] = useState<Record<string, WaterLevelReading | null>>({});
  const [rain, setRain] = useState<Record<string, CatchmentRain | null>>({});
  const [cwaStations, setCwaStations] = useState<CwaRainStation[]>([]);
  const [levelState, setLevelState] = useState<LoadState>("idle");
  const [rainState, setRainState] = useState<LoadState>("idle");
  const [fetchedAt, setFetchedAt] = useState<Date | null>(null);
  const [now, setNow] = useState(() => new Date());
  const levelAbort = useRef<AbortController | null>(null);
  const rainAbort = useRef<AbortController | null>(null);

  // 只在 await 之後更新狀態；「讀取中」由手動重新整理時另外標示，首次讀取時狀態為 idle
  const loadLevels = useCallback(async () => {
    levelAbort.current?.abort();
    const ctrl = new AbortController();
    levelAbort.current = ctrl;
    try {
      const data = await fetchWaterLevels(ctrl.signal);
      setLevels(data);
      setLevelState("ok");
      setFetchedAt(new Date());
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
      console.error("讀取即時水位失敗：", err);
      setLevelState("error");
    }
  }, []);

  const loadRain = useCallback(async () => {
    rainAbort.current?.abort();
    const ctrl = new AbortController();
    rainAbort.current = ctrl;
    try {
      const [data, cwa] = await Promise.all([fetchUpstreamRain(ctrl.signal), fetchCwaRainStations()]);
      setRain(data);
      setCwaStations(cwa);
      setRainState("ok");
    } catch (err) {
      if ((err as Error).name === "AbortError") return;
      console.error("讀取集水區雨量失敗：", err);
      setRainState("error");
    }
  }, []);

  // 啟用後立即讀一次（排入下一個事件循環），之後定期更新
  useEffect(() => {
    if (!enabled) return;
    const first = window.setTimeout(loadLevels, 0);
    const timer = window.setInterval(loadLevels, WATER_LEVEL_REFRESH_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      levelAbort.current?.abort();
    };
  }, [enabled, loadLevels]);

  useEffect(() => {
    if (!enabled || !includeRain) return;
    const first = window.setTimeout(loadRain, 0);
    const timer = window.setInterval(loadRain, RAIN_REFRESH_MS);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      rainAbort.current?.abort();
    };
  }, [enabled, includeRain, loadRain]);

  // 每分鐘重算新鮮度（例如「3 分鐘前」→「延遲」）
  useEffect(() => {
    if (!enabled) return;
    const timer = window.setInterval(() => setNow(new Date()), 60 * 1000);
    return () => window.clearInterval(timer);
  }, [enabled]);

  const snapshots: StationSnapshot[] = useMemo(
    () =>
      WATER_STATIONS.map((station) => {
        const reading = levels[station.id] ?? null;
        const stationRain = rain[station.id] ?? null;
        return {
          station,
          reading,
          freshness: freshnessOf(reading?.observedAt ?? null, FRESHNESS_RULES.waterLevel, now),
          alert: alertOf(station, reading),
          rain: stationRain
            ? { ...stationRain, freshness: freshnessOf(stationRain.latestAt, FRESHNESS_RULES.rain, now) }
            : null,
        };
      }),
    [levels, rain, now]
  );

  const refresh = useCallback(() => {
    setLevelState("loading");
    loadLevels();
    if (includeRain) {
      setRainState("loading");
      loadRain();
    }
  }, [includeRain, loadLevels, loadRain]);

  return {
    snapshots,
    cwaStations,
    levelState,
    rainState,
    fetchedAt,
    now,
    refresh,
  };
}

export type MonitoringData = ReturnType<typeof useMonitoringData>;
