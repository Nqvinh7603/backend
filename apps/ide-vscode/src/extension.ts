import { randomBytes } from "node:crypto";
import * as vscode from "vscode";
import { ApiError, isLocked, RunTimeoutError, SteelReedClient, TOKEN_PATTERN, type Exercise, type Locale, type RunMode, type RunResponse, type Session } from "./api";
import { editorDiagnostics, resultBody, summarize } from "./format";
import { findJdk, localTimeLimit, runLocally, SERVER_JAVA, type JdkLookup } from "./local";
import { page, statementBody } from "./pages";
import { ensureStarter, hasCode, resolveRoot, slugOf } from "./paths";
import { currentLanguage, otherLanguage, resolveLanguage, setLanguage, t, type Language } from "./i18n";
import { ExerciseTree } from "./tree";

const TOKEN_KEY = "steelreed.token";
// Shown once per install: why Run went to the server instead of this machine.
const NO_JDK_NOTICE = "steelreed.noJdkNotice";

class SteelReed {
  private client: SteelReedClient | null = null;
  private session: Session | null = null;
  private readonly tree = new ExerciseTree();
  private readonly details = new Map<string, Exercise>();
  private readonly diagnostics = vscode.languages.createDiagnosticCollection("steelreed");
  private readonly status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
  private statementPanel: vscode.WebviewPanel | null = null;
  private resultPanel: vscode.WebviewPanel | null = null;
  private isRunning = false;
  private jdk: JdkLookup | null = null;
  // What the open panels show, so they can be drawn again in the other language.
  private statementSlug: string | null = null;
  private lastResult: { slug: string; run: RunResponse; uri: vscode.Uri; notes: () => string[] } | null = null;

  constructor(private readonly context: vscode.ExtensionContext) {}

  activate() {
    const { subscriptions } = this.context;
    subscriptions.push(
      this.diagnostics,
      this.status,
      vscode.window.registerTreeDataProvider("steelreed.exercises", this.tree),
      vscode.commands.registerCommand("steelreed.signIn", () => this.signIn()),
      vscode.commands.registerCommand("steelreed.signOut", () => this.signOut()),
      vscode.commands.registerCommand("steelreed.refresh", () => this.refresh()),
      vscode.commands.registerCommand("steelreed.openExercise", (slug?: string) => this.openExercise(slug)),
      vscode.commands.registerCommand("steelreed.run", () => this.run("RUN")),
      vscode.commands.registerCommand("steelreed.submit", () => this.run("SUBMIT")),
      vscode.commands.registerCommand("steelreed.showStatement", () => this.showStatementForActive()),
      vscode.commands.registerCommand("steelreed.showSolution", () => this.showSolution()),
      vscode.commands.registerCommand("steelreed.switchLanguage", () => this.switchLanguage()),
      vscode.commands.registerCommand("steelreed.switchToVietnamese", () => this.switchLanguage("vi")),
      vscode.commands.registerCommand("steelreed.switchToEnglish", () => this.switchLanguage("en")),
      vscode.window.onDidChangeActiveTextEditor(() => this.updateActiveContext()),
      vscode.workspace.onDidChangeConfiguration((event) => {
        if (event.affectsConfiguration("steelreed.baseUrl")) void this.restore();
        if (event.affectsConfiguration("steelreed.workspaceFolder")) this.updateActiveContext();
        if (event.affectsConfiguration("steelreed.javaHome")) this.jdk = null;
        if (event.affectsConfiguration("steelreed.language")) void this.applyLanguage();
      }),
    );
    this.updateActiveContext();
    this.syncLanguage();
    void this.restore();
  }

  // Effective language from the setting (auto = VS Code's display language), also a context key so the view-title
  // button shows the language it switches to.
  private syncLanguage(): Language {
    const language = resolveLanguage(vscode.workspace.getConfiguration("steelreed").get<string>("language"), vscode.env.language);
    setLanguage(language);
    void vscode.commands.executeCommand("setContext", "steelreed.language", language);
    return language;
  }

  private async switchLanguage(target?: Language) {
    const next = target ?? otherLanguage(currentLanguage());
    await vscode.workspace.getConfiguration("steelreed").update("language", next, vscode.ConfigurationTarget.Global);
  }

  // Setting changed: new strings, list and statement fetched again in the new language, open panels drawn again.
  private async applyLanguage() {
    const before = currentLanguage();
    if (this.syncLanguage() === before) return;
    this.details.clear();
    await this.refresh();
    if (this.statementPanel && this.statementSlug) {
      try {
        const exercise = await this.loadExercise(this.statementSlug, true);
        if (exercise) this.showStatement(exercise);
      } catch (error) {
        this.showError(error);
      }
    }
    if (this.resultPanel && this.lastResult) {
      const { slug, run, uri, notes } = this.lastResult;
      const document = vscode.workspace.textDocuments.find((doc) => doc.uri.toString() === uri.toString());
      if (document) this.renderResult(slug, run, document, notes);
    }
    vscode.window.setStatusBarMessage(currentLanguage() === "vi" ? "SteelReed: Tiếng Việt" : "SteelReed: English", 3000);
  }

  private get baseUrl() {
    return (vscode.workspace.getConfiguration("steelreed").get<string>("baseUrl") || "https://steelreed.com").replace(/\/+$/, "");
  }

  private get root() {
    return resolveRoot(vscode.workspace.getConfiguration("steelreed").get<string>("workspaceFolder"));
  }

  private get runLocally() {
    return vscode.workspace.getConfiguration("steelreed").get<string>("runLocation", "local") !== "server";
  }

  // Looked up once (and again when steelreed.javaHome changes): setting → JAVA_HOME → javac on PATH.
  private lookupJdk() {
    this.jdk ??= findJdk({ setting: vscode.workspace.getConfiguration("steelreed").get<string>("javaHome") });
    return this.jdk;
  }

  private get locale(): Locale {
    return currentLanguage();
  }

  private newClient(token: string) {
    return new SteelReedClient(this.baseUrl, token, fetch, `steelreed-vscode/${this.context.extension.packageJSON.version} vscode/${vscode.version}`);
  }

  private async setSignedIn(client: SteelReedClient | null, session: Session | null) {
    this.client = client;
    this.session = session;
    await vscode.commands.executeCommand("setContext", "steelreed.signedIn", Boolean(client));
  }

  // On start (and when the server address changes): reuse the stored token if it is still valid.
  private async restore() {
    const token = await this.context.secrets.get(TOKEN_KEY);
    if (!token) return this.setSignedIn(null, null);
    const client = this.newClient(token);
    try {
      await this.setSignedIn(client, await client.session());
      await this.refresh();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        await this.context.secrets.delete(TOKEN_KEY);
        await this.setSignedIn(null, null);
        void vscode.window.showWarningMessage(t("Your SteelReed token has expired or was revoked. Sign in again with a new token."), t("Sign in")).then((pick) => { if (pick) void this.signIn(); });
        return;
      }
      // Offline or server error: keep the token, show the problem in the list.
      await this.setSignedIn(client, null);
      this.tree.showMessage(t("Could not reach {0}. Use Refresh to try again.", this.baseUrl));
    }
  }

  private async signIn() {
    const token = await this.askToken();
    if (!token) return;
    const client = this.newClient(token);
    try {
      const session = await vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title: t("Checking the token…") }, () => client.session());
      await this.context.secrets.store(TOKEN_KEY, token);
      await this.setSignedIn(client, session);
      void vscode.window.showInformationMessage(session.pro ? t("Signed in as {0} (Pro).", session.name) : t("Signed in as {0}.", session.name));
      await this.refresh();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        void vscode.window.showErrorMessage(t("This token is not valid (wrong, expired or revoked). Create a new one on steelreed.com/me/ide."));
      } else {
        this.showError(error);
      }
    }
  }

  private askToken(): Promise<string | undefined> {
    return new Promise((resolve) => {
      const input = vscode.window.createInputBox();
      const openPage: vscode.QuickInputButton = { iconPath: new vscode.ThemeIcon("link-external"), tooltip: t("Create a token on steelreed.com") };
      input.title = t("Sign in to SteelReed");
      input.prompt = t("Paste the personal token from {0}/me/ide/ (button on the right opens the page).", this.baseUrl);
      input.placeholder = "sr_…";
      input.password = true;
      input.ignoreFocusOut = true;
      input.buttons = [openPage];
      let done = false;
      const finish = (value: string | undefined) => {
        if (done) return;
        done = true;
        input.dispose();
        resolve(value);
      };
      input.onDidTriggerButton(() => void vscode.env.openExternal(vscode.Uri.parse(`${this.baseUrl}/me/ide/`)));
      input.onDidChangeValue((value) => {
        input.validationMessage = value.trim() && !TOKEN_PATTERN.test(value.trim()) ? t("A token looks like sr_ followed by 43 letters, digits, - or _.") : undefined;
      });
      input.onDidAccept(() => {
        const value = input.value.trim();
        if (TOKEN_PATTERN.test(value)) finish(value);
      });
      input.onDidHide(() => finish(undefined));
      input.show();
    });
  }

  private async signOut() {
    await this.context.secrets.delete(TOKEN_KEY);
    await this.setSignedIn(null, null);
    this.tree.set([], false);
    this.details.clear();
    void vscode.window.showInformationMessage(t("Signed out. The token still works until you revoke it on steelreed.com/me/ide."));
  }

  private async refresh() {
    const client = this.client;
    if (!client) return;
    try {
      if (!this.session) this.session = await client.session();
      this.tree.set(await client.exercises(this.locale), this.session.pro);
    } catch (error) {
      this.tree.showMessage(t("Could not load the exercises."));
      this.showError(error);
    }
  }

  private requireClient() {
    if (this.client) return this.client;
    void vscode.window.showInformationMessage(t("Sign in to SteelReed first."), t("Sign in")).then((pick) => { if (pick) void this.signIn(); });
    return null;
  }

  private async loadExercise(slug: string, force = false) {
    const cached = this.details.get(slug);
    if (cached && !force) return cached;
    const client = this.requireClient();
    if (!client) return null;
    const exercise = await client.exercise(slug, this.locale);
    this.details.set(slug, exercise);
    return exercise;
  }

  private async openExercise(slug?: string) {
    if (!this.requireClient()) return;
    try {
      if (!slug) {
        if (!this.tree.all().length) await this.refresh();
        const pick = await vscode.window.showQuickPick(
          this.tree.all().map((e) => ({ label: `${e.solved ? "$(pass-filled) " : e.access !== "free" && !this.session?.pro ? "$(lock) " : ""}${e.title}`, description: `${e.topic} · ${e.difficulty} · ${e.minutes}′`, slug: e.slug })),
          { placeHolder: t("Choose an exercise"), matchOnDescription: true },
        );
        if (!pick) return;
        slug = pick.slug;
      }
      const exercise = await this.loadExercise(slug, true);
      if (!exercise) return;
      if (isLocked(exercise) && !(await hasCode(this.root, exercise.slug))) {
        // Nothing to write in yet: no blank Main.java, just say why and where to go.
        void vscode.window.showInformationMessage(t("“{0}” is for Pro members. Free exercises have no lock in the list.", exercise.title), t("Unlock Pro")).then((pick) => { if (pick) this.openPro(); });
        return;
      }
      const { file, created } = await ensureStarter(this.root, exercise.slug, exercise.starter);
      const document = await vscode.workspace.openTextDocument(file);
      await vscode.window.showTextDocument(document, { viewColumn: vscode.ViewColumn.One, preview: false });
      this.showStatement(exercise);
      if (!created) vscode.window.setStatusBarMessage(t("Opened your existing code for {0}.", exercise.title), 4000);
      if (!exercise.canRun) {
        const message = this.runLocally ? t("Try this exercise on your machine with Run. Submitting it for grading needs Pro.") : t("You can read this exercise. Running and submitting it needs Pro.");
        void vscode.window.showInformationMessage(message, t("Unlock Pro")).then((pick) => { if (pick) this.openPro(); });
      }
    } catch (error) {
      this.showError(error);
    }
  }

  private nonce() {
    return randomBytes(16).toString("base64");
  }

  private showStatement(exercise: Exercise) {
    const title = exercise.title;
    this.statementSlug = exercise.slug;
    if (!this.statementPanel) {
      this.statementPanel = vscode.window.createWebviewPanel("steelreed.statement", title, { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true }, { enableScripts: false, enableFindWidget: true, localResourceRoots: [] });
      this.statementPanel.onDidDispose(() => {
        this.statementPanel = null;
        this.statementSlug = null;
      });
    } else {
      this.statementPanel.reveal(vscode.ViewColumn.Beside, true);
    }
    this.statementPanel.title = title;
    this.statementPanel.webview.html = page(this.statementPanel.webview.cspSource, this.nonce(), title, statementBody(exercise, t, process.platform === "darwin"));
  }

  private activeSlug() {
    const editor = vscode.window.activeTextEditor;
    return editor && editor.document.uri.scheme === "file" ? slugOf(this.root, editor.document.uri.fsPath) : null;
  }

  private updateActiveContext() {
    void vscode.commands.executeCommand("setContext", "steelreed.exerciseActive", Boolean(this.activeSlug()));
  }

  private async showStatementForActive() {
    const slug = this.activeSlug();
    if (!slug) return;
    try {
      const exercise = await this.loadExercise(slug);
      if (exercise) this.showStatement(exercise);
    } catch (error) {
      this.showError(error);
    }
  }

  private async run(mode: RunMode) {
    const editor = vscode.window.activeTextEditor;
    const slug = this.activeSlug();
    if (!editor || !slug) {
      void vscode.window.showInformationMessage(t("Open an exercise's Main.java first."));
      return;
    }
    const client = this.requireClient();
    if (!client) return;
    if (this.isRunning) {
      void vscode.window.showInformationMessage(t("A run is already in progress."));
      return;
    }
    this.isRunning = true;
    const document = editor.document;
    try {
      if (document.isDirty) await document.save();
      // Run = the examples on this machine (no queue, no server cost); Submit always goes to the server.
      if (mode === "RUN" && this.runLocally && (await this.runOnThisMachine(slug, document))) return;
      const label = mode === "SUBMIT" ? t("Submitting") : t("Running examples");
      this.setStatus(`$(sync~spin) ${label}…`);
      const result = await client.runAndWait(slug, mode, document.getText(), {
        onProgress: (run) => this.setStatus(run.status === "QUEUED" && run.queuePosition > 0 ? `$(sync~spin) ${t("Queued: position {0}", run.queuePosition)}` : `$(sync~spin) ${label}…`),
      });
      this.showResult(slug, result, document);
    } catch (error) {
      this.showError(error);
    } finally {
      this.isRunning = false;
      this.status.hide();
    }
  }

  // True when the run happened locally; false to fall back to the server (no usable JDK).
  private async runOnThisMachine(slug: string, document: vscode.TextDocument) {
    const lookup = this.lookupJdk();
    if (lookup.kind !== "found") {
      if (!this.context.globalState.get<boolean>(NO_JDK_NOTICE)) {
        void this.context.globalState.update(NO_JDK_NOTICE, true);
        const message = lookup.kind === "old"
          ? t("Your JDK is Java {0}; running locally needs JDK 21+. Running on the server for now.", lookup.major)
          : t("No JDK found, running on the server. Install JDK 21+ (or set steelreed.javaHome) to run on your machine.");
        void vscode.window.showInformationMessage(message);
      }
      return false;
    }
    const exercise = await this.loadExercise(slug);
    if (!exercise) return true;
    this.setStatus(`$(sync~spin) ${t("Running on your machine…")}`);
    const run = await runLocally(lookup.jdk, document.getText(), exercise);
    const major = lookup.jdk.major;
    const oldJava = Boolean(run.result && !run.result.compiled && major < SERVER_JAVA);
    // A function, so the notes follow a later language switch.
    const notes = () => [
      t("Ran on your machine · JDK {0} · not a submission", major),
      t("Local time limit: {0} ms (machines differ; the server limit is {1} ms).", localTimeLimit(exercise.timeLimitMs), exercise.timeLimitMs),
      ...(oldJava ? [t("The server grades with Java {0}.", SERVER_JAVA)] : []),
    ];
    this.showResult(slug, { ...run, exercise: slug }, document, notes);
    return true;
  }

  private setStatus(text: string) {
    this.status.text = text;
    this.status.tooltip = "SteelReed";
    this.status.show();
  }

  private showResult(slug: string, run: RunResponse, document: vscode.TextDocument, notes: () => string[] = () => []) {
    const title = this.renderResult(slug, run, document, notes);
    const summary = summarize(run, t);
    if (summary.kind === "accepted") {
      void vscode.window.showInformationMessage(t("{0}: accepted. Nice work!", title));
      this.details.delete(slug);
      void this.refresh();
    } else {
      vscode.window.setStatusBarMessage(`SteelReed: ${summary.text}`, 6000);
    }
  }

  // Diagnostics and the results panel in the current language; returns the exercise title.
  private renderResult(slug: string, run: RunResponse, document: vscode.TextDocument, notes: () => string[]) {
    this.lastResult = { slug, run, uri: document.uri, notes };
    const exercise = this.details.get(slug) ?? this.tree.find(slug);
    const title = exercise?.title ?? slug;
    this.diagnostics.set(
      document.uri,
      editorDiagnostics(run.result, document.lineCount).map((d) => {
        const range = document.lineAt(d.line0).range;
        const diagnostic = new vscode.Diagnostic(range, d.message, d.severity.toLowerCase() === "warning" ? vscode.DiagnosticSeverity.Warning : vscode.DiagnosticSeverity.Error);
        diagnostic.source = "SteelReed";
        return diagnostic;
      }),
    );
    if (!this.resultPanel) {
      this.resultPanel = vscode.window.createWebviewPanel("steelreed.result", t("Result"), { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true }, { enableScripts: false, enableFindWidget: true, localResourceRoots: [] });
      this.resultPanel.onDidDispose(() => {
        this.resultPanel = null;
        this.lastResult = null;
      });
    } else {
      this.resultPanel.reveal(vscode.ViewColumn.Beside, true);
    }
    this.resultPanel.title = t("Result: {0}", title);
    this.resultPanel.webview.html = page(this.resultPanel.webview.cspSource, this.nonce(), title, resultBody(run, title, t, notes()));
    return title;
  }

  private async showSolution() {
    const slug = this.activeSlug();
    const client = this.requireClient();
    if (!slug || !client) return;
    try {
      const { source } = await client.solution(slug);
      const document = await vscode.workspace.openTextDocument({ language: "java", content: source });
      await vscode.window.showTextDocument(document, { viewColumn: vscode.ViewColumn.Beside, preview: true });
    } catch (error) {
      if (error instanceof ApiError && error.code === "solution_locked") {
        const exercise = this.details.get(slug);
        const left = exercise ? Math.max(exercise.progress.failedSubmitsToUnlock - exercise.progress.failedSubmits, 1) : null;
        void vscode.window.showInformationMessage(left ? t("The solution unlocks once you solve it, or after {0} more failed submissions.", left) : t("The solution unlocks once you solve it, or after a few failed submissions."));
        return;
      }
      this.showError(error);
    }
  }

  private openPro() {
    void vscode.env.openExternal(vscode.Uri.parse(`${this.baseUrl}/pro/`));
  }

  private showError(error: unknown) {
    if (error instanceof RunTimeoutError) {
      void vscode.window.showWarningMessage(t("The grader is taking too long. Try again in a minute."));
      return;
    }
    if (!(error instanceof ApiError)) {
      void vscode.window.showErrorMessage(t("Something went wrong: {0}", error instanceof Error ? error.message : String(error)));
      return;
    }
    switch (true) {
      case error.status === 0 && error.code === "cancelled":
        return;
      case error.status === 0:
        void vscode.window.showErrorMessage(t("Could not reach {0}. Check your connection.", this.baseUrl));
        return;
      case error.status === 401:
        void this.context.secrets.delete(TOKEN_KEY).then(() => this.setSignedIn(null, null));
        void vscode.window.showWarningMessage(t("Your SteelReed token has expired or was revoked. Sign in again with a new token."), t("Sign in")).then((pick) => { if (pick) void this.signIn(); });
        return;
      case error.code === "pro_required":
        void vscode.window.showInformationMessage(t("Running and submitting this exercise needs Pro."), t("Unlock Pro")).then((pick) => { if (pick) this.openPro(); });
        return;
      case error.status === 429:
        void vscode.window.showWarningMessage(error.retryAfterSec ? t("Too many runs right now. Try again in {0} s.", error.retryAfterSec) : t("Too many runs right now. Try again shortly."));
        return;
      case error.status === 404:
        void vscode.window.showErrorMessage(t("This exercise no longer exists. Refresh the list."));
        return;
      default:
        void vscode.window.showErrorMessage(t("SteelReed error ({0}): {1}", error.status, error.message));
    }
  }
}

export function activate(context: vscode.ExtensionContext) {
  new SteelReed(context).activate();
}

export function deactivate() {}
