// 災害防救模組的資料前處理：下載官方開放資料，篩選研究區，轉成網站使用的檔案。
//
//   node scripts/process_disaster_data.mjs
//
// 輸出：
//   public/disaster/shelters.geojson      消防署「避難收容處所點位檔」中光復鄉、鳳林鎮、萬榮鄉的收容處所
//   src/config/waterStations.json         水利署「河川水位測站站況」中研究區的水位站（座標由 TWD97 轉 WGS84）
//
// 收容處所的管理人姓名與電話屬個人資料，不寫進網站。
// 官方資料隨時可能更新，重新執行本腳本即可取得最新版本；地方政府的最新收容計畫仍須另行核對。

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const SHELTER_CSV_URL =
  "https://opdadm.moi.gov.tw/api/v1/no-auth/resource/api/dataset/ED6CF735-6C03-4573-A882-72C1BEC799CB/resource/54550E2F-4567-4C8F-BD2E-E54E9D0386B8/download";
const SHELTER_DATASET_PAGE = "https://data.gov.tw/dataset/73242";
const WRA_STATION_URL = "https://opendata.wra.gov.tw/api/v2/c4acc691-7416-40ca-9464-292c0c00da92?format=JSON";

const TOWNS = ["光復鄉", "鳳林鎮", "萬榮鄉"];

// 研究區的水位站：馬太鞍溪、萬里溪、花蓮溪中下游及萬榮鄉富源溪。別名是同一站的其他傳輸設備代碼
const WATER_STATIONS = [
  { id: "2420H036", aliases: ["2420H36C", "2420H36A"], role: "馬太鞍溪下游（台 9 線馬鞍溪橋）" },
  { id: "2420H037", aliases: ["2420H37A"], role: "萬里溪下游，鳳林鎮長橋里" },
  { id: "2420H043", aliases: [], role: "花蓮溪中游，鳳林鎮" },
  { id: "2420H046", aliases: [], role: "花蓮溪下游，壽豐鄉" },
  { id: "2420H018", aliases: [], role: "壽豐溪，壽豐鄉溪口村" },
  { id: "2370H019", aliases: [], role: "富源溪，萬榮鄉馬遠村" },
];

/** 解析 CSV（處理雙引號內的逗號與換行） */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((v) => v.trim() !== ""));
}

/** TWD97 TM2（EPSG:3826，中央經線 121°E）轉 WGS84 經緯度 */
function twd97ToWgs84(x, y) {
  const a = 6378137.0;
  const f = 1 / 298.257222101;
  const b = a * (1 - f);
  const k0 = 0.9999;
  const lon0 = (121 * Math.PI) / 180;
  const e2 = 1 - (b * b) / (a * a);
  const ep2 = e2 / (1 - e2);
  const xx = x - 250000;
  const M = y / k0;
  const mu = M / (a * (1 - e2 / 4 - (3 * e2 * e2) / 64 - (5 * e2 ** 3) / 256));
  const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
  const fp =
    mu +
    ((3 * e1) / 2 - (27 * e1 ** 3) / 32) * Math.sin(2 * mu) +
    ((21 * e1 ** 2) / 16 - (55 * e1 ** 4) / 32) * Math.sin(4 * mu) +
    ((151 * e1 ** 3) / 96) * Math.sin(6 * mu) +
    ((1097 * e1 ** 4) / 512) * Math.sin(8 * mu);
  const sin = Math.sin(fp);
  const cos = Math.cos(fp);
  const tan = Math.tan(fp);
  const C1 = ep2 * cos * cos;
  const T1 = tan * tan;
  const R1 = (a * (1 - e2)) / Math.pow(1 - e2 * sin * sin, 1.5);
  const N1 = a / Math.sqrt(1 - e2 * sin * sin);
  const D = xx / (N1 * k0);
  const lat =
    fp -
    ((N1 * tan) / R1) *
      (D ** 2 / 2 -
        ((5 + 3 * T1 + 10 * C1 - 4 * C1 ** 2 - 9 * ep2) * D ** 4) / 24 +
        ((61 + 90 * T1 + 298 * C1 + 45 * T1 ** 2 - 252 * ep2 - 3 * C1 ** 2) * D ** 6) / 720);
  const lon =
    lon0 +
    (D - ((1 + 2 * T1 + C1) * D ** 3) / 6 + ((5 - 2 * C1 + 28 * T1 - 3 * C1 ** 2 + 8 * ep2 + 24 * T1 ** 2) * D ** 5) / 120) / cos;
  return { lat: (lat * 180) / Math.PI, lng: (lon * 180) / Math.PI };
}

const round = (n, digits = 6) => Math.round(n * 10 ** digits) / 10 ** digits;
const numOrNull = (v) => {
  const n = Number(String(v ?? "").trim());
  return String(v ?? "").trim() !== "" && Number.isFinite(n) ? n : null;
};
const splitList = (v) =>
  String(v ?? "")
    .split(/[,，、;；.．\s]+/)
    .map((s) => s.trim())
    .filter(Boolean);

// 部分政府網站未提供完整憑證鏈，Node 可能無法驗證而下載失敗。
// 這時先用瀏覽器下載檔案，再以參數指定本機路徑：
//   node scripts/process_disaster_data.mjs --shelter-csv 下載的.csv --wra-stations 下載的.json
const argPath = (name) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : null;
};

async function fetchText(url, localPath) {
  if (localPath) return readFile(resolve(localPath), "utf8");
  const res = await fetch(url, { headers: { "User-Agent": "mataian-webgis-data-script" } });
  if (!res.ok) throw new Error(`${url} → HTTP ${res.status}`);
  return res.text();
}

async function buildShelters(today) {
  const text = (await fetchText(SHELTER_CSV_URL, argPath("--shelter-csv"))).replace(/^﻿/, "");
  const [header, ...rows] = parseCsv(text);
  const col = (name) => {
    const i = header.findIndex((h) => h.trim() === name);
    if (i < 0) throw new Error(`收容處所 CSV 找不到欄位「${name}」，官方格式可能已變更`);
    return i;
  };
  const C = {
    no: col("序號"),
    area: col("縣市及鄉鎮市區"),
    village: col("村里"),
    address: col("避難收容處所地址"),
    lng: col("經度"),
    lat: col("緯度"),
    name: col("避難收容處所名稱"),
    served: col("預計收容村里"),
    capacity: col("預計收容人數"),
    hazards: col("適用災害類別"),
    indoor: col("室內"),
    outdoor: col("室外"),
    vulnerable: col("適合避難弱者安置"),
  };

  const features = [];
  for (const r of rows) {
    const area = r[C.area]?.trim() ?? "";
    const town = TOWNS.find((t) => area === `花蓮縣${t}`);
    if (!town) continue;
    const lat = numOrNull(r[C.lat]);
    const lng = numOrNull(r[C.lng]);
    // 座標缺漏或明顯落在研究區外的資料不放上地圖，留待人工核對
    if (lat === null || lng === null || lat < 23.3 || lat > 24.0 || lng < 121.1 || lng > 121.7) {
      console.warn(`略過座標異常的收容處所：${r[C.name]}（${lat}, ${lng}）`);
      continue;
    }
    const village = r[C.village]?.trim() ?? "";
    features.push({
      type: "Feature",
      geometry: { type: "Point", coordinates: [round(lng), round(lat)] },
      properties: {
        id: `nfa-${r[C.no].trim()}`,
        name: r[C.name].trim(),
        town,
        village,
        address: `花蓮縣${town}${village}${r[C.address].trim()}`,
        capacity: numOrNull(r[C.capacity]),
        served_villages: splitList(r[C.served]),
        hazards: splitList(r[C.hazards]),
        indoor: r[C.indoor].trim() === "是",
        outdoor: r[C.outdoor].trim() === "是",
        vulnerable_friendly: r[C.vulnerable].trim() === "是",
        source: "內政部消防署 避難收容處所點位檔",
        source_url: SHELTER_DATASET_PAGE,
        fetched_at: today,
        verified_at: null,
        open_status: "未確認",
      },
    });
  }
  features.sort((a, b) =>
    a.properties.town === b.properties.town
      ? a.properties.village.localeCompare(b.properties.village, "zh-Hant")
      : TOWNS.indexOf(a.properties.town) - TOWNS.indexOf(b.properties.town)
  );
  return {
    type: "FeatureCollection",
    metadata: {
      title: "避難收容處所（光復鄉、鳳林鎮、萬榮鄉）",
      source: "內政部消防署 避難收容處所點位檔",
      source_url: SHELTER_DATASET_PAGE,
      fetched_at: today,
      note: "開設狀態未介接，一律標示「未確認」；未確認不代表關閉。已移除管理人姓名與電話。須與地方政府最新版收容計畫核對。",
    },
    features,
  };
}

async function buildWaterStations(today) {
  const list = JSON.parse((await fetchText(WRA_STATION_URL, argPath("--wra-stations"))).replace(/^﻿/, ""));
  return WATER_STATIONS.map((cfg) => {
    const s = list.find((row) => row.basinidentifier === cfg.id);
    if (!s) throw new Error(`水位站清單找不到 ${cfg.id}`);
    const [x, y] = String(s.locationbytwd97_xy).trim().split(/\s+/).map(Number);
    const { lat, lng } = twd97ToWgs84(x, y);
    return {
      id: cfg.id,
      aliases: cfg.aliases,
      name: s.observatoryname,
      river: s.rivername,
      address: s.locationaddress,
      role: cfg.role,
      lat: round(lat),
      lng: round(lng),
      twd97: [x, y],
      alert1: numOrNull(s.alertlevel1),
      alert2: numOrNull(s.alertlevel2),
      alert3: numOrNull(s.alertlevel3),
      zeroElevation: numOrNull(s.elevationofwaterlevelzeropoint),
      status: s.observationstatus,
      fetchedAt: today,
    };
  });
}

const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Taipei" });

const shelters = await buildShelters(today);
await mkdir(resolve(ROOT, "public/disaster"), { recursive: true });
await writeFile(resolve(ROOT, "public/disaster/shelters.geojson"), JSON.stringify(shelters, null, 1) + "\n");
console.log(`收容處所：${shelters.features.length} 處 → public/disaster/shelters.geojson`);

const stations = await buildWaterStations(today);
await writeFile(resolve(ROOT, "src/config/waterStations.json"), JSON.stringify(stations, null, 2) + "\n");
for (const s of stations) {
  console.log(`水位站 ${s.id} ${s.name}：${s.lat}, ${s.lng}；警戒 ${s.alert1 ?? "-"} / ${s.alert2 ?? "-"}`);
}
