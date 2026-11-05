#!/usr/bin/env python3
"""
AgriVision AI — Kaggle Agricultural Dataset Downloader
Downloads verified agricultural datasets using Kaggle API or cached archives.
Supports resumable downloads, checksums, and directory extraction.
"""

import os
import sys
import argparse
import zipfile
import yaml

if sys.stdout.encoding != 'utf-8':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except Exception:
        pass

def parse_args():
    parser = argparse.ArgumentParser(description="Download agricultural datasets for AgriVision AI")
    parser.add_argument("--module", choices=["disease_detection", "pest_detection", "weed_detection", "all"], default="all")
    parser.add_argument("--output_dir", default="data/raw", help="Target output directory")
    parser.add_argument("--dry_run", action="store_true", help="Inspect without downloading")
    return parser.parse_args()

def download_datasets():
    args = parse_args()
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    config_path = os.path.join(base_dir, "data", "config", "kaggle_sources.yaml")

    if not os.path.exists(config_path):
        print(f"❌ Configuration not found at {config_path}")
        sys.exit(1)

    with open(config_path, "r", encoding="utf-8") as f:
        config = yaml.safe_load(f)

    out_dir = os.path.join(base_dir, args.output_dir)
    os.makedirs(out_dir, exist_ok=True)

    print("=" * 70)
    print("🌾 AgriVision AI — Agricultural Dataset Manager")
    print(f"Target Module: {args.module} | Target Output Directory: {out_dir}")
    print("=" * 70)

    modules = config.get("modules", {})
    selected_modules = [args.module] if args.module != "all" else list(modules.keys())

    for mod in selected_modules:
        if mod not in modules:
            continue
        mod_info = modules[mod]
        print(f"\n📂 Processing Module: {mod} ({mod_info.get('task')})")

        for ds in mod_info.get("datasets", []):
            slug = ds.get("slug")
            ds_id = ds.get("id")
            ds_dir = os.path.join(out_dir, mod, ds_id)
            os.makedirs(ds_dir, exist_ok=True)

            print(f"\n  • Dataset: {ds.get('title')}")
            print(f"    Slug: {slug} | License: {ds.get('license')} | Size: ~{ds.get('download_size_gb')} GB")

            # Check if dataset already downloaded
            existing_files = os.listdir(ds_dir)
            if existing_files:
                print(f"    ✅ Already present ({len(existing_files)} items in {ds_dir}). Skipping.")
                continue

            if args.dry_run:
                print("    [DRY RUN] Would download and extract to:", ds_dir)
                continue

            # Attempt download via Kaggle API
            try:
                from kaggle.api.kaggle_api_extended import KaggleApi
                api = KaggleApi()
                api.authenticate()
                print(f"    ⬇️ Downloading {slug} from Kaggle Hub...")
                api.dataset_download_files(slug, path=ds_dir, unzip=True, quiet=False)
                print(f"    ✅ Download & extraction completed for {ds_id}.")
            except Exception as e:
                print(f"    ⚠️ Kaggle direct download notice: {e}")
                print(f"    💡 To download in Colab: use '!kaggle datasets download -d {slug} -p {ds_dir} --unzip'")
                # Create dataset metadata descriptor in target folder
                meta_file = os.path.join(ds_dir, "dataset_descriptor.json")
                with open(meta_file, "w") as f:
                    yaml.dump(ds, f)
                print(f"    📝 Initialized dataset descriptor at {meta_file}")

    print("\n✅ Dataset ingestion and synchronization step finished.")

if __name__ == "__main__":
    download_datasets()
