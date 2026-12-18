import { useState } from "react";
import { Accessibility, ExternalLink, LocateFixed, MousePointerClick, Phone, TriangleAlert, X } from "lucide-react";
import type { DisasterController, ShelterFilters } from "../../hooks/useDisasterController";
import { formatMeters, formatTaipeiShort } from "../../lib/geo";
import { hasFeatures, nearbyHazards } from "../../services/shelterService";
import type { Shelter, ShelterOpenStatus } from "../../types/disaster";

const OPEN_STATUS_CLASS: Record<ShelterOpenStatus, string> = {
  已開設: "fresh-normal",
  已滿: "fresh-delayed",
  未確認: "fresh-missing",
  已撤除: "fresh-stale",
};

const TOWNS: ShelterFilters["town"][] = ["all", "光復鄉", "鳳林鎮", "萬榮鄉"];
const HAZARDS: ShelterFilters["hazard"][] = ["水災", "土石流", "震災", "all"];

const OFFICIAL_LINKS = [
  { label: "花蓮縣政府（堰塞湖資訊）", url: "https://www.hl.gov.tw/" },
  { label: "光復鄉公所", url: "https://www.guangfu.gov.tw/" },
  { label: "NCDR 災害情資網 WATCH", url: "https://watch.ncdr.nat.gov.tw/" },
  { label: "消防署 避難收容處所資料", url: "https://data.gov.tw/dataset/73242" },
];

/** 防災避難：官方收容處所篩選、依村里查詢、找最近的收容處所（直線距離），以及官方路線資料狀態 */
export default function EvacuationPanel({ ctrl }: { ctrl: DisasterController }) {
  const {
    shelters,
    sheltersMeta,
    visibleShelters,
    rankedShelters,
    shelterFilters,
    setShelterFilters,
    refPoint,
    setRefPoint,
    selectedShelterId,
    selectShelter,
    villages,
    hazards,
    evacLayers,
    flyTo,
  } = ctrl;
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState<string | null>(null);

  const setFilter = <K extends keyof ShelterFilters>(key: K, value: ShelterFilters[K]) =>
    setShelterFilters((prev) => ({ ...prev, [key]: value }));

  const locate = () => {
    if (!navigator.geolocation) {
      setLocateError("瀏覽器不支援定位，請改在地圖上點選位置。");
      return;
    }
    setLocating(true);
    setLocateError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        setRefPoint({ lat, lng, source: "locate" });
        flyTo(lat, lng, 14);
        setLocating(false);
      },
      (err) => {
        setLocateError(err.code === err.PERMISSION_DENIED ? "請允許瀏覽器存取位置，或改在地圖上點選。" : "無法取得位置，請改在地圖上點選。");
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  };

  const list: (Shelter & { distance?: number })[] = rankedShelters ?? visibleShelters;
  const routesReady = hasFeatures(evacLayers.routes);
  const assemblyReady = hasFeatures(evacLayers.assemblyPoints);
  const zonesReady = hasFeatures(evacLayers.warningZones);
  const townVillages = villages.filter((v) => shelterFilters.town === "all" || v.town === shelterFilters.town);

  return (
    <div className="dz-section-stack">
      <p className="dz-emergency">
        <Phone size={16} aria-hidden="true" />
        緊急狀況請撥 <a href="tel:119">119</a>（消防、救護）或 <a href="tel:110">110</a>（警察），並依官方撤離指示行動。
      </p>

      <section className="dz-card">
        <h3 className="dz-card-title">找最近的收容處所</h3>
        <div className="dz-btn-row">
          <button type="button" className="dz-btn primary" onClick={locate} disabled={locating}>
            <LocateFixed size={16} />
            {locating ? "定位中…" : "使用我的位置"}
          </button>
          <span className="dz-or">或</span>
          <span className="dz-hint inline">
            <MousePointerClick size={16} aria-hidden="true" />
            在地圖上點選起點
          </span>
        </div>
        {locateError && <p className="dz-note danger">{locateError}</p>}
        {refPoint && (
          <div className="dz-point-head">
            <span>
              起點（{refPoint.source === "locate" ? "目前位置" : refPoint.source === "search" ? "搜尋結果" : "地圖點選"}）
              {refPoint.lat.toFixed(5)}, {refPoint.lng.toFixed(5)}
            </span>
            <button type="button" className="dz-icon-btn" onClick={() => setRefPoint(null)} title="清除起點">
              <X size={16} />
            </button>
          </div>
        )}
      </section>

      <section className="dz-card">
        <h3 className="dz-card-title">篩選</h3>
        <div className="dz-filter-row">
          <label>
            鄉鎮
            <select
              value={shelterFilters.town}
              onChange={(e) => setShelterFilters((prev) => ({ ...prev, town: e.target.value as ShelterFilters["town"], village: "" }))}
            >
              {TOWNS.map((t) => (
                <option key={t} value={t}>
                  {t === "all" ? "全部（三鄉鎮）" : t}
                </option>
              ))}
            </select>
          </label>
          <label>
            我住的村里
            <select value={shelterFilters.village} onChange={(e) => setFilter("village", e.target.value)}>
              <option value="">不指定</option>
              {townVillages.map((v) => (
                <option key={`${v.town}${v.village}`} value={v.village}>
                  {shelterFilters.town === "all" ? `${v.town} ${v.village}` : v.village}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="dz-field-label">適用災害</div>
        <div className="dz-chips">
          {HAZARDS.map((h) => (
            <button
              key={h}
              type="button"
              className={`dz-chip${shelterFilters.hazard === h ? " active" : ""}`}
              onClick={() => setFilter("hazard", h)}
            >
              {h === "all" ? "不限" : h}
            </button>
          ))}
        </div>
        <label className="dz-check">
          <input
            type="checkbox"
            checked={shelterFilters.vulnerableOnly}
            onChange={(e) => setFilter("vulnerableOnly", e.target.checked)}
          />
          只看適合避難弱者安置
        </label>
      </section>

      <section className="dz-card flush">
        <h3 className="dz-card-title padded">
          {refPoint ? "依直線距離排序" : "收容處所"}
          <span className="dz-count">
            {visibleShelters.length} / {shelters.length} 處
          </span>
        </h3>
        {list.length === 0 ? (
          <p className="dz-empty padded">沒有符合條件的收容處所，請放寬篩選條件。</p>
        ) : (
          <ul className="dz-shelter-list">
            {list.map((s, i) => {
              const selected = s.id === selectedShelterId;
              const near = nearbyHazards(s, hazards);
              return (
                <li key={s.id} className={selected ? "selected" : ""}>
                  <button type="button" onClick={() => selectShelter(selected ? null : s.id)} aria-expanded={selected}>
                    {refPoint && <span className="dz-rank">{i + 1}</span>}
                    <span className="dz-shelter-text">
                      <strong>{s.name}</strong>
                      <span>
                        {s.town}
                        {s.village}
                        {s.capacity ? `・可收容 ${s.capacity} 人` : ""}
                      </span>
                    </span>
                    {s.distance !== undefined && <span className="dz-distance">直線 {formatMeters(s.distance)}</span>}
                  </button>
                  {selected && (
                    <div className="dz-shelter-detail">
                      <p>{s.address}</p>
                      <div className="dz-tags">
                        {s.hazards.map((h) => (
                          <span key={h} className="dz-tag">{h}</span>
                        ))}
                        {s.indoor && <span className="dz-tag plain">室內</span>}
                        {s.outdoor && <span className="dz-tag plain">室外</span>}
                        {s.vulnerable_friendly && (
                          <span className="dz-tag good">
                            <Accessibility size={12} /> 適合避難弱者
                          </span>
                        )}
                      </div>
                      {s.served_villages.length > 0 && <p>預計收容村里：{s.served_villages.join("、")}</p>}
                      <p>
                        開設狀態：<span className={`dz-badge ${OPEN_STATUS_CLASS[s.open_status]}`}>{s.open_status}</span>
                        <small>
                          {s.open_status === "未確認"
                            ? "（尚無官方開設資訊，不代表關閉）"
                            : `（${s.status_source ?? "來源未註明"}${
                                s.status_updated_at ? `，${formatTaipeiShort(new Date(s.status_updated_at))} 更新` : ""
                              }）`}
                        </small>
                      </p>
                      {near.length > 0 && (
                        <p className="dz-note danger">
                          <TriangleAlert size={14} /> 附近 300 公尺內有 {near.length} 筆民眾回報的即時災情（{Array.from(new Set(near.map((h) => h.type))).join("、")}），未經查核，前往前請向官方確認。
                        </p>
                      )}
                      <p className="dz-note">
                        資料：{s.source}（{s.fetched_at} 取得）・{s.verified_at ? `已查核 ${s.verified_at}` : "尚未與地方政府最新收容計畫核對"}
                      </p>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="dz-card">
        <h3 className="dz-card-title">官方疏散路線與警戒範圍</h3>
        <ul className="dz-data-status">
          <li className={routesReady ? "ok" : ""}>
            <span>疏散路線</span>
            {routesReady ? `${evacLayers.routes!.features.length} 條（地圖上綠線；虛線為未查核）` : "尚未取得最新版官方向量資料"}
          </li>
          <li className={assemblyReady ? "ok" : ""}>
            <span>集合點</span>
            {assemblyReady ? `${evacLayers.assemblyPoints!.features.length} 處` : "尚未取得"}
          </li>
          <li className={zonesReady ? "ok" : ""}>
            <span>堰塞湖警戒範圍</span>
            {zonesReady ? `${evacLayers.warningZones!.features.length} 區` : "尚未取得"}
          </li>
        </ul>
        <p className="dz-note">
          地方公所既有的疏散圖可能早於堰塞湖災害，未取得新版前不把舊圖當成官方指引。請以下列官方管道確認最新撤離路線與集合地點：
        </p>
        <p className="dz-links">
          {OFFICIAL_LINKS.map((l) => (
            <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer">
              {l.label} <ExternalLink size={12} />
            </a>
          ))}
        </p>
      </section>

      <aside className="dz-callout warn">
        <strong>使用提醒</strong>
        距離為直線距離，不是道路行程距離；本頁不提供導航，也不保證路線安全。橘色三角形為民眾回報的道路中斷、積水等即時災情，未經官方查核。實際災害發生時以官方撤離指示為準。
      </aside>

      {sheltersMeta?.source && (
        <p className="dz-source">
          資料來源：{sheltersMeta.source}（{sheltersMeta.fetched_at} 取得），已移除管理人個人資料。
        </p>
      )}
    </div>
  );
}
