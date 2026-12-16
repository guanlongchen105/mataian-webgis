import { Circle, GeoJSON, Polyline, Popup } from "react-leaflet";
import type { HazardReportItem } from "../../services/shelterService";
import type {
  EvacuationRouteCollection,
  RouteBlockageAlert,
  WarningZoneCollection,
} from "../../types/disaster";

interface EvacuationRouteLayerProps {
  showRoutes: boolean;
  routes: EvacuationRouteCollection;
  routeLengthsKm: Map<string, number>;
  alertsByRoute: Map<string, RouteBlockageAlert[]>;
  showWarningZones: boolean;
  warningZones: WarningZoneCollection;
  showHazardBuffers: boolean;
  hazards: HazardReportItem[];
}

export default function EvacuationRouteLayer({
  showRoutes,
  routes,
  routeLengthsKm,
  alertsByRoute,
  showWarningZones,
  warningZones,
  showHazardBuffers,
  hazards,
}: EvacuationRouteLayerProps) {
  return (
    <>
      {showWarningZones && warningZones.features.length > 0 && (
        <GeoJSON
          key={`warn-zones-${warningZones.features.length}`}
          data={warningZones}
          style={{
            color: "#b91c1c",
            weight: 2.5,
            dashArray: "8 4",
            fillColor: "#ef4444",
            fillOpacity: 0.18,
          }}
          onEachFeature={(feature, layer) => {
            const p = feature.properties;
            layer.bindPopup(
              `<div style="font-size:13px;min-width:210px;line-height:1.5;">
                <div style="font-weight:800;font-size:14px;color:#991b1b;margin-bottom:4px;">
                  ⚠️ ${p.zone_name || "警戒範圍"}
                </div>
                <p style="margin:0 0 3px;"><strong>鄉鎮／村里：</strong>${p.township || ""} ${(p.villages || []).join("、")}</p>
                <p style="margin:0 0 3px;"><strong>說明：</strong>${p.description || ""}</p>
                <p style="margin:0 0 3px;"><strong>查核狀態：</strong>${p.is_official_final ? "官方正式發布" : "待官方最新版計畫確認"}</p>
                <p style="margin:0;font-size:11px;color:#64748b;">來源：${p.source || "未標示"}（${p.plan_version || ""}）</p>
              </div>`
            );
          }}
        />
      )}

      {showRoutes &&
        routes.features.map((feat) => {
          const p = feat.properties;
          const positions: [number, number][] = feat.geometry.coordinates.map(([lng, lat]) => [
            lat,
            lng,
          ]);
          const blockageHits = alertsByRoute.get(p.route_id) ?? [];
          const isImpacted = blockageHits.length > 0 || p.status === "blocked";
          const isUnverified = !p.verified_at || p.status === "unverified";
          const lenKm = routeLengthsKm.get(p.route_id);

          const color = isImpacted
            ? "#dc2626"
            : p.route_type === "primary"
            ? "#15803d"
            : "#0369a1";

          return (
            <Polyline
              key={p.route_id}
              positions={positions}
              pathOptions={{
                color,
                weight: p.route_type === "primary" ? 5 : 4,
                dashArray: p.route_type === "alternative" || isUnverified ? "10 6" : undefined,
                opacity: 0.92,
              }}
            >
              <Popup>
                <div style={{ fontSize: "13px", minWidth: "225px", lineHeight: 1.5 }}>
                  <div style={{ fontWeight: 800, fontSize: "14px", color, marginBottom: "4px" }}>
                    🛣️ {p.route_name}（{p.route_type === "primary" ? "主要路線" : "替代路線"}）
                  </div>
                  <p style={{ margin: "0 0 3px" }}>
                    <strong>適用村里：</strong>
                    {p.township} {p.village}
                  </p>
                  <p style={{ margin: "0 0 3px" }}>
                    <strong>路線長度：</strong>
                    {lenKm !== undefined ? `${lenKm.toFixed(2)} 公里` : "未計算"}
                  </p>
                  <p style={{ margin: "0 0 3px" }}>
                    <strong>查核狀態：</strong>
                    {p.verified_at ? `已查核 (${p.verified_at})` : "未經最新現地查核"}
                  </p>
                  {blockageHits.length > 0 && (
                    <div
                      style={{
                        margin: "6px 0",
                        padding: "6px 8px",
                        backgroundColor: "#fef2f2",
                        borderLeft: "3px solid #dc2626",
                        fontSize: "12px",
                        color: "#991b1b",
                      }}
                    >
                      <strong>⚠️ 鄰近道路通阻／積水回報（{blockageHits.length} 筆）：</strong>
                      <div style={{ marginTop: "2px" }}>
                        {blockageHits[0].reportDate}：{blockageHits[0].reportSummary}
                      </div>
                    </div>
                  )}
                  <p style={{ margin: "6px 0 0", fontSize: "11px", color: "#475569" }}>
                    ⚠️ 路線未經查核或可能受阻時請向官方確認，不自動保證通行安全；實際災害發生時以官方撤離指示為準。
                  </p>
                </div>
              </Popup>
            </Polyline>
          );
        })}

      {showHazardBuffers &&
        hazards.map((h, idx) => (
          <Circle
            key={`hazard-buf-${idx}`}
            center={[h.lat, h.lng]}
            radius={65}
            pathOptions={{
              color: "#dc2626",
              weight: 1.5,
              dashArray: "4 4",
              fillColor: "#ef4444",
              fillOpacity: 0.22,
            }}
          >
            <Popup>
              <div style={{ fontSize: "13px", minWidth: "200px", lineHeight: 1.45 }}>
                <strong style={{ color: "#991b1b" }}>🚧 災情回報通阻檢查範圍 (65m)</strong>
                <p style={{ margin: "4px 0 2px" }}>
                  <strong>回報日期：</strong>
                  {h.reportDate}
                </p>
                <p style={{ margin: 0 }}>
                  <strong>內容摘要：</strong>
                  {h.summary}
                </p>
              </div>
            </Popup>
          </Circle>
        ))}
    </>
  );
}
