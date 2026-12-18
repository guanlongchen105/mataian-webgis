import { ChevronRight, ExternalLink, RefreshCw } from "lucide-react";
import { MONITORING_SOURCES } from "../../config/monitoring";
import type { DisasterController } from "../../hooks/useDisasterController";
import { formatAgo, formatTaipeiShort, formatTaipeiTime } from "../../lib/geo";
import StationDetailPanel from "./StationDetailPanel";
import { ALERT_TEXT, FRESHNESS_TEXT, formatLevel } from "./statusText";

// 首頁摘要的主要測站：馬太鞍溪下游的馬鞍溪橋
const KEY_STATION = "2420H036";

/** 即時水情：主要測站摘要、測站清單（水位、警戒比較、新鮮度、上游雨量），點選看詳細 */
export default function MonitoringDashboard({ ctrl }: { ctrl: DisasterController }) {
  const { monitoring, selectedStationId, selectStation } = ctrl;
  const { snapshots, levelState, rainState, fetchedAt, now, refresh, cwaStations } = monitoring;

  const selected = snapshots.find((s) => s.station.id === selectedStationId);
  if (selected) {
    return (
      <StationDetailPanel
        key={selected.station.id}
        snapshot={selected}
        rainLoading={rainState === "loading" || rainState === "idle"}
        now={now}
        onBack={() => selectStation(null)}
      />
    );
  }

  const key = snapshots.find((s) => s.station.id === KEY_STATION);
  const key24 = key?.rain?.accumulations.find((a) => a.hours === 24);
  const alerts = snapshots.filter((s) => s.alert === "alert1" || s.alert === "alert2");

  return (
    <div className="dz-section-stack">
      <div className="dz-refresh-bar">
        <span>
          {(levelState === "loading" || levelState === "idle") && !fetchedAt
            ? "讀取即時水情中…"
            : fetchedAt
              ? `更新於 ${formatTaipeiTime(fetchedAt)}（${formatAgo(fetchedAt, now)}）・每 5 分鐘自動更新`
              : levelState === "error"
                ? "無法連線至水利署開放資料"
                : ""}
        </span>
        <button
          type="button"
          className={`dz-icon-btn${levelState === "loading" || rainState === "loading" ? " spinning" : ""}`}
          onClick={refresh}
          title="重新整理"
        >
          <RefreshCw size={16} />
        </button>
      </div>

      {levelState === "error" && (
        <p className="dz-callout danger">讀取即時水位失敗。{fetchedAt ? "以下為上一次成功讀取的資料，不是即時觀測。" : "請稍後再試。"}</p>
      )}

      {alerts.length > 0 && (
        <p className="dz-callout danger">
          <strong>警戒提示</strong>
          {alerts.map((s) => `${s.station.name}${ALERT_TEXT[s.alert]}`).join("、")}。請留意水利署及地方政府發布的警戒與撤離訊息。
        </p>
      )}

      {key && (
        <div className="dz-stats">
          <button type="button" className="dz-stat" onClick={() => selectStation(key.station.id)}>
            <span className="dz-kicker">馬太鞍溪・{key.station.name}</span>
            <strong>{formatLevel(key.reading)}</strong>
            <span>最新河川水位</span>
            <em className={`fresh-${key.freshness}`}>
              {key.reading ? `${formatTaipeiShort(key.reading.observedAt)}・${FRESHNESS_TEXT[key.freshness]}` : "無資料"}
            </em>
          </button>
          <button type="button" className="dz-stat" onClick={() => selectStation(key.station.id)}>
            <span className="dz-kicker">上游集水區</span>
            <strong>{key24 && key24.total !== null ? `${key24.total} mm` : rainState === "ok" ? "—" : "…"}</strong>
            <span>24 小時累積雨量</span>
            <em className={key.rain ? `fresh-${key.rain.freshness}` : ""}>
              {key.rain?.latestAt ? `至 ${formatTaipeiShort(key.rain.latestAt)}` : rainState === "error" ? "讀取失敗" : "讀取中"}
              {key24?.partial ? "・含缺值" : ""}
            </em>
          </button>
        </div>
      )}

      <section className="dz-card flush">
        <h3 className="dz-card-title padded">河川水位站</h3>
        <ul className="dz-station-list">
          {snapshots.map((s) => {
            const r24 = s.rain?.accumulations.find((a) => a.hours === 24);
            return (
              <li key={s.station.id}>
                <button type="button" onClick={() => selectStation(s.station.id)}>
                  <span className={`dz-dot alert-${s.alert} fresh-${s.freshness}`} aria-hidden="true" />
                  <span className="dz-station-text">
                    <strong>{s.station.name}</strong>
                    <span>
                      {s.station.river}・{ALERT_TEXT[s.alert]}
                      {s.freshness !== "normal" && `・${FRESHNESS_TEXT[s.freshness]}`}
                    </span>
                  </span>
                  <span className="dz-station-values">
                    <strong>{formatLevel(s.reading)}</strong>
                    <span>{r24 && r24.total !== null ? `上游 24h ${r24.total} mm` : ""}</span>
                  </span>
                  <ChevronRight size={16} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <div className="dz-status-legend" aria-label="顏色說明">
        <span><i className="dz-dot alert-below fresh-normal" />未達警戒</span>
        <span><i className="dz-dot alert-alert2 fresh-normal" />二級警戒</span>
        <span><i className="dz-dot alert-alert1 fresh-normal" />一級警戒</span>
        <span><i className="dz-dot alert-noThreshold fresh-normal" />無警戒值</span>
        <span><i className="dz-dot alert-below fresh-stale" />延遲／中斷</span>
      </div>

      <aside className="dz-callout warn">
        <strong>判讀提醒</strong>
        即時資料為未經檢核的原始觀測，可能因傳輸或儀器問題中斷或異常。「未達警戒」不代表安全；警戒判斷使用各站官方門檻，實際狀況以水利署、氣象署及地方政府發布為準。
      </aside>

      <details className="dz-details">
        <summary>資料來源與說明</summary>
        <p>
          水位：{MONITORING_SOURCES.waterLevel.name}（每 10 分鐘觀測一筆）。警戒水位：{MONITORING_SOURCES.stationInfo.name}。
          上游雨量：{MONITORING_SOURCES.upstreamRain.name}（逐時面積平均雨量）。皆為不需金鑰的公開資料，由瀏覽器直接讀取。
        </p>
        <p>
          {cwaStations.length > 0
            ? `另顯示氣象署雨量站 ${cwaStations.length} 站（經後端排程介接）。`
            : "氣象署雨量站需要 API 金鑰，須透過後端排程（Supabase Edge Function）介接，部署後會自動顯示在地圖上。"}
        </p>
        <p className="dz-links">
          {MONITORING_SOURCES.officialLinks.map((l) => (
            <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer">
              {l.label} <ExternalLink size={12} />
            </a>
          ))}
        </p>
      </details>
    </div>
  );
}
