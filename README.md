# Cutting Mat Wallpaper · 切割垫壁纸

**在线使用 / Live:** https://ziyuanding.github.io/cutting-mat-wallpaper/

生成真实 1:1 尺寸的切割垫桌面壁纸：在你的显示器上，每个小方格就是 1 cm × 1 cm。

Generate a true 1:1 scale cutting-mat desktop wallpaper — on your monitor, every cell is exactly 1 cm × 1 cm.

## 功能 · Features

- **按物理尺寸计算**：输入分辨率与像素间距（或对角线英寸），内置常见显示器预设（含 Samsung S24E510C）。网格线全部对齐整像素，1px 锐利，每条线与真实位置误差 < 0.5 px。
- **校准**：用尺子量屏幕上 0–10 的实际长度，一键修正像素间距。
- **自定义边距**：自行填写切割垫外框到屏幕四边的像素距离（例如给任务栏留空间）。
- **雾气背景**：可调浓度、大小、数量、明暗色调与随机种子，复刻参考壁纸那种柔和的雾状明暗。
- **图层编辑**：背景 / 雾气 / 切割垫 / 任意数量的文字图层；可显示隐藏、调整顺序、复制、删除。文字可在画布上直接拖动（自动吸附中线），支持字体、字号、字重、颜色、透明度、行高、字间距、旋转。
- **导出 PNG**：按原始分辨率导出；可全屏 1:1 预览。
- **多语言**：简体中文 / English / 日本語。
- 配置自动保存在浏览器中，也可导出 / 导入 JSON。

- **Physical sizing** from resolution + pixel pitch (or diagonal), with monitor presets. Lines are pixel-aligned and 1 px sharp; each line is within half a pixel of its true position.
- **Calibration** with a real ruler.
- **Custom margins** in pixels for each screen edge.
- **Fog** background with density, size, count, tone and seed controls.
- **Layer editor**: background, fog, mat and any number of draggable text layers.
- **PNG export** at native resolution, plus a 1:1 full-screen preview.
- **i18n**: 简体中文 / English / 日本語.

## 使用提示 · Tips

- Windows 设置壁纸时，“选择契合度”请用 **填充** 或 **居中**，避免图片被缩放。
- 壁纸以物理像素显示，Windows 缩放比例（100% / 125% …）不影响实际尺寸。
- Set the wallpaper fit to **Fill** or **Center** so it is not rescaled. Display scaling does not affect wallpaper size.

## 开发 · Development

纯静态前端，无构建步骤。直接打开 `index.html`，或：

Plain static HTML/CSS/JS, no build step. Open `index.html`, or:

```bash
python3 -m http.server
```
