# Changelog

## 0.2.2

- Opening a Pro-only exercise without Pro now says so and links to the plans, instead of creating an empty Main.java.
- An empty Main.java left by a locked exercise gets its starter code once you have Pro. Your own code is never overwritten.
- Pro-only exercises show the lock and the Pro label in the list.

## 0.2.1

- Choose Vietnamese or English independently of VS Code's display language: new setting `steelreed.language` (auto / vi / en) and a 🌐 button on the SteelReed view. Tasks (from the server), messages, the tree and the results/task panels switch immediately; open panels are redrawn.
- Command names and settings descriptions still follow VS Code's display language (VS Code limitation).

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
