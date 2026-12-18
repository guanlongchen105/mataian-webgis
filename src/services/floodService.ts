import { FLOOD_SCENARIO_LIST, FLOOD_SERVICE } from "../config/floodScenarios";
import type { FloodDepthHit, FloodScenario } from "../types/disaster";

type QueryResponse = {
  features?: { attributes: { flood_dept?: string; Class?: number; TownName?: string } }[];
  error?: { message?: string };
};

/** 查詢一個地點在某情境下的淹水潛勢深度；不在潛勢範圍內回傳 null */
export async function queryFloodDepth(
  scenario: FloodScenario,
  lat: number,
  lng: number,
  signal?: AbortSignal
): Promise<FloodDepthHit | null> {
  const params = new URLSearchParams({
    geometry: `${lng},${lat}`,
    geometryType: "esriGeometryPoint",
    inSR: "4326",
    spatialRel: "esriSpatialRelIntersects",
    outFields: "flood_dept,Class,TownName",
    returnGeometry: "false",
    f: "json",
  });
  const res = await fetch(`${FLOOD_SERVICE.rest}/${scenario.restLayerId}/query?${params}`, { signal });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as QueryResponse;
  if (data.error) throw new Error(data.error.message ?? "查詢失敗");
  const hits = (data.features ?? []).map((f) => f.attributes).filter((a) => typeof a.Class === "number");
  if (!hits.length) return null;
  // 同一點有多個面時取最深的分級
  const top = hits.reduce((a, b) => ((b.Class ?? 0) > (a.Class ?? 0) ? b : a));
  return { depthClass: top.Class!, depthText: top.flood_dept ?? "", town: top.TownName ?? null };
}

/** 同時查詢 10 種情境，逐一回報結果 */
export function queryAllScenarios(
  lat: number,
  lng: number,
  onResult: (scenarioId: string, hit: FloodDepthHit | null | "error") => void,
  signal?: AbortSignal
): Promise<void> {
  return Promise.all(
    FLOOD_SCENARIO_LIST.map((s) =>
      queryFloodDepth(s, lat, lng, signal)
        .then((hit) => onResult(s.id, hit))
        .catch((err) => {
          if ((err as Error).name !== "AbortError") onResult(s.id, "error");
        })
    )
  ).then(() => undefined);
}

/** ArcGIS export 出圖網址（去掉官方圖層上密集的深度文字標籤） */
export function floodExportUrl(scenario: FloodScenario, bbox3857: string, sizePx: number, dpi: number) {
  const dynamicLayers = JSON.stringify([
    {
      id: scenario.restLayerId,
      source: { type: "mapLayer", mapLayerId: scenario.restLayerId },
      drawingInfo: { showLabels: false },
    },
  ]);
  const params = new URLSearchParams({
    bbox: bbox3857,
    bboxSR: "3857",
    imageSR: "3857",
    size: `${sizePx},${sizePx}`,
    dpi: String(dpi),
    format: "png32",
    transparent: "true",
    f: "image",
    dynamicLayers,
  });
  return `${FLOOD_SERVICE.rest}/export?${params}`;
}
