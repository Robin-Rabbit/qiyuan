# APKMirror 提交资料

APKMirror 目前以上传表单 + 人工审核为主，需要账号登录。准备以下内容：

| 字段 | 内容 |
|---|---|
| App name | 启源 (Qiyuan) |
| Package | app.qiyuan.rp |
| Version | 0.1.6 |
| Version code | 10 |
| Developer | Qiyuan |
| Category | Books & Reference（或 Entertainment） |
| Requires Android | 8.0+ |
| Architecture | Universal（无 native libs） |
| APK | `android-app/dist/启源-0.1.6.apk` |
| SHA-256 | `4223f6febe4e75be4c6c5d12d3facb5d9ba19d82a76b208129f4e839bafb2509` |
| Signing certificate SHA-256 | `d0452d999f5234db0e843ec4a33dbcb5ac258b010882d3b8e75e6b06de92e58f` |
| Icon | `android-app/store/icon-512.png` |
| Screenshots | `android-app/store/screenshots/*.png` |
| Changelog | 见下方 |

## 简介

启源是一款单机 AI 互动叙事应用。没有账号，没有自有服务器；世界卡、角色、对话、记忆与时间线都保存在设备上。支持自由模式与剧情模式，NPC 拥有独立记忆与演化，模型接口由用户自行配置。

## 更新日志

- 0.1.6：NPC 自主行动改为后台运行，不进入前台聊天、不显示位置或状态代码块；仅触发世界级事件时可在世界事件簿查看；旧存档自动迁移
- 内置《九州》玩家角色更新为「深渊」；三套 Agent 评估修复继续保留
- 应用标识自 0.1.4 起更换为 app.qiyuan.rp 与新签名证书；0.1.3 及更早版本需导出存档后重装

## 上传步骤

1. 登录 <https://www.apkmirror.com/>。
2. 进入 Upload / Submit 页面。
3. 填写应用名、包名、版本、开发者、分类与更新日志。
4. 上传 APK、图标与截图。
5. 提交后等待人工审核；GitHub Releases：<https://github.com/Robin-Rabbit/qiyuan/releases/tag/v0.1.6>。
6. 0.1.4 起使用新包名与新签名证书，与 0.1.2 投稿不是同一应用标识，请在审核说明中注明。
