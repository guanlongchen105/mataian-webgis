import type { FloodDuration, FloodScenario } from "../types/disaster";

/**
 * 降雨情境淹水潛勢圖：10 種情境（降雨延時 × 累積降雨量）。
 *
 * 圖層來源：經濟部水利署「水利空間資訊服務平台」GIC_WMS 服務。
 * 圖層名稱取自 WMS GetCapabilities，REST 圖層編號取自 MapServer?f=json，皆於 2026-12-16 實際查詢確認，
 * 並以光復鄉座標試查回傳資料。服務若改版，請重新查詢後更新本檔，不可自行猜測圖層代碼。
 */
export const FLOOD_SCENARIOS = {
  6: [150, 250, 350],
  12: [200, 300, 400],
  24: [200, 350, 500, 650],
} as const satisfies Record<FloodDuration, readonly number[]>;

export const FLOOD_DURATIONS: FloodDuration[] = [6, 12, 24];

export const FLOOD_SERVICE = {
  name: "經濟部水利署 水利空間資訊服務平台（GIC_WMS）",
  wms: "https://maps.wra.gov.tw/arcgis/services/WMS/GIC_WMS/MapServer/WMSServer",
  rest: "https://maps.wra.gov.tw/arcgis/rest/services/WMS/GIC_WMS/MapServer",
  infoUrl: "https://gic.wra.gov.tw/Gis/",
  verifiedAt: "2026-12-16",
};

// REST 圖層編號（MapServer?f=json，2026-12-16）
const REST_LAYER_IDS: Record<string, number> = {
  flood_150mm_6hr: 107,
  flood_250mm_6hr: 108,
  flood_350mm_6hr: 109,
  flood_200mm_12hr: 110,
  flood_300mm_12hr: 111,
  flood_400mm_12hr: 112,
  flood_200mm_24hr: 113,
  flood_350mm_24hr: 114,
  flood_500mm_24hr: 115,
  flood_650mm_24hr: 116,
};

export const FLOOD_SCENARIO_LIST: FloodScenario[] = FLOOD_DURATIONS.flatMap((duration) =>
  FLOOD_SCENARIOS[duration].map((rainfall) => {
    const layerName = `flood_${rainfall}mm_${duration}hr`;
    return { id: layerName, duration, rainfall, layerName, restLayerId: REST_LAYER_IDS[layerName] };
  })
);

export const findScenario = (duration: FloodDuration, rainfall: number) =>
  FLOOD_SCENARIO_LIST.find((s) => s.duration === duration && s.rainfall === rainfall) ?? null;

/** 預設情境：24 小時 350 mm（計畫書的操作範例） */
export const DEFAULT_FLOOD_SCENARIO_ID = "flood_350mm_24hr";

/** 官方圖例（取自服務的 classBreaks 渲染設定，欄位 Class 1～5） */
export const FLOOD_DEPTH_CLASSES = [
  { depthClass: 1, label: "0.3–0.5 公尺", short: "0.3–0.5", color: "#FEF604" },
  { depthClass: 2, label: "0.5–1.0 公尺", short: "0.5–1", color: "#FEBF08" },
  { depthClass: 3, label: "1.0–2.0 公尺", short: "1–2", color: "#FB7800" },
  { depthClass: 4, label: "2.0–3.0 公尺", short: "2–3", color: "#FC0200" },
  { depthClass: 5, label: "3.0 公尺以上", short: "> 3", color: "#B10203" },
] as const;

export const depthClassInfo = (depthClass: number) =>
  FLOOD_DEPTH_CLASSES.find((c) => c.depthClass === depthClass) ?? null;
