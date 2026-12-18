import { useState } from "react";
import { ChevronDown, ChevronUp, CloudRain, House, ShieldAlert, Waves } from "lucide-react";
import { FLOOD_DEPTH_CLASSES } from "../../config/floodScenarios";
import type { DisasterController } from "../../hooks/useDisasterController";
import type { DisasterLayerKey, DisasterTab } from "../../types/disaster";
import EvacuationPanel from "./EvacuationPanel";
import FloodScenarioPanel, { type OverlayToggle } from "./FloodScenarioPanel";
import MonitoringDashboard from "./MonitoringDashboard";

const TABS: { id: DisasterTab; label: string; icon: typeof Waves }[] = [
  { id: "flood", label: "淹水潛勢", icon: Waves },
  { id: "monitoring", label: "即時水情", icon: CloudRain },
  { id: "evacuation", label: "防災避難", icon: House },
];

const LAYER_CHIPS: { key: DisasterLayerKey; label: string }[] = [
  { key: "flood", label: "淹水潛勢" },
  { key: "stations", label: "水位站" },
  { key: "shelters", label: "收容處所" },
  { key: "hazards", label: "民眾回報" },
];

/** 災害防救面板（桌機在左側，手機為下方抽屜），分為淹水潛勢、即時水情監測、防災避難 */
export default function DisasterPanel({
  ctrl,
  overlays,
  onToggleOverlay,
}: {
  ctrl: DisasterController;
  overlays: OverlayToggle[];
  onToggleOverlay: (id: string, on: boolean) => void;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const alerting = ctrl.monitoring.snapshots.some((s) => s.alert === "alert1" || s.alert === "alert2");

  return (
    <section className={`dz-panel${collapsed ? " collapsed" : ""}`} aria-label="災害防救">
      <header className="dz-panel-head">
        <div className="dz-panel-title">
          <ShieldAlert size={20} aria-hidden="true" />
          <h2>災害防救</h2>
        </div>
        <button
          type="button"
          className="dz-collapse"
          onClick={() => setCollapsed((c) => !c)}
          aria-expanded={!collapsed}
          title={collapsed ? "展開面板" : "收合面板"}
        >
          {collapsed ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
        </button>
      </header>

      <nav className="dz-tabs" role="tablist" aria-label="災害防救功能">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={ctrl.tab === id}
            className={ctrl.tab === id ? "active" : ""}
            onClick={() => {
              ctrl.setTab(id);
              setCollapsed(false);
            }}
          >
            <Icon size={18} aria-hidden="true" />
            <span>{label}</span>
            {id === "monitoring" && alerting && <i className="dz-tab-alert" aria-label="有測站達警戒" />}
          </button>
        ))}
      </nav>

      {/* 以分頁為 key，切換分頁時捲回頂端 */}
      <div className="dz-panel-body" key={ctrl.tab}>
        <div className="dz-layer-chips" aria-label="地圖上顯示的防災圖層">
          {LAYER_CHIPS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              className={`dz-layer-chip ${key}${ctrl.layers[key] ? " on" : ""}`}
              aria-pressed={ctrl.layers[key]}
              onClick={() => ctrl.toggleLayer(key)}
            >
              <i aria-hidden="true" />
              {label}
            </button>
          ))}
        </div>

        {ctrl.tab === "flood" && (
          <FloodScenarioPanel ctrl={ctrl} overlays={overlays} onToggleOverlay={onToggleOverlay} />
        )}
        {ctrl.tab === "monitoring" && <MonitoringDashboard ctrl={ctrl} />}
        {ctrl.tab === "evacuation" && <EvacuationPanel ctrl={ctrl} />}
      </div>
    </section>
  );
}

/** 地圖右下的淹水深度圖例，淹水潛勢圖層開啟時顯示 */
export function FloodMapLegend({ ctrl }: { ctrl: DisasterController }) {
  if (!ctrl.layers.flood) return null;
  const s = ctrl.floodScenario;
  return (
    <div className="dz-map-legend" aria-label="淹水潛勢圖例">
      <strong>
        淹水潛勢・{s.duration} 小時 {s.rainfall} mm
      </strong>
      <div className="dz-map-legend-scale">
        {FLOOD_DEPTH_CLASSES.map((c) => (
          <span key={c.depthClass}>
            <i style={{ background: c.color }} />
            {c.short}
          </span>
        ))}
        <em>公尺</em>
      </div>
      <small>模擬結果，非即時淹水範圍</small>
    </div>
  );
}
