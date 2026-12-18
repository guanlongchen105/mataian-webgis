import { ExternalLink, MousePointerClick, X } from "lucide-react";
import {
  FLOOD_DEPTH_CLASSES,
  FLOOD_DURATIONS,
  FLOOD_SCENARIOS,
  FLOOD_SERVICE,
  depthClassInfo,
  findScenario,
} from "../../config/floodScenarios";
import type { DisasterController } from "../../hooks/useDisasterController";
import type { FloodDuration } from "../../types/disaster";

export type OverlayToggle = { id: string; label: string; on: boolean };

/** 淹水潛勢：選擇降雨延時與累積雨量、透明度、官方圖例，並可點地圖查詢該點 10 種情境的深度 */
export default function FloodScenarioPanel({
  ctrl,
  overlays,
  onToggleOverlay,
}: {
  ctrl: DisasterController;
  overlays: OverlayToggle[];
  onToggleOverlay: (id: string, on: boolean) => void;
}) {
  const { floodScenario, setFloodScenarioId, floodTransparency, setFloodTransparency, layers, toggleLayer, floodPoint } = ctrl;

  const pickDuration = (duration: FloodDuration) => {
    if (duration === floodScenario.duration) return;
    // 換延時時盡量保留相同雨量，否則取該延時的中間情境
    const list = FLOOD_SCENARIOS[duration] as readonly number[];
    const rainfall = list.includes(floodScenario.rainfall) ? floodScenario.rainfall : list[Math.floor(list.length / 2)];
    const s = findScenario(duration, rainfall);
    if (s) setFloodScenarioId(s.id);
    toggleLayer("flood", true);
  };

  const pickRainfall = (rainfall: number) => {
    const s = findScenario(floodScenario.duration, rainfall);
    if (s) setFloodScenarioId(s.id);
    toggleLayer("flood", true);
  };

  const pointTown = floodPoint
    ? Object.values(floodPoint.results).find((r) => r && r !== "error" && r.town)
    : null;

  return (
    <div className="dz-section-stack">
      <p className="dz-lead">選擇降雨延時與累積雨量，查看水利署模擬的可能淹水範圍與深度。</p>

      <section className="dz-card">
        <div className="dz-field-label">降雨延時</div>
        <div className="dz-segmented" role="radiogroup" aria-label="降雨延時">
          {FLOOD_DURATIONS.map((d) => (
            <button
              key={d}
              type="button"
              role="radio"
              aria-checked={floodScenario.duration === d}
              className={floodScenario.duration === d ? "active" : ""}
              onClick={() => pickDuration(d)}
            >
              {d} 小時
            </button>
          ))}
        </div>

        <div className="dz-field-label">累積降雨量</div>
        <div className="dz-chips" role="radiogroup" aria-label="累積降雨量">
          {FLOOD_SCENARIOS[floodScenario.duration].map((mm) => (
            <button
              key={mm}
              type="button"
              role="radio"
              aria-checked={floodScenario.rainfall === mm}
              className={`dz-chip${floodScenario.rainfall === mm ? " active" : ""}`}
              onClick={() => pickRainfall(mm)}
            >
              {mm} mm
            </button>
          ))}
        </div>

        <div className="dz-scenario-now">
          <div>
            <span className="dz-kicker">目前情境</span>
            <strong>
              {floodScenario.duration} 小時累積 {floodScenario.rainfall} mm
            </strong>
          </div>
          <label className="dz-switch">
            <input type="checkbox" checked={layers.flood} onChange={(e) => toggleLayer("flood", e.target.checked)} />
            <span aria-hidden="true" />
            顯示
          </label>
        </div>

        <div className="dz-range">
          <label htmlFor="flood-transparency">透明度</label>
          <input
            id="flood-transparency"
            type="range"
            min={0}
            max={90}
            step={5}
            value={floodTransparency}
            disabled={!layers.flood}
            onChange={(e) => setFloodTransparency(Number(e.target.value))}
          />
          <output htmlFor="flood-transparency">{floodTransparency}%</output>
        </div>

        <div className="dz-legend" aria-label="可能淹水深度圖例">
          <span className="dz-field-label">可能淹水深度（公尺）</span>
          <ul>
            {FLOOD_DEPTH_CLASSES.map((c) => (
              <li key={c.depthClass} title={c.label}>
                <i style={{ background: c.color }} />
                {c.short}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="dz-card">
        <h3 className="dz-card-title">同時套疊</h3>
        <div className="dz-check-grid">
          {overlays.map((o) => (
            <label key={o.id} className="dz-check">
              <input type="checkbox" checked={o.on} onChange={(e) => onToggleOverlay(o.id, e.target.checked)} />
              {o.label}
            </label>
          ))}
        </div>
        <p className="dz-note">地籍圖須放大到縮放級別 13 以上才會顯示。</p>
      </section>

      <section className="dz-card">
        <h3 className="dz-card-title">查詢地點的淹水潛勢</h3>
        {!floodPoint ? (
          <p className="dz-hint">
            <MousePointerClick size={18} aria-hidden="true" />
            在地圖上點一下，查詢該地點在 10 種降雨情境下的可能淹水深度。
          </p>
        ) : (
          <>
            <div className="dz-point-head">
              <span>
                {pointTown && pointTown !== "error" ? `${pointTown.town}・` : ""}
                {floodPoint.lat.toFixed(5)}, {floodPoint.lng.toFixed(5)}
              </span>
              <button type="button" className="dz-icon-btn" onClick={ctrl.clearFloodPoint} title="清除查詢點">
                <X size={16} />
              </button>
            </div>
            <table className="dz-matrix">
              <tbody>
                {FLOOD_DURATIONS.map((d) => (
                  <tr key={d}>
                    <th scope="row">{d} 小時</th>
                    <td>
                      {FLOOD_SCENARIOS[d].map((mm) => {
                        const s = findScenario(d, mm)!;
                        const r = floodPoint.results[s.id];
                        const info = r && r !== "error" ? depthClassInfo(r.depthClass) : null;
                        const current = s.id === floodScenario.id;
                        const text = r === undefined ? "…" : r === "error" ? "失敗" : info ? info.short : "—";
                        return (
                          <button
                            key={mm}
                            type="button"
                            className={`dz-matrix-cell${current ? " current" : ""}${info ? ` depth-${info.depthClass}` : ""}`}
                            style={info ? { background: info.color } : undefined}
                            onClick={() => {
                              setFloodScenarioId(s.id);
                              toggleLayer("flood", true);
                            }}
                            title={`${d} 小時 ${mm} mm：${
                              r === undefined ? "查詢中" : r === "error" ? "查詢失敗" : info ? `可能淹水 ${info.label}` : "不在淹水潛勢範圍"
                            }`}
                          >
                            <small>{mm}</small>
                            <span>{text}</span>
                          </button>
                        );
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="dz-note">
              格內為可能淹水深度（公尺），「—」表示該情境此處不在淹水潛勢範圍。點格子可切換地圖情境。
              {floodPoint.status === "error" && " 查詢服務暫時無法連線，請稍後再試。"}
            </p>
          </>
        )}
      </section>

      <aside className="dz-callout warn">
        <strong>使用限制</strong>
        降雨型淹水潛勢圖是依降雨情境模擬的結果，不是堰塞湖潰決或溢流模擬，也不代表即時淹水範圍；是否反映災後地貌、堤防與工程變動，須另行確認。堰塞湖警戒與實際受災範圍請另看官方公告及本站災情回報。
      </aside>

      <p className="dz-source">
        資料來源：{FLOOD_SERVICE.name}，降雨情境淹水潛勢圖（10 種情境）。圖層代碼於 {FLOOD_SERVICE.verifiedAt} 查證。
        <a href={FLOOD_SERVICE.infoUrl} target="_blank" rel="noopener noreferrer">
          水利空間資訊服務平台 <ExternalLink size={12} />
        </a>
        <a href="https://dmap.ncdr.nat.gov.tw/" target="_blank" rel="noopener noreferrer">
          NCDR 災害潛勢地圖 <ExternalLink size={12} />
        </a>
      </p>
    </div>
  );
}
