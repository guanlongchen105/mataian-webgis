import type { FeatureCollection, LineString, MultiPolygon, Point, Polygon } from "geojson";

// ==========================================
// 01. 淹水潛勢情境 (Flood Scenarios)
// ==========================================

export type FloodDurationHours = 6 | 12 | 24;
export type FloodRainfallMm = 150 | 200 | 250 | 300 | 350 | 400 | 500 | 650;
export type FloodScenarioKey = `${FloodDurationHours}h_${FloodRainfallMm}mm`;

export type FloodDepthClass = {
  id: string;
  label: string;
  minMeters: number;
  maxMeters: number | null;
  color: string;
  fillOpacity: number;
};

export type FloodSourceKind = "wmts" | "geojson" | "xyz" | "unavailable";

export interface FloodScenarioConfig {
  key: FloodScenarioKey;
  durationHours: FloodDurationHours;
  rainfallMm: FloodRainfallMm;
  label: string;
  sourceKind: FloodSourceKind;
  /** 若為公開或自有 WMTS / XYZ 圖磚服務則填寫樣板網址 */
  tileUrl?: string;
  /** 若為裁切後之本地 EPSG:4326 GeoJSON 圖資路徑（相對於 BASE_URL） */
  geojsonPath?: string;
  /** WMTS Layer Identifier（嚴禁猜測，僅填實際驗證過之官方代碼） */
  wmtsLayerId?: string;
  tileMatrixSet?: string;
  attribution: string;
  sourceName: string;
  generation: string;
  updatedYear: string;
  coverageNote: string;
  verified: boolean;
}

// ==========================================
// 02. 即時水情監測 (Hydro Monitoring)
// ==========================================

export type StationType = "rainfall" | "water_level";

/**
 * 觀測資料狀態（依實作計畫第 6 頁規範）：
 * - normal: 正常更新（觀測時間位於預期更新範圍，不表示安全）
 * - delayed: 資料延遲（超過來源預期更新時間，標示最後觀測時間）
 * - warning: 達官方警戒（僅依各站官方門檻判定，不統一設定水位值）
 * - offline: 資料中斷／缺失（保留最後有效值及時間，不得當成即時觀測）
 */
export type ObservationFreshnessStatus = "normal" | "delayed" | "warning" | "offline";

export type RainfallWindowKey =
  | "rain_10min"
  | "rain_1h"
  | "rain_3h"
  | "rain_6h"
  | "rain_12h"
  | "rain_24h";

export interface WarningLevels {
  /** 水利署官方一級警戒水位 (m) */
  level1?: number | null;
  /** 水利署官方二級警戒水位 (m) */
  level2?: number | null;
  /** 水利署官方三級警戒水位 (m) */
  level3?: number | null;
  /** 水利署或氣象署官方豪大雨參考提醒（非自行假設之安全門檻） */
  note?: string;
}

export interface MonitoringStation {
  id: string;
  stationCode: string;
  stationName: string;
  stationType: StationType;
  basin: string;
  township: string;
  riverOrArea: string;
  source: string;
  latitude: number;
  longitude: number;
  altitudeMeters?: number | null;
  warningLevels: WarningLevels;
  expectedUpdateMinutes: number;
  isActive: boolean;
}

export interface MonitoringObservation {
  id?: number;
  stationId: string;
  observedAt: string; // ISO timestamptz
  fetchedAt: string;
  rain10min: number | null;
  rain1h: number | null;
  rain3h: number | null;
  rain6h: number | null;
  rain12h: number | null;
  rain24h: number | null;
  waterLevel: number | null;
  qualityStatus: "ok" | "suspect" | "missing" | "delayed";
}

export interface StationWithLatest extends MonitoringStation {
  latest: MonitoringObservation | null;
  history: MonitoringObservation[];
  status: ObservationFreshnessStatus;
  warningBadge: string | null;
  ageMinutes: number | null;
}

// ==========================================
// 03. 防災避難與道路通阻 (Evacuation)
// ==========================================

/**
 * 收容開設狀態（依實作計畫第 8 頁規範）：
 * - open: 已開設（官方資料確認開設）
 * - full: 已滿（官方資料顯示額滿）
 * - unconfirmed: 未確認（未取得即時開設資訊，不代表關閉）
 * - closed: 已撤除（該次開設已結束）
 */
export type ShelterOpenStatus = "open" | "full" | "unconfirmed" | "closed";

export interface ShelterProperties {
  shelter_id: string;
  official_seq?: string;
  name: string;
  county_town: string;
  township: string;
  village: string;
  address: string;
  target_villages: string;
  capacity: number | null;
  disaster_types: string[];
  manager_name?: string;
  manager_phone?: string;
  indoor: boolean;
  outdoor: boolean;
  accessible_for_vulnerable: boolean;
  source: string;
  plan_version: string;
  verified_status: string;
}

export interface ShelterStatusRecord {
  shelterId: string;
  status: ShelterOpenStatus;
  currentOccupancy: number | null;
  capacity: number | null;
  sourceUpdatedAt: string | null;
  fetchedAt: string | null;
  note: string | null;
}

export interface AssemblyPointProperties {
  point_id: string;
  name: string;
  township: string;
  village: string;
  disaster_type: string;
  source: string;
  plan_version: string;
  verified_at: string | null;
  verification_note: string;
}

export interface EvacuationRouteProperties {
  route_id: string;
  township: string;
  village: string;
  route_name: string;
  route_type: "primary" | "alternative";
  destination_id: string;
  destination_name: string;
  disaster_type: string;
  source: string;
  plan_version: string;
  verified_at: string | null;
  status: "clear" | "caution" | "blocked" | "unverified";
  note?: string;
}

export interface WarningZoneProperties {
  zone_id: string;
  zone_name: string;
  zone_kind: "landslide_dam_alert" | "river_corridor" | "village_evacuation_ref";
  township: string;
  villages: string[];
  description: string;
  source: string;
  plan_version: string;
  verified_at: string | null;
  is_official_final: boolean;
}

export type ShelterCollection = FeatureCollection<Point, ShelterProperties>;
export type AssemblyPointCollection = FeatureCollection<Point, AssemblyPointProperties>;
export type EvacuationRouteCollection = FeatureCollection<LineString, EvacuationRouteProperties>;
export type WarningZoneCollection = FeatureCollection<Polygon | MultiPolygon, WarningZoneProperties>;

export interface RouteBlockageAlert {
  routeId: string;
  routeName: string;
  reason: string;
  reportDate: string;
  reportSummary: string;
  distanceMeters: number;
}

export interface DisasterMetadata {
  generatedAt: string;
  disclaimer: string;
  datasets: {
    floodPotential: {
      source: string;
      generation: string;
      year: string;
      wmtsTestedAt: string;
      wmtsPublicAvailable: boolean;
      notes: string;
    };
    shelters: {
      source: string;
      datasetUrl: string;
      count: number;
      townships: string[];
      notes: string;
    };
    evacuationPlan: {
      status: "awaiting_official_confirmation" | "verified";
      notes: string;
      officialLinks: { label: string; url: string }[];
    };
  };
}
