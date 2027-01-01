# NAI 取景台 · NAI Viewfinder

在三维场景里调整相机和人物姿势，组合镜头、光影与画风，再把英文提示词复制到 NovelAI。提供 Windows x64 便携版和单文件网页版，打开后可离线使用。

Windows 版再次启动会唤回已有窗口。点击标题栏的关闭按钮、按 Alt + F4 或 Ctrl + W 会退出程序，释放该窗口的 WebView2 资源。单文件网页版直接关闭所在标签页即可。

**主体 Skill 来源于 B 站 UP 主[陆玹玙（Luxvanyu）](https://space.bilibili.com/227002703)发布的 [prompt-craft v11.0 public-lite](https://github.com/Luxvanyu/prompt-craft/releases/tag/v11.0)。感谢 B 站 UP 主陆玹玙给予本项目发布许可。**

部分提示词手法来源于 LzzyHale 的公开数据，感谢老师的分享与启发。

[新增代码许可](LICENSE) · [上游项目](https://github.com/Luxvanyu/prompt-craft) · [使用说明](docs/USAGE.txt) · [发行说明](docs/RELEASE.md) · [致谢](NOTICE.txt) · [组件和许可](THIRD_PARTY_NOTICES.md)

![双人击掌姿势、相机球和英文视角提示词](docs/studio.png)

## 开始使用

在仓库的 **Releases** 页面选择需要的文件。

| 下载文件 | 打开方式 |
| --- | --- |
| `NAI-Viewfinder-2.1.0-windows-x64.zip` | 完整解压，运行「NAI取景台.exe」。请保留同目录的 HTML 和 runtime |
| `NAI-Viewfinder-2.1.0.html` | 下载后直接用新版 Edge 或 Chrome 打开 |
| `NAI-Viewfinder-2.1.0-source.zip` | 解压后按下方步骤构建，也可直接使用本仓库源码 |

1. 左键拖预览背景或右上角机位球，滚轮调距离，按住 Alt 滚动调焦距。
2. 按 P 拖手腕、脚踝和关节。点「添加人物」保留第一人的动作，或者点「双人」套用成组姿势。
3. 按 T 打开创作词库，选择「示例配方」里的「逆光半身像」，点击「全部添加」。点词卡右下角星标左侧的复制按钮，可直接复制完整英文，已调权时保留当前权重。
4. 只取机位时点「复制视角」。想连动作一起复制，选底部「整图」再点「复制本栏」。分角色输入时，分别复制「通用」、人物 A 和 B。反向提示词单列。

## 词库与空间台

![创作词库的光影分类、分栏选择和效果预览](docs/library.png)

- **提示词**　5,562 条可选记录，分为 17 大类、397 小类。常用标签按用途合并到各小类。相同用途的同一标签在列表中合并展示，权重和正反向分别保留。默认优先选用已核对的标签，资料原文、常用短语和编辑补写分别标注。
- **写法排行**　628 种手法按出现次数或覆盖图数排列。数据仅含汇总统计，教学示例和扩展词不参与计分。
- **组合**　内置 36 套配方。可按中英文检索，跨页全选、按结果清空、独立调权、保存选词组合、撤销和重做。
- **姿势**　90 种单人姿势和 12 个双人预设。可分别调整关节、双手、站位与朝向，也可让两人牵手、击掌或搭肩。
- **空间台**　集成 27 种投影和 446 条 MOSS 资料。其中 179 项可以直接操作空间台，包括参数组合与预设。点击卡片加入文字，点击立方体按钮才执行预览。

![Frustum 的球面透视、空间参照和提示词](docs/frustum.png)

鱼眼、全景、混合投影和场景道具以 Frustum 显示为准。带回主舞台时转换为普通透视，最多接收两个人偶，手型做近似映射。光影预览和相机参数是构图参考。工具不连接生图服务，也不要求账号或 API 密钥。

## 从源码构建

使用 Node.js 20 或更新版本与 npm。在项目根目录执行以下命令。

```sh
npm ci
npm test
npm run build
```

构建完成后直接打开 `dist/NAI取景台.html`。所有前端代码、词表、图标和 Frustum 页面都在文件内。构建不依赖外部语料库、Python、桌面文件或个人 Skill 目录。

### Windows 便携版

在 Windows x64 上先完成网页构建，再从项目根目录用 PowerShell 执行以下命令。需要 .NET Framework 的 C# 编译器，运行窗口需要 WebView2 Runtime。

```powershell
& .\native\build.ps1
& .\build\package.ps1
& .\test\windows.ps1
```

构建脚本首次从 NuGet 获取指定版本的 WebView2 SDK，校验 SHA-256 后仅提取五个运行和许可文件。已有离线包时可以执行 `& .\native\build.ps1 -Offline -SdkArchive .\microsoft.web.webview2.1.0.2903.40.nupkg`。打包脚本仅收录清单内的文件，并核对压缩包内容。结果输出到 `artifacts`。

### 测试与维护

`npm test` 覆盖相机、交互、词库、分栏与姿势。完成网页构建后，可用 `npm run test:ui` 和 `npm run test:studio` 在本地已安装的浏览器中复测。Windows 默认使用 Edge，其他平台默认使用 Chrome。可用环境变量 `BROWSER_EXE` 指定 Chromium 系列浏览器路径。

词条、分类、手法和示例配方位于 [data](data)。一条记录仅保存公开词条及必要的分栏与来源信息。手法分数和示例文字分别维护。新增源文件后，将其加入 [源码清单](build/source-files.txt)。

## 数据、致谢与许可

本项目新增且有权授权的代码采用 [MIT + No Claude 1.0](LICENSE)（`LicenseRef-MITNC-1.0`）。这是带使用者限制的源码可见许可。上游代码、组件和其他材料的适用范围见[署名与许可说明](THIRD_PARTY_NOTICES.md)。

场景与收藏只保存在当前应用或浏览器配置内。跨设备或跨版本可导出 JSON。分享自己的 JSON 前，请检查自填内容和角色设定。

空间台、投影与部分姿势改编自陆玹玙老师的 Frustum 3D / MOSS，保留 [上游 MIT 许可](licenses/Frustum-LICENSE.txt)。相机操作设计参考灰暗x 的 ComfyUI-bsk_UI。预览使用 Three.js，图标使用 Lucide。详情见[程序署名页](docs/credits.png)与[组件许可说明](THIRD_PARTY_NOTICES.md)。

NAI 取景台是独立社区适配项目。
