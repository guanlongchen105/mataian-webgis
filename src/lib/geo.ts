// 防災模組用到的距離計算與臺灣時間格式

const EARTH_RADIUS_M = 6371008.8;
const toRad = (deg: number) => (deg * Math.PI) / 180;

/** 兩點的大圓直線距離（公尺）。不是道路行程距離 */
export function straightDistance(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

export const formatMeters = (m: number) =>
  m < 1000 ? `${Math.round(m / 10) * 10} 公尺` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} 公里`;

/** 把沒有時區的官方時間字串（臺灣時間）轉成 Date */
export function parseTaipeiTime(value: string): Date | null {
  if (!value) return null;
  const s = value.trim().replace(" ", "T");
  const hasZone = /([+-]\d{2}:?\d{2}|Z)$/.test(s);
  const d = new Date(hasZone ? s : `${s}+08:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

const TPE = "Asia/Taipei";

/** 例：12/16 10:30 */
export const formatTaipeiShort = (d: Date) =>
  new Intl.DateTimeFormat("zh-TW", {
    timeZone: TPE,
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);

/** 例：10:30 */
export const formatTaipeiTime = (d: Date) =>
  new Intl.DateTimeFormat("zh-TW", { timeZone: TPE, hour: "2-digit", minute: "2-digit", hour12: false }).format(d);

/** 例：15 時（圖表座標軸） */
export const formatTaipeiHour = (d: Date) =>
  `${new Intl.DateTimeFormat("zh-TW", { timeZone: TPE, hour: "numeric", hour12: false }).format(d).replace(/\D/g, "")} 時`;

/** 例：3 分鐘前、2 小時前 */
export function formatAgo(d: Date, now = new Date()): string {
  const min = Math.max(0, Math.round((now.getTime() - d.getTime()) / 60000));
  if (min < 1) return "剛剛";
  if (min < 60) return `${min} 分鐘前`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${h} 小時前`;
  return `${Math.floor(h / 24)} 天前`;
}

export const minutesSince = (d: Date, now = new Date()) => (now.getTime() - d.getTime()) / 60000;
