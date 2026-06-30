# OC 稿件打码工具

一个面向 OC 约稿预览图的本地防盗水印网页工具。第一版使用 Next.js 16、Tailwind CSS v4 和 shadcn/Radix 构建，核心图片处理通过浏览器 Canvas 完成。

## 功能

- 批量上传 PNG、JPEG、WebP 图片。
- 支持“铺满图片”文字水印。
- 支持“固定位置”两行文本水印，版权信息和防盗提示默认留空。
- 支持内置图片水印，使用黑、白、粉、蓝四套样图全图覆盖。
- 可调整水印透明度，最高可设为 100%；文字水印支持字号、密度、倾斜角度。
- 可按图片水印区域明暗自动适配深浅水印色，也可手动指定颜色。
- 字体通过本地 CSS 引入开源字体包：Noto Sans SC、Noto Serif SC、Source Code Pro、Maple Mono。Noto Sans SC、Noto Serif SC 和 Source Code Pro 使用可变字体包并支持字重调节；Source Code Pro 支持斜体；Maple Mono 支持斜体和连字开关。
- 默认保留原图尺寸，也可设置最大输出边长并导出 JPEG、PNG 或 WebP。
- 支持浅色/深色模式切换，并记住本机浏览器偏好。
- 可逐批生成并下载处理结果。

## 隐私边界

图片读取、打码、压缩和导出全部在浏览器本地完成。当前版本不上传图片、不提供服务端存储，也没有图片处理 API。

这个工具只能提高盗图和二次使用成本，不能替代版权登记、合同条款或平台维权流程。

## 开发

```bash
pnpm install --ignore-scripts
pnpm dev
```

常用检查：

```bash
pnpm lint
pnpm build
```

## 技术栈

- Next.js 16 App Router
- React 19
- Tailwind CSS v4
- shadcn/ui + Radix primitives
- Canvas API

## 当前限制

- 暂不支持手动画框马赛克或模糊。
- 批量下载会逐个触发文件下载，尚未打包为 zip。
- 大图批量处理会占用浏览器内存，建议按批次处理。
