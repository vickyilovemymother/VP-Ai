#!/usr/bin/env python3
"""
VP-Ai Studio Image Processor
High-performance Python image conversion, multi-resolution export (Normal, HD, 4K),
and visual-lossless compression using Pillow (PIL).
"""

import sys
import os
import argparse
import json
from PIL import Image, ImageOps, ImageFilter

def process_image(input_path, output_path, mode='normal', compress=True, target_format=None, custom_w=None, custom_h=None):
    if not os.path.exists(input_path):
        raise FileNotFoundError(f"Input image not found: {input_path}")

    # Open image and correct orientation from EXIF
    img = Image.open(input_path)
    img = ImageOps.exif_transpose(img)

    orig_w, orig_h = img.size
    ar = orig_w / orig_h

    # 1. Resolution Scaling
    if custom_w and custom_h and int(custom_w) > 0 and int(custom_h) > 0:
        target_w = int(custom_w)
        target_h = int(custom_h)
        if (target_w, target_h) != (orig_w, orig_h):
            img = img.resize((target_w, target_h), Image.Resampling.LANCZOS)
            img = img.filter(ImageFilter.UnsharpMask(radius=1.4, percent=70, threshold=2))
    else:
        mode = (mode or 'normal').lower()
        if mode == '4k':
            # True 4K: 3840 on the dominant axis
            if orig_w >= orig_h:
                target_w = 3840
                target_h = round(target_w / ar)
            else:
                target_h = 3840
                target_w = round(target_h * ar)
            # Ensure even dimensions
            target_w = (target_w // 2) * 2
            target_h = (target_h // 2) * 2

            img = img.resize((target_w, target_h), Image.Resampling.LANCZOS)
            # Editorial micro-contrast sharpening for 4K fashion assets
            img = img.filter(ImageFilter.UnsharpMask(radius=1.6, percent=85, threshold=2))

        elif mode == 'hd':
            # High Definition: 2x upscale or up to 2048px on dominant axis
            if orig_w >= orig_h:
                target_w = max(1920, min(2560, orig_w * 2))
                target_h = round(target_w / ar)
            else:
                target_h = max(1920, min(2560, orig_h * 2))
                target_w = round(target_h * ar)
            # Ensure even dimensions
            target_w = (target_w // 2) * 2
            target_h = (target_h // 2) * 2

            img = img.resize((target_w, target_h), Image.Resampling.LANCZOS)
            # Subtle texture sharpening for fabric and facial details
            img = img.filter(ImageFilter.UnsharpMask(radius=1.2, percent=65, threshold=3))

        else:
            # Normal: Standard resolution (1x native)
            target_w, target_h = orig_w, orig_h

    # 2. Format & Color Space Handling
    out_format = (target_format or ('jpg' if compress else 'png')).lower()
    if out_format in ('jpg', 'jpeg'):
        save_format = 'JPEG'
        # Composite RGBA over clean white background
        if img.mode in ('RGBA', 'LA') or (img.mode == 'P' and 'transparency' in img.info):
            background = Image.new('RGB', img.size, (255, 255, 255))
            alpha_mask = img.split()[-1] if img.mode in ('RGBA', 'LA') else None
            background.paste(img, mask=alpha_mask)
            img = background
        elif img.mode != 'RGB':
            img = img.convert('RGB')
    else:
        save_format = 'PNG'

    # Ensure parent output directory exists
    out_dir = os.path.dirname(os.path.abspath(output_path))
    if out_dir and not os.path.exists(out_dir):
        os.makedirs(out_dir, exist_ok=True)

    # 3. Compression Execution
    if compress:
        if save_format == 'JPEG':
            # High-efficiency progressive JPEG, quality 85, chroma 4:2:0
            # Yields 60-80% file size reduction with transparent perceptual quality
            img.save(
                output_path, 
                format=save_format, 
                quality=85, 
                optimize=True, 
                progressive=True, 
                subsampling='4:2:0'
            )
        else:
            img.save(
                output_path, 
                format=save_format, 
                optimize=True, 
                compress_level=9
            )
    else:
        if save_format == 'JPEG':
            # Maximum uncompressed quality: quality 98, 4:4:4 full chroma
            img.save(
                output_path, 
                format=save_format, 
                quality=98, 
                optimize=False, 
                subsampling=0
            )
        else:
            # Lossless uncompressed PNG
            img.save(
                output_path, 
                format=save_format, 
                optimize=False
            )

    out_file_size = os.path.getsize(output_path)
    return {
        "status": "ok",
        "original_size": [orig_w, orig_h],
        "output_size": [img.width, img.height],
        "mode": mode,
        "compressed": compress,
        "format": save_format,
        "file_size": out_file_size,
        "output_path": output_path
    }

def main():
    parser = argparse.ArgumentParser(description="VP-Ai Image Processor")
    parser.add_argument("--input", required=True, help="Input image path")
    parser.add_argument("--output", required=True, help="Output image path")
    parser.add_argument("--mode", default="normal", choices=["normal", "hd", "4k"], help="Export resolution mode")
    parser.add_argument("--compress", default="true", help="Enable compression (true/false)")
    parser.add_argument("--format", default="", help="Output format (jpg/png)")
    parser.add_argument("--width", type=int, default=0, help="Explicit target width")
    parser.add_argument("--height", type=int, default=0, help="Explicit target height")

    args = parser.parse_args()
    is_compress = str(args.compress).strip().lower() in ('true', '1', 'yes')
    target_fmt = args.format.strip() if args.format else None

    try:
        res = process_image(args.input, args.output, mode=args.mode, compress=is_compress, target_format=target_fmt, custom_w=args.width, custom_h=args.height)
        print(json.dumps(res))
    except Exception as e:
        print(json.dumps({"status": "error", "message": str(e)}), file=sys.stderr)
        sys.exit(1)

if __name__ == "__main__":
    main()
