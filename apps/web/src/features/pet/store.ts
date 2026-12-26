"use client";

import { useSyncExternalStore } from "react";

// Nối trang vườn với con vật đang chạy (hai cây React khác nhau): lệnh cho con vật, và lựa chọn "Ẩn" của trình duyệt này.
export type PetCommand = "feed" | "perform";

const HIDDEN_KEY = "pet-hidden";
const commands = new Set<(command: PetCommand) => void>();
const listeners = new Set<() => void>();
let hidden: boolean | null = null;

export function sendPet(command: PetCommand) {
  commands.forEach((listener) => listener(command));
}

export function onPetCommand(listener: (command: PetCommand) => void) {
  commands.add(listener);
  return () => void commands.delete(listener);
}

function isHidden() {
  if (hidden === null) {
    try {
      hidden = localStorage.getItem(HIDDEN_KEY) === "1";
    } catch {
      hidden = false;
    }
  }
  return hidden;
}

export function setPetHidden(next: boolean) {
  hidden = next;
  try {
    if (next) localStorage.setItem(HIDDEN_KEY, "1");
    else localStorage.removeItem(HIDDEN_KEY);
  } catch {
    // Trình duyệt chặn lưu trữ: lựa chọn chỉ sống trong trang này.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

// Máy chủ và lần vẽ đầu: coi như ẩn.
export function usePetHidden() {
  return useSyncExternalStore(subscribe, isHidden, () => true);
}
