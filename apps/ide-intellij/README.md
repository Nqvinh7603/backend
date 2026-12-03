# SteelReed plugin for IntelliJ IDEA

This plugin brings the SteelReed coding exercises into the IDE. You can browse the catalog, open an exercise as a real `Main.java`, run the examples, and submit against every test. Everything goes through the same `/api/code/*` API as the website, with a personal token instead of the session cookie.

## Build and run

Builds use JDK 21+. The Gradle wrapper is committed. The first build downloads IntelliJ IDEA Community 2024.1 (about 1 GB) into the Gradle cache.

**Supported IDEs (0.2.1): IntelliJ IDEA 2024.1 and newer** (since-build 241, no until-build). The Marketplace hides a plugin from IDEs older than its since-build, so the plugin is compiled against the oldest supported platform: Java 17 bytecode (2024.1 runs on JBR 17), and Kotlin language/API 1.9 (the stdlib bundled with 2024.1; the plugin never bundles its own). Kotlin Gradle plugin 2.2.x is pinned because 2.4 no longer compiles for language 1.9. Newer platform APIs must not be used unless they exist in 2024.1; `verifyPlugin` checks every supported line.

```bash
cd apps/ide-intellij
./gradlew test            # unit tests: API client (mock HTTP server), HTML rendering, workspace, bundles
./gradlew runIde          # sandbox IDE with the plugin installed
./gradlew buildPlugin     # → build/distributions/steelreed-intellij-<version>.zip
./gradlew verifyPlugin    # Plugin Verifier: IDEA 2024.1, 2024.3, 2025.1, 2025.2 (Community), 2025.3 and 2026.3
```

To try it against a local stack, set Settings → Tools → SteelReed → Server to `http://localhost:4350` (plain `http://` is only accepted for localhost) and create a token on that site's `/me/ide/`.

## How it works

| Piece | Where |
| --- | --- |
| HTTP client, JSON models, polling of runs | `api/SteelReedApi.kt`, `api/Models.kt` (no platform classes, unit tested) |
| Statement and result pages (markdown → HTML, escaped) | `render/Html.kt` |
| Exercise files `<workspace>/<slug>/Main.java` | `Workspace.kt` (default `~/SteelReed`, never overwrites) |
| Token storage (PasswordSafe, keyed by server) and session | `session/SteelReedSession.kt` |
| Server, folder and language settings | `settings/` (Settings → Tools → SteelReed) |
| Tool window (Exercises / Statement / Results), sign-in dialog, editor banner | `ui/` |
| Run, submit, diagnostics highlighting, error notifications | `SteelReedProject.kt`, `actions/Actions.kt` |
| Local "Run examples" on the member's JDK, JDK discovery | `local/LocalRunner.kt`, `local/Jdk.kt` (no platform classes, tested with a real JDK) |

- **Local run (0.2.0):** Run examples executes on the member's own JDK 21+. It looks for the JDK in this order: the setting, the project SDK, `JAVA_HOME`, then `PATH`. It mirrors the server sandbox: the same `javac` flags, the same `-Xmx{memoryMb}m -Xss4m -XX:+UseSerialGC`, and the same verdicts and output normalisation as `Grader`. The time budget is 3× the server limit (at least 2 s), stdout is capped at 64 KB, and the temp dir is deleted afterwards. Without a JDK 21+ the run falls back to the server once, with a notification. Submit always goes to the server, because hidden tests never leave it and "solved" counts only there. Pro exercises can be run locally by every member; submitting them needs Pro (owner, 02/12/2026). Settings → Tools → SteelReed → "Run examples: on this machine / on the server".

- **Shortcuts:** Ctrl+Enter runs the examples and Ctrl+Shift+Enter submits (Cmd on macOS). Both actions are enabled only inside a SteelReed `Main.java`, so these keys keep their usual meaning in other files.
- **Errors:** compile errors are underlined on their line, appear in the error stripe, and are listed in the Results tab with links to the line.
- **Access:** reading is open to everyone, and running the examples locally is open to every member. Submitting a Pro exercise (and running it on the server) needs Pro, the same rule as on the website. A 403 `pro_required` leads to the plans page.
- **Token handling:** the token lives only in the IDE password store. It is sent only in the `Authorization: Bearer` header, never in a URL. A 401 forgets it and asks the member to sign in again.
- **Language:** the UI text is in `messages/SteelReedBundle*.properties` (English and Vietnamese). IntelliJ has no Vietnamese language pack, so `SteelReedBundle` chooses the language itself: Auto follows the JVM locale, or the language set in Settings. A test checks that both files have the same keys.
- **VI/EN switch (0.2.1):** the first button of the SteelReed toolbar draws the language in use (`LanguageIcon`). A click switches both the plugin texts and the exercise content (titles and statements are fetched again with `?locale=`). It saves the choice as the explicit Settings language, so `auto` becomes `vi` or `en`, and redraws the tree, tab titles, statement and last result in every open project (`SteelReedProject.onLanguageChanged`). The toggle rules are in `LanguageToggle` and covered by `LanguageToggleTest`. Changing the language in Settings redraws the same way.

## Publishing (owner)

1. Create a JetBrains Marketplace account and a vendor profile "SteelReed" at https://plugins.jetbrains.com.
2. Upload the first `build/distributions/*.zip` by hand. JetBrains reviews it, which usually takes 1–2 business days.
3. For later versions, set `PUBLISH_TOKEN` and run `./gradlew publishPlugin`.
