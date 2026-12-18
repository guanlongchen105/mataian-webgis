import type { AlertLevel, Freshness, WaterLevelReading } from "../../types/disaster";

export const ALERT_TEXT: Record<AlertLevel, string> = {
  alert1: "達一級警戒",
  alert2: "達二級警戒",
  below: "未達警戒水位",
  noThreshold: "無官方警戒值",
  unknown: "無有效水位",
};

export const FRESHNESS_TEXT: Record<Freshness, string> = {
  normal: "正常更新",
  delayed: "資料延遲",
  stale: "資料中斷",
  missing: "無資料",
};

export const FRESHNESS_HINT: Record<Freshness, string> = {
  normal: "觀測時間在預期更新範圍內（不代表安全）",
  delayed: "超過預期更新時間，顯示的是最後一筆觀測",
  stale: "長時間未更新，以下為最後有效值，不是即時觀測",
  missing: "目前沒有取得這個測站的資料",
};

export const formatLevel = (reading: WaterLevelReading | null) =>
  reading?.level !== null && reading?.level !== undefined ? `${reading.level.toFixed(2)} m` : "—";
