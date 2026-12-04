# 継ぎ目のない芝生テクスチャを作る (img/grass.jpg)
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
rng = np.random.default_rng(7)
N = 512
def tile_noise(scale):
    small = rng.random((N // scale, N // scale))
    im = Image.fromarray((small * 255).astype(np.uint8)).resize((N, N), Image.BICUBIC)
    a = np.asarray(im).astype(np.float32) / 255
    return a
base = np.zeros((N, N, 3), np.float32)
n = 0.5 * tile_noise(64) + 0.3 * tile_noise(16) + 0.2 * tile_noise(4)
base[..., 0] = 70 + 30 * n; base[..., 1] = 140 + 50 * n; base[..., 2] = 50 + 20 * n
img = Image.fromarray(base.clip(0, 255).astype(np.uint8)).convert('RGB')
d = ImageDraw.Draw(img, 'RGBA')
for i in range(60000):
    x, y = rng.random() * N, rng.random() * N
    l = rng.uniform(4, 11); a = rng.uniform(-0.6, 0.6) - np.pi / 2
    h = rng.uniform(0, 1)
    col = (int(40 + 70 * h), int(100 + 110 * h), int(25 + 45 * h), int(rng.uniform(90, 200)))
    for ox in (-N, 0, N):
        for oy in (-N, 0, N):
            d.line([(x + ox, y + oy), (x + ox + np.cos(a) * l, y + oy + np.sin(a) * l)], fill=col, width=1)
img = img.filter(ImageFilter.UnsharpMask(1, 60))
img.save('img/grass.jpg', quality=92)
print('ok', img.size)
