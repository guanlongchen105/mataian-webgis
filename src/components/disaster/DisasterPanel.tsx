import { useState } from "react";
import { AlertTriangle, CloudRain, ShieldAlert, Waves, X } from "lucide-react";
import type { EvacuationStaticBundle, HazardReportItem } from "../../services/shelterService";
import type {
  EvacuationRouteCollection,
  FloodDurationHours,
  FloodRainfallMm,
  RainfallWindowKey,
  RouteBlockageAlert,
  ShelterStatusRecord,
  StationWithLatest,
  WarningZoneCollection,
} from "../../types/disaster";
import EvacuationPanel from "./EvacuationPanel";
import FloodScenarioPanel from "./FloodScenarioPanel";
import MonitoringDashboard from "./MonitoringDashboard";

export type DisasterTabId = "flood" | "hydro" | "evacuation";

interface DisasterPanelProps {
  onClose: () => void;
  // 01 淹水潛勢
  floodEnabled: boolean;
  onToggleFlood: (on: boolean) => void;
  floodDuration: FloodDurationHours;
  floodRainfall: FloodRainfallMm;
  onFloodScenarioChange: (d: FloodDurationHours, r: FloodRainfallMm) => void;
  floodTransparency: number;
  onFloodTransparencyChange: (t: number) => void;
  floodLoading: boolean;
  floodError: string | null;
  guangfuCadastralOn: boolean;
  fenglinCadastralOn: boolean;
  riverGovernanceOn: boolean;
  onToggleGuangfuCadastral: (on: boolean) => void;
  onToggleFenglinCadastral: (on: boolean) => void;
  onToggleRiverGovernance: (on: boolean) => void;
  // 02 即時水情
  stations: StationWithLatest[];
  hydroLoading: boolean;
  hydroError: string | null;
  hydroNotice: string | null;
  hydroLastRefreshedAt: string | null;
  onRefreshHydro: () => void;
  showRainLayer: boolean;
  onToggleRainLayer: (on: boolean) => void;
  showWaterLayer: boolean;
  onToggleWaterLayer: (on: boolean) => void;
  rainWindow: RainfallWindowKey;
  onRainWindowChange: (key: RainfallWindowKey) => void;
  selectedStationId: string | null;
  onSelectStation: (id: string) => void;
  // 03 防災避難
  evacBundle: EvacuationStaticBundle;
  shelterStatusMap: Map<string, ShelterStatusRecord>;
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

export default function DisasterPanel(props: DisasterPanelProps) {
  const [activeTab, setActiveTab] = useState<DisasterTabId>("flood");

  const activeLayerCount = [
    props.floodEnabled,
    props.showRainLayer,
    props.showWaterLayer,
    props.showShelters,
    props.showRoutes,
    props.showAssemblyPoints,
    props.showWarningZones,
    props.showHazardBuffers,
    props.showNlscVerifyLayer,
  ].filter(Boolean).length;

  return (
    <aside className="disaster-panel" aria-label="災害防救面板">
      <header className="disaster-panel-head">
        <div className="disaster-head-title">
          <ShieldAlert size={18} />
          <h2>災害防救資訊模組</h2>
          {activeLayerCount > 0 && (
            <span className="disaster-active-badge">已套疊 {activeLayerCount} 層</span>
          )}
        </div>
        <button type="button" onClick={props.onClose} title="收合災害防救面板">
          <X size={18} />
        </button>
      </header>

      <nav className="disaster-subtabs" aria-label="災害防救功能分頁">
        <button
          type="button"
          className={activeTab === "flood" ? "active" : ""}
          onClick={() => setActiveTab("flood")}
        >
          <Waves size={15} />
          <span>01 淹水潛勢</span>
        </button>
        <button
          type="button"
          className={activeTab === "hydro" ? "active" : ""}
          onClick={() => setActiveTab("hydro")}
        >
          <CloudRain size={15} />
          <span>02 即時水情</span>
        </button>
        <button
          type="button"
          className={activeTab === "evacuation" ? "active" : ""}
          onClick={() => setActiveTab("evacuation")}
        >
          <AlertTriangle size={15} />
          <span>03 防災避難</span>
        </button>
      </nav>

      <div className="disaster-panel-body">
        {activeTab === "flood" && (
          <FloodScenarioPanel
            enabled={props.floodEnabled}
            onToggleEnabled={props.onToggleFlood}
            duration={props.floodDuration}
            rainfall={props.floodRainfall}
            onScenarioChange={props.onFloodScenarioChange}
            transparency={props.floodTransparency}
            onTransparencyChange={props.onFloodTransparencyChange}
            loading={props.floodLoading}
            error={props.floodError}
            guangfuCadastralOn={props.guangfuCadastralOn}
            fenglinCadastralOn={props.fenglinCadastralOn}
            riverGovernanceOn={props.riverGovernanceOn}
            onToggleGuangfuCadastral={props.onToggleGuangfuCadastral}
            onToggleFenglinCadastral={props.onToggleFenglinCadastral}
            onToggleRiverGovernance={props.onToggleRiverGovernance}
          />
        )}

        {activeTab === "hydro" && (
          <MonitoringDashboard
            stations={props.stations}
            loading={props.hydroLoading}
            error={props.hydroError}
            notice={props.hydroNotice}
            lastRefreshedAt={props.hydroLastRefreshedAt}
            onRefresh={props.onRefreshHydro}
            showRainLayer={props.showRainLayer}
            onToggleRainLayer={props.onToggleRainLayer}
            showWaterLayer={props.showWaterLayer}
            onToggleWaterLayer={props.onToggleWaterLayer}
            rainWindow={props.rainWindow}
            onRainWindowChange={props.onRainWindowChange}
            selectedStationId={props.selectedStationId}
            onSelectStation={props.onSelectStation}
            onFlyTo={props.onFlyTo}
          />
        )}

        {activeTab === "evacuation" && (
          <EvacuationPanel
            bundle={props.evacBundle}
            statusMap={props.shelterStatusMap}
            hazards={props.hazards}
            alertsByRoute={props.alertsByRoute}
            showShelters={props.showShelters}
            onToggleShelters={props.onToggleShelters}
            showAssemblyPoints={props.showAssemblyPoints}
            onToggleAssemblyPoints={props.onToggleAssemblyPoints}
            showRoutes={props.showRoutes}
            onToggleRoutes={props.onToggleRoutes}
            showWarningZones={props.showWarningZones}
            onToggleWarningZones={props.onToggleWarningZones}
            showHazardBuffers={props.showHazardBuffers}
            onToggleHazardBuffers={props.onToggleHazardBuffers}
            showNlscVerifyLayer={props.showNlscVerifyLayer}
            onToggleNlscVerifyLayer={props.onToggleNlscVerifyLayer}
            townshipFilter={props.townshipFilter}
            onTownshipFilterChange={props.onTownshipFilterChange}
            vulnerableOnly={props.vulnerableOnly}
            onVulnerableOnlyChange={props.onVulnerableOnlyChange}
            keywordFilter={props.keywordFilter}
            onKeywordFilterChange={props.onKeywordFilterChange}
            userLocation={props.userLocation}
            onLocateUser={props.onLocateUser}
            isLocating={props.isLocating}
            onFlyTo={props.onFlyTo}
            onImportCustomRoutes={props.onImportCustomRoutes}
            onImportCustomZones={props.onImportCustomZones}
          />
        )}
      </div>
    </aside>
  );
}
