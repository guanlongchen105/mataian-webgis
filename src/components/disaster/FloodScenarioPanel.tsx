import {
  FLOOD_DEPTH_LIST,
  FLOOD_DURATIONS,
  FLOOD_SCENARIOS,
  FLOOD_SCENARIO_CONFIGS,
  makeScenarioKey,
} from "../../config/floodScenarios";
import type { FloodDurationHours, FloodRainfallMm } from "../../types/disaster";

interface FloodScenarioPanelProps {
  enabled: boolean;
  onToggleEnabled: (enabled: boolean) => void;
  duration: FloodDurationHours;
  rainfall: FloodRainfallMm;
  onScenarioChange: (duration: FloodDurationHours, rainfall: FloodRainfallMm) => void;
  transparency: number;
  onTransparencyChange: (transparency: number) => void;
  loading: boolean;
  error: string | null;
  // 快捷套疊既有地籍與河川治理線（對應實作計畫第 2–3 頁操作流程）
  guangfuCadastralOn: boolean;
  fenglinCadastralOn: boolean;
  riverGovernanceOn: boolean;
  onToggleGuangfuCadastral: (on: boolean) => void;
  onToggleFenglinCadastral: (on: boolean) => void;
  onToggleRiverGovernance: (on: boolean) => void;
}

export default function FloodScenarioPanel({
  enabled,
  onToggleEnabled,
  duration,
  rainfall,
  onScenarioChange,
  transparency,
  onTransparencyChange,
  loading,
  error,
  guangfuCadastralOn,
  fenglinCadastralOn,
  riverGovernanceOn,
  onToggleGuangfuCadastral,
  onToggleFenglinCadastral,
  onToggleRiverGovernance,
}: FloodScenarioPanelProps) {
  const scenarioKey = makeScenarioKey(duration, rainfall);
  const currentConfig = FLOOD_SCENARIO_CONFIGS[scenarioKey];
  const availableRainfalls = FLOOD_SCENARIOS[duration];

  const handleDurationSelect = (nextDuration: FloodDurationHours) => {
    const validList = FLOOD_SCENARIOS[nextDuration] as readonly FloodRainfallMm[];
    const nextRain = validList.includes(rainfall)
      ? rainfall
      : validList[Math.min(1, validList.length - 1)];
    onScenarioChange(nextDuration, nextRain);
    if (!enabled) onToggleEnabled(true);
  };

  const handleRainfallSelect = (nextRain: FloodRainfallMm) => {
    onScenarioChange(duration, nextRain);
    if (!enabled) onToggleEnabled(true);
  };

  return (
    <div className="disaster-section">
      <div className="disaster-toggle-bar">
        <label className="disaster-switch-label">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => onToggleEnabled(e.target.checked)}
          />
          <span>顯示降雨情境淹水潛勢圖</span>
        </label>
        {loading && <span className="disaster-chip info">載入圖資中...</span>}
      </div>

      <div className="disaster-warning-box">
        <strong>重要限制說明：</strong>
        降雨型淹水潛勢圖為定量降雨水理模擬，<strong>並非馬太鞍溪堰塞湖潰決／溢流模擬</strong>，也不代表即時淹水災情。
      </div>

      <div className="disaster-control-group">
        <span className="disaster-label">1. 選擇降雨延時</span>
        <div className="disaster-pill-row">
          {FLOOD_DURATIONS.map((d) => (
            <button
              key={d}
              type="button"
              className={`disaster-pill${duration === d ? " active" : ""}`}
              onClick={() => handleDurationSelect(d)}
            >
              {d} 小時
            </button>
          ))}
        </div>
      </div>

      <div className="disaster-control-group">
        <span className="disaster-label">2. 選擇累積降雨量（共 10 種官方情境）</span>
        <div className="disaster-pill-row">
          {availableRainfalls.map((mm) => (
            <button
              key={mm}
              type="button"
              className={`disaster-pill${rainfall === mm ? " active" : ""}`}
              onClick={() => handleRainfallSelect(mm)}
            >
              {mm} mm
            </button>
          ))}
        </div>
      </div>

      <div className="disaster-control-group">
        <div className="disaster-slider-head">
          <label htmlFor="flood-transparency" className="disaster-label">
            3. 圖層透明度
          </label>
          <output htmlFor="flood-transparency">{transparency}%</output>
        </div>
        <input
          id="flood-transparency"
          type="range"
          min={0}
          max={85}
          step={5}
          value={transparency}
          disabled={!enabled}
          onChange={(e) => onTransparencyChange(Number(e.target.value))}
          className="disaster-range"
        />
      </div>

      {error && <div className="disaster-error-box">{error}</div>}

      <div className="disaster-legend-card">
        <div className="disaster-legend-title">官方淹水深度圖例（水利署色階）</div>
        <ul className="disaster-depth-list">
          {FLOOD_DEPTH_LIST.map((cls) => (
            <li key={cls.id}>
              <span className="depth-swatch" style={{ backgroundColor: cls.color }} />
              <span>{cls.label}</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="disaster-control-group">
        <span className="disaster-label">4. 快捷套疊既有圖資（核對宗地與河防）</span>
        <div className="disaster-check-stack">
          <label>
            <input
              type="checkbox"
              checked={riverGovernanceOn}
              onChange={(e) => onToggleRiverGovernance(e.target.checked)}
            />
            <span>河川治理線組（堤防用地範圍線、治理計畫線、背水堤）</span>
          </label>
          <label>
            <input
              type="checkbox"
              checked={guangfuCadastralOn}
              onChange={(e) => onToggleGuangfuCadastral(e.target.checked)}
            />
            <span>花蓮縣光復鄉地籍圖（需放大至 z ≥ 13）</span>
          </label>
          <label>
            <input
              type="checkbox"
              checked={fenglinCadastralOn}
              onChange={(e) => onToggleFenglinCadastral(e.target.checked)}
            />
            <span>花蓮縣鳳林鎮地籍圖（含地號，z ≥ 13）</span>
          </label>
        </div>
      </div>

      {currentConfig && (
        <div className="disaster-meta-note">
          <p>
            <strong>目前情境：</strong>
            {currentConfig.label}
          </p>
          <p>
            <strong>資料來源：</strong>
            {currentConfig.sourceName}
          </p>
          <p>
            <strong>產製版本：</strong>
            {currentConfig.generation}（{currentConfig.updatedYear}）
          </p>
          <p>{currentConfig.coverageNote}</p>
        </div>
      )}
    </div>
  );
}
