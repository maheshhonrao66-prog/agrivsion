#!/usr/bin/env python3
"""
AgriVision AI — Agricultural Dataset Inspector
Analyzes image datasets, checks for corrupt or unreadable files,
verifies resolutions, channel orders, and computes class balance statistics.
"""

import os
import sys
import argparse
from collections import Counter
from PIL import Image

def parse_args():
    parser = argparse.ArgumentParser(description="Inspect dataset integrity and class distribution")
    parser.add_argument("--data_dir", default="data/raw", help="Path to raw or processed data directory")
    return parser.parse_args()

def inspect_directory(dir_path):
    print(f"\n🔍 Inspecting directory: {dir_path}")
    if not os.path.exists(dir_path):
        print(f"Directory {dir_path} does not exist yet.")
        return

    class_counts = Counter()
    corrupt_count = 0
    total_images = 0
    resolutions = []

    for root, dirs, files in os.walk(dir_path):
        for f in files:
            ext = os.path.splitext(f)[1].lower()
            if ext in [".jpg", ".jpeg", ".png", ".webp", ".bmp"]:
                total_images += 1
                img_path = os.path.join(root, f)
                class_name = os.path.basename(root)
                class_counts[class_name] += 1

                try:
                    with Image.open(img_path) as im:
                        im.verify()
                    with Image.open(img_path) as im:
                        resolutions.append(im.size)
                except Exception:
                    corrupt_count += 1

    print(f"  • Total Images Found: {total_images}")
    print(f"  • Corrupt / Invalid Files: {corrupt_count}")
    print(f"  • Distinct Classes Identified: {len(class_counts)}")

    if class_counts:
        print("\n  Class Distribution (Top 10):")
        for cls, count in class_counts.most_common(10):
            pct = (count / total_images) * 100 if total_images > 0 else 0
            print(f"    - {cls:<35}: {count:>5} images ({pct:.1f}%)")

    if resolutions:
        avg_w = sum(r[0] for r in resolutions) / len(resolutions)
        avg_h = sum(r[1] for r in resolutions) / len(resolutions)
        print(f"\n  Average Image Resolution: {avg_w:.1f} x {avg_h:.1f}")

def main():
    args = parse_args()
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    target_path = os.path.join(base_dir, args.data_dir)
    inspect_directory(target_path)

if __name__ == "__main__":
    main()

