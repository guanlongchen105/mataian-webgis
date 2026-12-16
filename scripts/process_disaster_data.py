"""
馬太鞍溪 WebGIS 災害防救模組圖資前處理腳本
對應《馬太鞍溪 WebGIS 防災功能擴充實作計畫》scripts/process_disaster_data.py

功能：
1. 將經濟部水利署花蓮縣第三代淹水潛勢圖（105 年 12 月製作，10 種定量降雨情境 SHP，EPSG:3826）
   裁切至光復鄉、鳳林鎮、萬榮鄉研究區範圍，排除未達官方圖例門檻之 <0.3m (GRIDCODE=1)，
   轉換為 EPSG:4326 GeoJSON 輸出至 public/disaster/flood/。
2. 將內政部消防署「避難收容處所點位檔」（data.gov.tw dataset 73242）篩選花蓮縣光復鄉、鳳林鎮、萬榮鄉，
   轉換為 EPSG:4326 GeoJSON 輸出至 public/disaster/shelters.geojson。
3. 初始化官方疏散路線、集合點、警戒區之標準 GeoJSON 結構檔（待地方政府最新版計畫核對匯入）與 metadata.json。
"""

from __future__ import annotations

import argparse
import csv
import io
import json
import os
from datetime import datetime, timezone
from pathlib import Path

import geopandas as gpd
from shapely.geometry import box, mapping
import requests

# 研究區裁切範圍（涵蓋萬榮鄉、鳳林鎮、光復鄉聚落與花蓮溪／馬太鞍溪／萬里溪流域平原及山麓帶，WGS84）
STUDY_BBOX_WGS84 = (121.32, 23.48, 121.54, 23.84)

SCENARIO_MAP = {
    "06h150r": ("6h_150mm", 6, 150),
    "06h250r": ("6h_250mm", 6, 250),
    "06h350r": ("6h_350mm", 6, 350),
    "12h200r": ("12h_200mm", 12, 200),
    "12h300r": ("12h_300mm", 12, 300),
    "12h400r": ("12h_400mm", 12, 400),
    "24h200r": ("24h_200mm", 24, 200),
    "24h350r": ("24h_350mm", 24, 350),
    "24h500r": ("24h_500mm", 24, 500),
    "24h650r": ("24h_650mm", 24, 650),
}

SHELTER_CSV_URL = (
    "https://opdadm.moi.gov.tw/api/v1/no-auth/resource/api/dataset/"
    "ED6CF735-6C03-4573-A882-72C1BEC799CB/resource/54550E2F-4567-4C8F-BD2E-E54E9D0386B8/download"
)


def round_coords(obj):
    if isinstance(obj, (float, int)):
        return round(float(obj), 6)
    if isinstance(obj, (list, tuple)):
        return [round_coords(x) for x in obj]
    return obj


def process_flood_shapefiles(shp_dir: Path, out_flood_dir: Path) -> dict[str, int]:
    out_flood_dir.mkdir(parents=True, exist_ok=True)

    # 建立 WGS84 裁切框並投影至 EPSG:3826
    clip_gdf_wgs = gpd.GeoDataFrame(geometry=[box(*STUDY_BBOX_WGS84)], crs="EPSG:4326")
    clip_gdf_3826 = clip_gdf_wgs.to_crs("EPSG:3826")
    clip_box_3826 = clip_gdf_3826.geometry.iloc[0]

    counts: dict[str, int] = {}

    for stem, (key, hours, mm) in SCENARIO_MAP.items():
        shp_path = shp_dir / f"{stem}.shp"
        if not shp_path.exists():
            raise FileNotFoundError(f"找不到淹水潛勢圖 Shapefile: {shp_path}")

        gdf = gpd.read_file(shp_path)
        if gdf.crs is None:
            gdf = gdf.set_crs("EPSG:3826")
        else:
            gdf = gdf.to_crs("EPSG:3826")

        # 依水利署官方圖例：僅保留 >= 0.3m 之五級淹水深度 (GRIDCODE 2..6)
        gdf = gdf[gdf["GRIDCODE"] >= 2].copy()

        # 裁切至研究區範圍並做極輕微拓樸簡化（1.5 公尺容差，大幅減少頂點數且不改變街廓精度）
        clipped = gpd.clip(gdf, clip_box_3826)
        clipped = clipped[~clipped.geometry.is_empty & clipped.geometry.notna()].copy()
        clipped["geometry"] = clipped.geometry.simplify(1.5, preserve_topology=True)
        clipped_wgs = clipped.to_crs("EPSG:4326")

        # 拆解或保留每個深度等級要素
        features = []
        for _, row in clipped_wgs.sort_values("GRIDCODE").iterrows():
            geom = mapping(row.geometry)
            geom["coordinates"] = round_coords(geom["coordinates"])
            grid_code = int(row["GRIDCODE"])
            depth_label = str(row["type"]).strip()
            features.append(
                {
                    "type": "Feature",
                    "properties": {
                        "scenario_key": key,
                        "duration_hours": hours,
                        "rainfall_mm": mm,
                        "grid_code": grid_code,
                        "depth_range": depth_label,
                        "source": "經濟部水利署第三代淹水潛勢圖（105年12月製作）",
                    },
                    "geometry": geom,
                }
            )

        out_file = out_flood_dir / f"{key}.geojson"
        with open(out_file, "w", encoding="utf-8") as f:
            json.dump({"type": "FeatureCollection", "features": features}, f, ensure_ascii=False, separators=(",", ":"))

        size_kb = out_file.stat().st_size / 1024
        counts[key] = len(features)
        print(f"  [Flood] {key}.geojson -> {len(features)} depth classes ({size_kb:.1f} KB)")

    return counts


def process_shelters(out_dir: Path) -> int:
    resp = requests.get(SHELTER_CSV_URL, timeout=60)
    resp.raise_for_status()
    raw = resp.content
    text = None
    for enc in ("utf-8-sig", "utf-8", "cp950", "big5"):
        try:
            text = raw.decode(enc)
            break
        except UnicodeDecodeError:
            continue
    if text is None:
        raise RuntimeError("無法解碼消防署避難收容處所 CSV")

    reader = csv.DictReader(io.StringIO(text))
    features = []
    target_towns = ("光復鄉", "鳳林鎮", "萬榮鄉")

    for row in reader:
        county_town = (row.get("縣市及鄉鎮市區") or "").strip()
        if "花蓮縣" not in county_town:
            continue
        town = next((t for t in target_towns if t in county_town), None)
        if not town:
            continue

        try:
            lon = round(float((row.get("經度") or "").strip()), 6)
            lat = round(float((row.get("緯度") or "").strip()), 6)
        except ValueError:
            continue

        if not (120.0 <= lon <= 122.5 and 22.0 <= lat <= 25.5):
            continue

        seq = (row.get("序號") or "").strip()
        cap_raw = (row.get("預計收容人數") or "").strip()
        capacity = int(cap_raw) if cap_raw.isdigit() else None
        disasters = [
            d.strip()
            for d in (row.get("適用災害類別") or "").replace("、", ",").split(",")
            if d.strip()
        ]

        features.append(
            {
                "type": "Feature",
                "properties": {
                    "shelter_id": f"nfa-{seq}" if seq else f"nfa-{town}-{len(features)+1}",
                    "official_seq": seq,
                    "name": (row.get("避難收容處所名稱") or "").strip(),
                    "county_town": county_town,
                    "township": town,
                    "village": (row.get("村里") or "").strip(),
                    "address": (row.get("避難收容處所地址") or "").strip(),
                    "target_villages": (row.get("預計收容村里") or "").strip(),
                    "capacity": capacity,
                    "disaster_types": disasters,
                    "manager_name": (row.get("管理人姓名") or "").strip(),
                    "manager_phone": (row.get("管理人電話") or "").strip(),
                    "indoor": (row.get("室內") or "").strip() == "是",
                    "outdoor": (row.get("室外") or "").strip() == "是",
                    "accessible_for_vulnerable": (row.get("適合避難弱者安置") or "").strip() == "是",
                    "source": "內政部消防署避難收容處所點位檔（政府資料開放平臺 dataset/73242）",
                    "plan_version": "消防署公開點位檔（待與花蓮縣政府／鄉鎮公所最新版堰塞湖收容計畫複核）",
                    "verified_status": "official_open_data",
                },
                "geometry": {
                    "type": "Point",
                    "coordinates": [lon, lat],
                },
            }
        )

    out_path = out_dir / "shelters.geojson"
    with open(out_path, "w", encoding="utf-8") as f:
        json.dump({"type": "FeatureCollection", "features": features}, f, ensure_ascii=False, indent=2)

    print(f"  [Shelters] shelters.geojson -> {len(features)} features")
    return len(features)


def init_pending_official_files(out_dir: Path, shelter_count: int) -> None:
    empty_fc = {"type": "FeatureCollection", "features": []}
    for fname in ("assembly_points.geojson", "evacuation_routes.geojson", "warning_zones.geojson"):
        fpath = out_dir / fname
        if not fpath.exists():
            with open(fpath, "w", encoding="utf-8") as f:
                json.dump(empty_fc, f, ensure_ascii=False, indent=2)

    metadata = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "disclaimer": (
            "本模組整合政府公開防救災圖資與即時觀測，僅供防災規劃與資訊參考。"
            "降雨型淹水潛勢圖並非堰塞湖潰決／溢流模擬，亦不代表即時實際淹水範圍；"
            "實際災害發生時請一律以中央、花蓮縣政府及鄉鎮公所最新撤離指示為準。"
        ),
        "datasets": {
            "floodPotential": {
                "source": "經濟部水利署（政府資料開放平臺 dataset/25766，花蓮縣 207-16.7z）",
                "generation": "第三代淹水潛勢圖（SOBEK 定量降雨水理模擬）",
                "year": "2016-12（民國105年12月製作，水工構造物採105年6月前完工資料）",
                "wmtsTestedAt": "2026-12-16",
                "wmtsPublicAvailable": False,
                "notes": (
                    "經實測國土測繪圖資服務雲公開 WMTS（GetCapabilities 共 225 圖層）未開放淹水潛勢圖層，"
                    "故依實作計畫備援策略改採水利署官方花蓮縣原始 Shapefile 裁切研究區（光復、鳳林、萬榮）並轉為 EPSG:4326 GeoJSON。"
                ),
            },
            "shelters": {
                "source": "內政部消防署避難收容處所點位檔（data.gov.tw dataset/73242）",
                "datasetUrl": "https://data.gov.tw/dataset/73242",
                "count": shelter_count,
                "townships": ["光復鄉", "鳳林鎮", "萬榮鄉"],
                "notes": "平時無中央／地方應變中心開設通報時，開設狀態依規範顯示「未確認」（不代表關閉）。",
            },
            "evacuationPlan": {
                "status": "awaiting_official_confirmation",
                "notes": (
                    "地方公所既有疏散地圖可能早於 2025/09/23 馬太鞍溪堰塞湖溢流災害；"
                    "依實作計畫規範，未向花蓮縣政府及光復鄉公所確認最新版堰塞湖疏散收容計畫前，"
                    "不內建未查核之舊版路線當作正式官方撤離指引。系統已支援匯入經查核之官方路線／警戒區 GeoJSON。"
                ),
                "officialLinks": [
                    {"label": "國家災害防救科技中心 3D 災害潛勢地圖", "url": "https://dmap.ncdr.nat.gov.tw/"},
                    {"label": "經濟部水利署防災資訊服務網", "url": "https://fhy.wra.gov.tw/"},
                    {"label": "花蓮縣光復鄉公所防災專區", "url": "https://www.guangfu.gov.tw/"},
                    {"label": "內政部消防署全民防災 e 點通", "url": "https://bear.emic.gov.tw/"},
                ],
            },
        },
    }

    with open(out_dir / "metadata.json", "w", encoding="utf-8") as f:
        json.dump(metadata, f, ensure_ascii=False, indent=2)


def main() -> None:
    parser = argparse.ArgumentParser(description="產製馬太鞍溪 WebGIS 災害防救模組靜態圖資")
    parser.add_argument(
        "--flood-shp-dir",
        required=True,
        help="水利署花蓮縣淹水潛勢圖 SHP 資料夾路徑（含 06h150r.shp ~ 24h650r.shp）",
    )
    parser.add_argument(
        "--out-dir",
        default=str(Path(__file__).resolve().parent.parent / "public" / "disaster"),
        help="輸出資料夾（預設 public/disaster）",
    )
    args = parser.parse_args()

    shp_dir = Path(args.flood_shp_dir)
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    print("1. 裁切並轉換 10 種官方淹水潛勢情境...")
    process_flood_shapefiles(shp_dir, out_dir / "flood")

    print("2. 下載並篩選消防署避難收容處所點位...")
    shelter_count = process_shelters(out_dir)

    print("3. 寫入標準疏散圖資結構與 metadata.json...")
    init_pending_official_files(out_dir, shelter_count)
    print("完成！")


if __name__ == "__main__":
    main()
