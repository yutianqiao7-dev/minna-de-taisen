# 赤い素材の「赤い部分」だけ色相を回して 緑・黄色 の版を作る
import sys, numpy as np
from PIL import Image
def recolor(src, dst, hue_deg, vmul=1.0, smul=1.0):
    im = Image.open(src).convert('RGBA'); a = np.array(im).astype(np.float32) / 255
    rgb = a[..., :3]; alpha = a[..., 3:]
    hsv = np.array(Image.fromarray((rgb * 255).astype(np.uint8)).convert('HSV')).astype(np.float32)
    h = hsv[..., 0] * 360 / 255; s = hsv[..., 1] / 255; v = hsv[..., 2] / 255
    d = np.minimum(np.abs(h - 0), 360 - np.abs(h - 0))  # 赤からの距離
    w = np.clip((45 - d) / 20, 0, 1) * np.clip((s - 0.15) / 0.2, 0, 1)
    h2 = (h + hue_deg * w) % 360
    v2 = np.clip(v * (1 + (vmul - 1) * w), 0, 1); s2 = np.clip(s * (1 + (smul - 1) * w), 0, 1)
    out = np.stack([h2 / 360 * 255, s2 * 255, v2 * 255], -1).astype(np.uint8)
    rgb2 = np.array(Image.fromarray(out, 'HSV').convert('RGB'))
    res = np.concatenate([rgb2, (alpha * 255).astype(np.uint8)], -1)
    Image.fromarray(res, 'RGBA').save(dst)
if __name__ == '__main__':
    for base, gname, yname in [('tank_red', 'tank_green', 'tank_yellow'), ('r_front', 'g_front', 'y_front'), ('r_back', 'g_back', 'y_back'), ('r_side', 'g_side', 'y_side')]:
        recolor(f'img/{base}.png', f'img/{gname}.png', 115, 0.9, 0.95)
        recolor(f'img/{base}.png', f'img/{yname}.png', 48, 1.25, 1.0)
