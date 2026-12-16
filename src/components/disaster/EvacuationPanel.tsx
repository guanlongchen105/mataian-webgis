import { type ChangeEvent, useMemo } from "react";
import { Locate, Upload } from "lucide-react";
import {
  checkLocationEvacuation,
  SHELTER_STATUS_META,
  type EvacuationStaticBundle,
  type HazardReportItem,
} from "../../services/shelterService";
import type {
  EvacuationRouteCollection,
  RouteBlockageAlert,
  ShelterOpenStatus,
  ShelterStatusRecord,
  WarningZoneCollection,
} from "../../types/disaster";

interface EvacuationPanelProps {
  bundle: EvacuationStaticBundle;
  statusMap: Map<string, ShelterStatusRecord>;
  hazards: HazardReportItem[];
  alertsByRoute: Map<string, RouteBlockageAlert[]>;
  showShelters: boolean;
  onToggleShelters: (on: boolean) => void;
  showAssemblyPoints: boolean;
  onToggleAssemblyPoints: (on: boolean) => void;
  showRoutes: boolean;
  onToggleRoutes: (on: boolean) => void;
  showWarningZones: boolean;
  onToggleWarningZones: (on: boolean) => void;
  showHazardBuffers: boolean;
  onToggleHazardBuffers: (on: boolean) => void;
  showNlscVerifyLayer: boolean;
  onToggleNlscVerifyLayer: (on: boolean) => void;
  townshipFilter: string;
  onTownshipFilterChange: (town: string) => void;
  vulnerableOnly: boolean;
  onVulnerableOnlyChange: (on: boolean) => void;
  keywordFilter: string;
  onKeywordFilterChange: (kw: string) => void;
  userLocation: { lat: number; lng: number } | null;
  onLocateUser: () => void;
  isLocating: boolean;
  onFlyTo: (lat: number, lng: number) => void;
  onImportCustomRoutes: (fc: EvacuationRouteCollection) => void;
  onImportCustomZones: (fc: WarningZoneCollection) => void;
}

export default function EvacuationPanel({
  bundle,
  statusMap,
  hazards,
  alertsByRoute,
  showShelters,
  onToggleShelters,
  showAssemblyPoints,
  onToggleAssemblyPoints,
  showRoutes,
  onToggleRoutes,
  showWarningZones,
  onToggleWarningZones,
  showHazardBuffers,
  onToggleHazardBuffers,
  showNlscVerifyLayer,
  onToggleNlscVerifyLayer,
  townshipFilter,
  onTownshipFilterChange,
  vulnerableOnly,
  onVulnerableOnlyChange,
  keywordFilter,
  onKeywordFilterChange,
  userLocation,
  onLocateUser,
  isLocating,
  onFlyTo,
  onImportCustomRoutes,
  onImportCustomZones,
}: EvacuationPanelProps) {
  const kw = keywordFilter.trim().toLowerCase();

  const filteredShelters = useMemo(() => {
    return bundle.shelters.features.filter((f) => {
      const p = f.properties;
      if (townshipFilter !== "all" && p.township !== townshipFilter) return false;
      if (vulnerableOnly && !p.accessible_for_vulnerable) return false;
      if (kw) {
        const hay = `${p.name} ${p.village} ${p.target_villages} ${p.address}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [bundle.shelters.features, townshipFilter, vulnerableOnly, kw]);

  const locationCheck = useMemo(() => {
    if (!userLocation) return null;
    return checkLocationEvacuation(
      userLocation.lat,
      userLocation.lng,
      bundle,
      statusMap,
      hazards,
      townshipFilter
    );
  }, [userLocation, bundle, statusMap, hazards, townshipFilter]);

  const handleFileUpload = (
    e: ChangeEvent<HTMLInputElement>,
    kind: "routes" | "zones"
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (parsed?.type !== "FeatureCollection" || !Array.isArray(parsed.features)) {
          alert("請選擇有效的 GeoJSON FeatureCollection 檔案。");
          return;
        }
        if (kind === "routes") {
          onImportCustomRoutes(parsed as EvacuationRouteCollection);
          onToggleRoutes(true);
        } else {
          onImportCustomZones(parsed as WarningZoneCollection);
          onToggleWarningZones(true);
        }
      } catch {
        alert("解析 GeoJSON 檔案失敗，請確認檔案格式為 UTF-8 GeoJSON。");
      }
    };
    reader.readAsText(file, "utf-8");
    e.target.value = "";
  };

  return (
    <div className="disaster-section">
      <div className="disaster-warning-box">
        <strong>防災避難重要聲明：</strong>
        地方公所既有疏散地圖可能早於 2025/09/23 馬太鞍溪堰塞湖災害；未經地方政府確認最新版計畫前，本工具<strong>不將一般導航或未查核舊路線當作安全撤離保證</strong>。實際災害發生時請依官方撤離指示行動。
      </div>

      <div className="disaster-control-group">
        <span className="disaster-label">1. 防災避難與通阻圖層開關</span>
        <div className="disaster-check-stack">
          <label>
            <input
              type="checkbox"
              checked={showShelters}
              onChange={(e) => onToggleShelters(e.target.checked)}
            />
            <span>消防署避難收容處所點位（三鄉鎮共 {bundle.shelters.features.length} 處）</span>
          </label>
          <label>
            <input
              type="checkbox"
              checked={showHazardBuffers}
              onChange={(e) => onToggleHazardBuffers(e.target.checked)}
            />
            <span>既有災情回報之道路通阻／積水警示範圍 ({hazards.length} 筆)</span>
          </label>
          <label>
            <input
              type="checkbox"
              checked={showRoutes}
              onChange={(e) => onToggleRoutes(e.target.checked)}
            />
            <span>
              疏散路線圖層（目前載入 {bundle.routes.features.length} 條
              {alertsByRoute.size > 0 ? `，${alertsByRoute.size} 條鄰近通阻` : ""}）
            </span>
          </label>
          <label>
            <input
              type="checkbox"
              checked={showAssemblyPoints}
              onChange={(e) => onToggleAssemblyPoints(e.target.checked)}
            />
            <span>村里緊急集合點（目前載入 {bundle.assemblyPoints.features.length} 處）</span>
          </label>
          <label>
            <input
              type="checkbox"
              checked={showWarningZones}
              onChange={(e) => onToggleWarningZones(e.target.checked)}
            />
            <span>警戒範圍向量圖層（目前載入 {bundle.warningZones.features.length} 區）</span>
          </label>
          <label>
            <input
              type="checkbox"
              checked={showNlscVerifyLayer}
              onChange={(e) => onToggleNlscVerifyLayer(e.target.checked)}
            />
            <span>國土測繪中心「避難收容所」WMTS 官方對照層</span>
          </label>
        </div>
      </div>

      {/* 收容開設狀態圖例 */}
      <div className="disaster-legend-card">
        <div className="disaster-legend-title">收容處所開設狀態圖例</div>
        <div className="shelter-status-legend">
          {(Object.keys(SHELTER_STATUS_META) as ShelterOpenStatus[]).map((k) => (
            <span key={k} className="shelter-legend-item">
              <i style={{ backgroundColor: SHELTER_STATUS_META[k].color }} />
              {SHELTER_STATUS_META[k].label}
            </span>
          ))}
        </div>
      </div>

      {/* 定位空間判讀與通阻整合（Turf.js） */}
      <div className="disaster-control-group">
        <div className="disaster-slider-head">
          <span className="disaster-label">2. 定位查詢鄰近收容處所與通阻</span>
          <button
            type="button"
            className="disaster-mini-btn primary"
            onClick={onLocateUser}
            disabled={isLocating}
          >
            <Locate size={13} />
            <span>{isLocating ? "定位中..." : "取得目前定位"}</span>
          </button>
        </div>

        {!userLocation ? (
          <p className="disaster-hint-text">
            點按上方「取得目前定位」（或於地圖搜尋地址），系統將以空間運算檢查所在鄉鎮／警戒區、1 公里內通阻回報與最近收容處所。
          </p>
        ) : (
          locationCheck && (
            <div className="location-check-box">
              <p className="loc-summary">
                <strong>📍 查詢基準點：</strong>
                {userLocation.lat.toFixed(5)}, {userLocation.lng.toFixed(5)}（
                {locationCheck.inGuangfuBoundary ? "位於光復鄉界內" : "光復鄉界外／鄰近鄉鎮"}）
              </p>
              {locationCheck.matchedWarningZones.length > 0 && (
                <p className="loc-warn">
                  ⚠️ 位於警戒區：{locationCheck.matchedWarningZones.join("、")}
                </p>
              )}
              {locationCheck.nearbyHazardsWithin1Km.length > 0 ? (
                <div className="loc-warn">
                  <strong>🚧 1 公里內有 {locationCheck.nearbyHazardsWithin1Km.length} 筆通阻／積水相關回報：</strong>
                  <ul>
                    {locationCheck.nearbyHazardsWithin1Km.map((h, i) => (
                      <li key={i}>
                        距約 {h.distanceMeters}m｜{h.summary}（{h.reportDate}）
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="loc-ok">目前 1 公里內無已登錄之道路通阻回報（仍請留意現場路況）。</p>
              )}

              <div className="loc-nearest-title">
                最近官方避難收容處所（直線距離，非實際道路行程距離）：
              </div>
              <ul className="shelter-compact-list">
                {locationCheck.nearestShelters.map((item) => {
                  const stMeta = SHELTER_STATUS_META[item.openStatus];
                  return (
                    <li key={item.properties.shelter_id}>
                      <button
                        type="button"
                        onClick={() => onFlyTo(item.lat, item.lng)}
                      >
                        <div className="st-left">
                          <strong>{item.properties.name}</strong>
                          <span>
                            {item.properties.township} {item.properties.village}｜收容{" "}
                            {item.properties.capacity ?? "--"} 人
                          </span>
                        </div>
                        <div className="st-right">
                          <strong>{item.straightDistanceKm.toFixed(2)} km</strong>
                          <span style={{ color: stMeta.color, fontWeight: 700, fontSize: "11px" }}>
                            {stMeta.label}
                          </span>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )
        )}
      </div>

      {/* 篩選三鄉鎮收容處所清冊 */}
      <div className="disaster-control-group">
        <span className="disaster-label">
          3. 篩選避難收容處所（符合 {filteredShelters.length} 處）
        </span>
        <div className="disaster-pill-row compact">
          {[
            { id: "all", label: "三鄉鎮全部" },
            { id: "光復鄉", label: "光復鄉" },
            { id: "鳳林鎮", label: "鳳林鎮" },
            { id: "萬榮鄉", label: "萬榮鄉" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              className={`disaster-pill${townshipFilter === t.id ? " active" : ""}`}
              onClick={() => onTownshipFilterChange(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <input
          type="text"
          className="disaster-search-input"
          value={keywordFilter}
          onChange={(e) => onKeywordFilterChange(e.target.value)}
          placeholder="搜尋村里、處所名稱或地址（例：大同村、國小）..."
        />

        <label className="disaster-inline-check">
          <input
            type="checkbox"
            checked={vulnerableOnly}
            onChange={(e) => onVulnerableOnlyChange(e.target.checked)}
          />
          <span>僅顯示適合避難弱者安置處所</span>
        </label>

        <ul className="shelter-compact-list">
          {filteredShelters.map((f) => {
            const p = f.properties;
            const [lng, lat] = f.geometry.coordinates;
            const st = statusMap.get(p.shelter_id)?.status ?? "unconfirmed";
            const stMeta = SHELTER_STATUS_META[st];
            return (
              <li key={p.shelter_id}>
                <button type="button" onClick={() => onFlyTo(lat, lng)}>
                  <div className="st-left">
                    <strong>{p.name}</strong>
                    <span>
                      {p.township} {p.village}｜可收容 {p.capacity ?? "--"} 人
                    </span>
                  </div>
                  <div className="st-right">
                    <span style={{ color: stMeta.color, fontWeight: 700, fontSize: "11px" }}>
                      {stMeta.label}
                    </span>
                    <span>{p.accessible_for_vulnerable ? "無障礙/弱者" : "一般"}</span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>

      {/* 載入待查核或官方新版路線／警戒區 GeoJSON */}
      <details className="disaster-import-details">
        <summary>匯入新版官方疏散路線／警戒區 GeoJSON（供防災人員核對）</summary>
        <p className="disaster-hint-text">
          取得花蓮縣政府或鄉鎮公所最新版堰塞湖疏散向量檔（EPSG:4326 GeoJSON）後，可於此載入套疊並自動與災情通阻點位進行交集檢查：
        </p>
        <div className="import-btn-row">
          <label className="disaster-upload-btn">
            <Upload size={13} />
            <span>載入疏散路線 GeoJSON</span>
            <input
              type="file"
              accept=".geojson,.json"
              onChange={(e) => handleFileUpload(e, "routes")}
            />
          </label>
          <label className="disaster-upload-btn">
            <Upload size={13} />
            <span>載入警戒區 GeoJSON</span>
            <input
              type="file"
              accept=".geojson,.json"
              onChange={(e) => handleFileUpload(e, "zones")}
            />
          </label>
        </div>
      </details>

      {bundle.metadata?.datasets.evacuationPlan.officialLinks && (
        <div className="disaster-meta-note">
          <strong>官方防災查詢連結：</strong>
          <ul className="official-links-list">
            {bundle.metadata.datasets.evacuationPlan.officialLinks.map((lk) => (
              <li key={lk.url}>
                <a href={lk.url} target="_blank" rel="noreferrer">
                  {lk.label} ↗
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
