import L from "leaflet";
import type { AlertLevel, Freshness } from "../../types/disaster";

export const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const HOUSE_SVG =
  '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/></svg>';

const WAVE_SVG =
  '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M2 8c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0"/><path d="M2 15c2.5-2 4.5-2 7 0s4.5 2 7 0 4.5-2 6 0"/></svg>';

const ALERT_SVG =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 2 20h20L12 3z"/><path d="M12 10v4"/><path d="M12 17h.01"/></svg>';

const RAIN_SVG =
  '<svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true"><path d="M12 2.5c-3 4.3-6 7.8-6 11a6 6 0 0 0 12 0c0-3.2-3-6.7-6-11z"/></svg>';

export function waterStationIcon(opts: {
  name: string;
  levelText: string;
  alert: AlertLevel;
  freshness: Freshness;
  selected: boolean;
}) {
  const cls = ["wl-marker", `alert-${opts.alert}`, `fresh-${opts.freshness}`, opts.selected ? "selected" : ""].join(" ");
  return L.divIcon({
    className: "disaster-div-icon",
    html: `<div class="${cls}"><span class="wl-pin">${WAVE_SVG}</span><span class="wl-label"><b>${escapeHtml(
      opts.name
    )}</b><em>${escapeHtml(opts.levelText)}</em></span></div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

const shelterIconCache = new Map<string, L.DivIcon>();
export function shelterIcon(selected: boolean, dimmed: boolean, rank?: number) {
  const key = `${selected}-${dimmed}-${rank ?? ""}`;
  let icon = shelterIconCache.get(key);
  if (!icon) {
    icon = L.divIcon({
      className: "disaster-div-icon",
      html: `<div class="shelter-marker${selected ? " selected" : ""}${dimmed ? " dimmed" : ""}">${HOUSE_SVG}${
        rank ? `<span class="shelter-rank">${rank}</span>` : ""
      }</div>`,
      iconSize: [30, 30],
      iconAnchor: [15, 15],
      popupAnchor: [0, -16],
    });
    shelterIconCache.set(key, icon);
  }
  return icon;
}

export const hazardIcon = L.divIcon({
  className: "disaster-div-icon",
  html: `<div class="hazard-marker">${ALERT_SVG}</div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 14],
  popupAnchor: [0, -14],
});

export function rainStationIcon(name: string, valueText: string) {
  return L.divIcon({
    className: "disaster-div-icon",
    html: `<div class="rain-marker"><span class="rain-pin">${RAIN_SVG}</span><span class="rain-label">${escapeHtml(
      name
    )} <b>${escapeHtml(valueText)}</b></span></div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

export const refPointIcon = L.divIcon({
  className: "disaster-div-icon",
  html: '<div class="ref-point-marker"><span></span></div>',
  iconSize: [22, 22],
  iconAnchor: [11, 11],
});

export function floodPointIcon(label: string | null, color: string | null) {
  return L.divIcon({
    className: "disaster-div-icon",
    html: `<div class="flood-point-marker"><span class="flood-point-dot"></span>${
      label
        ? `<span class="flood-point-label"><i style="background:${color ?? "transparent"}"></i>${escapeHtml(label)}</span>`
        : ""
    }</div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}
