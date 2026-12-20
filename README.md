# Cineo HTYF

Cineo 的红糖云服小程序迁移版。/ Cineo media client for HTYF.

## 预览、分享与使用 / Preview, Share and Use

**影视TV 1.0.349 已发布到 [demo](https://github.com/htyf-mp-demos/demo/commit/260a79342cf688a34730ade101df8f389a32d3ed)。** 在红糖云服 App 中运行。2026-12-16 已核对双端下载包、公开配置和分享二维码。真机扫码添加仍待验证。

**影视TV 1.0.349 is available in the demo catalog.** Open it in the HTYF app. Both downloads, the public configuration and the share QR were checked on December 16, 2026. Scanning on a physical device remains unverified.

[打开或复制分享链接 / Open or copy the share link](https://mp.dagouzhi.com/share?data=%7B%22type%22%3A%22app%22%2C%22entry%22%3A%22.%2Fsrc%2Findex.tsx%22%2C%22version%22%3A%221.0.349%22%2C%22name%22%3A%22%E5%BD%B1%E8%A7%86TV%22%2C%22appid%22%3A%22htyfappdac9534e39bb85684eed3a83be824c07%22%2C%22rotate%22%3A%22portrait%22%2C%22appUrlConfig%22%3A%22https%3A%2F%2Fraw.githubusercontent.com%2Fhtyf-mp-demos%2Fdemo%2Fmain%2Fv2%2Fplugin_cineo%2Flatest%2Fapp.json%22%2C%22zipUrl%22%3A%22https%3A%2F%2Fraw.githubusercontent.com%2Fhtyf-mp-demos%2Fdemo%2Fmain%2Fv2%2Fplugin_cineo%2Flatest%2Fdist.%5BPLATFORM%5D.dgz%22%2C%22projectname%22%3A%22Cineo%22%2C%22iconPath%22%3A%22assets%2Fcineo_app_icon.png%22%2C%22engines%22%3A%222.0.0%22%7D)

![影视TV 分享二维码 / HTYF share QR code](docs/assets/htyf-share-qr.png)

1. 前往[红糖云服官网](https://mp.dagouzhi.com)，从下载入口安装并打开 App。 / Visit the [official site](https://mp.dagouzhi.com), select Download, install and open the app.
2. 在首页搜索栏右侧选择“扫码添加项目或源”，按提示允许相机访问，扫描另一块屏幕上的二维码。 / Tap the scan button beside the search bar, grant camera access when prompted and scan the QR on another screen.
3. 核对“影视TV”和来源，选择“打开”，等待添加和加载完成。 / Check the app name and source, choose Open and wait for the app to load.
4. 在“片库”搜索，打开详情后可收藏或播放。从“我的”进入“我的收藏”或“播放历史”。视频源超时时可在“我的 → 视频源管理”检查来源。 / Search in 片库, open a title and favorite or play it. Find favorites and history in 我的. Check 视频源管理 if the source times out.
5. 分享时复制上面的链接或发送二维码图片，接收方可按同样步骤打开。 / Share the link or QR image so others can follow these steps.

### 验收范围 / Verification scope

迁移基于 Flutter 1.3.14+21。上一轮 iOS 模拟器从剧集分类进入详情时出现过长时间卡顿，本版保留了这段实现。Android 宿主内运行和双端真机表现仍待验证。 / The port follows Flutter 1.3.14+21. Opening details from a series category stalled in a previous iOS simulator run. This release retains that implementation. Android host testing and physical-device checks are pending.

### 本地验收和构建 / Local verification and builds

本版支持首页加载和重试、片库子分类缓存及搜索分页。进入详情再返回时，同一视频源会保留已加载的页面。 / This release supports home loading and retry, cached library categories and paged search. Returning from details keeps the loaded pages when the source is unchanged.

```sh
./node_modules/.bin/tsc --noEmit
NODE_ENV=test npm run test:core
NODE_ENV=test ./node_modules/.bin/jest --watchman=false --runInBand
```

在本目录运行 `./node_modules/.bin/htyf debug --non-interactive --project "$PWD" --platform ios`。模拟器或手机需能访问电脑的临时调试服务。可从“我的 → 通用设置”检查“电视协助输入”和“红果短剧”。两者依赖宿主安全存储，当前只能查看限制。 / Run the command above from this folder. The device must be able to reach the temporary development server. Check TV input and short dramas in 我的 → 通用设置. The current host lacks secure storage for these features.

本地包保留线上项目标识和版本。重新生成时分别执行下列命令，每次构建后立即保留输出。 / Local builds retain the public identity and version. Run each command and save its output before building the other platform.

```sh
NODE_ENV=production ./node_modules/.bin/htyf build --non-interactive --project "$PWD" --platform ios
NODE_ENV=production ./node_modules/.bin/htyf build --non-interactive --project "$PWD" --platform android
```

本轮归档在 `dist/release-1.0.349/`。后续发布需协调新版本，将两次构建的 `dist/dist.dgz` 分别上传至 [iOS 包](https://raw.githubusercontent.com/htyf-mp-demos/demo/main/v2/plugin_cineo/latest/dist.ios.dgz) 和 [Android 包](https://raw.githubusercontent.com/htyf-mp-demos/demo/main/v2/plugin_cineo/latest/dist.android.dgz) 对应的托管路径，再更新 [appUrlConfig](https://raw.githubusercontent.com/htyf-mp-demos/demo/main/v2/plugin_cineo/latest/app.json) 对应的 `dist/app.json`。核对 `dist/qrcode.png` 的分享链接后复制到 `docs/assets/htyf-share-qr.png`。 / Local archives are in `dist/release-1.0.349/`. For a release, coordinate a new version, upload each platform package to its configured path, then publish the generated configuration. Verify and copy the share QR into the documentation.

[本轮验收 / Verification](.htyf-migration/sync-1.3.14.md) · [已知限制 / Limitations](docs/htyf-migration-gaps.md) · [界面对照 / UI checks](docs/ui-parity.md)

### 默认来源与应用图标 / Default source and icon

首次启动创建来源数据时，小程序会自带并默认使用 **360资源**（`https://360zy.com/api.php/provide/vod`，非成人来源）。已有来源及默认选择不会在升级时被替换；用户删除全部来源后，重新启动也会保持为空。 / On first launch, the source store is initialized with **360资源** as the default non-adult source. Existing sources and default choices are preserved, and a list emptied by the user stays empty after restart.

构建包包含与 Flutter iOS 应用相同的图标（`assets/cineo_app_icon.png`，由 `htyf.iconPath` 声明）；iOS 26.5 模拟器中的宿主构建 1655 已验证应用列表显示该图标，其他宿主版本与 Android 尚未验证。 / The build includes the same icon as the Flutter iOS app, declared by `htyf.iconPath`; its display was verified in host build 1655 on an iOS 26.5 simulator, but not on other host versions or Android.

迁移清单和进度见 `.htyf-migration/source-inventory.md` 与 `.htyf-migration/progress.md`。 / See `.htyf-migration/source-inventory.md` and `.htyf-migration/progress.md` for the checklist and progress.

## 模板原始说明 / Original template documentation

## React Native 应用小程序说明

本目录下的项目是一个 **基于 React Native 的应用小程序模版**，用于在 **红糖云服 App** 中运行。

- 官方网站：[`https://mp.dagouzhi.com/`](https://mp.dagouzhi.com/)
- GitHub 组织：[`https://github.com/htyf-mp-community`](https://github.com/htyf-mp-community)

通过配置 `app.json` 与打包命令，可以将本应用发布到红糖云服 App，供他人体验和远程更新。

### 分享二维码 · 使用红糖云服体验

1. 从 [红糖云服官网](https://mp.dagouzhi.com/#download) 下载并安装 **红糖云服 App**。
2. 执行 `npm run htyf`，在菜单中选择“打包小程序”。打包成功后，CLI 会在终端显示分享链接和二维码，并生成 `dist/qrcode.png`。
3. 分别使用 `--platform ios` 和 `--platform android` 打包，将各次生成的 `dist/dist.dgz` 分别上传为 `dist.ios.dgz` 和 `dist.android.dgz`，并将生成的 `dist/app.json` 上传到 `appUrlConfig`。
4. 打开红糖云服 App，使用扫码功能扫描下方分享二维码，即可加载并运行。也可以把二维码图片或终端中的分享链接发给他人体验。

分享二维码见上方预览区；发布文件位于 demo 项目的 `v2/plugin_cineo/latest/`。 / The share QR is in the preview above; release files live in the demo project’s `v2/plugin_cineo/latest/`.

分享二维码指向应用分享页；`dist/dist/qrcode.png` 是资源下载二维码。每次发布新版本后，请同步更新线上资源、配置和展示的分享二维码。

### 开发环境准备

- **安装依赖 / Install dependencies**
  在 `HTYF` 目录执行 / Run in the `HTYF` directory:

```bash
npm install --legacy-peer-deps
```

官方模板固定的 TypeScript 版本与部分构建工具声明的 peer 依赖范围不同，因此安装时使用兼容模式。 / The official template pins a TypeScript version outside some build tools' declared peer ranges, so installation uses legacy peer resolution.

- **React Native 开发**
  - 按标准 React Native 开发流程进行：
    - 在本目录进行 JS/TS 代码开发。
    - 调试方式与普通 RN 项目一致（Metro、调试工具等）。

### 资源地址配置（app.json）

通过修改 `app.json` 中的字段，让别人可以拉取和更新你的应用资源：

- **appUrlConfig**
  - 指定应用配置 / 元数据地址（如版本号、更新说明等）。
  - 一般为 HTTP(S) 接口或静态 JSON 配置地址。

- **zipUrl**
  - 指定应用静态资源压缩包（zip）的下载地址。
  - 他人只需按约定更新此 zip 包，即可完成分发或在线更新。

> 记忆小贴士：  
> - `appUrlConfig`：从哪儿拿“配置”。  
> - `zipUrl`：从哪儿拿“代码资源包”。

### app.json 字段总览

下面是 `app.json` 的完整结构（示意）以及各字段的含义：

```ts
{
  /**
   * 应用类型
   * 1. app: 小程序（本模版）
   * 2. game: 小游戏
   * 3. web: H5/WebView 小程序
   * 4. plugin: 插件
   */
  type: 'app' | 'game' | 'web' | 'plugin';
  /** appid，小程序在红糖云服中的唯一 ID */
  appid: string;
  /**
   * 横竖屏配置
   * - undefined/null: 默认竖屏
   * - 'auto': 自动随系统竖/横屏
   * - 'landscape': 横屏
   * - 'portrait': 竖屏
   */
  rotate?: 'auto' | 'landscape' | 'portrait';
  /** 应用图标地址 */
  icon?: string;
  /** 应用名称（展示名称） */
  name: string;
  /** 资源地址（静态资源 zip 包） */
  zipUrl: string;
  /** 版本号 */
  version: string;
  /** 线上配置地址（如 app.json 配置接口） */
  appUrlConfig: string;
  /** H5 应用地址（仅 type='web' 时有意义） */
  webUrl?: string;
  /** 引擎版本（如 react-native@0.7x.x） */
  engines: string;
}
```

- 对于 **应用模版**（`type: 'app'`）：
  - 建议必填：`type`、`appid`、`name`、`zipUrl`、`version`、`appUrlConfig`、`engines`。
  - 可选：`rotate`（横竖屏）、`icon`、`webUrl`（一般不用）。
  - 客户端会先访问 `appUrlConfig` 获取最新配置，再根据配置或本地的 `zipUrl` 加载 React Native 资源包。

### app.js 的作用

- `app.js` 是 **React Native 应用小程序的入口文件**：
  - 导出整个小程序的根组件（通常包含导航、Tab、路由等）。
  - 负责初始化红糖云服相关能力（如从宿主 App 读取上下文、用户信息等）。
  - 按需监听小程序生命周期（如进入前台 / 后台）并做状态恢复。
- 红糖云服会以 `app.js` 导出的组件作为运行入口，将其挂载到容器中。

### 在红糖云服 App 上体验 / 真机调试

当你希望在红糖云服 App 内体验或给他人真机测试时，可通过打包命令生成资源包：

```bash
npm run htyf
```

- 会打包当前 React Native 应用小程序资源。
- 生成供红糖云服 App 拉取的分发 / 调试包。

### 推荐工作流

1. 使用 React Native 正常开发、调试应用代码。
2. 在 `app.json` 中配置好 `appUrlConfig`、`zipUrl`，约定给其他人使用和更新的地址。
3. 需要在红糖云服 App 上体验或对外发版时，执行 `npm run htyf` 完成打包。
4. 将生成的 zip 资源上传到 `zipUrl` 对应位置，他人即可通过该地址获取或更新应用资源。


