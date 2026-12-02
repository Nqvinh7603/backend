# SteelReed plugin for IntelliJ IDEA

This plugin brings the SteelReed coding exercises into the IDE. You can browse the catalog, open an exercise as a real `Main.java`, run the examples, and submit against every test. Everything goes through the same `/api/code/*` API as the website, with a personal token instead of the session cookie.

## Build and run

Builds use JDK 21+. The Gradle wrapper is committed. The first build downloads IntelliJ IDEA 2025.3 (about 1 GB) into the Gradle cache.

```bash
cd apps/ide-intellij
./gradlew test            # unit tests: API client (mock HTTP server), HTML rendering, workspace, bundles
./gradlew runIde          # sandbox IDE with the plugin installed
./gradlew buildPlugin     # → build/distributions/steelreed-intellij-<version>.zip
./gradlew verifyPlugin    # JetBrains Plugin Verifier: IDEA 2025.3 (oldest supported) and 2026.3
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

- **Shortcuts:** Ctrl+Enter runs the examples and Ctrl+Shift+Enter submits (Cmd on macOS). Both actions are enabled only inside a SteelReed `Main.java`, so these keys keep their usual meaning in other files.
- **Errors:** compile errors are underlined on their line, appear in the error stripe, and are listed in the Results tab with links to the line.
- **Access:** reading is open to everyone. Running and submitting a Pro exercise need Pro, the same rule as on the website. A 403 `pro_required` leads to the plans page.
- **Token handling:** the token lives only in the IDE password store. It is sent only in the `Authorization: Bearer` header, never in a URL. A 401 forgets it and asks the member to sign in again.
- **Language:** the UI text is in `messages/SteelReedBundle*.properties` (English and Vietnamese). IntelliJ has no Vietnamese language pack, so `SteelReedBundle` chooses the language itself: Auto follows the JVM locale, or the language set in Settings. A test checks that both files have the same keys.

## Publishing (owner)

1. Create a JetBrains Marketplace account and a vendor profile "SteelReed" at https://plugins.jetbrains.com.
2. Upload the first `build/distributions/*.zip` by hand. JetBrains reviews it, which usually takes 1–2 business days.
3. For later versions, set `PUBLISH_TOKEN` and run `./gradlew publishPlugin`.
