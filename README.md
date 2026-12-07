# WorkBailey 作品集

[WorkBailey](https://aoengs.github.io/)由 GitHub Pages 托管，发布源为 `main` 分支根目录。

## 本地预览

在网站目录运行 `python3 -m http.server 8000`，打开 `http://localhost:8000/`。

## 更新产品

- 首页 `index.html` 的 `#products` 是作品入口。新增作品时，可在产品目录下建一页，再在首页增加卡片。
- 「今日待办」在 `todaycn/index.html`，pomu 在 `pomu/index.html`。共享样式在 `assets/site.css`，作品目录和 pomu 的样式在 `assets/portfolio.css`。公开截图和演示素材放在 `assets/`。
- 更新安装包时，使用带版本号和架构的文件名，核对最低系统版本与 Apple 公证状态。「今日待办」的现有安装包在 `downloads/`。pomu 的 DMG 和 SHA-256 文件放在本仓库的 GitHub Releases。发版后同步更新产品页的下载链接和首页的版本信息。
- pomu 当前分发为 Apple 芯片版 DMG。Mac App Store 之外的正式版应使用 Developer ID Application 签名并完成 Apple 公证。
