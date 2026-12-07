# WorkBailey 产品网站

[WorkBailey 产品与下载](https://aoengs.github.io/)由 GitHub Pages 托管，发布源为 `main` 分支根目录。

## 本地预览

在网站目录运行 `python3 -m http.server 8000`，打开 `http://localhost:8000/`。

## 更新产品

- 更新今日待办时，把带版本号的安装包和 SHA-256 校验文件放进 `downloads/`，同步修改 `index.html` 里的链接、版本、架构、大小和 Apple 公证状态。
- 首页以 `<article id="todaycn">` 组织今日待办的介绍。新增产品可以复用介绍和安装区的结构，使用独立产品路径，或在首页 `#products` 里加入另一个产品入口。
- 共享样式在 `assets/site.css`。产品截图和图标放在 `assets/`，公开截图使用示例任务。
