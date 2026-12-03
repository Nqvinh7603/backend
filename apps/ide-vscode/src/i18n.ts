// UI language of the extension, independent of VS Code's display language (most Vietnamese devs run VS Code in
// English). Setting steelreed.language: "auto" follows VS Code, "vi" / "en" force it. The same language picks the
// exercise statements (?locale=) and every runtime string. Vietnamese strings live in l10n/bundle.l10n.vi.json;
// English is the key itself. No `vscode` import: unit-testable.
import vi from "../l10n/bundle.l10n.vi.json";
import { identity, type Translate } from "./format";

export type Language = "vi" | "en";

const VI: Record<string, string> = vi;

export function resolveLanguage(setting: string | undefined, displayLanguage: string): Language {
  if (setting === "vi" || setting === "en") return setting;
  return displayLanguage.toLowerCase().startsWith("vi") ? "vi" : "en";
}

export function translator(language: Language): Translate {
  return (message, ...args) => identity(language === "vi" ? (VI[message] ?? message) : message, ...args);
}

export function otherLanguage(language: Language): Language {
  return language === "vi" ? "en" : "vi";
}

export function viKeys(): string[] {
  return Object.keys(VI);
}

let current: Language = "en";

export function setLanguage(language: Language) {
  current = language;
}

export function currentLanguage(): Language {
  return current;
}

/** Translate with the current language (set by the extension on start and whenever the setting changes). */
export const t: Translate = (message, ...args) => translator(current)(message, ...args);
