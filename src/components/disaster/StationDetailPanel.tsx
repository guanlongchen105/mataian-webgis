import { useEffect, useState } from "react";
import { ArrowLeft, ExternalLink } from "lucide-react";
import { MONITORING_SOURCES } from "../../config/monitoring";
import { formatAgo, formatTaipeiShort } from "../../lib/geo";
import { fetchWaterLevelHistory } from "../../services/monitoringService";
import type { HistoryPoint, StationSnapshot } from "../../types/disaster";
import { LevelLineChart, RainBarChart, WaterLevelGauge } from "./MiniCharts";
import { ALERT_TEXT, FRESHNESS_HINT, FRESHNESS_TEXT, formatLevel } from "./statusText";

/** 測站詳細：最新水位與警戒值、觀測時間與新鮮度、上游集水區雨量、歷史趨勢與資料來源 */
export default function StationDetailPanel({
  snapshot,
  rainLoading,
  now,
  onBack,
}: {
  snapshot: StationSnapshot;
  rainLoading: boolean;
  now: Date;
  onBack: () => void;
}) {
  const { station, reading, freshness, alert, rain } = snapshot;
  const [history, setHistory] = useState<HistoryPoint[] | null | undefined>(undefined);

  // 換測站時由上層以 key 重新掛載，這裡只需要讀一次
  useEffect(() => {
    let alive = true;
    fetchWaterLevelHistory(station.id).then((h) => alive && setHistory(h));
    return () => {
      alive = false;
    };
  }, [station.id]);

  return (
    <div className="dz-section-stack">
      <button type="button" className="dz-back" onClick={onBack}>
        <ArrowLeft size={16} />
        全部測站
      </button>

      <header className="dz-station-head">
        <span className="dz-kicker">
          {station.river}・{station.id}
        </span>
        <h3>{station.name}水位站</h3>
        <p>{station.role}</p>
      </header>

      <section className={`dz-card dz-reading alert-${alert} fresh-${freshness}`}>
        <div className="dz-reading-main">
          <span className="dz-kicker">最新河川水位</span>
          <strong>{formatLevel(reading)}</strong>
          <span className="dz-reading-time">
            {reading ? `觀測 ${formatTaipeiShort(reading.observedAt)}（${formatAgo(reading.observedAt, now)}）` : "沒有觀測資料"}
          </span>
        </div>
        <div className="dz-badges">
          <span className={`dz-badge alert-${alert}`}>{ALERT_TEXT[alert]}</span>
          <span className={`dz-badge fresh-${freshness}`}>{FRESHNESS_TEXT[freshness]}</span>
          {reading && !reading.checkPassed && <span className="dz-badge warn">檢核未通過</span>}
        </div>
        <p className="dz-note">{FRESHNESS_HINT[freshness]}</p>
        {reading?.level !== null && reading?.level !== undefined && (
          <WaterLevelGauge level={reading.level} station={station} />
        )}
        {alert === "noThreshold" && (
          <p className="dz-note">水利署站況資料未提供此站警戒水位，不自行設定門檻；請參考官方發布的警戒訊息。</p>
        )}
      </section>

      <section className="dz-card">
        <h3 className="dz-card-title">上游集水區降雨</h3>
        {rain ? (
          <>
            <div className="dz-acc-grid">
              {rain.accumulations.map((a) => (
                <div key={a.hours} className="dz-acc">
                  <span>{a.hours} 小時</span>
                  <strong>
                    {a.total === null ? "—" : a.total}
                    <small> mm</small>
                  </strong>
                  {a.partial && <em title="統計時段內有缺值">含缺值</em>}
                </div>
              ))}
            </div>
            <RainBarChart series={rain.series} />
            <p className="dz-note">
              集水區面積平均時雨量。最新資料 {rain.latestAt ? formatTaipeiShort(rain.latestAt) : "—"}・
              {FRESHNESS_TEXT[rain.freshness]}。灰色短線為缺值。
            </p>
          </>
        ) : (
          <p className="dz-empty">{rainLoading ? "雨量資料讀取中…" : "目前沒有這個集水區的雨量資料"}</p>
        )}
      </section>

      <section className="dz-card">
        <h3 className="dz-card-title">過去 24 小時水位</h3>
        {history === undefined ? (
          <p className="dz-empty">讀取中…</p>
        ) : history && history.length >= 2 ? (
          <LevelLineChart points={history} station={station} />
        ) : (
          <p className="dz-empty">
            水利署公開服務只提供最新一筆水位；歷史趨勢需由後端排程定期保存（Supabase fetch-waterlevel），啟用後會顯示在這裡。
          </p>
        )}
      </section>

      <p className="dz-source">
        水位：{MONITORING_SOURCES.waterLevel.name}；警戒值：{MONITORING_SOURCES.stationInfo.name}；雨量：
        {MONITORING_SOURCES.upstreamRain.name}。時間皆為臺灣時間。
        <a href={MONITORING_SOURCES.waterLevel.page} target="_blank" rel="noopener noreferrer">
          資料集說明 <ExternalLink size={12} />
        </a>
        <a href="https://fhy.wra.gov.tw/" target="_blank" rel="noopener noreferrer">
          水利署防災資訊服務網 <ExternalLink size={12} />
        </a>
      </p>
    </div>
  );
}
