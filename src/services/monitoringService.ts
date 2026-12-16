import { supabase } from "../lib/supabase";
import type {
  MonitoringObservation,
  MonitoringStation,
  ObservationFreshnessStatus,
  RainfallWindowKey,
  StationType,
  StationWithLatest,
  WarningLevels,
} from "../types/disaster";

export const RAINFALL_WINDOWS: { key: RainfallWindowKey; label: string; shortLabel: string }[] = [
  { key: "rain_10min", label: "10 分鐘雨量", shortLabel: "10分" },
  { key: "rain_1h", label: "1 小時累積", shortLabel: "1h" },
  { key: "rain_3h", label: "3 小時累積", shortLabel: "3h" },
  { key: "rain_6h", label: "6 小時累積", shortLabel: "6h" },
  { key: "rain_12h", label: "12 小時累積", shortLabel: "12h" },
  { key: "rain_24h", label: "24 小時累積", shortLabel: "24h" },
];

export function getRainfallByWindow(
  station: StationWithLatest,
  windowKey: RainfallWindowKey
): number | null {
  const obs = station.latest;
  if (!obs) return null;
  switch (windowKey) {
    case "rain_10min":
      return obs.rain10min;
    case "rain_1h":
      return obs.rain1h;
    case "rain_3h":
      return obs.rain3h;
    case "rain_6h":
      return obs.rain6h;
    case "rain_12h":
      return obs.rain12h;
    case "rain_24h":
      return obs.rain24h;
  }
}

const WRA_PUBLIC_WATERLEVEL_API =
  "https://opendata.wra.gov.tw/api/v2/73c4c3de-4045-4765-abeb-89f9f9cd5ff0?format=JSON";

/**
 * 官方正式測站清冊（與 supabase/migrations/20261216000000_disaster_module.sql 同步）
 * 當遠端 Supabase 尚未執行新 migration 時，作為安全靜態清冊退回機制（不含任何假造觀測值）
 */
export const OFFICIAL_STATIONS_CATALOG: MonitoringStation[] = [
  {
    id: "cwa:C1T950",
    stationCode: "C1T950",
    stationName: "太安",
    stationType: "rainfall",
    basin: "花蓮溪流域（馬太鞍溪上游）",
    township: "萬榮鄉",
    riverOrArea: "馬太鞍苗圃",
    source: "中央氣象署 (O-A0002-001)",
    latitude: 23.666719,
    longitude: 121.370128,
    altitudeMeters: 1050,
    warningLevels: {},
    expectedUpdateMinutes: 10,
    isActive: true,
  },
  {
    id: "cwa:C0TC20",
    stationCode: "C0TC20",
    stationName: "光復林道16K",
    stationType: "rainfall",
    basin: "花蓮溪流域（馬太鞍溪上游）",
    township: "萬榮鄉",
    riverOrArea: "光復林道",
    source: "中央氣象署 (O-A0002-001)",
    latitude: 23.66701,
    longitude: 121.36949,
    altitudeMeters: null,
    warningLevels: {},
    expectedUpdateMinutes: 10,
    isActive: true,
  },
  {
    id: "cwa:01T660",
    stationCode: "01T660",
    stationName: "馬太安",
    stationType: "rainfall",
    basin: "花蓮溪流域（馬太鞍溪中上游）",
    township: "萬榮鄉",
    riverOrArea: "馬太鞍溪",
    source: "中央氣象署／農村水保署合作站 (O-A0002-001)",
    latitude: 23.672706,
    longitude: 121.371893,
    altitudeMeters: null,
    warningLevels: {},
    expectedUpdateMinutes: 10,
    isActive: true,
  },
  {
    id: "cwa:01T9N0",
    stationCode: "01T9N0",
    stationName: "馬太安(6K)",
    stationType: "rainfall",
    basin: "花蓮溪流域（馬太鞍溪中游）",
    township: "萬榮鄉",
    riverOrArea: "馬太鞍溪 6K",
    source: "中央氣象署／合作站 (O-A0002-001)",
    latitude: 23.6708,
    longitude: 121.38905,
    altitudeMeters: null,
    warningLevels: {},
    expectedUpdateMinutes: 10,
    isActive: true,
  },
  {
    id: "cwa:C0TC60",
    stationCode: "C0TC60",
    stationName: "王武塔山",
    stationType: "rainfall",
    basin: "花蓮溪流域（萬里溪上游山區）",
    township: "萬榮鄉",
    riverOrArea: "王武塔山",
    source: "中央氣象署 (O-A0002-001)",
    latitude: 23.721627,
    longitude: 121.343577,
    altitudeMeters: null,
    warningLevels: {},
    expectedUpdateMinutes: 10,
    isActive: true,
  },
  {
    id: "cwa:81T1C0",
    stationCode: "81T1C0",
    stationName: "明利國小",
    stationType: "rainfall",
    basin: "花蓮溪流域（馬太鞍溪出谷北側）",
    township: "萬榮鄉",
    riverOrArea: "明利村",
    source: "中央氣象署／合作站 (O-A0002-001)",
    latitude: 23.706388,
    longitude: 121.4125,
    altitudeMeters: null,
    warningLevels: {},
    expectedUpdateMinutes: 10,
    isActive: true,
  },
  {
    id: "cwa:C0T960",
    stationCode: "C0T960",
    stationName: "光復",
    stationType: "rainfall",
    basin: "花蓮溪流域（馬太鞍溪下游平原）",
    township: "光復鄉",
    riverOrArea: "光復糖廠",
    source: "中央氣象署 (O-A0002-001)",
    latitude: 23.660694,
    longitude: 121.424964,
    altitudeMeters: 120,
    warningLevels: {},
    expectedUpdateMinutes: 10,
    isActive: true,
  },
  {
    id: "cwa:88T920",
    stationCode: "88T920",
    stationName: "大興",
    stationType: "rainfall",
    basin: "花蓮溪流域（光復溪支流）",
    township: "光復鄉",
    riverOrArea: "大興村",
    source: "中央氣象署／水利署合作站 (O-A0002-001)",
    latitude: 23.631944,
    longitude: 121.397778,
    altitudeMeters: null,
    warningLevels: {},
    expectedUpdateMinutes: 10,
    isActive: true,
  },
  {
    id: "cwa:01T9L0",
    stationCode: "01T9L0",
    stationName: "東富",
    stationType: "rainfall",
    basin: "花蓮溪流域（光復東側）",
    township: "光復鄉",
    riverOrArea: "東富村",
    source: "中央氣象署／合作站 (O-A0002-001)",
    latitude: 23.685099,
    longitude: 121.481693,
    altitudeMeters: null,
    warningLevels: {},
    expectedUpdateMinutes: 10,
    isActive: true,
  },
  {
    id: "cwa:C0Z080",
    stationCode: "C0Z080",
    stationName: "富源",
    stationType: "rainfall",
    basin: "花蓮溪流域（富源溪）",
    township: "光復鄉",
    riverOrArea: "大豐村",
    source: "中央氣象署 (O-A0002-001)",
    latitude: 23.587642,
    longitude: 121.378225,
    altitudeMeters: 298,
    warningLevels: {},
    expectedUpdateMinutes: 10,
    isActive: true,
  },
  {
    id: "cwa:C0Z200",
    stationCode: "C0Z200",
    stationName: "萬榮",
    stationType: "rainfall",
    basin: "花蓮溪流域（萬里溪下游）",
    township: "鳳林鎮",
    riverOrArea: "長橋里（長橋國小）",
    source: "中央氣象署 (O-A0002-001)",
    latitude: 23.709219,
    longitude: 121.420106,
    altitudeMeters: 153,
    warningLevels: {},
    expectedUpdateMinutes: 10,
    isActive: true,
  },
  {
    id: "cwa:C2TB90",
    stationCode: "C2TB90",
    stationName: "長橋",
    stationType: "rainfall",
    basin: "花蓮溪流域（萬里溪匯流段）",
    township: "鳳林鎮",
    riverOrArea: "長橋里",
    source: "中央氣象署 (O-A0002-001)",
    latitude: 23.6874,
    longitude: 121.46186,
    altitudeMeters: null,
    warningLevels: {},
    expectedUpdateMinutes: 10,
    isActive: true,
  },
  {
    id: "cwa:C0T9G0",
    stationCode: "C0T9G0",
    stationName: "鳳林山",
    stationType: "rainfall",
    basin: "花蓮溪流域（鳳林西側山區）",
    township: "鳳林鎮",
    riverOrArea: "鳳林山區",
    source: "中央氣象署 (O-A0002-001)",
    latitude: 23.735269,
    longitude: 121.420131,
    altitudeMeters: 605,
    warningLevels: {},
    expectedUpdateMinutes: 10,
    isActive: true,
  },
  {
    id: "cwa:C0Z160",
    stationCode: "C0Z160",
    stationName: "鳳林",
    stationType: "rainfall",
    basin: "花蓮溪流域（鳳林平原）",
    township: "鳳林鎮",
    riverOrArea: "鳳林市區",
    source: "中央氣象署 (O-A0002-001)",
    latitude: 23.746114,
    longitude: 121.453411,
    altitudeMeters: 124,
    warningLevels: {},
    expectedUpdateMinutes: 10,
    isActive: true,
  },
  {
    id: "cwa:01T560",
    stationCode: "01T560",
    stationName: "西林",
    stationType: "rainfall",
    basin: "花蓮溪流域（壽豐溪南側）",
    township: "萬榮鄉",
    riverOrArea: "西林村",
    source: "中央氣象署／合作站 (O-A0002-001)",
    latitude: 23.819211,
    longitude: 121.432111,
    altitudeMeters: null,
    warningLevels: {},
    expectedUpdateMinutes: 10,
    isActive: true,
  },
  {
    id: "wra:2420H036",
    stationCode: "2420H036",
    stationName: "馬鞍溪橋",
    stationType: "water_level",
    basin: "花蓮溪流域",
    township: "光復鄉",
    riverOrArea: "馬太鞍溪（大同村）",
    source: "經濟部水利署即時水位資料",
    latitude: 23.687139,
    longitude: 121.409043,
    altitudeMeters: null,
    warningLevels: {},
    expectedUpdateMinutes: 60,
    isActive: true,
  },
  {
    id: "wra:2420H037",
    stationCode: "2420H037",
    stationName: "萬里溪橋",
    stationType: "water_level",
    basin: "花蓮溪流域",
    township: "鳳林鎮",
    riverOrArea: "萬里溪（長橋里）",
    source: "經濟部水利署即時水位資料",
    latitude: 23.72012,
    longitude: 121.426885,
    altitudeMeters: null,
    warningLevels: { level1: 138.4, level2: 137.4 },
    expectedUpdateMinutes: 60,
    isActive: true,
  },
  {
    id: "wra:2420H043",
    stationCode: "2420H043",
    stationName: "箭瑛大橋",
    stationType: "water_level",
    basin: "花蓮溪流域",
    township: "鳳林鎮",
    riverOrArea: "花蓮溪主流",
    source: "經濟部水利署即時水位資料",
    latitude: 23.732113,
    longitude: 121.489283,
    altitudeMeters: null,
    warningLevels: { level1: 86.0, level2: 84.8 },
    expectedUpdateMinutes: 60,
    isActive: true,
  },
  {
    id: "wra:2420H018",
    stationCode: "2420H018",
    stationName: "平林",
    stationType: "water_level",
    basin: "花蓮溪流域",
    township: "壽豐鄉",
    riverOrArea: "壽豐溪（近萬榮西林）",
    source: "經濟部水利署即時水位資料",
    latitude: 23.811752,
    longitude: 121.451739,
    altitudeMeters: null,
    warningLevels: { level1: 161.4, level2: 160.6 },
    expectedUpdateMinutes: 60,
    isActive: true,
  },
  {
    id: "wra:2420H046",
    stationCode: "2420H046",
    stationName: "米棧大橋",
    stationType: "water_level",
    basin: "花蓮溪流域",
    township: "壽豐鄉",
    riverOrArea: "花蓮溪主流下游",
    source: "經濟部水利署即時水位資料",
    latitude: 23.840055,
    longitude: 121.527809,
    altitudeMeters: null,
    warningLevels: { level1: 44.3, level2: 42.7 },
    expectedUpdateMinutes: 60,
    isActive: true,
  },
];

interface DbStationRow {
  id: string;
  station_code: string;
  station_name: string;
  station_type: StationType;
  basin: string;
  township: string | null;
  river_or_area: string | null;
  source: string;
  latitude: number;
  longitude: number;
  altitude_meters: number | null;
  warning_levels: WarningLevels | null;
  expected_update_minutes: number | null;
  is_active: boolean;
}

interface DbObservationRow {
  id: number;
  station_id: string;
  observed_at: string;
  fetched_at: string;
  rain_10min: number | string | null;
  rain_1h: number | string | null;
  rain_3h: number | string | null;
  rain_6h: number | string | null;
  rain_12h: number | string | null;
  rain_24h: number | string | null;
  water_level: number | string | null;
  quality_status: "ok" | "suspect" | "missing" | "delayed";
}

interface WraPublicRow {
  stationid?: string;
  datetime?: string;
  waterlevel?: string | number | null;
  checkresult?: string | boolean | null;
}

function toNullableNumber(val: number | string | null | undefined): number | null {
  if (val === null || val === undefined || val === "") return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

export function formatTaiwanDateTime(iso?: string | null): string {
  if (!iso) return "無觀測時間";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("zh-TW", {
    timeZone: "Asia/Taipei",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function evaluateStationStatus(
  station: MonitoringStation,
  latest: MonitoringObservation | null,
  nowMs: number = Date.now()
): {
  status: ObservationFreshnessStatus;
  warningBadge: string | null;
  ageMinutes: number | null;
} {
  if (!latest || latest.qualityStatus === "missing") {
    return { status: "offline", warningBadge: null, ageMinutes: null };
  }

  const hasValidMetric =
    station.stationType === "water_level"
      ? latest.waterLevel !== null
      : latest.rain24h !== null || latest.rain1h !== null || latest.rain10min !== null;

  if (!hasValidMetric) {
    return { status: "offline", warningBadge: null, ageMinutes: null };
  }

  const obsMs = new Date(latest.observedAt).getTime();
  const ageMinutes = Number.isNaN(obsMs) ? null : Math.max(0, Math.round((nowMs - obsMs) / 60000));

  // 官方警戒水位檢查（僅使用水利署各站官方公告值，絕不自行套用統一水位門檻）
  let warningBadge: string | null = null;
  if (station.stationType === "water_level" && latest.waterLevel !== null) {
    const { level1, level2, level3 } = station.warningLevels;
    if (typeof level1 === "number" && latest.waterLevel >= level1) {
      warningBadge = `達一級警戒 (${level1} m)`;
    } else if (typeof level2 === "number" && latest.waterLevel >= level2) {
      warningBadge = `達二級警戒 (${level2} m)`;
    } else if (typeof level3 === "number" && latest.waterLevel >= level3) {
      warningBadge = `達三級警戒 (${level3} m)`;
    }
  }

  if (warningBadge) {
    return { status: "warning", warningBadge, ageMinutes };
  }

  // 預期更新容許範圍：10 分鐘雨量容許 30 分鐘；每小時公開水位容許 95 分鐘
  const threshold = station.stationType === "water_level" ? 95 : Math.max(30, station.expectedUpdateMinutes * 3);
  if (ageMinutes === null || ageMinutes > threshold || latest.qualityStatus === "delayed") {
    return { status: "delayed", warningBadge: null, ageMinutes };
  }

  return { status: "normal", warningBadge: null, ageMinutes };
}

async function fetchLiveWraPublicFallback(
  waterStations: MonitoringStation[]
): Promise<Map<string, MonitoringObservation>> {
  const result = new Map<string, MonitoringObservation>();
  if (waterStations.length === 0) return result;

  try {
    const resp = await fetch(WRA_PUBLIC_WATERLEVEL_API, { headers: { Accept: "application/json" } });
    if (!resp.ok) return result;
    const rows = (await resp.json()) as WraPublicRow[];
    if (!Array.isArray(rows)) return result;

    const codeMap = new Map(waterStations.map((s) => [s.stationCode.toUpperCase(), s.id]));
    const fetchedAt = new Date().toISOString();

    for (const row of rows) {
      const code = row.stationid?.trim().toUpperCase();
      if (!code || !codeMap.has(code) || !row.datetime) continue;
      const hasTz = /([+-]\d{2}:?\d{2}|Z)$/i.test(row.datetime);
      const iso = hasTz ? row.datetime : `${row.datetime.replace(" ", "T")}+08:00`;
      const parsedDate = new Date(iso);
      if (Number.isNaN(parsedDate.getTime())) continue;

      const wl = toNullableNumber(row.waterlevel);
      const checkFailed = String(row.checkresult ?? "true").toLowerCase() === "false";
      const stationId = codeMap.get(code)!;

      result.set(stationId, {
        stationId,
        observedAt: parsedDate.toISOString(),
        fetchedAt,
        rain10min: null,
        rain1h: null,
        rain3h: null,
        rain6h: null,
        rain12h: null,
        rain24h: null,
        waterLevel: wl,
        qualityStatus: wl === null ? "missing" : checkFailed ? "suspect" : "ok",
      });
    }
  } catch {
    // 若瀏覽器 CORS 或網路暫時無法直連水利署公開端點，靜默退回無觀測狀態
  }

  return result;
}

export interface MonitoringBundle {
  stations: StationWithLatest[];
  backendReady: boolean;
  wraDirectActive: boolean;
  notice: string | null;
}

export async function fetchMonitoringBundle(): Promise<MonitoringBundle> {
  let stations: MonitoringStation[] = OFFICIAL_STATIONS_CATALOG;
  let backendReady = false;
  let notice: string | null = null;
  const obsByStation = new Map<string, MonitoringObservation[]>();

  const { data: dbStations, error: stErr } = await supabase
    .from("monitoring_stations")
    .select("*")
    .eq("is_active", true);

  if (!stErr && dbStations && dbStations.length > 0) {
    backendReady = true;
    stations = (dbStations as DbStationRow[]).map((r) => ({
      id: r.id,
      stationCode: r.station_code,
      stationName: r.station_name,
      stationType: r.station_type,
      basin: r.basin,
      township: r.township ?? "",
      riverOrArea: r.river_or_area ?? "",
      source: r.source,
      latitude: r.latitude,
      longitude: r.longitude,
      altitudeMeters: r.altitude_meters,
      warningLevels: r.warning_levels ?? {},
      expectedUpdateMinutes: r.expected_update_minutes ?? (r.station_type === "water_level" ? 60 : 10),
      isActive: r.is_active,
    }));

    const sinceIso = new Date(Date.now() - 48 * 3600 * 1000).toISOString();
    const { data: dbObs, error: obsErr } = await supabase
      .from("monitoring_observations")
      .select("*")
      .gte("observed_at", sinceIso)
      .order("observed_at", { ascending: false })
      .limit(1200);

    if (!obsErr && dbObs) {
      for (const row of dbObs as DbObservationRow[]) {
        const mapped: MonitoringObservation = {
          id: row.id,
          stationId: row.station_id,
          observedAt: row.observed_at,
          fetchedAt: row.fetched_at,
          rain10min: toNullableNumber(row.rain_10min),
          rain1h: toNullableNumber(row.rain_1h),
          rain3h: toNullableNumber(row.rain_3h),
          rain6h: toNullableNumber(row.rain_6h),
          rain12h: toNullableNumber(row.rain_12h),
          rain24h: toNullableNumber(row.rain_24h),
          waterLevel: toNullableNumber(row.water_level),
          qualityStatus: row.quality_status,
        };
        const list = obsByStation.get(row.station_id) ?? [];
        list.push(mapped);
        obsByStation.set(row.station_id, list);
      }
    }
  } else {
    notice =
      "Supabase 尚未部署水情資料表或排程（fetch-rainfall / fetch-waterlevel）；目前載入官方正式測站清冊，並嘗試直連水利署免金鑰公開水位 API。";
  }

  // 若水位站於資料庫尚無最新觀測，嘗試以水利署公開免金鑰 API 補充即時水位（不含任何需要金鑰之氣象署請求）
  const waterStationsMissingObs = stations.filter(
    (s) => s.stationType === "water_level" && (obsByStation.get(s.id)?.length ?? 0) === 0
  );
  let wraDirectActive = false;
  if (waterStationsMissingObs.length > 0) {
    const liveWra = await fetchLiveWraPublicFallback(waterStationsMissingObs);
    if (liveWra.size > 0) {
      wraDirectActive = true;
      for (const [sid, obs] of liveWra.entries()) {
        obsByStation.set(sid, [obs]);
      }
    }
  }

  const nowMs = Date.now();
  const enriched: StationWithLatest[] = stations.map((st) => {
    const historyDesc = obsByStation.get(st.id) ?? [];
    const latest = historyDesc[0] ?? null;
    const historyAsc = [...historyDesc].reverse();
    const { status, warningBadge, ageMinutes } = evaluateStationStatus(st, latest, nowMs);
    return {
      ...st,
      latest,
      history: historyAsc,
      status,
      warningBadge,
      ageMinutes,
    };
  });

  return {
    stations: enriched,
    backendReady,
    wraDirectActive,
    notice,
  };
}
