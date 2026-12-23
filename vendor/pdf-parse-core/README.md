# pdf-parse-core（vendored）

PDF 解析内核（PaddleOCR / MinerU 两个 provider、统一错误码、输出整理、store-only ZIP），
**字节级同步**自 `arxiv-md/packages/pdf-parse-core/src/`：

- 上游仓库：https://github.com/Tendo33/arxiv-md（MIT，作者同为 SimonSun）
- 路径：`packages/pdf-parse-core/src/`
- 一致性校验：由 `to-md-mcp` 的 `npm run check:parity` 强制校验 `src/` 字节一致。
- 许可：MIT，版权行「Copyright (c) 2025 SimonSun」，原样保留为本目录的 `LICENSE`。

规则：

- `src/` 下的文件不在本仓库单独修改；要改先改 `arxiv-md/packages/pdf-parse-core/src/`，再同步到此处并通过 `check:parity`。
- `journal-md` 自己的差异放在插件代码里（`src/pdf/`），例如 `journalPaddleProvider` 的文件上传路径。
- 内核不能 import 插件代码（由 `.eslintrc.json` 的 `no-restricted-imports` 保证）。
- 插件通过 webpack / jest 别名 `@pdf-core/*` 引用 `src/`。
