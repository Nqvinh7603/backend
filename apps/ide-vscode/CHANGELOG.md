# Changelog

## 0.2.0

- Run executes the examples on your machine with your JDK (21+): instant, no queue, not a submission. Same javac flags, output rules and diagnostics as the server.
- Submit still grades on the server (hidden tests, Pro rule unchanged).
- Without JDK 21+ Run falls back to the server, with a one-time notice.
- Every member can try Pro exercises locally; submitting them needs Pro.
- New settings `steelreed.runLocation` and `steelreed.javaHome`.

## 0.1.0

- Sign in with a personal token from steelreed.com/me/ide.
- Exercise list by topic, task panel, Main.java per exercise.
- Run examples (Ctrl/⌘+Enter) and submit (Ctrl/⌘+Shift+Enter) with per-test results and compile errors on the right lines.
- Vietnamese and English UI.
