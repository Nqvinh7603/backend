import * as vscode from "vscode";
import type { ExerciseSummary } from "./api";
import { groupByTopic, type TopicGroup } from "./format";
import { t } from "./i18n";

type Node = { kind: "topic"; group: TopicGroup } | { kind: "exercise"; exercise: ExerciseSummary } | { kind: "message"; text: string };

// Activity-bar list: topics → exercises. Solved ✓, Pro exercises locked when the account is not Pro.
export class ExerciseTree implements vscode.TreeDataProvider<Node> {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;
  private exercises: ExerciseSummary[] = [];
  private isPro = false;
  private message: string | null = null;

  set(exercises: ExerciseSummary[], isPro: boolean) {
    this.exercises = exercises;
    this.isPro = isPro;
    this.message = null;
    this.changed.fire();
  }

  showMessage(text: string | null) {
    this.exercises = [];
    this.message = text;
    this.changed.fire();
  }

  find(slug: string) {
    return this.exercises.find((exercise) => exercise.slug === slug);
  }

  all() {
    return this.exercises;
  }

  getChildren(node?: Node): Node[] {
    if (!node) {
      if (this.message) return [{ kind: "message", text: this.message }];
      return groupByTopic(this.exercises).map((group) => ({ kind: "topic", group }));
    }
    return node.kind === "topic" ? node.group.exercises.map((exercise) => ({ kind: "exercise", exercise })) : [];
  }

  getTreeItem(node: Node): vscode.TreeItem {
    if (node.kind === "message") {
      const item = new vscode.TreeItem(node.text);
      item.iconPath = new vscode.ThemeIcon("info");
      return item;
    }
    if (node.kind === "topic") {
      const item = new vscode.TreeItem(node.group.topic, vscode.TreeItemCollapsibleState.Expanded);
      item.description = `${node.group.solved}/${node.group.exercises.length}`;
      item.contextValue = "topic";
      return item;
    }
    const exercise = node.exercise;
    const locked = exercise.access !== "free" && !this.isPro;
    const item = new vscode.TreeItem(exercise.title);
    item.description = `${exercise.difficulty} · ${exercise.minutes}′`;
    item.iconPath = exercise.solved
      ? new vscode.ThemeIcon("pass-filled", new vscode.ThemeColor("testing.iconPassed"))
      : locked
        ? new vscode.ThemeIcon("lock")
        : new vscode.ThemeIcon(exercise.progress?.attempted ? "circle-large-outline" : "circle-outline");
    const status = exercise.solved ? t("Solved") : locked && exercise.access === "pro_only" ? t("Pro: opening this exercise needs Pro") : locked ? t("Pro: try it on your machine with Run, submitting needs Pro") : t("Not solved yet");
    item.tooltip = new vscode.MarkdownString(`**${exercise.title}**\n\n${exercise.difficulty} · ${exercise.minutes}′ · ${status}`);
    item.contextValue = locked ? "exercise-locked" : "exercise";
    item.command = { command: "steelreed.openExercise", title: t("Open exercise"), arguments: [exercise.slug] };
    return item;
  }
}
