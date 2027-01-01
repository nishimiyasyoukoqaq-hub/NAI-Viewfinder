# 署名与许可范围

## 新增代码

本项目有权授权的新增代码采用 [MIT + NO CLAUDE License 1.0](LICENSE)，标识为 `LicenseRef-MITNC-1.0`。Copyright (c) 2027 NAI Viewfinder contributors。

这是一份源码可见许可，对 Anthropic 及条文定义的其他排除对象设有限制。独立用户为自身目的使用工具的情形可查阅第 2(c) 款。复制、修改及分发时请阅读 [英文许可全文](LICENSE) 并遵守其中的保留与传递条件。许可文本来自 [the-shop/mitnc 的 1.0 归档](https://github.com/the-shop/mitnc/blob/main/versions/MITNC-1.0/LICENSE)。

上述许可仅适用于本项目新增且有权授权的程序代码，包括界面、取景与出词逻辑、通信适配、桌面宿主、构建脚本和测试中的新增部分。上游代码、第三方组件、词库数据、文档和图片均保留各自的权利与许可。使用同一个文件组织代码或打包为单个 HTML 不会改变这一范围。

## 上游改编与创作参考

本项目的主体 Skill 来自 B 站 UP 主[陆玹玙（Luxvanyu）](https://space.bilibili.com/227002703)发布的 [prompt-craft v11.0 public-lite](https://github.com/Luxvanyu/prompt-craft/releases/tag/v11.0)。感谢 B 站 UP 主陆玹玙给予本项目发布许可。

空间台、投影、部分姿势及构图预设改编自老师的 Frustum 3D / MOSS 与公开参考资料。感谢老师为创作者提供这些工具。上游原有部分沿用 [MIT 许可](licenses/Frustum-LICENSE.txt)，保留 Copyright (c) 2026 Luxvanyu。

部分提示词手法来源于 LzzyHale 的公开数据，感谢老师的分享与启发。

相机操作设计参考灰暗x 的 ComfyUI-bsk_UI。相机球、投影拾取与控制逻辑在取景台内独立实现。

## 通用组件

| 组件 | 本项目中的用途 | 原许可 |
| --- | --- | --- |
| [Three.js](https://github.com/mrdoob/three.js) 0.171.0 | 主舞台、投影与骨架 | [MIT 全文](licenses/three-LICENSE.txt) |
| [Lucide](https://github.com/lucide-icons/lucide) | 取景台界面的图标子集 | [ISC 与相关许可](licenses/Lucide-LICENSE.txt) |
| Lucide 0.460.0 | Frustum 内嵌图标 | [ISC 与相关许可](licenses/lucide-0.460.0-LICENSE.txt) |
| [Tailwind CSS](https://github.com/tailwindlabs/tailwindcss) 3.4.17 | Frustum 的静态样式 | [MIT 全文](licenses/tailwind-LICENSE.txt) |
| [Microsoft WebView2 SDK](https://www.nuget.org/packages/Microsoft.Web.WebView2/1.0.2903.40) 1.0.2903.40 | Windows 版运行组件 | 打包时保留该版本的 runtime/LICENSE.txt 和 runtime/NOTICE.txt |

## 开发工具

esbuild 用于打包网页。Playwright Core 用于界面测试。两者由开发者按锁定版本安装，应用运行时无需安装这些工具。

另见[随包署名](NOTICE.txt)和[使用说明](docs/USAGE.txt)。
