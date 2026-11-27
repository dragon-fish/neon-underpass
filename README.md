# 雨夜 · 桥洞 / Neon Underpass

一个可以自由走动的赛博朋克小箱庭：大雨夜，高架桥下的贫民窟，水帘从桥边倾泻而下，破旧的霓虹灯牌把光打在积水里。

**在线体验：** https://dragon-fish.github.io/neon-underpass/

![screenshot](docs/screenshot.jpg)

## 操作

| 按键 | 作用 |
| --- | --- |
| `W` `A` `S` `D` | 移动 |
| `Shift` | 奔跑 |
| 鼠标 | 环视 |
| `L` | 召唤一道闪电 |
| `Esc` | 暂停 |

建议戴耳机。仅支持键鼠。

## 里面有什么

- 带实时倒影和雨滴涟漪的积水地面
- 被附近霓虹染色的雨丝、地面溅起的水花
- 从桥边泻下的水帘与滴水帘
- 会闪烁、接触不良的霓虹招牌，滚动播放的广告牌，全息投影
- 篝火、火星与烟，拉面摊的蒸汽
- 远处的高楼、高架车流和绕圈的飞车
- 闪电照亮云层，雷声按距离延迟
- 全部由 WebAudio 实时合成的雨声、水声、电流声、火堆声与脚步声

所有贴图和声音都是程序生成的，仓库里没有任何美术或音频素材。

## 开发

```bash
bun install
bun run dev
```

技术栈：[three.js](https://threejs.org/) + [Vite](https://vite.dev/)。

`scripts/shot.sh` 用无头 Chrome 截取预设机位（`?shot=1..5`），需要 dev server 运行在 5199 端口。

## License

[MIT](LICENSE)
