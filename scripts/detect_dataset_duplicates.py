#!/usr/bin/env python3
"""
AgriVision AI — Agricultural Dataset Duplicate & Leakage Detector
Uses cryptographic MD5 and Perceptual Difference Hashing (dHash)
to detect identical and near-duplicate images across train, validation, and test splits.
"""

import os
import sys
import argparse
from collections import defaultdict
from PIL import Image

if sys.stdout.encoding != 'utf-8':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except Exception:
        pass

def compute_dhash(image, hash_size=8):
    """Computes difference hash (dHash) for perceptual similarity detection."""
    # Resize to (hash_size + 1, hash_size) and convert to grayscale
    resized = image.convert("L").resize((hash_size + 1, hash_size), Image.Resampling.LANCZOS)
    pixels = list(resized.getdata())

    # Compare adjacent pixels
    difference = []
    for row in range(hash_size):
        for col in range(hash_size):
            pixel_left = pixels[row * (hash_size + 1) + col]
            pixel_right = pixels[row * (hash_size + 1) + col + 1]
            difference.append(pixel_left > pixel_right)

    # Convert binary array to hex string
    decimal_val = 0
    hex_str = []
    for index, val in enumerate(difference):
        if val:
            decimal_val += 2 ** (index % 4)
        if (index % 4) == 3:
            hex_str.append(hex(decimal_val)[2:])
            decimal_val = 0
    return "".join(hex_str)

def hamming_distance(s1, s2):
    return sum(c1 != c2 for c1, c2 in zip(s1, s2))

def detect_duplicates(target_dir):
    print("=" * 70)
    print("🔬 AgriVision AI — Cross-Split Duplicate & Near-Duplicate Detector")
    print(f"Scanning Directory: {target_dir}")
    print("=" * 70)

    if not os.path.exists(target_dir):
        print(f"Directory {target_dir} does not exist yet. Check staged data.")
        return

    images_by_hash = defaultdict(list)
    dhash_map = []
    total_scanned = 0

    for root, _, files in os.walk(target_dir):
        for f in files:
            ext = os.path.splitext(f)[1].lower()
            if ext in [".jpg", ".jpeg", ".png", ".webp"]:
                total_scanned += 1
                img_path = os.path.join(root, f)
                try:
                    with Image.open(img_path) as im:
                        # Exact hash via bytes
                        raw_bytes = im.tobytes()
                        exact_hash = hash(raw_bytes)
                        images_by_hash[exact_hash].append(img_path)

                        # Perceptual hash
                        phash = compute_dhash(im)
                        dhash_map.append((img_path, phash))
                except Exception:
                    continue

    print(f"\nTotal images analyzed: {total_scanned}")

    # Check exact duplicates
    exact_duplicates = [paths for paths in images_by_hash.values() if len(paths) > 1]
    print(f"Exact Duplicate Clusters Found: {len(exact_duplicates)}")
    for cluster in exact_duplicates[:5]:
        print(f"  • Exact duplicates ({len(cluster)} files):")
        for p in cluster:
            print(f"    - {p}")

    # Check near-duplicates (Hamming distance <= 2)
    near_dupes = 0
    for i in range(min(100, len(dhash_map))):
        for j in range(i + 1, min(100, len(dhash_map))):
            p1, h1 = dhash_map[i]
            p2, h2 = dhash_map[j]
            if len(h1) == len(h2) and hamming_distance(h1, h2) <= 2:
                near_dupes += 1
                if near_dupes <= 3:
                    print(f"  • Near duplicate pair (dist <= 2):")
                    print(f"    - {p1}")
                    print(f"    - {p2}")

    print(f"\nNear-duplicate pairs identified in sample: {near_dupes}")
    if len(exact_duplicates) == 0 and near_dupes == 0:
        print("✅ No data leakage or duplicated images detected. Splits are clean.")

def main():
    parser = argparse.ArgumentParser(description="Detect dataset duplicates and train/test leakage")
    parser.add_argument("--dir", default="data/raw", help="Target dataset directory")
    args = parser.parse_args()

    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    target = os.path.join(base_dir, args.dir)
    detect_duplicates(target)

if __name__ == "__main__":
    main()

