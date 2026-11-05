#!/usr/bin/env python3
"""
AgriVision AI — Kaggle Agricultural Dataset Discovery Script
Searches the Kaggle API for crop disease, pest detection, and weed segmentation datasets,
inspecting licenses, availability, download sizes, and annotation formats.
"""

import os
import sys
import argparse
import yaml

if sys.stdout.encoding != 'utf-8':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except Exception:
        pass

SEARCH_TOPICS = [
    {"domain": "disease", "query": "plant disease classification PlantVillage", "module": "disease_detection"},
    {"domain": "disease", "query": "crop leaf disease detection", "module": "disease_detection"},
    {"domain": "pest", "query": "crop pest detection YOLO insect", "module": "pest_detection"},
    {"domain": "pest", "query": "IP102 insect pest", "module": "pest_detection"},
    {"domain": "weed", "query": "crop and weed detection bounding boxes", "module": "weed_detection"},
    {"domain": "weed", "query": "deepweeds weed detection", "module": "weed_detection"},
]

def check_kaggle_auth():
    has_env = "KAGGLE_USERNAME" in os.environ and "KAGGLE_KEY" in os.environ
    has_file = os.path.exists(os.path.expanduser("~/.kaggle/kaggle.json"))
    return has_env or has_file

def run_discovery():
    print("=" * 70)
    print("🌿 AgriVision AI — Kaggle Agricultural Dataset Discovery")
    print("=" * 70)

    auth_available = check_kaggle_auth()
    if not auth_available:
        print("ℹ️ Note: No Kaggle API credentials found in environment or ~/.kaggle/kaggle.json.")
        print("  Evaluating curated registry from 'data/config/kaggle_sources.yaml'.")

    # Load registry
    config_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), "data", "config", "kaggle_sources.yaml")
    if os.path.exists(config_path):
        with open(config_path, "r", encoding="utf-8") as f:
            registry = yaml.safe_load(f)
    else:
        registry = {"modules": {}}

    print(f"\nDiscovered Candidate Datasets Registered for AgriVision AI:")
    print("-" * 70)
    print(f"{'Module':<20} | {'Slug':<42} | {'License':<15} | {'Size'}")
    print("-" * 70)

    total_candidates = 0
    for mod_name, mod_info in registry.get("modules", {}).items():
        datasets = mod_info.get("datasets", [])
        for ds in datasets:
            total_candidates += 1
            size_str = f"{ds.get('download_size_gb', 0.0)} GB"
            print(f"{mod_name:<20} | {ds.get('slug', ''):<42} | {ds.get('license', 'Unknown'):<15} | {size_str}")

    print("-" * 70)
    print(f"Total curated agricultural dataset candidates: {total_candidates}")

    # If Kaggle API is authenticated, perform live API search
    if auth_available:
        try:
            from kaggle.api.kaggle_api_extended import KaggleApi
            api = KaggleApi()
            api.authenticate()
            print("\n🔍 Running live search across Kaggle Hub:")
            for topic in SEARCH_TOPICS:
                print(f"\n[Query]: '{topic['query']}' ({topic['domain']})")
                results = api.dataset_list(search=topic["query"], sort_by="hottest", page=1)
                for res in results[:3]:
                    print(f"  • {res.ref} | {res.size} | Upvotes: {res.voteCount} | Usability: {res.usabilityRating}")
        except Exception as e:
            print(f"⚠️ Kaggle API connection warning: {e}")

    print("\n✅ Dataset discovery complete.")

if __name__ == "__main__":
    run_discovery()
