import type { PetId } from "../garden";
import type { Effects } from "./effects";

// Chỗ đứng: mép trên của một khối trên trang, hay sàn (el = null, đáy màn hình).
export type Ground = { el: Element | null; left: number; right: number; y: number };
export type Pose = "front" | "side";

// Phần của con vật mà tài riêng (skills.ts) được đọc và chỉnh. Máy chạy (engine.ts) là bản thật.
export interface Actor {
  readonly id: PetId;
  readonly isAdult: boolean;
  // Bề ngang hình (px) và tỉ lệ so với cỡ gốc 190, để các quãng nhảy, bay co theo cỡ con vật.
  readonly width: number;
  readonly unit: number;
  readonly dust: string;
  readonly fx: Effects;
  readonly lines: PetLines;
  x: number;
  y: number;
  dir: number;
  pose: Pose;
  // Co giãn theo chiều cao, nhảy lên (px), xoay (độ), phóng to, biên độ chân, pha bước, xoè đuôi, rụt vào mai.
  squash: number;
  hop: number;
  spin: number;
  zoom: number;
  stride: number;
  phase: number;
  tail: number;
  inShell: boolean;
  setPose(pose: Pose): void;
  show(part: string, visible: boolean): void;
  eyes(shut: boolean, happy?: boolean): void;
  yum(open: boolean): void;
  talk(text: string, ms?: number): void;
  lookAt(x: number, y: number): void;
  standing(): Ground;
}

// Lời nói của con vật, theo ngôn ngữ của trang (strings.ts).
export type PetLines = {
  hello: string;
  grown: string;
  // Chạm vào quả trứng; chạm vào con sơ sinh đang ngủ.
  knock: string[];
  stir: string[];
  yummy: string[];
  hungry: string[];
  night: string[];
  // Con non làm chưa tới nơi thì nói câu này; con lớn chỉ vài con có lời.
  slip: Record<PetId, string>;
  crow: string;
  wishes: [string, string][];
};
