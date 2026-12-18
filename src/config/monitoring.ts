import type { WaterStation } from "../types/disaster";
import stations from "./waterStations.json";

/**
 * 即時水情的資料來源與更新頻率。
 *
 * 水利署開放資料不需金鑰且允許跨網域讀取，前端直接呼叫：
 * - 即時水位資料：每 10 分鐘觀測一筆，公開服務的實際更新頻率以觀測時間判斷
 * - 水位站上游集水區即時降雨量：過去約 24 小時的逐時面積雨量
 * 氣象署雨量站（O-A0002-001）需要 API 金鑰，金鑰不可放進前端，改由 Supabase Edge Function 介接
 * （見 supabase/functions/fetch-rainfall），資料表有資料時才會在前端顯示。
 */
export const WRA_API_BASE = "https://opendata.wra.gov.tw/api/v2";

export const MONITORING_SOURCES = {
  waterLevel: {
    id: "73c4c3de-4045-4765-abeb-89f9f9cd5ff0",
    name: "經濟部水利署 即時水位資料",
    page: "https://data.gov.tw/dataset/25768",
  },
  upstreamRain: {
    id: "01a17b56-ba21-72cd-ae77-3d058fe5680f",
    name: "經濟部水利署 水位站上游集水區即時降雨量",
    page: "https://opendata.wra.gov.tw/",
  },
  stationInfo: {
    id: "c4acc691-7416-40ca-9464-292c0c00da92",
    name: "經濟部水利署 河川水位測站站況（含警戒水位）",
    page: "https://data.gov.tw/dataset/22227",
  },
  cwaRain: {
    name: "交通部中央氣象署 雨量觀測站－雨量資料（O-A0002-001）",
    page: "https://opendata.cwa.gov.tw/dataset/observation/O-A0002-001",
  },
  officialLinks: [
    { label: "水利署 防災資訊服務網", url: "https://fhy.wra.gov.tw/" },
    { label: "水資源物聯網平台", url: "https://iot.wra.gov.tw/" },
    { label: "中央氣象署 雨量觀測", url: "https://www.cwa.gov.tw/V8/C/P/Rainfall/Rainfall_10Min_County.html" },
  ],
};

/** 研究區水位站（由 scripts/process_disaster_data.mjs 自水利署站況資料產生） */
export const WATER_STATIONS = stations as WaterStation[];

/** 前端讀取頻率：水位每 5 分鐘；集水區雨量為逐時資料，每 15 分鐘 */
export const WATER_LEVEL_REFRESH_MS = 5 * 60 * 1000;
export const RAIN_REFRESH_MS = 15 * 60 * 1000;

/** 新鮮度門檻（以觀測時間計）：超過「正常」視為延遲，超過「延遲」視為中斷 */
export const FRESHNESS_RULES = {
  waterLevel: { normalMin: 60, delayedMin: 6 * 60 },
  rain: { normalMin: 2 * 60, delayedMin: 6 * 60 },
};

/** 累積雨量統計時段（小時） */
export const RAIN_WINDOWS = [1, 3, 6, 12, 24];
