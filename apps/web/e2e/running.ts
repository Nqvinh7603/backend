import type { Page } from "@playwright/test";

// Chờ React gắn vào phần tử: HTML dựng sẵn hiện trước, bấm lúc đó thì không có gì xảy ra. Máy dev chậm có thể cách nhau vài giây.
export const waitUntilRunning = (page: Page, selector: string) =>
  page.waitForFunction((query) => Object.keys(document.querySelector(query) ?? {}).some((key) => key.startsWith("__react")), selector);
