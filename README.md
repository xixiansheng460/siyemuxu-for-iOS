# siyemuxu-for-iOS —《四叶苜蓿-第二章》iOS 打包工程

把 RPG Maker MV 网页游戏（`www`）装进一个极简 WKWebView 壳，由 GitHub Actions 在云端
macOS 上编译出**未签名 IPA**，下载后用本地签名工具重签并侧载到 iPhone / iPad。

> 本工程不在 Windows 本地编译 IPA；真正的 iOS 编译只发生在 GitHub 云端 Mac runner 上。

## 目录结构

```
siyemuxu-for-iOS/
├── project.yml                 # XcodeGen 工程描述（云端生成 .xcodeproj）
├── .github/workflows/build-ipa.yml   # 云端编译 → 打包 IPA → 上传产物
├── ios/App/
│   ├── AppDelegate.swift       # 入口
│   ├── ViewController.swift     # 全屏 WKWebView，加载 bundle 内 www/index.html
│   ├── Info.plist               # 方向、全屏、启动屏等配置
│   └── Assets.xcassets/        # 图标占位（可选替换）
├── scripts/package-ipa.sh      # 把未签名 .app 组装成 Payload/*.app 的 IPA
├── www/                         # 游戏资源（HTML/JS/音频/图片/视频），随 App 打包进 bundle
└── README.md
```

## 构建链路

1. 推送代码到 `get-IPA` 仓库的 `main` / `master` 分支（或在 Actions 页手动 Run workflow）。
2. Actions 在 `macos-14` runner 上：装 XcodeGen → 生成工程 → `xcodebuild` 编译（关闭签名）→ 组装 IPA。
3. 编译完成后，在该次运行的 **Actions → Artifacts** 下载 `FourLeaf.ipa`。
4. IPA 为**未签名**，用你自己的签名工具重签后安装。

## 关键配置（按需修改）

| 项目 | 位置 | 当前值 |
|---|---|---|
| Bundle Identifier | `project.yml` → `PRODUCT_BUNDLE_IDENTIFIER` | `com.fourleaf.game` |
| 应用显示名 | `ios/App/Info.plist` → `CFBundleDisplayName` | 四叶苜蓿 |
| 最低 iOS 版本 | `project.yml` → `deploymentTarget.iOS` | 15.0 |
| 应用图标 | `ios/App/Assets.xcassets/AppIcon.appiconset` | 占位，未放图标 |

## 注意事项

- **签名不在云端完成**：免费 Apple ID 的证书/描述文件无法在 CI 自动签发；本工程只产出未签名 IPA。
- **私有仓库额度**：GitHub 私有仓库免费 macOS 编译时间约 193 分钟/月，本壳单次约 3–5 分钟；
  若把仓库改为 public，Actions 编译不限量，但游戏素材会公开。
- `www` 内的音频已为 `.m4a`(AAC)、视频为 `.mp4`，适配 iOS；不要重新放回 `.ogg` / `.webm`。
