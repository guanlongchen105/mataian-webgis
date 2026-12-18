import { BookOpen, Info, Map, MapPinned, ShieldAlert, type LucideIcon } from "lucide-react";

export type AppMode = "query" | "report" | "story" | "disaster";

const MODES: { id: AppMode; label: string; short: string; icon: LucideIcon }[] = [
  { id: "query", label: "查詢模式", short: "查詢", icon: Map },
  { id: "disaster", label: "災害防救", short: "防災", icon: ShieldAlert },
  { id: "report", label: "回報災情", short: "回報", icon: MapPinned },
  { id: "story", label: "故事地圖", short: "故事", icon: BookOpen },
];

type AppHeaderProps = {
  mode: AppMode;
  onModeChange: (mode: AppMode) => void;
  onOpenAbout: () => void;
  loading: boolean;
};

export default function AppHeader({ mode, onModeChange, onOpenAbout, loading }: AppHeaderProps) {
  return (
    <header className="app-header">
      <div className="app-brand">
        <span className="app-brand-mark" aria-hidden="true">
          <svg viewBox="0 0 32 32" width="30" height="30">
            <rect width="32" height="32" rx="3" fill="#FEA900" />
            <path d="M5 20c3-3 5.5-3 8.5 0s5.5 3 8.5 0 4.5-3 6 0" fill="none" stroke="#000" strokeWidth="2.6" strokeLinecap="round" />
            <path d="M8 13.5 13 8l4 4.5 3-3 4.5 4.5" fill="none" stroke="#000" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <h1 className="app-header-title">
          <span className="title-full">花蓮馬太鞍溪堰塞湖災害參與式地圖</span>
          <span className="title-short">馬太鞍溪災害參與式地圖</span>
          <span className="app-header-sub">Fata'an WebGIS・光復鄉 鳳林鎮 萬榮鄉</span>
        </h1>
      </div>

      <nav className="mode-tabs" aria-label="模式">
        {MODES.map(({ id, label, short, icon: Icon }) => (
          <button
            key={id}
            type="button"
            className={`mode-tab${mode === id ? " active" : ""}${id === "disaster" ? " is-disaster" : ""}`}
            aria-pressed={mode === id}
            aria-label={label}
            onClick={() => onModeChange(id)}
          >
            <Icon size={16} aria-hidden="true" />
            <span className="mode-label-full" aria-hidden="true">{label}</span>
            <span className="mode-label-short" aria-hidden="true">{short}</span>
          </button>
        ))}
      </nav>

      <div className="app-header-right">
        {loading && <span className="header-loading-text">資料載入中…</span>}
        <button type="button" className="header-link" onClick={onOpenAbout}>
          <Info size={16} aria-hidden="true" />
          關於
        </button>
      </div>
    </header>
  );
}
