# 圣诞邮局素材

- 两款独立透明 PNG 用内置 ImageGen 生成。海报背景、文字、头像和二维码由页面单独绘制。
- 树款、随机昵称和头像入口集中在 `../poster-config.js`。拿到头像图后，在这里的 `avatars/` 目录放图，再给对应预设添加 `image` 路径。
- 页面与海报使用 `../theme.css` 的配色。标题优先读取设备的华文宋体，缺少时使用自托管的 Noto Serif SC 字形子集。许可证见 `postal-serif.OFL.txt`。

海报优先使用高度 1050 px 的同名 WebP（质量 90%），与 2 倍画布上的树等高。页面和样式选择器使用高度 480 px 的 `-small.webp`（质量 78%）。若高清树图加载失败，海报会依次尝试小图和原版 PNG。替换素材时请同步更新这三份文件。

## 生成提示

Use case: illustration-story. Asset: isolated Christmas tree cutout with actual transparent background for a fine-art postcard. Paint like a misty Claude Monet Impressionist oil study at winter twilight: broken patches of non-contoured color, short loose scumbled strokes, soft focus from paint handling (not Gaussian blur), layered atmospheric light, approximate ribbon and ornaments as suggestions of color. Shapes dissolve into broken brush strokes at the edges. No crisp needles, sharp outline, hard shading, fine ornament engraving, photoreal rendering, 3D, heavy impasto, or graphic icon. One recognizably full, broad, slightly asymmetrical natural Christmas fir, centered portrait, with whole star and bottom in frame and 6% clear margin. This is a real alpha cutout: leave completely transparent pixels beyond the painted tree; preserve feathered edges at foliage, but no painted atmosphere, ground, shadow or vignette outside the outline. No words or extra objects.

- `tree-classic.png` — Colorway: shadowy blue-green and deep pine color dapples with dulled ruby scarlet silk-ribbon gestures, dispersed ocher-gold bauble marks and tiny butter-yellow lights, a loose softly luminous antique gold star. Quiet, nocturnal and hazy. Restrained contrast, in the spirit of Monet's misty Water Lilies and winter twilight paintings.
- `tree-frost.png` — Colorway: smoky indigo, misted pale lilac, bleu-gris and snow-white touches over muted teal fir, icy blue ornaments hinted through dabs, silver-white ribbon expressed in loose sweeps of paint, pearl and faint honey lights, a soft silvery star. Quiet, nocturnal and hazy, in the spirit of Monet's misty Water Lilies and winter paintings.
