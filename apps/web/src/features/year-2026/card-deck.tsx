"use client";

import { useEffect, useRef, type PointerEvent, type ReactNode } from "react";
import { DURATION, EASE_OUT_CSS, prefersReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { dragPose, flingFrames, poseTransform, REST, type Direction, type Pose, type Throw } from "./fling";

const DECIDE = 84;
// Hất nhanh thì không cần kéo đủ xa.
const FLICK_SPEED = 520;
const FLICK_MIN = 24;
const VELOCITY_WINDOW_MS = 90;

type Props = {
  cards: readonly { id: string; content: ReactNode }[];
  // Cú ném của từng thẻ đã rời chồng, theo thứ tự; thẻ trên cùng là thẻ ngay sau đó.
  thrown: readonly Throw[];
  // Số thẻ đã bay hẳn ra ngoài (gỡ khỏi trang).
  gone: number;
  onThrow: (value: Throw) => void;
  onGone: (count: number) => void;
  onLean: (direction: Direction | null) => void;
};

// Chồng thẻ: thẻ trên cùng đi theo tay (chuột, cảm ứng), hai thẻ dưới ló mép. Thẻ đã quyết vẫn ở trên cho tới khi bay hết nên bấm liên
// tiếp không phải chờ.
export function CardDeck({ cards, thrown, gone, onThrow, onGone, onLean }: Props) {
  const top = thrown.length;
  return cards.slice(gone, top + 3).map((card, offset) => {
    const position = gone + offset;
    return (
      <DeckCard key={card.id} depth={position - top} exit={thrown[position] ?? null} onThrow={onThrow} onGone={() => onGone(position + 1)} onLean={onLean}>
        {card.content}
      </DeckCard>
    );
  });
}

type CardProps = { depth: number; exit: Throw | null; onThrow: (value: Throw) => void; onGone: () => void; onLean: (direction: Direction | null) => void; children: ReactNode };
type Grip = { id: number; x: number; y: number; isLow: boolean; trail: { x: number; y: number; at: number }[] };

function DeckCard({ depth, exit, onThrow, onGone, onLean, children }: CardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const grip = useRef<Grip | null>(null);
  const pose = useRef<Pose>(REST);
  const goneRef = useRef(onGone);
  const isTop = depth === 0;

  useEffect(() => {
    goneRef.current = onGone;
  });

  useEffect(() => {
    const card = cardRef.current;
    if (!exit || !card) return;
    if (prefersReducedMotion()) {
      goneRef.current();
      return;
    }
    const { frames, duration } = flingFrames(pose.current, exit, card.offsetWidth);
    const animation = card.animate(frames, { duration, easing: "linear", fill: "forwards" });
    animation.onfinish = () => goneRef.current();
    return () => animation.cancel();
  }, [exit]);

  const place = (next: Pose) => {
    pose.current = next;
    if (cardRef.current) cardRef.current.style.transform = next === REST ? "" : poseTransform(next);
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (!isTop || !event.isPrimary || event.button !== 0) return;
    const box = event.currentTarget.getBoundingClientRect();
    grip.current = { id: event.pointerId, x: event.clientX, y: event.clientY, isLow: event.clientY > box.top + box.height / 2, trail: [] };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const held = grip.current;
    if (held?.id !== event.pointerId) return;
    const dx = event.clientX - held.x;
    held.trail = [...held.trail.filter((point) => event.timeStamp - point.at < VELOCITY_WINDOW_MS), { x: event.clientX, y: event.clientY, at: event.timeStamp }];
    onLean(Math.abs(dx) < DECIDE ? null : dx > 0 ? "yes" : "no");
    if (!prefersReducedMotion()) place(dragPose(dx, event.clientY - held.y, event.currentTarget.offsetWidth, held.isLow));
  };
  const release = () => {
    grip.current = null;
    onLean(null);
    if (pose.current === REST) return;
    cardRef.current?.animate([{ transform: poseTransform(pose.current) }, { transform: poseTransform(REST) }], { duration: DURATION.slow, easing: EASE_OUT_CSS });
    place(REST);
  };
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const held = grip.current;
    if (held?.id !== event.pointerId) return;
    const dx = event.clientX - held.x;
    const first = held.trail[0];
    const seconds = first ? (event.timeStamp - first.at) / 1000 : 0;
    const vx = first && seconds > 0 ? (event.clientX - first.x) / seconds : 0;
    const vy = first && seconds > 0 ? (event.clientY - first.y) / seconds : 0;
    const isFlick = Math.abs(vx) > FLICK_SPEED && Math.abs(dx) > FLICK_MIN && vx > 0 === dx > 0;
    if (Math.abs(dx) < DECIDE && !isFlick) return release();
    grip.current = null;
    onLean(null);
    onThrow({ direction: dx > 0 ? "yes" : "no", vx, vy });
  };

  return (
    <div
      aria-hidden={!isTop}
      inert={!isTop}
      data-under={depth > 0 ? "" : undefined}
      className={cn("group/card absolute inset-0 origin-bottom transition-[transform,opacity]", exit && "pointer-events-none z-30", isTop && "z-20", depth === 1 && "z-10")}
      style={depth > 0 ? { transform: `translateY(${depth * 9}px) scale(${1 - depth * 0.045})`, opacity: depth > 1 ? 0.7 : 1 } : undefined}
    >
      <div
        ref={cardRef}
        data-card={isTop ? "top" : undefined}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={release}
        className={cn("flex h-full touch-pan-y flex-col overflow-clip rounded-3xl border border-border-strong bg-card select-none", isTop && "cursor-grab shadow-card active:cursor-grabbing")}
      >
        {children}
      </div>
    </div>
  );
}
