// 災害防救模組（淹水潛勢、即時水情、防災避難）共用的型別

export type DisasterTab = "flood" | "monitoring" | "evacuation";

/** 地圖上可各自開關的防災圖層，三類可同時套疊 */
export type DisasterLayerKey = "flood" | "stations" | "shelters" | "hazards";

export type FloodDuration = 6 | 12 | 24;

export type FloodScenario = {
  id: string;
  duration: FloodDuration;
  /** 累積降雨量（mm） */
  rainfall: number;
  /** 水利署 GIC_WMS 圖層名稱（GetCapabilities 的 Name） */
  layerName: string;
  /** 同一服務在 ArcGIS REST 的圖層編號，用來去掉標籤出圖與點選查詢 */
  restLayerId: number;
};

export type FloodDepthHit = {
  /** 淹水深度分級 1～5（官方圖例） */
  depthClass: number;
  /** 官方欄位 flood_dept，例如 "0.5-1.0" */
  depthText: string;
  town: string | null;
};

/** 一個地點在 10 種情境下的查詢結果；null 表示該情境此處不在淹水潛勢範圍 */
export type FloodPointResult = {
  lat: number;
  lng: number;
  status: "loading" | "done" | "error";
  results: Record<string, FloodDepthHit | null | "error">;
};

export type WaterStation = {
  id: string;
  /** 同一站其他傳輸設備的站號，取最新一筆 */
  aliases: string[];
  name: string;
  river: string;
  address: string;
  role: string;
  lat: number;
  lng: number;
  twd97: [number, number];
  /** 官方一級、二級、三級警戒水位（公尺，與觀測水位同基準）；未提供為 null */
  alert1: number | null;
  alert2: number | null;
  alert3: number | null;
  zeroElevation: number | null;
  status: string;
  fetchedAt: string;
};

/** 資料新鮮度：依觀測時間判斷，不依抓取時間 */
export type Freshness = "normal" | "delayed" | "stale" | "missing";

/** 與官方警戒水位比較的結果 */
export type AlertLevel = "alert1" | "alert2" | "below" | "noThreshold" | "unknown";

export type WaterLevelReading = {
  stationId: string;
  /** 實際回傳資料的設備站號（可能是別名） */
  sourceId: string;
  observedAt: Date;
  level: number | null;
  checkPassed: boolean;
};

export type RainPoint = {
  time: Date;
  /** 時雨量（mm）；缺值為 null，不當成 0 */
  value: number | null;
};

export type RainAccumulation = {
  hours: number;
  total: number | null;
  /** 統計時段內有缺值，總量可能偏低 */
  partial: boolean;
};

export type CatchmentRain = {
  series: RainPoint[];
  latestAt: Date | null;
  accumulations: RainAccumulation[];
  freshness: Freshness;
};

export type HistoryPoint = { time: Date; value: number | null };

export type StationSnapshot = {
  station: WaterStation;
  reading: WaterLevelReading | null;
  freshness: Freshness;
  alert: AlertLevel;
  rain: CatchmentRain | null;
};

export type Shelter = {
  id: string;
  name: string;
  town: string;
  village: string;
  address: string;
  lat: number;
  lng: number;
  capacity: number | null;
  served_villages: string[];
  hazards: string[];
  indoor: boolean;
  outdoor: boolean;
  vulnerable_friendly: boolean;
  source: string;
  source_url: string;
  fetched_at: string;
  verified_at: string | null;
  open_status: ShelterOpenStatus;
  /** 開設狀態的來源與更新時間（後端 shelter_status 有資料時才有） */
  status_source?: string | null;
  status_updated_at?: string | null;
};

/** 官方開設狀態；未介接即時資料時一律為「未確認」，不代表關閉 */
export type ShelterOpenStatus = "已開設" | "已滿" | "未確認" | "已撤除";

/** 既有「即時災情」回報（道路中斷、積水等），未經官方查核 */
export type HazardReport = {
  key: string;
  type: string;
  description: string;
  reportDate: string;
  lat: number;
  lng: number;
  polygon: [number, number][] | null;
};
