"use client";

import { Check, Loader2, Trash2, Undo2 } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { reportFunnel } from "@/features/activation/funnel";
import { ApiError, api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import { techStyle, type TechArtId } from "@/features/interview/tech-logo";
import { LEGAL_PATHS } from "@/features/legal/content";
import { isOpenOrder, planDetail } from "@/features/pro/checkout-flow";
import { createNotebookOrder, getNotebookCatalog, type NotebookId } from "@/features/pro/notebooks";
import { PlanArt } from "@/features/pro/plan-art";
import { perMonthVnd } from "@/features/pro/plan-note";
import { policyPath } from "@/features/pro/policy";
import { TIER_COVERS } from "@/features/pro/tier-covers";
import { proStrings } from "@/features/pro/strings";
import { formatVnd, type ProOrder, type ProStatus } from "@/features/pro/types";
import { useProStatus } from "@/features/pro/use-pro-status";
import { autoVoucher, isVoucherError, normalizeVoucher, percentOff, voucherCheckError, voucherForPlan, type VoucherQuote } from "@/features/pro/voucher";
import { localePath, type Locale } from "@/lib/i18n";
import { SITE_HOST } from "@/lib/seo";
import { cn } from "@/lib/utils";
import { ChoiceTiles } from "./choice-tiles";
import { loadCatalog } from "./client";
import { compareFor, nearest } from "./compare";
import { CartCompare } from "./compare-table";
import { cartHref, notebookCartHref, paymentHref } from "./href";
import { FactArt, ScanArt, type FactArtId } from "./fact-art";
import { ItemArt, productTone, TechStrip } from "./item-art";
import { buildProducts, entryOf, findProduct, type CartCatalog, type CartKind, type CartNotebook, type CartProduct } from "./products";
import { orderPolicies } from "./policies";
import { cartFromQuery, parseCart, saveCart, useCartRaw, type CartEntry } from "./store";
import { cartStrings } from "./strings";

type PayWay = "bank" | "momo";
const PAY_WAYS: PayWay[] = ["bank", "momo"];
const PAY_COLORS: Record<PayWay, string> = { bank: "#1d4ed8", momo: "#a50064" };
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
  // Món vừa xoá, giữ lại để hoàn tác cho tới khi chọn món khác hoặc rời trang.
  const [removed, setRemoved] = useState<{ entry: CartEntry; name: string } | null>(null);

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
  const change = (next: CartProduct) => {
    saveCart(entryOf(next, next.takesVoucher ? entry?.voucher : undefined));
    setRemoved(null);
  };
  // Chọn từ danh sách hay từ bảng so sánh ở dưới: đưa về đầu đơn để thấy món và giá mới.
  const pick = (next: CartProduct) => {
    change(next);
    setPicking(false);
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const allBooks = (list: CartNotebook[]) => list.find((book) => book.id === "all")?.priceVnd;
  const table = compareFor(locale, products, product, !myBooks || allBooks(myBooks) === allBooks(catalog.notebooks));
  if (!product) {
    // Món của thành viên (combo đã có, sổ tay đã mua) chỉ biết là hết bán khi đọc xong tài khoản.
    if (entry && !isReady) return <CartSkeleton />;
    return (
      <div className="mt-6 grid gap-8">
        {removed && !entry && (
          <UndoBar
            text={t.removed(removed.name)}
            action={t.undo}
            onUndo={() => {
              saveCart(removed.entry);
              setRemoved(null);
            }}
          />
        )}
        <section aria-labelledby="cart-empty">
          <h2 id="cart-empty" className="text-heading text-foreground">
            {t.emptyTitle}
          </h2>
          <p className="mt-1 max-w-prose text-ui text-muted-foreground">{entry ? t.gone : t.emptyBody}</p>
        </section>
        {table && <CartCompare locale={locale} table={table} current={null} onPick={pick} />}
        <Picker locale={locale} products={products} current={null} onPick={pick} />
      </div>
    );
  }
  return (
    <>
      <Steps labels={t.steps} title={t.stepsLabel} />
      <OrderView locale={locale} product={product} products={products} onChange={change} onRemove={() => (setRemoved({ entry: entryOf(product, entry?.voucher), name: product.name }), setPicking(false), saveCart(null))} email={user?.email ?? null} status={status} isGuest={!user && !isLoading} isReady={isReady} voucher={voucher} isPicking={isPicking} onTogglePicker={() => setPicking((value) => !value)} onStale={reload}
        compare={(isBusy) => table && <CartCompare locale={locale} table={table} current={product} onPick={pick} disabled={isBusy} />}
        picker={
          isPicking && (
            <div id="cart-picker" className="mt-5 border-t border-border pt-5">
              <h3 className="text-item text-foreground">{t.changeTitle}</h3>
              <p className="mt-1 mb-5 max-w-prose text-ui text-muted-foreground">{t.changeBody}</p>
              <Picker locale={locale} products={products} current={product.key} onPick={pick} />
            </div>
          )
        }
      />
    </>
  );
}

// Xoá là xong ngay, không hỏi lại; lỡ tay thì hoàn tác. Con trỏ bàn phím nhảy tới nút này vì nút xoá vừa biến mất.
function UndoBar({ text, action, onUndo }: { text: string; action: string; onUndo: () => void }) {
  return (
    <div role="status" className="fade-up flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-border bg-card px-4 py-3 text-ui text-foreground shadow-card">
      <span className="min-w-0">{text}</span>
      <Button autoFocus variant="outline" size="sm" className="max-md:h-11" onClick={onUndo}>
        <Undo2 />
        {action}
      </Button>
    </div>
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

function OrderView({ locale, product, products, onChange, onRemove, email, status, isGuest, isReady, voucher, isPicking, picker, compare, onTogglePicker, onStale }: { locale: Locale; product: CartProduct; products: CartProduct[]; onChange: (product: CartProduct) => void; onRemove: () => void; compare: (isBusy: boolean) => ReactNode; email: string | null; status: ProStatus | null; isGuest: boolean; isReady: boolean; voucher: Voucher; isPicking: boolean; picker: ReactNode; onTogglePicker: () => void; onStale: () => void }) {
  const t = cartStrings(locale);
  const router = useRouter();
  // Đồng ý và lời báo lỗi gắn với đúng món: đổi món thì phải xem lại đơn và tích lại.
  const [agreedKey, setAgreedKey] = useState(readConsent);
  const [askedKey, setAskedKey] = useState<string | null>(null);
  const hasAgreed = agreedKey === product.key;
  const isAsked = askedKey === product.key;
  const [payWay, setPayWay] = useState<PayWay>("bank");
  const [isBusy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{ key: string; text: string } | null>(null);
  const error = failure?.key === product.key ? failure.text : null;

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
  const isBook = product.kind === "notebook" || product.kind === "combo";
  const isTimed = product.kind === "pro" || product.kind === "max" || product.kind === "combo";
  const canOrder = isGuest || (isReady && status?.paymentsEnabled !== false && open?.status !== "PAID_CLAIMED");

  async function order() {
    if (!hasAgreed) return setAskedKey(product.key);
    if (isGuest) {
      writeConsent(product.key);
      const back = product.notebook ? notebookCartHref(locale, product.notebook) : cartHref(locale, product.plan, voucher.saved);
      return router.push(`${localePath(locale, "/login/")}?next=${encodeURIComponent(back)}`);
    }
    setBusy(true);
    setFailure(null);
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
      setFailure({ key: product.key, text: orderError(locale, cause) });
      onStale();
    }
  }

  // Bảng so sánh nằm NGOÀI lưới: khung tiền dính theo lưới, để chung thì nó trôi xuống đè lên thẻ Pro Max (31/12/2026).
  return (
    <>
    <div className="mt-6 grid items-start gap-x-6 gap-y-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <section aria-labelledby="cart-item" className="min-w-0 overflow-clip rounded-2xl border border-border bg-card shadow-card">
        <h2 id="cart-item" className="sr-only">
          {t.item}
        </h2>
        <div {...productTone(product)} className="ct border-b p-5 sm:p-7">
          <div className="flex items-center gap-5 max-sm:flex-row-reverse max-sm:justify-between sm:gap-8">
            <ItemArt product={product} className={isBook ? "w-20 sm:w-28" : product.kind === "course" ? "size-20 sm:size-28" : "w-24 sm:w-44"} />
            <div className="min-w-0 flex-1">
              <h3 className="text-title-sm text-pretty sm:text-title">{product.name}</h3>
              <p className="sr-only">{t.includes}</p>
              <ul className="mt-2 grid gap-1.5">
                {product.includes.map((line) => (
                  <li key={line} className="flex gap-2 text-ui">
                    <Check aria-hidden="true" strokeWidth={2.5} className="mt-0.5 size-4 shrink-0 text-success" />
                    <span className="min-w-0">{line}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="mt-5 empty:hidden">
            <TechStrip product={product} label={t.techs} />
          </div>
        </div>
        <div className="p-5 sm:p-7">
        <Options locale={locale} product={product} products={products} onChange={onChange} disabled={isBusy} />
        <dl className="grid grid-cols-2 gap-4 text-ui tabular-nums not-first:mt-5 not-first:border-t not-first:border-border not-first:pt-4 sm:grid-cols-4">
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
        <div className="mt-4 flex flex-wrap gap-2">
          <Button variant="outline" aria-expanded={isPicking} aria-controls="cart-picker" disabled={isBusy} onClick={onTogglePicker}>
            {isPicking ? t.keep : t.change}
          </Button>
          <Button variant="ghost" disabled={isBusy} onClick={onRemove}>
            <Trash2 />
            {t.remove}
          </Button>
        </div>
        {picker}
        </div>
      </section>

      <section aria-labelledby="cart-total" className="min-w-0 rounded-2xl border border-border bg-card p-5 shadow-card sm:p-6 lg:sticky lg:top-20 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <h2 id="cart-total" className="text-item text-foreground">
          {t.summary}
        </h2>
        <div className="mt-3 flex items-center gap-3">
          <span {...productTone(product)} className="ct grid size-14 shrink-0 place-items-center overflow-clip rounded-xl border">
            <ItemArt product={product} className={isBook ? "w-8" : product.kind === "course" ? "size-8" : "w-11"} />
          </span>
          <span className="min-w-0 text-ui font-semibold text-pretty text-foreground">{product.name}</span>
        </div>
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
            onCheckedChange={(value) => setAgreedKey(value === true ? product.key : null)}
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

      <section aria-labelledby="cart-details" className="min-w-0">
        <h2 id="cart-details" className="text-heading text-foreground">
          {t.details}
        </h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <Fact art="delivery" tech="qa" label={t.delivery} answer={t.deliveryHow}>
            {email && <span className="wrap-anywhere">{t.deliverTo(email)} </span>}
            {t.deliveryBody}
          </Fact>
          <Fact art="clock" tech="devops" label={t.deliveryTime} answer={t.deliveryTimeHow}>
            {t.deliveryTimeBody}
          </Fact>
          <Fact art="calendar" tech="java" label={t.term} answer={product.term}>
            {product.isForever ? t.termForever : t.termTimed}
          </Fact>
          <Fact art="ticket" tech="git" label={t.promo} answer={percent <= 0 ? t.promoNone : usesCode ? t.promoCode(product.voucher!, percent) : t.promoAuto(percent)}>
            {percent > 0 ? t.promoBody : product.takesVoucher ? t.promoNoneBody : t.noVoucher}
          </Fact>
          <div className="min-w-0 rounded-2xl border border-border bg-card p-5 text-ui sm:col-span-2">
            <dt className="text-muted-foreground">{t.payment}</dt>
            <dd className="mt-3">
              <div role="radiogroup" aria-label={t.payment} className="grid gap-3 sm:grid-cols-2">
                {PAY_WAYS.map((way) => (
                  <button key={way} type="button" role="radio" aria-checked={way === payWay} onClick={() => setPayWay(way)} className={cn("flex min-h-20 min-w-0 cursor-pointer items-center gap-4 rounded-xl border px-4 py-3 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50", way === payWay ? "border-primary ring-1 ring-primary" : "border-input hover:bg-item-hover")}>
                    <ScanArt className="size-14 shrink-0" color={PAY_COLORS[way]} />
                    <span className="min-w-0 flex-1 text-item font-semibold text-foreground">{t.paymentHow[way]}</span>
                    <span aria-hidden="true" className={cn("flex size-5 shrink-0 items-center justify-center rounded-full border", way === payWay ? "border-primary" : "border-border-strong")}>
                      {way === payWay && <span className="size-2.5 rounded-full bg-primary" />}
                    </span>
                  </button>
                ))}
              </div>
              <p className="mt-3 text-pretty text-muted-foreground">{t.paymentBody[payWay]}</p>
            </dd>
          </div>
          <Fact art="change" tech="database" label={t.cancel} answer={t.cancelHow} className="sm:col-span-2">
            {t.cancelBody}
            {isTimed && (
              <>
                {" "}
                <TextLink href={policyPath(locale)}>{proStrings(locale).checkout.policy}</TextLink>
              </>
            )}
          </Fact>
          <div className="min-w-0 text-ui">
            <dt className="text-muted-foreground">{t.policies}</dt>
            <dd className="mt-1 flex flex-wrap gap-x-4 gap-y-1.5">
              {orderPolicies(locale).map((policy) => (
                <TextLink key={policy.href} href={policy.href}>
                  {policy.label}
                </TextLink>
              ))}
            </dd>
          </div>
          <div className="min-w-0 text-ui">
            <dt className="text-muted-foreground">{t.seller}</dt>
            <dd className="mt-1">
              <span className="block font-semibold text-foreground">{`SteelReed (${SITE_HOST})`}</span>
              <TextLink href={localePath(locale, LEGAL_PATHS.purchase)}>{t.consent.purchase}</TextLink>
            </dd>
          </div>
        </dl>
      </section>
    </div>
    <div className="mt-12 empty:hidden">{compare(isBusy)}</div>
    </>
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
    <div className="@container">
    <div className="grid items-start gap-x-6 gap-y-8 @2xl:grid-cols-2">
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
                    <span {...productTone(item)} className="ct grid size-14 shrink-0 place-items-center overflow-clip rounded-xl border">
                      <ItemArt product={item} className={item.kind === "notebook" || item.kind === "combo" ? "w-8" : item.kind === "course" ? "size-8" : "w-11"} />
                    </span>
                    <span className="min-w-0 flex-1">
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
    </div>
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

// Đổi món ngay trong đơn: gói thì chọn Pro hay Pro Max rồi chọn thời hạn, giá mỗi thời hạn hiện sẵn; loại khác thì mỗi món một ô.
function Options({ locale, product, products, onChange, disabled }: { locale: Locale; product: CartProduct; products: CartProduct[]; onChange: (product: CartProduct) => void; disabled: boolean }) {
  const t = cartStrings(locale);
  const isPlan = product.kind === "pro" || product.kind === "max";
  const same = products.filter((item) => item.kind === product.kind);
  const tiers = (["pro", "max"] as const).filter((kind) => products.some((item) => item.kind === kind));
  const toggle = (key: string) => onChange(products.find((item) => item.key === key) ?? product);
  if (!isPlan && same.length < 2) return null;
  return (
    <div className="grid gap-5">
      {isPlan && tiers.length > 1 && (
        <ChoiceTiles
          name="cart-tier"
          legend={t.tier}
          aside={
            <a href="#cart-compare" className="text-ui font-medium text-primary underline-offset-4 hover:underline">
              {t.seeCompare}
            </a>
          }
          value={product.kind}
          choices={tiers.map((kind) => ({ value: kind, title: kind === "max" ? "Pro Max" : "Pro", art: (
              <span data-nb-book={TIER_COVERS[kind]} className="ct grid h-14 w-20 shrink-0 place-items-center overflow-clip rounded-lg border">
                <PlanArt art={kind === "max" ? "diff" : "cards"} className="w-14" />
              </span>
            ) }))}
          onChange={(kind) => onChange(nearest(products, kind as CartKind, product.months) ?? product)}
          disabled={disabled}
          className="grid-cols-2"
        />
      )}
      <ChoiceTiles
        name="cart-variant"
        legend={isPlan ? t.duration : t.variant}
        value={product.key}
        choices={same.map((item) => {
          const monthly = item.months > 1 ? perMonthVnd(item.price, item.months) : null;
          return { value: item.key, title: isPlan ? item.term : item.name, price: formatVnd(item.price), was: item.price < item.regular ? formatVnd(item.regular) : undefined, note: monthly ? t.perMonth(formatVnd(monthly)) : undefined };
        })}
        onChange={toggle}
        disabled={disabled}
        className={isPlan ? cn("grid-cols-2", same.length === 3 ? "sm:grid-cols-3" : same.length > 3 && "sm:grid-cols-4") : "sm:grid-cols-2"}
      />
    </div>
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

// Mỗi ô một câu hỏi của người mua: câu trả lời in đậm, có hình và màu riêng, giải thích một câu nằm dưới.
function Fact({ art, tech, label, answer, className, children }: { art: FactArtId; tech: TechArtId; label: string; answer: ReactNode; className?: string; children: ReactNode }) {
  return (
    <div data-nb-book="spring" style={techStyle(tech)} className={cn("ct flex min-w-0 items-start justify-between gap-4 rounded-2xl border p-5 text-ui", className)}>
      <div className="min-w-0">
        <dt className="text-muted-foreground">{label}</dt>
        <dd className="mt-1 min-w-0">
          <span className="block text-subhead text-pretty">{answer}</span>
          <span className="mt-1 block text-pretty text-muted-foreground">{children}</span>
        </dd>
      </div>
      <FactArt art={art} className="size-16 shrink-0" />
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
