"use client";

import "./wallet-demo.css";
import { ArrowRight, RotateCcw } from "lucide-react";
import { useEffect, useId, useReducer, useRef, useState } from "react";
import { BandPanel } from "@/components/hub-band";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { TweenNumber } from "@/components/ui/tween-number";
import { formatVnd } from "@/features/pro/types";
import type { Locale } from "@/lib/i18n";
import { prefersReducedMotion } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { courseStrings } from "./strings";
import { AMOUNT, balanceOf, ledgerSum, OPENING, ROWS, walletReducer, type Account } from "./wallet-demo";

const signed = (amount: number) => `${amount > 0 ? "+" : "−"}${formatVnd(Math.abs(amount))}`;

// Ví chạy được trong dải đầu trang: chuyển tiền thì hai dòng sổ cái hiện ra và tổng luôn bằng 0; gửi lại cùng lệnh thì công tắc
// khoá idempotency quyết định Lan bị trừ một hay hai lần. Lúc mở trang tự chạy một lượt (chuyển rồi gửi lại), dừng ngay khi có
// người bấm; giảm chuyển động hay tab ẩn thì không tự chạy.
export function WalletDemo({ locale }: { locale: Locale }) {
  const t = courseStrings(locale).demo;
  const [wallet, dispatch] = useReducer(walletReducer, OPENING);
  const [hasKey, setHasKey] = useState(true);
  const keyId = useId();
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const stop = () => timers.current.forEach(clearTimeout);
  useEffect(() => {
    if (prefersReducedMotion()) return;
    const play = (action: Parameters<typeof dispatch>[0], delay: number) => setTimeout(() => document.visibilityState === "visible" && dispatch(action), delay);
    timers.current = [play({ type: "transfer" }, 900), play({ type: "resend", hasKey: true }, 3200)];
    return stop;
  }, []);
  const act = (action: Parameters<typeof dispatch>[0]) => {
    stop();
    dispatch(action);
  };
  const isLoss = wallet.outcome === "doubled";
  const rows = wallet.entries.slice(-ROWS);
  const message = wallet.outcome === "doubled" ? t.outcome.doubled(formatVnd(AMOUNT * wallet.charged)) : t.outcome[wallet.outcome];
  return (
    <BandPanel
      tab={t.tab}
      label={t.label}
      footer={
        <span className="flex w-full items-center justify-between gap-3">
          <span>{t.sum}</span>
          <span className="font-semibold text-foreground tabular-nums">{formatVnd(ledgerSum(wallet))}</span>
        </span>
      }
    >
      <div className="grid gap-4 p-4">
        <div className="grid grid-cols-[minmax(0,1fr)_3rem_minmax(0,1fr)] items-center">
          <AccountCard name={t.names.lan} balance={balanceOf(wallet, "lan")} isLoss={isLoss} />
          <span className="relative flex items-center justify-center text-muted-foreground" aria-hidden="true">
            <ArrowRight className="size-4" />
            <span key={wallet.moves} data-move={wallet.moves === 0 ? undefined : wallet.outcome === "deduped" ? "back" : "pass"} className={cn("wallet-coin absolute size-5 rounded-full border-2", isLoss ? "border-(--pro-ink) bg-(--pro-ink)" : "border-ring bg-ring")} />
          </span>
          <AccountCard name={t.names.minh} balance={balanceOf(wallet, "minh")} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={() => act({ type: "transfer" })}>{t.send(formatVnd(AMOUNT))}</Button>
          <Button variant="outline" className="bg-transparent text-foreground" disabled={wallet.transfers === 0} onClick={() => act({ type: "resend", hasKey })}>
            {t.resend}
          </Button>
          <Button variant="ghost" size="icon" aria-label={t.reset} title={t.reset} className="ml-auto text-muted-foreground" onClick={() => act({ type: "reset" })}>
            <RotateCcw aria-hidden="true" />
          </Button>
        </div>
        <label htmlFor={keyId} className="flex w-fit cursor-pointer items-center gap-2.5 text-ui text-foreground">
          <Switch
            id={keyId}
            checked={hasKey}
            onCheckedChange={(value) => {
              stop();
              setHasKey(value);
            }}
          />
          {t.key}
        </label>
        <p role="status" className={cn("min-h-[2lh] text-ui text-pretty", isLoss ? "font-medium text-(--pro-ink)" : "text-muted-foreground")}>
          {message}
        </p>
      </div>
      <div className="border-t border-border">
        <p className="px-4 pt-3 text-meta font-medium text-muted-foreground">{t.ledger}</p>
        <ul className="px-4 pt-1 pb-3">
          {Array.from({ length: ROWS }, (_, index) => {
            const entry = rows[index];
            return (
              <li key={entry ? `entry-${entry.id}` : `blank-${index}`} aria-hidden={entry ? undefined : true} className="h-7 border-b border-border last:border-b-0">
                {entry && (
                  <span className="fade-up grid h-full grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-center gap-3 font-mono text-meta">
                    <span className="truncate text-muted-foreground">{t.transfer(entry.transfer)}</span>
                    <span className="truncate text-foreground">{t.names[entry.account as Account]}</span>
                    <span className="text-foreground tabular-nums">{signed(entry.amount)}</span>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </BandPanel>
  );
}

function AccountCard({ name, balance, isLoss = false }: { name: string; balance: number; isLoss?: boolean }) {
  return (
    <div className={cn("min-w-0 border bg-white/[0.06] px-3 py-2.5 transition-colors", isLoss ? "border-(--pro-ink)" : "border-border-strong")}>
      <p className="text-meta text-muted-foreground">{name}</p>
      <p className="mt-0.5 truncate text-ui font-semibold text-foreground sm:text-subhead">
        <TweenNumber value={balance} from={balance} duration={320} format={(value) => formatVnd(Math.round(value))} />
      </p>
    </div>
  );
}
