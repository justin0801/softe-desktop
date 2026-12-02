#!/usr/bin/env python3
"""Đổi ảnh bên của trình cài đặt Windows (NSIS) sang BMP 24 bit không trong suốt (NSIS chỉ nhận dạng này).
Chạy sau tools/build-brand.mjs: python3 tools/png2bmp.py   (cần Pillow)."""
from pathlib import Path
from PIL import Image

build = Path(__file__).resolve().parent.parent / "build"
src = build / "installer-sidebar.png"
Image.open(src).convert("RGB").save(build / "installer-sidebar.bmp", format="BMP")
src.unlink()
print("Đã tạo build/installer-sidebar.bmp")
