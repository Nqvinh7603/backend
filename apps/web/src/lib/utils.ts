import { createCn } from "cn/config";

// Cỡ chữ riêng của thang chữ (--text-* trong globals.css): khai cho bộ gộp class biết đây là cỡ chữ,
// nếu không `text-nav text-primary` bị coi là hai màu và mất cỡ chữ.
export const TEXT_SIZES = ["hero", "hero-sm", "question", "display", "title", "title-sm", "heading", "stat", "subhead", "lead", "item", "desc", "nav", "ui", "board", "meta", "tag", "label", "caption"] as const;

export const cn = createCn({ extend: { classGroups: { "font-size": [{ text: [...TEXT_SIZES] }] } } });
