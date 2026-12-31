"use client";

import { BookMarked, CalendarDays, Check, Clock, Crown, GraduationCap, Layers, Loader2, PackageCheck, QrCode, RotateCcw, ScrollText, Store, Tag, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { OptionSelect } from "@/components/ui/option-select";
import { reportFunnel } from "@/features/activation/funnel";
import { ApiError, api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import { LEGAL_PATHS } from "@/features/legal/content";
import { NotebookCover, type CoverId } from "@/features/notebook/notebook-cover";
import { isOpenOrder, planDetail } from "@/features/pro/checkout-flow";
import { createNotebookOrder, getNotebookCatalog, type NotebookId } from "@/features/pro/notebooks";
import { policyPath } from "@/features/pro/policy";
import { proStrings } from "@/features/pro/strings";
import { formatVnd, type ProOrder, type ProStatus } from "@/features/pro/types";
import { useProStatus } from "@/features/pro/use-pro-status";
import { autoVoucher, isVoucherError, normalizeVoucher, percentOff, voucherCheckError, voucherForPlan, type VoucherQuote } from "@/features/pro/voucher";
import { localePath, type Locale } from "@/lib/i18n";
import { SITE_HOST } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { loadCatalog } from "./client";
import { cartHref, notebookCartHref, paymentHref } from "./href";
import { buildProducts, entryOf, findProduct, type CartCatalog, type CartKind, type CartNotebook, type CartProduct } from "./products";
import { orderPolicies } from "./policies";
import { cartFromQuery, parseCart, saveCart, useCartRaw } from "./store";
import { cartStrings } from "./strings";

const ICONS: Record<CartKind, LucideIcon> = { pro: Crown, max: Crown, combo: Layers, course: GraduationCap, notebook: BookMarked };
type PayWay = "bank" | "momo";
const PAY_WAYS: PayWay[] = ["bank", "momo"];
const KINDS: CartKind[] = ["pro", "max", "combo", "course", "notebook"];
// Khách tích đồng ý rồi mới đi đăng nhập: quay lại thì ô vẫn tích, đúng món đó. Chỉ trong tab này.
const CONSENT_KEY = "sr_cart_ok";

const NO_CATALOG: CartCatalog = { plans: [], deals: [], combo: null, courses: [], notebooks: [] };

type Props = { locale: Locale; initial: CartCatalog | null };

export function CartScreen(props: Props) {
  return (
    <Suspense fallback={<CartSkeleton />}>
      <CartFromUrl {...props} />
    </Suspense>
  );
}

// ?plan= / ?notebook= (nút mua, link trong email) bỏ món đó vào giỏ, rồi URL gọn lại để tải lại trang không ghi đè món vừa đổi.
function CartFromUrl({ locale, initial }: Props) {
  const query = useSearchParams();
  const pathname = usePathname();
  const raw = useCartRaw();
  const incoming = cartFromQuery(query);
  const incomingKey = incoming ? JSON.stringify(incoming) : null;
  useEffect(() => {
    if (!incomingKey) return;
    saveCart(parseCart(incomingKey));
    reportFunnel("checkout_opened", "upsell");
    // null chứ không phải history.state: có state của Next thì Next bỏ qua, useSearchParams vẫn trả query cũ và trang kẹt ở khung chờ.
    window.history.replaceState(null, "", pathname);
  }, [incomingKey, pathname]);
  if (raw === undefined || incomingKey) return <CartSkeleton />;
  return <Cart locale={locale} initial={initial} raw={raw} />;
}

function CartSkeleton() {
  return (
    <div aria-busy="true" className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <div className="h-[40rem] rounded-2xl border border-border bg-card" />
      <div className="h-80 rounded-2xl border border-border bg-card" />
    </div>
  );
}

function Cart({ locale, initial, raw }: Props & { raw: string }) {
  const t = cartStrings(locale);
  const { user, isLoading } = useCurrentUser();
  const { status, readAt, error: statusError, reload } = useProStatus(locale, Boolean(user));
  const [loaded, setCatalog] = useState(initial);
  const [loadFailed, setLoadFailed] = useState(false);
  const [myBooks, setMyBooks] = useState<CartNotebook[] | null>(null);
  const [isPicking, setPicking] = useState(false);

  const load = useCallback(() => {
    loadCatalog(locale)
      .then((next) => (setCatalog(next), setLoadFailed(false)))
      .catch(() => setLoadFailed(true));
  }, [locale]);
  // HTML dựng lúc API chưa trả lời thì không có giá: trình duyệt tự tải.
  const needsLoad = initial === null;
  useEffect(() => {
    if (needsLoad) load();
  }, [needsLoad, load]);

  // Giá trọn bộ sổ tay trừ các cuốn đã có, nên thành viên phải hỏi lại bằng phiên của mình.
  const userId = user?.id ?? null;
  useEffect(() => {
    if (userId === null) return;
    let isLive = true;
    getNotebookCatalog(locale)
      .then((mine) => isLive && setMyBooks([...(mine.combo ? [mine.combo] : []), ...(mine.notebooks ?? [])]))
      .catch(() => undefined);
    return () => {
      isLive = false;
    };
  }, [userId, locale]);

  const entry = parseCart(raw);
  const voucher = useVoucher(locale, Boolean(user), entry?.voucher);
  // Đã biết ai đang xem và giá của riêng họ chưa. Khách: giá chung là đủ.
  const isReady = !isLoading && (!user || status !== null || statusError !== null) && !voucher.isChecking;

  // Giá chung không tải được nhưng đã có giá của thành viên thì vẫn đặt được gói.
  const catalog = loaded ?? (loadFailed && status ? NO_CATALOG : null);
  if (!catalog) {
    if (!loadFailed) return <CartSkeleton />;
    return (
      <Notice>
        {t.loadFailed}{" "}
        <Button size="sm" variant="outline" onClick={load}>
          {t.retry}
        </Button>
      </Notice>
    );
  }
  const products = buildProducts(
    locale,
    {
      // Pro trọn đời: không còn gói Pro nào để mua, chỉ Max.
      plans: (status?.plans ?? catalog.plans).filter((plan) => plan.tier === "MAX" || status?.lifetime !== true || status.bypass),
      // Giá server tự áp cho mọi người; đã có báo giá mã của chính mình thì theo báo giá đó.
      deals: voucher.quote || voucher.isRejected ? [] : catalog.deals,
      combo: status ? (status.combo ?? null) : catalog.combo,
      courses: catalog.courses,
      notebooks: myBooks ?? catalog.notebooks,
    },
    voucher.quote,
    readAt || undefined,
  );
  const product = findProduct(products, entry);
  const pick = (next: CartProduct) => {
    saveCart(entryOf(next, next.takesVoucher ? entry?.voucher : undefined));
    setPicking(false);
    window.scrollTo({ top: 0 });
  };
  if (!product) {
    // Món của thành viên (combo đã có, sổ tay đã mua) chỉ biết là hết bán khi đọc xong tài khoản.
    if (entry && !isReady) return <CartSkeleton />;
    return (
      <section aria-labelledby="cart-empty" className="mt-8">
        <h2 id="cart-empty" className="text-heading text-foreground">
          {t.emptyTitle}
        </h2>
        <p className="mt-1 max-w-prose text-ui text-muted-foreground">{entry ? t.gone : t.emptyBody}</p>
        <Picker locale={locale} products={products} current={null} onPick={pick} />
      </section>
    );
  }
  return (
    <>
      <Steps labels={t.steps} title={t.stepsLabel} />
      <OrderView key={product.key} locale={locale} product={product} variants={products.filter((item) => item.kind === product.kind)} onPick={pick} email={user?.email ?? null} status={status} isGuest={!user && !isLoading} isReady={isReady} voucher={voucher} isPicking={isPicking} onTogglePicker={() => setPicking((value) => !value)} onStale={reload}
        picker={
          isPicking && (
            <div id="cart-picker" className="mt-5 border-t border-border pt-5">
              <h3 className="text-item text-foreground">{t.changeTitle}</h3>
              <p className="mt-1 max-w-prose text-ui text-muted-foreground">{t.changeBody}</p>
              <Picker locale={locale} products={products} current={product.key} onPick={pick} />
            </div>
          )
        }
      />
    </>
  );
}

type Voucher = { quote?: VoucherQuote; error?: string; isChecking: boolean; isRejected: boolean; isAuto: boolean; saved?: string };

// Báo giá của mã đang dùng: mã trong giỏ, không có thì mã site đang tự áp. Chỉ hỏi được khi đã đăng nhập.
function useVoucher(locale: Locale, isSignedIn: boolean, saved: string | undefined): Voucher {
  const v = proStrings(locale).checkout.voucher;
  const [auto] = useState(() => autoVoucher());
  const code = normalizeVoucher(saved) ?? auto;
  const [result, setResult] = useState<{ code: string; quote?: VoucherQuote; error?: string } | null>(null);
  useEffect(() => {
    if (!isSignedIn || !code) return;
    let isLive = true;
    api<VoucherQuote>(`/pro/vouchers/${code}?locale=${locale}`)
      .then((quote) => isLive && setResult({ code, quote }))
      .catch((cause: unknown) => isLive && setResult({ code, error: v.errors[voucherCheckError(cause instanceof ApiError ? cause.code : undefined)] }));
    return () => {
      isLive = false;
    };
  }, [isSignedIn, code, locale, v]);
  const mine = isSignedIn && result?.code === code ? result : null;
  // Mã tự áp mà người này không dùng được (đã dùng rồi): lặng lẽ về giá thường, họ đâu có nhập mã.
  const isAuto = !saved || saved === auto;
  return { quote: mine?.quote, error: isAuto ? undefined : mine?.error, isChecking: isSignedIn && code !== null && !mine, isRejected: Boolean(mine?.error), isAuto, saved };
}

function OrderView({ locale, product, variants, onPick, email, status, isGuest, isReady, voucher, isPicking, picker, onTogglePicker, onStale }: { locale: Locale; product: CartProduct; variants: CartProduct[]; onPick: (product: CartProduct) => void; email: string | null; status: ProStatus | null; isGuest: boolean; isReady: boolean; voucher: Voucher; isPicking: boolean; picker: ReactNode; onTogglePicker: () => void; onStale: () => void }) {
  const t = cartStrings(locale);
  const router = useRouter();
  const [hasAgreed, setAgreed] = useState(() => readConsent() === product.key);
  const [isAsked, setAsked] = useState(false);
  const [payWay, setPayWay] = useState<PayWay>("bank");
  const [isBusy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Đơn đã tạo thì dọn giỏ lúc rời trang, để màn không nháy về "giỏ trống" trong lúc chuyển sang mã QR.
  const isOrdered = useRef(false);
  useEffect(
    () => () => {
      if (isOrdered.current) saveCart(null);
    },
    [],
  );
  const goToPayment = useCallback(() => {
    isOrdered.current = true;
    router.push(paymentHref(locale, product.plan));
  }, [router, locale, product.plan]);

  // Đơn của đúng món đó còn mở (bấm lại link mua trong thư nhắc): đã đồng ý lúc đặt rồi, tới thẳng mã QR.
  const open = isOpenOrder(status?.order) ? status.order : null;
  const isSameOrder = open?.plan === product.plan;
  const isContinuing = isSameOrder && (!voucher.saved || open?.voucherCode === voucher.saved);
  useEffect(() => {
    if (isContinuing) goToPayment();
  }, [isContinuing, goToPayment]);

  const percent = percentOff(product.price, product.regular);
  const usesCode = Boolean(product.voucher) && !voucher.isAuto;
  const isTimed = product.kind === "pro" || product.kind === "max" || product.kind === "combo";
  const canOrder = isGuest || (isReady && status?.paymentsEnabled !== false && open?.status !== "PAID_CLAIMED");

  async function order() {
    if (!hasAgreed) return setAsked(true);
    if (isGuest) {
      writeConsent(product.key);
      const back = product.notebook ? notebookCartHref(locale, product.notebook) : cartHref(locale, product.plan, voucher.saved);
      return router.push(`${localePath(locale, "/login/")}?next=${encodeURIComponent(back)}`);
    }
    setBusy(true);
    setError(null);
    reportFunnel("checkout_plan_selected", planDetail(product.plan));
    try {
      if (product.notebook) await createNotebookOrder(product.notebook as NotebookId | "all", locale);
      else {
        const code = product.takesVoucher ? voucherForPlan(voucher.quote, product.plan) : undefined;
        await api<ProOrder>("/pro/orders", { method: "POST", body: { plan: product.plan, locale, ...(code ? { voucher: code } : {}) } });
      }
      writeConsent(null);
      goToPayment();
    } catch (cause) {
      setBusy(false);
      setError(orderError(locale, cause));
      onStale();
    }
  }

  return (
    <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className="min-w-0 rounded-2xl border border-border bg-card shadow-card">
        <section aria-labelledby="cart-item" className="p-5 sm:p-6">
          <h2 id="cart-item" className="text-item text-foreground">
            {t.item}
          </h2>
          <div className="mt-4 flex items-start gap-4 sm:gap-5">
            <ItemArt product={product} />
            <div className="min-w-0 flex-1">
              <h3 className="text-heading text-pretty text-foreground">{product.name}</h3>
              <p className="mt-1 text-ui text-muted-foreground">
                {t.kinds[product.kind]}, {product.term.toLocaleLowerCase(locale === "vi" ? "vi-VN" : "en-US")}
              </p>
              <p className="mt-4 text-ui font-medium text-foreground">{t.includes}</p>
              <ul className="mt-1.5 grid gap-1.5">
                {product.includes.map((line) => (
                  <li key={line} className="flex gap-2 text-ui text-foreground">
                    <Check aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
                    <span className="min-w-0">{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-4 rounded-xl bg-muted px-4 py-3 text-ui tabular-nums sm:grid-cols-4">
            <Cell label={t.kind}>{product.isForever ? t.kinds[product.kind] : product.term}</Cell>
            <Cell label={t.price}>
              {formatVnd(product.price)}
              {percent > 0 && <s className="block text-meta font-normal text-muted-foreground">{formatVnd(product.regular)}</s>}
            </Cell>
            <Cell label={t.quantity}>1</Cell>
            <Cell label={t.amount} className="sm:text-right">
              {formatVnd(product.price)}
            </Cell>
          </dl>
          {variants.length > 1 && (
            <div className="mt-4 max-w-sm">
              <label htmlFor="cart-variant" className="text-ui font-medium text-foreground">
                {t.variant}
              </label>
              <OptionSelect id="cart-variant" className="mt-1.5 h-11 md:h-10" disabled={isBusy} value={product.key} options={variants.map((item) => ({ value: item.key, label: `${item.name}: ${formatVnd(item.price)}` }))} onValueChange={(key) => onPick(variants.find((item) => item.key === key) ?? product)} />
            </div>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="outline" aria-expanded={isPicking} aria-controls="cart-picker" disabled={isBusy} onClick={onTogglePicker}>
              {isPicking ? t.keep : t.change}
            </Button>
            <Button variant="ghost" disabled={isBusy} onClick={() => saveCart(null)}>
              <X />
              {t.remove}
            </Button>
          </div>
          {picker}
        </section>

        <section aria-labelledby="cart-details" className="border-t border-border p-5 sm:p-6">
          <h2 id="cart-details" className="text-item text-foreground">
            {t.details}
          </h2>
          <dl className="mt-2 divide-y divide-border">
            <Fact icon={PackageCheck} label={t.delivery} answer={t.deliveryHow}>
              {email && <span className="wrap-anywhere">{t.deliverTo(email)} </span>}
              {t.deliveryBody}
            </Fact>
            <Fact icon={Clock} label={t.deliveryTime} answer={t.deliveryTimeHow}>
              {t.deliveryTimeBody}
            </Fact>
            <Fact icon={CalendarDays} label={t.term} answer={product.term}>
              {product.isForever ? t.termForever : t.termTimed}
            </Fact>
            <Fact icon={Tag} label={t.promo} answer={percent <= 0 ? t.promoNone : usesCode ? t.promoCode(product.voucher!, percent) : t.promoAuto(percent)}>
              {percent > 0 ? t.promoBody : product.takesVoucher ? t.promoNoneBody : t.noVoucher}
            </Fact>
            <Fact
              icon={QrCode}
              label={t.payment}
              answer={
                <span role="radiogroup" aria-label={t.payment} className="flex flex-wrap gap-2">
                  {PAY_WAYS.map((way) => (
                    <button key={way} type="button" role="radio" aria-checked={way === payWay} onClick={() => setPayWay(way)} className={cn("flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border px-3 font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 md:min-h-10", way === payWay ? "border-primary bg-primary-light" : "border-input hover:bg-item-hover")}>
                      <span aria-hidden="true" className={cn("flex size-4 items-center justify-center rounded-full border", way === payWay ? "border-primary" : "border-border-strong")}>
                        {way === payWay && <span className="size-2 rounded-full bg-primary" />}
                      </span>
                      {t.paymentHow[way]}
                    </button>
                  ))}
                </span>
              }
            >
              {t.paymentBody[payWay]}
            </Fact>
            <Fact icon={RotateCcw} label={t.cancel} answer={t.cancelHow}>
              {t.cancelBody}
              {isTimed && (
                <>
                  {" "}
                  <TextLink href={policyPath(locale)}>{proStrings(locale).checkout.policy}</TextLink>
                </>
              )}
            </Fact>
            <Fact icon={ScrollText} label={t.policies}>
              <span className="flex flex-wrap gap-x-4 gap-y-1.5">
                {orderPolicies(locale).map((policy) => (
                  <TextLink key={policy.href} href={policy.href}>
                    {policy.label}
                  </TextLink>
                ))}
              </span>
            </Fact>
            <Fact icon={Store} label={t.seller} answer={`SteelReed (${SITE_HOST})`}>
              <TextLink href={localePath(locale, LEGAL_PATHS.purchase)}>{t.consent.purchase}</TextLink>
            </Fact>
          </dl>
        </section>
      </div>

      <section aria-labelledby="cart-total" className="min-w-0 rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6 lg:sticky lg:top-20">
        <h2 id="cart-total" className="text-item text-foreground">
          {t.summary}
        </h2>
        <VoucherBox key={voucher.saved ?? ""} locale={locale} product={product} voucher={voucher} isGuest={isGuest} />
        <dl className="mt-4 grid gap-2 border-t border-border pt-4 text-ui tabular-nums">
          <Line label={t.goodsValue} value={formatVnd(product.regular)} />
          {percent > 0 && <Line label={usesCode ? `${t.discount} (${product.voucher})` : `${t.discount} (${percent}%)`} value={`-${formatVnd(product.regular - product.price)}`} />}
          <Line label={t.tax} value={t.taxIncluded} />
          <Line label={t.shipping} value={t.shippingFree} />
          <Line label={t.otherCosts} value={t.shippingFree} />
          <div className="mt-1 flex items-baseline justify-between gap-4 border-t border-border pt-3">
            <dt className="font-semibold text-foreground">{t.total}</dt>
            <dd data-cart-total className={cn("text-title font-semibold text-foreground", !isReady && "opacity-60")}>
              {formatVnd(product.price)}
            </dd>
          </div>
        </dl>
        <p className="mt-1 text-meta text-muted-foreground">
          {t.holdBody} {t.bankFee}
        </p>

        {open && !isContinuing && (
          <p className="mt-4 rounded-lg bg-muted px-3 py-2 text-ui text-foreground">
            {open.status === "PAID_CLAIMED" ? t.openClaimed(open.code) : isSameOrder ? t.openSame(open.code) : t.openOther(open.code)}{" "}
            <TextLink href={`${localePath(locale, "/me/pro/")}#pro-pay`}>{t.openLink}</TextLink>
          </p>
        )}
        {status?.paymentsEnabled === false && <p className="mt-4 rounded-lg bg-muted px-3 py-2 text-ui text-foreground">{t.closed}</p>}

        <div className={cn("mt-5 flex items-start gap-3 rounded-xl border p-4 transition-colors", isAsked && !hasAgreed ? "border-destructive" : hasAgreed ? "border-primary bg-primary-light" : "border-input")}>
          <Checkbox
            id="cart-consent"
            className="mt-0.5"
            checked={hasAgreed}
            aria-invalid={isAsked && !hasAgreed}
            aria-describedby={isAsked && !hasAgreed ? "cart-consent-error" : undefined}
            onCheckedChange={(value) => setAgreed(value === true)}
          />
          <label htmlFor="cart-consent" className="min-w-0 cursor-pointer text-ui text-foreground">
            {t.consent.before}
            <TextLink href={localePath(locale, LEGAL_PATHS.terms)}>{t.consent.terms}</TextLink>
            {t.consent.middle}
            <TextLink href={localePath(locale, LEGAL_PATHS.purchase)}>{t.consent.purchase}</TextLink>
            {t.consent.and}
            <TextLink href={localePath(locale, LEGAL_PATHS.privacy)}>{t.consent.privacy}</TextLink>
            {t.consent.after}
          </label>
        </div>
        {isAsked && !hasAgreed && (
          <p id="cart-consent-error" role="alert" className="mt-2 text-ui text-destructive">
            {t.consentNeeded}
          </p>
        )}
        {error && (
          <p role="alert" className="mt-3 text-ui text-destructive">
            {error}
          </p>
        )}
        <Button size="lg" className="mt-4 w-full" disabled={!canOrder || isBusy || isContinuing} aria-busy={isBusy} onClick={() => void order()}>
          {isBusy && <Loader2 className="animate-spin" />}
          {isBusy ? t.ordering : isGuest ? t.signIn : t.order}
        </Button>
        <p className="mt-2 text-meta text-muted-foreground">{isGuest ? t.signInNote : t.next}</p>
      </section>
    </div>
  );
}

function orderError(locale: Locale, cause: unknown) {
  const t = cartStrings(locale);
  const text = proStrings(locale).checkout;
  const code = cause instanceof ApiError ? cause.code : undefined;
  if (code === "course_owned" || code === "notebook_owned") return t.owned;
  if (isVoucherError(code)) return text.voucher.errors[code];
  return code && code in text.errors ? text.errors[code as keyof typeof text.errors] : t.failed;
}

function readConsent() {
  try {
    return window.sessionStorage.getItem(CONSENT_KEY);
  } catch {
    return null;
  }
}

function writeConsent(key: string | null) {
  try {
    if (key) window.sessionStorage.setItem(CONSENT_KEY, key);
    else window.sessionStorage.removeItem(CONSENT_KEY);
  } catch {
    // Không nhớ được thì tích lại một lần.
  }
}

function VoucherBox({ locale, product, voucher, isGuest }: { locale: Locale; product: CartProduct; voucher: Voucher; isGuest: boolean }) {
  const t = cartStrings(locale);
  const v = proStrings(locale).checkout.voucher;
  const [value, setValue] = useState(voucher.isAuto ? "" : (voucher.saved ?? ""));
  const [isBad, setBad] = useState(false);
  if (!product.takesVoucher) return <p className="mt-2 text-meta text-muted-foreground">{t.noVoucher}</p>;
  const hasCode = Boolean(voucher.saved) && !voucher.isAuto;
  const isWrongPlan = hasCode && Boolean(voucher.quote) && voucherForPlan(voucher.quote, product.plan) === undefined;
  const error = isBad ? v.format : (voucher.error ?? (isWrongPlan ? v.errors.voucher_plan : undefined));
  const save = (code?: string) => saveCart(entryOf(product, code));
  return (
    <form
      className="mt-3"
      onSubmit={(event) => {
        event.preventDefault();
        const code = normalizeVoucher(value);
        setBad(!code);
        if (code) save(code);
      }}
    >
      <label htmlFor="cart-voucher" className="text-ui font-medium text-foreground">
        {v.label}
      </label>
      <div className="mt-1.5 flex gap-2">
        <Input id="cart-voucher" className="min-w-0 flex-1" value={value} placeholder={v.placeholder} autoComplete="off" spellCheck={false} maxLength={16} readOnly={hasCode} aria-invalid={Boolean(error)} aria-describedby="cart-voucher-status" onChange={(event) => (setBad(false), setValue(event.target.value.toUpperCase()))} />
        {hasCode ? (
          <Button type="button" variant="outline" className="h-11 md:h-10" onClick={() => save()}>
            {v.remove}
          </Button>
        ) : (
          <Button type="submit" variant="outline" className="h-11 md:h-10" disabled={!value.trim()}>
            {v.apply}
          </Button>
        )}
      </div>
      <p id="cart-voucher-status" role={error ? "alert" : "status"} className={cn("mt-1 text-meta empty:hidden", error ? "text-destructive" : "text-muted-foreground")}>
        {error ?? (hasCode && isGuest ? t.guestVoucher(voucher.saved!) : hasCode && voucher.isChecking ? v.checking : "")}
      </p>
    </form>
  );
}

function Picker({ locale, products, current, onPick }: { locale: Locale; products: CartProduct[]; current: string | null; onPick: (product: CartProduct) => void }) {
  const t = cartStrings(locale);
  return (
    <div className="mt-5 grid items-start gap-x-6 gap-y-8 md:grid-cols-2">
      {KINDS.map((kind) => {
        const items = products.filter((item) => item.kind === kind);
        if (!items.length) return null;
        return (
          <div key={kind} className="min-w-0">
            <h3 className="text-item text-foreground">{t.kinds[kind]}</h3>
            <ul className="mt-2 divide-y divide-border overflow-clip rounded-xl border border-border bg-card">
              {items.map((item) => (
                <li key={item.key}>
                  <button type="button" aria-current={item.key === current || undefined} onClick={() => onPick(item)} className={cn("flex w-full cursor-pointer items-center justify-between gap-4 px-4 py-3 text-left transition-colors outline-none hover:bg-item-hover focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:ring-inset", item.key === current && "bg-primary-light")}>
                    <span className="min-w-0">
                      <span className="block text-ui font-medium text-pretty text-foreground">{item.name}</span>
                      <span className="block text-meta text-muted-foreground">{item.key === current ? t.picked : item.term}</span>
                    </span>
                    <Price product={item} className="shrink-0 text-right" isSmall />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
      <p className="md:col-span-2">
        <Link href={localePath(locale, "/pro/")} className={buttonVariants({ variant: "outline" })}>
          {t.compare}
        </Link>
      </p>
    </div>
  );
}

function Price({ product, className, isSmall }: { product: CartProduct; className?: string; isSmall?: boolean }) {
  return (
    <p className={cn("tabular-nums", className)}>
      <span className={cn("font-semibold text-foreground", isSmall ? "text-ui" : "text-heading")}>{formatVnd(product.price)}</span>
      {product.price < product.regular && <s className={cn("text-meta text-muted-foreground", isSmall ? "block" : "ml-2 sm:ml-0 sm:block")}>{formatVnd(product.regular)}</s>}
    </p>
  );
}

// Ba bước mua, đang ở bước 2: người lần đầu vào thấy ngay sau trang này còn gì.
function Steps({ labels, title }: { labels: string[]; title: string }) {
  return (
    <ol aria-label={title} className="mt-6 flex items-start gap-2 text-ui sm:items-center sm:gap-3">
      {labels.map((label, index) => (
        <li key={label} aria-current={index === 1 ? "step" : undefined} className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-none sm:flex-row sm:items-center sm:gap-2 sm:not-first:before:mr-1 sm:not-first:before:h-px sm:not-first:before:w-8 sm:not-first:before:bg-border">
          <span aria-hidden="true" className={cn("flex size-7 shrink-0 items-center justify-center rounded-full border text-meta font-semibold tabular-nums", index === 1 ? "border-primary bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground")}>
            {index === 0 ? <Check className="size-4 text-success" /> : index + 1}
          </span>
          <span className={cn("min-w-0", index === 1 ? "font-semibold text-foreground" : "text-muted-foreground")}>{label}</span>
        </li>
      ))}
    </ol>
  );
}

function ItemArt({ product }: { product: CartProduct }) {
  const Icon = ICONS[product.kind];
  if (product.notebook) return <NotebookCover id={product.notebook as CoverId} className="w-20 shrink-0 rounded-md sm:w-24" />;
  return (
    <span aria-hidden="true" className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-muted text-foreground sm:size-20">
      <Icon className="size-7 sm:size-9" strokeWidth={1.5} />
    </span>
  );
}

function Cell({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-meta text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-semibold text-foreground">{children}</dd>
    </div>
  );
}

// Mỗi dòng một câu hỏi của người mua: câu trả lời ngắn in đậm, giải thích nằm dưới.
function Fact({ icon: Icon, label, answer, children }: { icon: LucideIcon; label: string; answer?: ReactNode; children: ReactNode }) {
  return (
    <div className="grid gap-x-6 gap-y-1 py-4 text-ui sm:grid-cols-[12rem_minmax(0,1fr)]">
      <dt className="flex items-start gap-2.5 text-muted-foreground">
        <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} />
        <span className="min-w-0">{label}</span>
      </dt>
      <dd className="min-w-0 max-sm:pl-6.5">
        {answer && <div className="font-semibold text-foreground">{answer}</div>}
        <p className={cn("text-muted-foreground", answer && "mt-1")}>{children}</p>
      </dd>
    </div>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="min-w-0 text-muted-foreground">{label}</dt>
      <dd className="shrink-0 text-foreground">{value}</dd>
    </div>
  );
}

const TextLink = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link href={href} prefetch={false} className="font-medium text-primary underline-offset-4 hover:underline">
    {children}
  </Link>
);

const Notice = ({ children }: { children: ReactNode }) => <p className="mt-8 flex flex-wrap items-center gap-3 text-ui text-foreground">{children}</p>;
