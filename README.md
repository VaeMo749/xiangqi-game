# 象棋对局

一个可直接打开的网页象棋游戏。

## 功能

- 双人本地对弈
- 人机模式，黑方由简单评估函数自动走棋
- 合法走法提示、将军和终局状态
- 悔棋、翻转棋盘、复制 FEN
- 静态文件，无需构建

## 本地打开

直接打开 `index.html` 即可。

游戏规则校验使用 [`xiangqi.js`](https://github.com/lengyanyu258/xiangqi.js)，页面会通过 [jsDelivr](https://www.jsdelivr.com/) 从 GitHub 开源项目加载该规则库。

## GitHub Pages

仓库发布到 GitHub 后，可以在仓库设置中启用 Pages，选择 `main` 分支和根目录 `/`，然后打开生成的 Pages 链接。
