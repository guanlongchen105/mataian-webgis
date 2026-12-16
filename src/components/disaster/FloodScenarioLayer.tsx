import { useEffect, useState } from "react";
import { GeoJSON, TileLayer } from "react-leaflet";
import type { Feature, FeatureCollection, Geometry } from "geojson";
import type { Layer, PathOptions } from "leaflet";
import { FLOOD_DEPTH_CLASSES, FLOOD_SCENARIO_CONFIGS } from "../../config/floodScenarios";
import type { FloodScenarioKey } from "../../types/disaster";

interface FloodFeatureProps {
  scenario_key?: string;
  duration_hours?: number;
  rainfall_mm?: number;
  grid_code?: number;
  depth_range?: string;
  source?: string;
}

interface FloodScenarioLayerProps {
  enabled: boolean;
  scenarioKey: FloodScenarioKey;
  transparency: number; // 0 ~ 100
  onLoadingChange?: (loading: boolean) => void;
  onErrorChange?: (error: string | null) => void;
}

export default function FloodScenarioLayer({
  enabled,
  scenarioKey,
  transparency,
  onLoadingChange,
  onErrorChange,
}: FloodScenarioLayerProps) {
  const scenario = FLOOD_SCENARIO_CONFIGS[scenarioKey];
  const [cache, setCache] = useState<Partial<Record<FloodScenarioKey, FeatureCollection>>>({});

  const cachedData = cache[scenarioKey] ?? null;

  useEffect(() => {
    if (!enabled || !scenario || scenario.sourceKind !== "geojson" || !scenario.geojsonPath) {
      onLoadingChange?.(false);
      onErrorChange?.(null);
      return;
    }

    if (cachedData) {
      onLoadingChange?.(false);
      onErrorChange?.(null);
      return;
    }

    const controller = new AbortController();
    onLoadingChange?.(true);
    onErrorChange?.(null);

    fetch(`${import.meta.env.BASE_URL}${scenario.geojsonPath}`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<FeatureCollection>;
      })
      .then((data) => {
        setCache((prev) => ({ ...prev, [scenarioKey]: data }));
        onLoadingChange?.(false);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        console.error("載入淹水潛勢圖資失敗:", err);
        onLoadingChange?.(false);
        onErrorChange?.("無法載入此情境淹水潛勢圖資，請確認靜態圖資檔案是否存在。");
      });

    return () => controller.abort();
  }, [enabled, scenario, scenarioKey, cachedData, onLoadingChange, onErrorChange]);

  if (!enabled || !scenario) return null;

  const opacityFactor = Math.max(0.05, 1 - transparency / 100);

  if ((scenario.sourceKind === "wmts" || scenario.sourceKind === "xyz") && scenario.tileUrl) {
    return (
      <TileLayer
        key={`flood-tile-${scenario.key}`}
        url={scenario.tileUrl}
        attribution={scenario.attribution}
        opacity={opacityFactor}
        maxZoom={20}
        zIndex={18}
      />
    );
  }

  if (scenario.sourceKind === "geojson" && cachedData) {
    const styleFeature = (feature?: Feature<Geometry, FloodFeatureProps>): PathOptions => {
      const code = Number(feature?.properties?.grid_code ?? 2);
      const cls = FLOOD_DEPTH_CLASSES[code] ?? FLOOD_DEPTH_CLASSES[2];
      return {
        color: cls.color,
        weight: 1,
        opacity: 0.85 * opacityFactor,
        fillColor: cls.color,
        fillOpacity: cls.fillOpacity * opacityFactor,
      };
    };

    const onEachFeature = (feature: Feature<Geometry, FloodFeatureProps>, layer: Layer) => {
      const code = Number(feature.properties?.grid_code ?? 2);
      const cls = FLOOD_DEPTH_CLASSES[code];
      const depthText = cls ? cls.label : `${feature.properties?.depth_range ?? ""} 公尺`;
      layer.bindPopup(
        `<div style="font-size:13px;min-width:210px;line-height:1.5;">
          <div style="font-weight:800;font-size:14px;color:#0f172a;margin-bottom:4px;">
            🌧️ 定量降雨淹水潛勢模擬
          </div>
          <p style="margin:0 0 3px;"><strong>模擬情境：</strong>${scenario.label}</p>
          <p style="margin:0 0 3px;"><strong>模擬水深：</strong><span style="font-weight:700;color:#b91c1c;">${depthText}</span></p>
          <p style="margin:0 0 3px;"><strong>圖資版本：</strong>${scenario.generation}（${scenario.updatedYear}）</p>
          <p style="margin:6px 0 0;padding-top:6px;border-top:1px solid #e2e8f0;font-size:12px;color:#475569;">
            ⚠️ 注意：此為設計降雨水理模擬，<strong>非堰塞湖潰決／溢流模擬</strong>，亦不代表即時實際淹水範圍。
          </p>
        </div>`
      );
    };

    return (
      <GeoJSON
        key={`flood-geojson-${scenario.key}-${transparency}`}
        data={cachedData}
        style={styleFeature}
        onEachFeature={onEachFeature}
      />
    );
  }

  return null;
}
