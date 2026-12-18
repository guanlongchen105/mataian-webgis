import { GeoJSON, Marker, Polygon, Popup } from "react-leaflet";
import L from "leaflet";
import { hasFeatures, type EvacuationLayers } from "../../services/shelterService";
import type { HazardReport } from "../../types/disaster";
import { escapeHtml, hazardIcon } from "./markerIcons";

const prop = (p: Record<string, unknown> | null, key: string) => (p && p[key] != null ? String(p[key]) : "");

/** 官方疏散路線的屬性：路線、村里、適用災害、計畫版本、查核日期與通阻狀態 */
function routePopup(p: Record<string, unknown> | null) {
  const verified = prop(p, "verified_at");
  return `<div class="dz-popup">
    <p class="dz-popup-kicker">官方疏散路線${prop(p, "route_type") ? `・${escapeHtml(prop(p, "route_type"))}` : ""}</p>
    <h4>${escapeHtml(prop(p, "route_name") || "未命名路線")}</h4>
    <p>適用村里：${escapeHtml(prop(p, "village") || "未提供")}</p>
    <p>適用災害：${escapeHtml(prop(p, "disaster_type") || "未提供")}</p>
    <p>通阻狀態：${escapeHtml(prop(p, "status") || "未確認")}</p>
    <p class="dz-popup-meta">來源：${escapeHtml(prop(p, "source") || "未提供")}／計畫版本：${escapeHtml(
      prop(p, "plan_version") || "未提供"
    )}／查核：${verified ? escapeHtml(verified) : "未查核"}</p>
    ${verified ? "" : '<p class="dz-popup-warn">此路線尚未查核，請向鄉鎮公所確認。</p>'}
  </div>`;
}

/**
 * 防災避難圖層：官方疏散路線、集合點、堰塞湖警戒範圍（檔案有資料才顯示），
 * 以及既有的「即時災情」民眾回報（未經官方查核）。
 */
export default function EvacuationRouteLayer({
  layers,
  hazards,
  showHazards,
}: {
  layers: EvacuationLayers;
  hazards: HazardReport[];
  showHazards: boolean;
}) {
  return (
    <>
      {hasFeatures(layers.warningZones) && (
        <GeoJSON
          key={`wz-${layers.warningZones.features.length}`}
          data={layers.warningZones}
          style={{ color: "#B10203", weight: 2, dashArray: "6 4", fillColor: "#FC0200", fillOpacity: 0.08 }}
          onEachFeature={(f, layer) =>
            layer.bindPopup(
              `<div class="dz-popup"><p class="dz-popup-kicker">堰塞湖警戒範圍</p><h4>${escapeHtml(
                prop(f.properties, "name") || "警戒範圍"
              )}</h4><p class="dz-popup-meta">來源：${escapeHtml(prop(f.properties, "source") || "未提供")}</p></div>`
            )
          }
        />
      )}
      {hasFeatures(layers.routes) && (
        <GeoJSON
          key={`rt-${layers.routes.features.length}`}
          data={layers.routes}
          style={(f) => {
            const p = (f?.properties ?? {}) as Record<string, unknown>;
            const verified = Boolean(p.verified_at);
            const alt = String(p.route_type ?? "").includes("替代");
            return { color: alt ? "#274733" : "#0B6E4F", weight: 5, opacity: 0.9, dashArray: verified ? undefined : "2 8" };
          }}
          onEachFeature={(f, layer) => layer.bindPopup(routePopup(f.properties as Record<string, unknown>))}
        />
      )}
      {hasFeatures(layers.assemblyPoints) && (
        <GeoJSON
          key={`ap-${layers.assemblyPoints.features.length}`}
          data={layers.assemblyPoints}
          pointToLayer={(_f, latlng) =>
            L.circleMarker(latlng, { radius: 7, color: "#000", weight: 2, fillColor: "#3AAA5C", fillOpacity: 1 })
          }
          onEachFeature={(f, layer) =>
            layer.bindPopup(
              `<div class="dz-popup"><p class="dz-popup-kicker">集合點</p><h4>${escapeHtml(
                prop(f.properties, "name") || "集合點"
              )}</h4><p>適用村里：${escapeHtml(prop(f.properties, "village") || "未提供")}</p><p class="dz-popup-meta">來源：${escapeHtml(
                prop(f.properties, "source") || "未提供"
              )}</p></div>`
            )
          }
        />
      )}

      {showHazards &&
        hazards.map((h) => (
          <HazardMarker key={h.key} hazard={h} />
        ))}
    </>
  );
}

function HazardMarker({ hazard }: { hazard: HazardReport }) {
  const body = (
    <Popup>
      <div className="dz-popup">
        <p className="dz-popup-kicker">民眾即時回報・未經官方查核</p>
        <h4>{hazard.type}</h4>
        {hazard.description && <p>{hazard.description}</p>}
        <p className="dz-popup-meta">回報日期：{hazard.reportDate || "未填"}</p>
        <p className="dz-popup-warn">道路與現場狀況可能已改變，出發前請向官方確認。</p>
      </div>
    </Popup>
  );
  if (hazard.polygon && hazard.polygon.length >= 3) {
    return (
      <Polygon
        positions={hazard.polygon}
        pathOptions={{ color: "#C2410C", weight: 2.5, dashArray: "5 5", fillColor: "#F97316", fillOpacity: 0.22 }}
      >
        {body}
      </Polygon>
    );
  }
  return (
    <Marker position={[hazard.lat, hazard.lng]} icon={hazardIcon} zIndexOffset={1300}>
      {body}
    </Marker>
  );
}
