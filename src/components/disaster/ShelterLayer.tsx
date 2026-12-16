import L from "leaflet";
import { Marker, Popup, TileLayer } from "react-leaflet";
import { SHELTER_STATUS_META } from "../../services/shelterService";
import type {
  AssemblyPointCollection,
  ShelterCollection,
  ShelterOpenStatus,
  ShelterStatusRecord,
} from "../../types/disaster";

interface ShelterLayerProps {
  enabled: boolean;
  shelters: ShelterCollection;
  assemblyPoints: AssemblyPointCollection;
  showAssemblyPoints: boolean;
  showNlscVerifyLayer: boolean;
  statusMap: Map<string, ShelterStatusRecord>;
  townshipFilter: string;
  vulnerableOnly: boolean;
  keywordFilter: string;
}

export default function ShelterLayer({
  enabled,
  shelters,
  assemblyPoints,
  showAssemblyPoints,
  showNlscVerifyLayer,
  statusMap,
  townshipFilter,
  vulnerableOnly,
  keywordFilter,
}: ShelterLayerProps) {
  const kw = keywordFilter.trim().toLowerCase();

  const visibleShelters = enabled
    ? shelters.features.filter((f) => {
        const p = f.properties;
        if (townshipFilter !== "all" && p.township !== townshipFilter) return false;
        if (vulnerableOnly && !p.accessible_for_vulnerable) return false;
        if (kw) {
          const hay = `${p.name} ${p.village} ${p.target_villages} ${p.address}`.toLowerCase();
          if (!hay.includes(kw)) return false;
        }
        return true;
      })
    : [];

  return (
    <>
      {showNlscVerifyLayer && (
        <TileLayer
          url="https://wmts.nlsc.gov.tw/wmts/SHELTERS/default/GoogleMapsCompatible/{z}/{y}/{x}"
          attribution="&copy; 內政部國土測繪中心（避難收容所對照圖層）"
          maxZoom={20}
          opacity={0.85}
          zIndex={17}
        />
      )}

      {visibleShelters.map((feat) => {
        const p = feat.properties;
        const [lng, lat] = feat.geometry.coordinates;
        const dyn = statusMap.get(p.shelter_id);
        const st: ShelterOpenStatus = dyn?.status ?? "unconfirmed";
        const meta = SHELTER_STATUS_META[st];

        const icon = L.divIcon({
          className: "shelter-marker-wrapper",
          html: `<div class="shelter-pin" style="--shelter-color:${meta.color}" title="${p.name}">
            <span>避</span>
          </div>`,
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });

        return (
          <Marker key={p.shelter_id} position={[lat, lng]} icon={icon} zIndexOffset={650}>
            <Popup>
              <div style={{ fontSize: "13px", minWidth: "235px", maxWidth: "280px", lineHeight: 1.5 }}>
                <div
                  style={{
                    fontWeight: 800,
                    fontSize: "15px",
                    color: "#0f172a",
                    marginBottom: "6px",
                    borderBottom: `2px solid ${meta.color}`,
                    paddingBottom: "4px",
                  }}
                >
                  🏠 {p.name}
                </div>
                <p style={{ margin: "0 0 4px" }}>
                  <strong>開設狀態：</strong>
                  <span
                    style={{
                      display: "inline-block",
                      padding: "1px 7px",
                      backgroundColor: meta.color,
                      color: "#fff",
                      fontWeight: 700,
                      fontSize: "12px",
                    }}
                  >
                    {meta.label}
                  </span>
                  <span style={{ display: "block", fontSize: "11px", color: "#475569", marginTop: "2px" }}>
                    {meta.desc}
                  </span>
                </p>
                <p style={{ margin: "0 0 3px" }}>
                  <strong>行政區／村里：</strong>
                  {p.county_town} {p.village}
                </p>
                <p style={{ margin: "0 0 3px" }}>
                  <strong>地址：</strong>
                  {p.address || "未提供"}
                </p>
                <p style={{ margin: "0 0 3px" }}>
                  <strong>預計收容村里：</strong>
                  {p.target_villages || "依地方公所調度"}
                </p>
                <p style={{ margin: "0 0 3px" }}>
                  <strong>預計收容人數：</strong>
                  {p.capacity !== null ? `${p.capacity.toLocaleString()} 人` : "未提供"}
                  {dyn?.currentOccupancy !== null && dyn?.currentOccupancy !== undefined
                    ? `（目前收容 ${dyn.currentOccupancy} 人）`
                    : ""}
                </p>
                <p style={{ margin: "0 0 3px" }}>
                  <strong>適用災害：</strong>
                  {p.disaster_types.length > 0 ? p.disaster_types.join("、") : "依公所公告"}
                </p>
                <p style={{ margin: "0 0 3px" }}>
                  <strong>空間性質：</strong>
                  {[
                    p.indoor ? "室內" : null,
                    p.outdoor ? "室外" : null,
                    p.accessible_for_vulnerable ? "適合避難弱者安置" : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "一般處所"}
                </p>
                {p.manager_phone && (
                  <p style={{ margin: "0 0 3px" }}>
                    <strong>聯絡電話：</strong>
                    {p.manager_phone}
                  </p>
                )}
                <p
                  style={{
                    margin: "6px 0 0",
                    paddingTop: "6px",
                    borderTop: "1px solid #e2e8f0",
                    fontSize: "11px",
                    color: "#64748b",
                  }}
                >
                  來源：{p.source}
                  <br />
                  版本：{p.plan_version}
                </p>
              </div>
            </Popup>
          </Marker>
        );
      })}

      {showAssemblyPoints &&
        assemblyPoints.features.map((feat) => {
          const p = feat.properties;
          const [lng, lat] = feat.geometry.coordinates;
          const icon = L.divIcon({
            className: "shelter-marker-wrapper",
            html: `<div class="shelter-pin assembly" title="${p.name}"><span>集</span></div>`,
            iconSize: [26, 26],
            iconAnchor: [13, 13],
          });

          return (
            <Marker key={p.point_id} position={[lat, lng]} icon={icon} zIndexOffset={640}>
              <Popup>
                <div style={{ fontSize: "13px", minWidth: "210px", lineHeight: 1.5 }}>
                  <div style={{ fontWeight: 800, fontSize: "14px", marginBottom: "4px" }}>
                    📍 緊急集合點：{p.name}
                  </div>
                  <p style={{ margin: "0 0 3px" }}>
                    <strong>村里：</strong>
                    {p.township} {p.village}
                  </p>
                  <p style={{ margin: "0 0 3px" }}>
                    <strong>適用災害：</strong>
                    {p.disaster_type}
                  </p>
                  <p style={{ margin: "0 0 3px" }}>
                    <strong>查核狀態：</strong>
                    {p.verified_at ? `已查核（${p.verified_at}）` : p.verification_note || "待地方公所查核"}
                  </p>
                  <p style={{ margin: 0, fontSize: "11px", color: "#64748b" }}>
                    來源：{p.source}（{p.plan_version}）
                  </p>
                </div>
              </Popup>
            </Marker>
          );
        })}
    </>
  );
}
