import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";
import { FLOOD_SERVICE } from "../../config/floodScenarios";
import { floodExportUrl } from "../../services/floodService";
import type { FloodScenario } from "../../types/disaster";

/**
 * 以 ArcGIS REST export 逐塊出圖的圖磚圖層（EPSG:3857）。
 * 官方 WMS 會把深度文字標籤畫在圖上，改用 export 並關閉標籤，畫面較乾淨；分級與配色仍是官方設定。
 */
class ArcGisExportTileLayer extends L.TileLayer {
  scenario: FloodScenario;

  constructor(scenario: FloodScenario, options: L.TileLayerOptions) {
    super("", options);
    this.scenario = scenario;
  }

  getTileUrl(coords: L.Coords): string {
    const size = this.getTileSize();
    const nw = L.point(coords.x * size.x, coords.y * size.y);
    const se = nw.add(size);
    const crs = L.CRS.EPSG3857;
    const a = crs.project(crs.pointToLatLng(nw, coords.z));
    const b = crs.project(crs.pointToLatLng(se, coords.z));
    const bbox = [a.x, b.y, b.x, a.y].map((v) => v.toFixed(2)).join(",");
    // 高解析度螢幕要求較大的影像，線條較清楚
    const ratio = Math.min(2, Math.max(1, Math.round(window.devicePixelRatio || 1)));
    return floodExportUrl(this.scenario, bbox, size.x * ratio, 96 * ratio);
  }
}

export default function FloodScenarioLayer({ scenario, opacity }: { scenario: FloodScenario; opacity: number }) {
  const map = useMap();
  const layerRef = useRef<ArcGisExportTileLayer | null>(null);

  // 換情境時移除舊圖層再加入新圖層，避免殘留
  useEffect(() => {
    const layer = new ArcGisExportTileLayer(scenario, {
      opacity,
      zIndex: 10,
      maxZoom: 22,
      maxNativeZoom: 19,
      minZoom: 7,
      attribution: `淹水潛勢圖 &copy; ${FLOOD_SERVICE.name}`,
      className: "flood-scenario-tiles",
    });
    layer.addTo(map);
    layerRef.current = layer;
    return () => {
      layer.remove();
      layerRef.current = null;
    };
    // 透明度另外處理，不重建圖層
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, scenario]);

  useEffect(() => {
    layerRef.current?.setOpacity(opacity);
  }, [opacity]);

  return null;
}
