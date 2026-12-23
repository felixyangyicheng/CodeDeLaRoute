#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""tools/_gen-ios-assets.py — iOS PWA 适配资源生成器
   1) apple-touch-icon.png (180×180 不透明版：iOS 会把透明通道垫黑，统一垫 #0f172a)
   2) apple-touch-startup-image 全套 (设备点数×dpr，纯色背景居中图标) —— 消除 iOS 独立模式启动白闪
   3) 打印可直接粘进 wwwroot/index.html 的 <link> 块 (tools/_ios-snippet.html)
   用法: python tools/_gen-ios-assets.py
"""
from PIL import Image
import os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, "wwwroot", "icon-192.png")   # seul PNG maître du repo (icon-512 manquait → 404 prod)
OUT = os.path.join(ROOT, "wwwroot", "img", "ios")
BG = (15, 23, 42, 255)          # #0f172a — 与暗色主题/加载屏一致
os.makedirs(OUT, exist_ok=True)
base = Image.open(SRC).convert("RGBA")

def solid(size, scale, fname_root):
    """不透明方形图标（iOS/Android 会把透明垫黑，统一垫主题色）。"""
    canvas = Image.new("RGBA", (size, size), BG)
    s = int(size * scale)
    canvas.alpha_composite(base.resize((s, s), Image.LANCZOS), ((size - s) // 2, (size - s) // 2))
    canvas.convert("RGB").save(os.path.join(ROOT, "wwwroot", fname_root), "PNG", optimize=True)
    return os.path.getsize(os.path.join(ROOT, "wwwroot", fname_root))

# 0) 补上 manifest/index 一直引用却缺失的 icon-512.png（192 → LANCZOS 放大，矢量重制前的止渴方案）
print(f"icon-512.png : {solid(512, 0.94, 'icon-512.png')} B  (upscaled from icon-192.png)")

# 1) solid apple-touch-icon (180 = iOS 请求的标准尺寸)
print(f"apple-touch-icon.png : {solid(180, 0.84, 'apple-touch-icon.png')} B")

def composite(w, h, scale, fname):
    canvas = Image.new("RGBA", (w, h), BG)
    s = int(min(w, h) * scale)
    icon = base.resize((s, s), Image.LANCZOS)
    canvas.alpha_composite(icon, ((w - s) // 2, (h - s) // 2))
    canvas.convert("RGB").save(os.path.join(OUT, fname), "PNG", optimize=True)
    return os.path.getsize(os.path.join(OUT, fname))

# 2) (点宽, 点高, dpr, 方向, 设备注释)
DEVICES = [
    (375, 667, 2, "portrait", "iPhone SE2/8"),
    (375, 812, 3, "portrait", "iPhone X/XS/11Pro/12mini"),
    (414, 896, 2, "portrait", "iPhone XR/11/SE3"),
    (414, 896, 3, "portrait", "iPhone XS Max/11Pro Max"),
    (390, 844, 3, "portrait", "iPhone 12/13 Pro"),
    (428, 926, 3, "portrait", "iPhone 12/13 Pro Max"),
    (393, 852, 3, "portrait", "iPhone 14-16 Pro"),
    (430, 932, 3, "portrait", "iPhone 14/15 Pro Max, 16 Plus/Pro Max"),
    (768, 1024, 2, "portrait", "iPad 9.7"),
    (810, 1080, 2, "portrait", "iPad 10.2"),
    (834, 1194, 2, "portrait", "iPad 11 / Pro 11"),
    (1024, 1366, 2, "portrait", "iPad Pro 12.9"),
    (1024, 768, 2, "landscape", "iPad 9.7"),
    (1080, 810, 2, "landscape", "iPad 10.2"),
    (1194, 834, 2, "landscape", "iPad 11 / Pro 11"),
    (1366, 1024, 2, "landscape", "iPad Pro 12.9"),
]

lines = []
total = 0
for dw, dh, dpr, orient, note in DEVICES:
    w, h = dw * dpr, dh * dpr
    fname = f"apple-touch-startup-image-{w}x{h}.png"
    size = composite(w, h, 0.62, fname)
    total += size
    lines.append(
        f'<link rel="apple-touch-startup-image" href="img/ios/{fname}" width="{w}" height="{h}" '
        f'media="(device-width: {dw}pt) and (device-height: {dh}pt) and '
        f'(-webkit-device-pixel-ratio: {dpr}) and (orientation: {orient})" />  '
        f'<!-- {note} -->'
    )

snippet = os.path.join(ROOT, "tools", "_ios-snippet.html")
with open(snippet, "w", encoding="utf-8") as f:
    f.write("\n".join(lines) + "\n")

print(f"{len(DEVICES)} startup images -> wwwroot/img/ios/ (total {total/1024:.0f} KB)")
print(f"snippet -> tools/_ios-snippet.html")
