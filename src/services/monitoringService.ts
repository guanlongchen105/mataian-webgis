import {
  FRESHNESS_RULES,
  MONITORING_SOURCES,
  RAIN_WINDOWS,
  WATER_STATIONS,
  WRA_API_BASE,
} from "../config/monitoring";
import { minutesSince, parseTaipeiTime } from "../lib/geo";
import { isSupabaseConfigured, supabase } from "../lib/supabase";
import type {
  AlertLevel,
  CatchmentRain,
  Freshness,
  HistoryPoint,
  RainAccumulation,
  RainPoint,
  WaterLevelReading,
  WaterStation,
} from "../types/disaster";

type WraWaterLevelRow = {
  stationid: string;
  checkresult: string | null;
  datetime: string;
  waterlevel: string | null;
};

type WraRainRow = {
  locationid: string;
  stationname: string;
  date: string;
  time: string;
  value: string | null;
  flag: string | null;
};

async function getJson<T>(url: string, signal?: AbortSignal): Promise<T> {
  const res = await fetch(url, { signal, headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

const toNumber = (v: string | null | undefined): number | null => {
  if (v === null || v === undefined || String(v).trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

/** 各站最新水位。同一站有多個傳輸設備時，取觀測時間最新的一筆 */
export async function fetchWaterLevels(signal?: AbortSignal): Promise<Record<string, WaterLevelReading | null>> {
  const rows = await getJson<WraWaterLevelRow[]>(
    `${WRA_API_BASE}/${MONITORING_SOURCES.waterLevel.id}?format=JSON`,
    signal
  );
  const result: Record<string, WaterLevelReading | null> = {};
  for (const station of WATER_STATIONS) {
    const ids = [station.id, ...station.aliases];
    let best: WaterLevelReading | null = null;
    for (const row of rows) {
      if (!ids.includes(row.stationid)) continue;
      const observedAt = parseTaipeiTime(row.datetime);
      if (!observedAt) continue;
      const level = toNumber(row.waterlevel);
      const reading: WaterLevelReading = {
        stationId: station.id,
        sourceId: row.stationid,
        observedAt,
        // 明顯不合理的值（儀器異常常見 -99 之類）視為缺值
        level: level !== null && level > -50 ? level : null,
        checkPassed: String(row.checkresult).toLowerCase() !== "false",
      };
      // 主站號優先；別名只在主站沒有資料或資料較舊時採用
      if (!best || reading.observedAt > best.observedAt || (reading.observedAt.getTime() === best.observedAt.getTime() && row.stationid === station.id)) {
        best = reading;
      }
    }
    result[station.id] = best;
  }
  return result;
}

/** 水位站上游集水區的逐時雨量（約 24 小時） */
export async function fetchUpstreamRain(signal?: AbortSignal): Promise<Record<string, CatchmentRain | null>> {
  const rows = await getJson<WraRainRow[]>(
    `${WRA_API_BASE}/${MONITORING_SOURCES.upstreamRain.id}?format=JSON`,
    signal
  );
  const byLocation = new Map<string, RainPoint[]>();
  for (const row of rows) {
    const time = parseTaipeiTime(`${row.date}T${row.time}`);
    if (!time) continue;
    const raw = toNumber(row.value);
    // 官方以 -999 表示缺值（flag 8）；缺值保留為 null，不當成 0
    const value = raw === null || raw < 0 ? null : raw;
    const list = byLocation.get(row.locationid) ?? [];
    list.push({ time, value });
    byLocation.set(row.locationid, list);
  }

  const result: Record<string, CatchmentRain | null> = {};
  for (const station of WATER_STATIONS) {
    const series = (byLocation.get(`C${station.id}`) ?? [])
      .sort((a, b) => a.time.getTime() - b.time.getTime())
      // 同一時間重複的資料只留一筆
      .filter((p, i, arr) => i === 0 || p.time.getTime() !== arr[i - 1].time.getTime());
    result[station.id] = series.length ? summarizeRain(series) : null;
  }
  return result;
}

function summarizeRain(series: RainPoint[]): CatchmentRain {
  const valid = series.filter((p) => p.value !== null);
  const latestAt = valid.length ? valid[valid.length - 1].time : null;
  const end = series[series.length - 1].time.getTime();
  const accumulations: RainAccumulation[] = RAIN_WINDOWS.map((hours) => {
    const start = end - (hours - 1) * 3600 * 1000;
    const points = series.filter((p) => p.time.getTime() >= start);
    const values = points.map((p) => p.value).filter((v): v is number => v !== null);
    return {
      hours,
      total: values.length ? Math.round(values.reduce((a, b) => a + b, 0) * 10) / 10 : null,
      partial: points.length < hours || values.length < points.length,
    };
  });
  return {
    series,
    latestAt,
    accumulations,
    freshness: freshnessOf(latestAt, FRESHNESS_RULES.rain),
  };
}

export function freshnessOf(observedAt: Date | null, rule: { normalMin: number; delayedMin: number }, now = new Date()): Freshness {
  if (!observedAt) return "missing";
  const age = minutesSince(observedAt, now);
  if (age <= rule.normalMin) return "normal";
  if (age <= rule.delayedMin) return "delayed";
  return "stale";
}

/** 與該站官方警戒水位比較。一級警戒水位較高、較嚴重 */
export function alertOf(station: WaterStation, reading: WaterLevelReading | null): AlertLevel {
  if (station.alert1 === null && station.alert2 === null) return "noThreshold";
  if (!reading || reading.level === null) return "unknown";
  if (station.alert1 !== null && reading.level >= station.alert1) return "alert1";
  if (station.alert2 !== null && reading.level >= station.alert2) return "alert2";
  return "below";
}

/**
 * 歷史水位：由 Supabase 排程（fetch-waterlevel）累積的觀測資料。
 * 後端尚未部署或資料表不存在時回傳 null，前端只顯示最新值。
 */
export async function fetchWaterLevelHistory(stationId: string, hours = 24): Promise<HistoryPoint[] | null> {
  if (!isSupabaseConfigured) return null;
  const since = new Date(Date.now() - hours * 3600 * 1000).toISOString();
  const { data, error } = await supabase
    .from("monitoring_observations")
    .select("observed_at, water_level")
    .eq("station_id", `wra-${stationId}`)
    .gte("observed_at", since)
    .order("observed_at", { ascending: true });
  if (error || !data) return null;
  return (data as { observed_at: string; water_level: number | null }[]).map((r) => ({
    time: new Date(r.observed_at),
    value: r.water_level,
  }));
}

export type CwaRainStation = {
  id: string;
  name: string;
  lat: number;
  lng: number;
  observedAt: Date;
  rain1h: number | null;
  rain24h: number | null;
};

/** 氣象署雨量站最新觀測（需後端 fetch-rainfall 已部署並寫入資料）；沒有資料時回傳空陣列 */
export async function fetchCwaRainStations(): Promise<CwaRainStation[]> {
  if (!isSupabaseConfigured) return [];
  const since = new Date(Date.now() - 3 * 3600 * 1000).toISOString();
  const { data, error } = await supabase
    .from("monitoring_latest")
    .select("station_id, station_name, latitude, longitude, observed_at, rain_1h, rain_24h, station_type")
    .eq("station_type", "rain")
    .gte("observed_at", since);
  if (error || !data) return [];
  return (data as {
    station_id: string;
    station_name: string;
    latitude: number;
    longitude: number;
    observed_at: string;
    rain_1h: number | null;
    rain_24h: number | null;
  }[]).map((r) => ({
    id: r.station_id,
    name: r.station_name,
    lat: r.latitude,
    lng: r.longitude,
    observedAt: new Date(r.observed_at),
    rain1h: r.rain_1h,
    rain24h: r.rain_24h,
  }));
}
