import type {
  FloodDepthClass,
  FloodDurationHours,
  FloodRainfallMm,
  FloodScenarioConfig,
  FloodScenarioKey,
} from "../types/disaster";

export const FLOOD_SCENARIOS = {
  6: [150, 250, 350],
  12: [200, 300, 400],
  24: [200, 350, 500, 650],
} as const;

export const FLOOD_DURATIONS: FloodDurationHours[] = [6, 12, 24];

/**
 * 經濟部水利署第三代淹水潛勢圖（花蓮縣 105 年 12 月版）官方五級淹水深度色階
 * 註：原始 SHP 中 GRIDCODE=1 (0~0.3m) 於官方正式圖例中不予著色標示，僅展示 >=0.3m 之五級潛勢區
 */
export const FLOOD_DEPTH_CLASSES: Record<number, FloodDepthClass> = {
  2: {
    id: "0.3-0.5",
    label: "0.3 – 0.5 公尺",
    minMeters: 0.3,
    maxMeters: 0.5,
    color: "#FACC15",
    fillOpacity: 0.62,
  },
  3: {
    id: "0.5-1",
    label: "0.5 – 1.0 公尺",
    minMeters: 0.5,
    maxMeters: 1.0,
    color: "#F59E0B",
    fillOpacity: 0.68,
  },
  4: {
    id: "1-2",
    label: "1.0 – 2.0 公尺",
    minMeters: 1.0,
    maxMeters: 2.0,
    color: "#EA580C",
    fillOpacity: 0.74,
  },
  5: {
    id: "2-3",
    label: "2.0 – 3.0 公尺",
    minMeters: 2.0,
    maxMeters: 3.0,
    color: "#DC2626",
    fillOpacity: 0.8,
  },
  6: {
    id: ">3",
    label: "> 3.0 公尺",
    minMeters: 3.0,
    maxMeters: null,
    color: "#7F1D1D",
    fillOpacity: 0.86,
  },
};

export const FLOOD_DEPTH_LIST: FloodDepthClass[] = [
  FLOOD_DEPTH_CLASSES[2],
  FLOOD_DEPTH_CLASSES[3],
  FLOOD_DEPTH_CLASSES[4],
  FLOOD_DEPTH_CLASSES[5],
  FLOOD_DEPTH_CLASSES[6],
];

export function makeScenarioKey(
  durationHours: FloodDurationHours,
  rainfallMm: FloodRainfallMm
): FloodScenarioKey {
  return `${durationHours}h_${rainfallMm}mm`;
}

function buildScenarioConfigs(): Record<FloodScenarioKey, FloodScenarioConfig> {
  const entries: [FloodScenarioKey, FloodScenarioConfig][] = [];

  for (const duration of FLOOD_DURATIONS) {
    const rainList = FLOOD_SCENARIOS[duration];
    for (const mm of rainList) {
      const key = makeScenarioKey(duration, mm);
      entries.push([
        key,
        {
          key,
          durationHours: duration,
          rainfallMm: mm,
          label: `延時 ${duration} 小時／累積 ${mm} mm`,
          sourceKind: "geojson",
          geojsonPath: `disaster/flood/${key}.geojson`,
          attribution: "&copy; 經濟部水利署（第三代淹水潛勢圖，105年12月）",
          sourceName: "經濟部水利署（政府資料開放平臺 dataset/25766 花蓮縣原始圖資裁切）",
          generation: "第三代淹水潛勢圖（SOBEK 水理模式）",
          updatedYear: "2016 年 12 月（民國 105 年 12 月）",
          coverageNote:
            "涵蓋光復鄉、鳳林鎮及萬榮鄉山麓平原交界區；水工構造物採民國 105 年 6 月以前完工資料，尚未納入 2025/09/23 馬太鞍溪堰塞湖溢流後之地貌與清淤堤防變動。",
          verified: true,
        },
      ]);
    }
  }

  return Object.fromEntries(entries) as Record<FloodScenarioKey, FloodScenarioConfig>;
}

export const FLOOD_SCENARIO_CONFIGS = buildScenarioConfigs();

export const DEFAULT_FLOOD_DURATION: FloodDurationHours = 24;
export const DEFAULT_FLOOD_RAINFALL: FloodRainfallMm = 350;
