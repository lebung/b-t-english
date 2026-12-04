"""Tạo icon và màn hình chờ iOS từ build/icon.png.

Chạy từ thư mục gốc repo: python -I mobile/make_assets.py
- AppIcon 1024×1024 phủ kín màu xanh của icon (iOS tự bo góc, không nhận icon trong suốt)
- Splash 2732×2732 nền #202020, icon nhỏ ở giữa
"""
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(sys.argv[0]).resolve().parents[1]
SRC = ROOT / "build" / "icon.png"
XC = ROOT / "mobile" / "ios" / "App" / "App" / "Assets.xcassets"
BG = (32, 32, 32, 255)


def on_background(img, size, inner, bg=BG):
    canvas = Image.new("RGBA", (size, size), bg)
    icon = img.resize((inner, inner), Image.LANCZOS)
    off = (size - inner) // 2
    canvas.alpha_composite(icon, (off, off))
    return canvas.convert("RGB")


def main():
    src = Image.open(SRC).convert("RGBA")
    # Màu nền xanh của icon gốc: lấp các góc bo trong suốt
    blue = src.getpixel((int(src.width * 0.12), src.height // 2))
    on_background(src, 1024, 1024, blue).save(XC / "AppIcon.appiconset" / "AppIcon-512@2x.png", optimize=True)
    splash = on_background(src, 2732, 420)
    for name in ("splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"):
        splash.save(XC / "Splash.imageset" / name, optimize=True)
    print("ios assets written to", XC)


if __name__ == "__main__":
    main()
