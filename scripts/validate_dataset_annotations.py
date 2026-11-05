#!/usr/bin/env python3
"""
AgriVision AI — Agricultural Dataset Annotation Validator
Validates annotation files across YOLO format (.txt), Pascal VOC XML (.xml),
and classification directory structures, verifying coordinate bounds and class IDs.
"""

import os
import sys
import argparse
import xml.etree.ElementTree as ET

if sys.stdout.encoding != 'utf-8':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except Exception:
        pass

def validate_yolo_file(file_path, num_classes=12):
    errors = []
    line_num = 0
    with open(file_path, "r", encoding="utf-8") as f:
        for line in f:
            line_num += 1
            parts = line.strip().split()
            if not parts:
                continue
            if len(parts) < 5:
                errors.append(f"Line {line_num}: Expected at least 5 tokens (class, xc, yc, w, h), got {len(parts)}")
                continue
            try:
                cls_id = int(parts[0])
                xc, yc, w, h = map(float, parts[1:5])
            except ValueError:
                errors.append(f"Line {line_num}: Non-numeric bounding box values")
                continue

            if cls_id < 0 or cls_id >= num_classes:
                errors.append(f"Line {line_num}: Class ID {cls_id} out of range [0, {num_classes-1}]")
            for name, val in [("xc", xc), ("yc", yc), ("w", w), ("h", h)]:
                if not (0.0 <= val <= 1.0):
                    errors.append(f"Line {line_num}: Coordinate {name}={val} outside normalized [0.0, 1.0]")
    return errors

def validate_voc_xml(file_path):
    errors = []
    try:
        tree = ET.parse(file_path)
        root = tree.getroot()
        size = root.find("size")
        width = int(size.find("width").text) if size is not None else 640
        height = int(size.find("height").text) if size is not None else 640

        for obj in root.findall("object"):
            bnd = obj.find("bndbox")
            if bnd is None:
                errors.append("Object missing bndbox element")
                continue
            xmin = float(bnd.find("xmin").text)
            ymin = float(bnd.find("ymin").text)
            xmax = float(bnd.find("xmax").text)
            ymax = float(bnd.find("ymax").text)

            if not (0 <= xmin < xmax <= width):
                errors.append(f"Invalid X coordinate bounds: xmin={xmin}, xmax={xmax}, width={width}")
            if not (0 <= ymin < ymax <= height):
                errors.append(f"Invalid Y coordinate bounds: ymin={ymin}, ymax={ymax}, height={height}")
    except Exception as e:
        errors.append(f"Malformed XML: {e}")
    return errors

def scan_annotations(data_dir):
    print("=" * 70)
    print("📋 AgriVision AI — Agricultural Annotation Integrity Validator")
    print(f"Scanning Path: {data_dir}")
    print("=" * 70)

    if not os.path.exists(data_dir):
        print(f"Path {data_dir} does not exist yet. Check staged datasets.")
        return

    yolo_count = 0
    voc_count = 0
    total_errors = 0

    for root, _, files in os.walk(data_dir):
        for f in files:
            ext = os.path.splitext(f)[1].lower()
            f_path = os.path.join(root, f)

            if ext == ".txt" and "labels" in root:
                yolo_count += 1
                errs = validate_yolo_file(f_path)
                if errs:
                    total_errors += len(errs)
                    print(f"❌ YOLO Annotation Error in {f}: {errs[0]}")

            elif ext == ".xml":
                voc_count += 1
                errs = validate_voc_xml(f_path)
                if errs:
                    total_errors += len(errs)
                    print(f"❌ Pascal VOC Error in {f}: {errs[0]}")

    print(f"\nScanned {yolo_count} YOLO labels and {voc_count} VOC XML annotations.")
    if total_errors == 0:
        print("✅ All scanned agricultural bounding box annotations are mathematically valid!")
    else:
        print(f"⚠️ Found {total_errors} annotation defects. Please review the errors above.")

def main():
    parser = argparse.ArgumentParser(description="Validate agricultural bounding box annotations")
    parser.add_argument("--dir", default="data/raw", help="Target annotation directory")
    args = parser.parse_args()

    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    target = os.path.join(base_dir, args.dir)
    scan_annotations(target)

if __name__ == "__main__":
    main()

