模型测试页改造（5 项）：

1. **生成时实时计时器** — 新增 `testStartTime/testElapsedMs/testTimerId` + `startTestTimer/stopTestTimer`；修正错误的 `formatLatency`，新增 `formatDuration`；加载态追加「已耗时」。
2. **提示词默认值** — `mockPrompt` 预填一句写实摄影风测试提示词。
3. **生成记录缩略图预览+删除** — tile 改 div + hover 覆盖层（预览/删除按钮）；新增 `onDeleteTestImage`；新增 IPC `app:delete-test-image`（带目录越权校验 + 删 DB 行），三处同步（ipc/preload/window.d.ts）。
4. **生成记录标题打开目录** — `.mock-card-head` 右侧加「打开目录」按钮，复用 `openOutputsDir()`。
5. **测试图独立目录** — `paths.ts` 加 `testOutputsDir`（`data/test_outputs`）；`ai.ts saveTestImage` 改写该目录；`ipc.ts` 的 `list-test-images`/`list-test-generations` 扫描目录与 `dir` 改为 `testOutputsDir`，并修掉 `startsWith('test_')` 永远失配的 bug（saveBuffer 会加时间戳前缀）。

不迁移旧文件、不动任务流/证书照链路。