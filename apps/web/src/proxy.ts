import { NextResponse, type NextRequest } from "next/server";
import { onboardingGate, ONBOARDED_COOKIE, postAuthRedirect } from "@/features/auth/post-auth";
import { AUTH_PREFIXES, classifyGuestPreview, gatedNext, guestPreviewPath, hasFileSuffix, isDecodablePath, isGatedRequest, isPreviewRoute, NEXT_COOKIE, normalizeGatePath, PREVIEW_ROUTE_PREFIX, previewRouteTarget, SESSION_COOKIE } from "@/features/access/gate";
import { classifyProRoute, isPrefetch, questionGate, type ProRoute } from "@/features/access/pro-gate";
import { errorPage, limitPage } from "@/features/access/server/pages";
import { CART_PATH, isCartEntry } from "@/features/cart/href";
import { clientIp, createSlidingWindow } from "@/features/access/server/rate-limit";
import { createSessionChecker } from "@/features/access/server/session-check";
import { applyViewAs, parseViewAs, VIEW_AS_COOKIE, type EffectiveSession } from "@/features/access/view-as";
import { createViewRecorder } from "@/features/access/server/view-record";
import { createTrialRecorder } from "@/features/access/server/trial-use";
import { exercisePageGate, sqlDataGate } from "@/features/access/exercise-gate";
import { DATA_CACHE_CONTROL, isSharedDataPath, withPrivateCookies } from "@/features/access/edge-cache";
import { labAccess } from "@/features/labs/access";
import { practiceExerciseAccess } from "@/features/practice/server/access";
import { IMPERSONATION_COOKIE } from "@/features/access/impersonation";
import { contentApi, fetchSnapshot } from "@/features/content/server/api";
import { shareIdOf } from "@/features/share/result-card";
import { isHumanNavigation, LAND_MARKER_COOKIE, LAND_MARKER_MAX_AGE, REFERRAL_COOKIE, REFERRAL_MAX_AGE, referralCode, refFromUrl, resolveSource, RETURN_COOKIE, RETURN_MAX_AGE, returnSource, SOURCE_COOKIE, SOURCE_MAX_AGE } from "@/features/acquisition/source";
import { lessonTarget } from "@/features/learn/gate";
import { contentTarget, createPreviewAccess, postTeaserTarget } from "@/features/content/server/preview-access";
import { createPostReader, isDocumentRequest } from "@/features/access/server/post-read";
import type { Access } from "@/features/content/status";
import { sourceItems } from "@/features/content/server/source";
import { createContentWatcher } from "@/features/content/server/watch";
import { legacyAdminRedirect } from "@/features/admin/sections";
import { classifySqlDataRoute } from "@/features/sql-practice/gate";
import { sqlExerciseAccess } from "@/features/sql-practice/server/catalog";
import { mayBeLegacyInterviewPath, resolveLegacyInterviewPath } from "@/features/interview/legacy-redirects";
import { isReviewPrListPath, isReviewPrPath, isReviewPrTabRequest, reviewPrAccess, reviewPrListHref, withoutReviewPrTab } from "@/features/review-pr/gate";
import { isLevelTestPath, LEVEL_TEST_BY_COOKIE, LEVEL_TEST_BY_MAX_AGE, levelTestAccess, sharerFrom } from "@/features/level-test/gate";
import { createLaunchCheck } from "@/features/level-test/server/launch";
import { createEntitlementChecker } from "@/features/notebook/server/entitlements";
import { courseAccess, isCoursePath, isIndexableCourse, isKnownCoursePath } from "@/features/course/gate";
import { gardenAccess, isGardenPath } from "@/features/pet/gate";
import { hasNotebook, isNotebookExportPath, isNotebookPath, notebookAccess, notebookBookTarget, notebookExportAccess } from "@/features/notebook/gate";
import { needsLaunch } from "@/features/access/feature-gate";
import { createLaunchedFeatures, launchOf } from "@/features/access/server/launched-features";
import { incidentLabsAccess, incidentLabsListHref, isIncidentLabsListPath, isIncidentLabsPath, isIncidentLabsTabRequest } from "@/features/incident-labs/gate";

// Proxy chạy trong tiến trình Node của Next (một container), nên hai bộ nhớ dưới đây sống suốt đời server.
const checkSession = createSessionChecker({ origin: process.env.API_ORIGIN ?? "http://localhost:8080" });
const guestViews = createSlidingWindow({ limit: Number(process.env.GUEST_PAGE_LIMIT ?? 120), windowMs: 10 * 60_000 });
const recordView = createViewRecorder({ origin: process.env.API_ORIGIN ?? "http://localhost:8080", token: contentApi().token });
const spendTrial = createTrialRecorder({ origin: process.env.API_ORIGIN ?? "http://localhost:8080", token: contentApi().token });
const readPost = createPostReader({ origin: process.env.API_ORIGIN ?? "http://localhost:8080", token: contentApi().token });
const canPreview = createPreviewAccess({ origin: process.env.API_ORIGIN ?? "http://localhost:8080" });
const levelTestLaunched = createLaunchCheck({ origin: process.env.API_ORIGIN ?? "http://localhost:8080" });
const launchedFeatures = createLaunchedFeatures({ origin: process.env.API_ORIGIN ?? "http://localhost:8080" });
const notebookEntitlements = createEntitlementChecker({ origin: process.env.API_ORIGIN ?? "http://localhost:8080" });
// Trạng thái bài / câu hỏi (features/content): mỗi tiến trình tự theo dõi version ở API và tự làm mới cache của mình.
const selfOrigin = process.env.SELF_ORIGIN ?? `http://127.0.0.1:${process.env.PORT ?? "3000"}`;
const contentWatcher = createContentWatcher({
  fetchSnapshot: (etag) => fetchSnapshot({ etag, timeoutMs: 800 }),
  source: sourceItems,
  revalidate: async (catalogHash) => {
    const response = await fetch(`${selfOrigin}/internal/content-status/`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Content-Token": contentApi().token },
      body: JSON.stringify({ catalogHash }),
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });
    return response.ok ? ((await response.json()) as { catalogHash?: string }) : null;
  },
});

// Trang cần đăng nhập: không cho máy tìm kiếm lập chỉ mục, không cho CDN hay trình duyệt dùng chung bản lưu.
const MEMBER_HEADERS = { "X-Robots-Tag": "noindex, nofollow", "Cache-Control": "private, no-store" };
// Trang câu hỏi phỏng vấn, luồng mô phỏng, bài tập: cùng URL trả bản đầy đủ (thành viên) hoặc bản xem trước (khách), nên
// không cache dùng chung bao giờ. Bản xem trước (câu free, mô phỏng, bài tập) thì cho lập chỉ mục.
const GUEST_PREVIEW_HEADERS = { "Cache-Control": "private, no-store" };

// URL giữ như site cũ: tiếng Việt ở gốc (/posts/x), tiếng Anh dưới /en (/en/posts/x).
// Route thật nằm dưới app/[lang], nên đường dẫn không có /en được viết lại ngầm sang /vi.
export async function proxy(request: NextRequest) {
  const response = withSource(request, await route(request));
  // Đã đặt cookie cho trình duyệt này (nguồn, mã mời…): bản này riêng của nó, CDN không được giữ (features/access/edge-cache.ts).
  try {
    withPrivateCookies(response.headers);
  } catch {
    // Header bất biến (hiếm): response đó vốn không qua withSource.
  }
  return response;
}

// Nguồn người dùng (features/acquisition/source.ts): lần đầu một trình duyệt mở một trang (người thật, chưa đăng nhập,
// chưa có cookie) thì ghi nguồn vào cookie sr_src 30 ngày và sr_land (beacon JS trên trang mới đếm lượt vào). API gán nguồn đó cho tài khoản khi
// người này đăng ký rồi đăng nhập lần đầu. Link mời ?ref=r-<mã> còn ghi mã vào cookie sr_rf (API thưởng Pro cho cả hai bên).
// Không bao giờ làm hỏng response: lỗi ở đây chỉ bỏ qua.
function withSource(request: NextRequest, response: Response): Response {
  try {
    const { pathname } = request.nextUrl;
    if (request.method !== "GET" || response.status >= 400 || pathname.startsWith("/_next/") || pathname.startsWith("/internal/") || hasFileSuffix(pathname)) return response;
    if (!isHumanNavigation(request.headers)) return response;
    // Chủ site đang đăng nhập hộ một thành viên (cookie sr_imp do API đặt): không đếm lượt vào nào cho trình duyệt này.
    if (request.cookies.has(IMPERSONATION_COOKIE)) return response;
    const ref = request.nextUrl.searchParams.get("ref");
    const secure = request.headers.get("x-forwarded-proto") === "https" || request.nextUrl.protocol === "https:";
    // Link trong email gửi thành viên (?ref=email-…): đếm cả khi đã đăng nhập, mỗi trình duyệt một lần mỗi ngày.
    const returning = returnSource(ref);
    if (returning) {
      if (request.cookies.get(RETURN_COOKIE)?.value !== returning) {
        response.headers.append("Set-Cookie", `${RETURN_COOKIE}=${returning}; Path=/; Max-Age=${RETURN_MAX_AGE}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`);
        response.headers.append("Set-Cookie", `${LAND_MARKER_COOKIE}=${returning}; Path=/; Max-Age=${LAND_MARKER_MAX_AGE}; SameSite=Lax${secure ? "; Secure" : ""}`);
      }
      return response;
    }
    if (request.cookies.has(SESSION_COOKIE)) return response;
    // Link khoe Kiểm tra trình độ (?ref=leveltest&by=<mã>): nhớ người chia sẻ, API tính cho họ nếu khách đăng ký tài khoản mới.
    const sharer = sharerFrom(ref, request.nextUrl.searchParams.get("by"));
    if (sharer && !request.cookies.has(LEVEL_TEST_BY_COOKIE)) {
      response.headers.append("Set-Cookie", `${LEVEL_TEST_BY_COOKIE}=${sharer}; Path=/; Max-Age=${LEVEL_TEST_BY_MAX_AGE}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`);
    }
    // Link mời: giữ mã của lời mời đầu tiên (không ghi đè), kể cả khi trình duyệt đã có nguồn từ trước.
    const code = referralCode(ref);
    if (code && !request.cookies.has(REFERRAL_COOKIE)) {
      response.headers.append("Set-Cookie", `${REFERRAL_COOKIE}=${code}; Path=/; Max-Age=${REFERRAL_MAX_AGE}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`);
    }
    if (request.cookies.has(SOURCE_COOKIE)) return response;
    const selfHosts = [(request.headers.get("host") ?? "").replace(/:\d+$/, ""), request.nextUrl.hostname, "steelreed.com", "backend.vinhnq.com"].filter(Boolean);
    const source = resolveSource(refFromUrl(request.nextUrl.searchParams), request.headers.get("referer"), selfHosts);
    if (!source) return response;
    response.headers.append("Set-Cookie", `${SOURCE_COOKIE}=${source}; Path=/; Max-Age=${SOURCE_MAX_AGE}; HttpOnly; SameSite=Lax${secure ? "; Secure" : ""}`);
    response.headers.append("Set-Cookie", `${LAND_MARKER_COOKIE}=${source}; Path=/; Max-Age=${LAND_MARKER_MAX_AGE}; SameSite=Lax${secure ? "; Secure" : ""}`);
  } catch {
    // Response bất biến (hiếm) hay header lạ: bỏ qua, không ảnh hưởng trang.
  }
  return response;
}

async function countShareView(request: NextRequest, id: string) {
  try {
    await fetch(`${process.env.API_ORIGIN ?? "http://localhost:8080"}/api/internal/shares/${id}/view`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Content-Token": contentApi().token },
      body: JSON.stringify({ guest: `${clientIp(request.headers)}\n${request.headers.get("user-agent") ?? ""}`.slice(0, 600) }),
      cache: "no-store",
      signal: AbortSignal.timeout(1_500),
    });
  } catch {
    // Đếm là phụ: API chậm hay lỗi thì mất một lượt đếm.
  }
}

async function countGuestUpsell(request: NextRequest, detail = "question_guest", event = "upsell_shown") {
  try {
    await fetch(`${process.env.API_ORIGIN ?? "http://localhost:8080"}/api/internal/funnel`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Content-Token": contentApi().token },
      body: JSON.stringify({ event, detail, guest: `${clientIp(request.headers)}\n${request.headers.get("user-agent") ?? ""}`.slice(0, 600) }),
      cache: "no-store",
      signal: AbortSignal.timeout(1_500),
    });
  } catch {
    // Đếm là phụ: API chậm hay lỗi thì mất một lượt đếm.
  }
}

async function route(request: NextRequest): Promise<Response> {
  const { pathname } = request.nextUrl;
  const isEnglish = pathname === "/en" || pathname.startsWith("/en/");
  const locale = isEnglish ? "en" : "vi";
  const sessionId = request.cookies.get(SESSION_COOKIE)?.value;
  // Quản trị đang "xem với vai trò" khác (features/access/view-as.ts): chỉ hạ quyền một phiên quản trị thật, không nâng ai.
  const viewAsCookie = request.cookies.get(VIEW_AS_COOKIE)?.value;
  // %ff, %e0%a4… không giải mã được: không trang nào khớp, trả 404 ngay (để Next khớp tham số thì nó ném lỗi, thành 500).
  if (!isDecodablePath(pathname)) return errorPage(404, locale);
  // Route làm mới trạng thái nội dung: chỉ chính tiến trình này gọi (kèm token), không tính lượt khách, không theo dõi.
  if (pathname === "/internal/content-status/") return NextResponse.rewrite(new URL("/vi/internal/content-status/", request.url));

  // Bài / câu hỏi đang ẩn (hay chưa tới giờ đăng): 404 cho mọi người trừ người có content.manage (xem trước, không cache).
  // Chỉ cho thành viên: đi qua cổng đăng nhập như mục Phỏng vấn. Mọi biến thể URL (.rsc, %xx, /vi, hoa thường) đều chuẩn hoá trước.
  const normalized = normalizeGatePath(pathname);
  const target = pathname.startsWith("/_next/") ? null : contentTarget(normalized);
  const content = target ? await contentWatcher.resolve(target.type, target.slug, locale) : null;
  if (!target && !pathname.startsWith("/_next/") && !hasFileSuffix(pathname)) void contentWatcher.touch();
  let isPreview = false;
  if (content?.status === "hidden") {
    // Đang xem với vai trò khác: không xem trước mục ẩn, như vai trò đó thấy (chỉ bớt quyền, không cần biết có phải quản trị).
    if (hasFileSuffix(pathname) || parseViewAs(viewAsCookie) || !(await canPreview(sessionId))) return errorPage(404, locale, MEMBER_HEADERS);
    isPreview = true;
  }
  // Tính năng sau cờ (features/access/feature-gate.ts): phiên thật mang cờ riêng; khách và "xem với vai trò" dựa vào cờ ra
  // mắt chung (GET /api/features/launched, nhớ một phút). Chỉ hỏi khi cần.
  const gateSession = async () => (sessionId ? applyViewAs(await checkSession.info(sessionId), viewAsCookie) : null);
  const launchFor = async (session: EffectiveSession | null, key: string) => (needsLaunch(session) ? launchOf(await launchedFeatures(), key) : "closed");
  // Review PR do AI viết (features/review-pr/gate.ts): chưa ra mắt thì chỉ phiên có cờ reviewPr của API mở được, mọi người
  // khác nhận 404 như trang không tồn tại. Ra mắt rồi: khách đi đăng nhập (cổng đăng nhập ở dưới, isGated) rồi quay lại.
  const isReviewPr = isReviewPrPath(normalized);
  if (isReviewPr) {
    if (hasFileSuffix(pathname)) return new NextResponse(null, { status: 404, headers: MEMBER_HEADERS });
    const reviewSession = await gateSession();
    const access = reviewPrAccess(reviewSession, await launchFor(reviewSession, "reviewPr"));
    if (access === "unavailable") return errorPage(503, locale, { "Retry-After": "5" });
    if (access === "not_found") return errorPage(404, locale, MEMBER_HEADERS);
    // Khách mở danh sách thì vào thẳng bài mẫu (đọc được, không cần tài khoản), không phải bức tường đăng ký.
    if (access === "sign_in" && isReviewPrListPath(normalized)) return NextResponse.redirect(new URL(`${locale === "en" ? "/en" : ""}/practice/sample/review-pr/`, request.url), { status: 307, headers: MEMBER_HEADERS });
    // Danh sách đã gộp vào Bài tập (tab Review PR); trang một bài giữ nguyên URL.
    if (access === "open" && isReviewPrListPath(normalized)) return NextResponse.redirect(new URL(reviewPrListHref(locale), request.url), { status: 307, headers: MEMBER_HEADERS });
  }
  // Tab Review PR của Bài tập: cùng cổng. Người không qua cổng (kể cả khi không kiểm được phiên) về Bài tập như mọi người thấy.
  if (!hasFileSuffix(pathname) && isReviewPrTabRequest(normalized, request.nextUrl.searchParams)) {
    const tabSession = await gateSession();
    const access = reviewPrAccess(tabSession, await launchFor(tabSession, "reviewPr"));
    if (access !== "open") return NextResponse.redirect(new URL(`${pathname}${withoutReviewPrTab(request.nextUrl.searchParams)}`, request.url), { status: 307, headers: MEMBER_HEADERS });
  }
  // Tab Sự cố production của Bài tập (11/12/2026): cùng luật, cờ incidentLabs.
  if (!hasFileSuffix(pathname) && isIncidentLabsTabRequest(normalized, request.nextUrl.searchParams)) {
    const tabSession = await gateSession();
    const access = incidentLabsAccess(tabSession, await launchFor(tabSession, "incidentLabs"));
    if (access !== "open") return NextResponse.redirect(new URL(`${pathname}${withoutReviewPrTab(request.nextUrl.searchParams)}`, request.url), { status: 307, headers: MEMBER_HEADERS });
  }
  // Kiểm tra trình độ (features/level-test/gate.ts): chưa ra mắt thì chỉ phiên có cờ levelTest của API mở được; ra mắt rồi thì
  // mọi người (khách thấy trang giới thiệu). Trang đổi theo cờ nên không bao giờ cache dùng chung.
  const isLevelTest = isLevelTestPath(normalized);
  if (isLevelTest) {
    if (hasFileSuffix(pathname)) return new NextResponse(null, { status: 404, headers: MEMBER_HEADERS });
    const levelSession = sessionId ? applyViewAs(await checkSession.info(sessionId), viewAsCookie) : null;
    const launched = levelSession?.state === "valid" && levelSession.levelTest ? true : await levelTestLaunched();
    const access = levelTestAccess(levelSession, launched);
    if (access === "unavailable") return errorPage(503, locale, { "Retry-After": "5" });
    if (access !== "open") return errorPage(404, locale, MEMBER_HEADERS);
  }
  // Sổ tay (features/notebook/gate.ts): chưa ra mắt thì 404 cho mọi người trừ chủ site; ra mắt cho Mọi người thì khách xem
  // mục lục và bản xem trước (không qua cổng đăng nhập), cho Thành viên thì khách đi đăng nhập. Trang một cuốn chỉ trả
  // bản đầy đủ cho người có quyền đọc cuốn đó (hasNotebook); người khác nhận ngầm bản xem trước /notebooks/<id>/preview/,
  // nên phần khoá không bao giờ có trong HTML hay RSC của họ. Không bao giờ cache dùng chung.
  const isNotebook = isNotebookPath(normalized);
  let notebookRewrite: string | null = null;
  let notebookAsGuest = false;
  if (isNotebook) {
    if (hasFileSuffix(pathname)) return new NextResponse(null, { status: 404, headers: MEMBER_HEADERS });
    const notebookSession = await gateSession();
    // Công cụ xuất ảnh (bản đầy đủ mọi trang): chỉ quản trị thật, kể cả khi Sổ tay đã ra mắt.
    const access = isNotebookExportPath(normalized) ? notebookExportAccess(notebookSession) : notebookAccess(notebookSession, await launchFor(notebookSession, "notebook"));
    if (access === "unavailable") return errorPage(503, locale, { "Retry-After": "5" });
    if (access === "not_found") return errorPage(404, locale, MEMBER_HEADERS);
    notebookAsGuest = access === "open" && notebookSession?.state !== "valid";
    const book = notebookBookTarget(normalized);
    if (book && !book.isPreview) {
      const owned = notebookSession?.state === "valid" && !notebookSession.viewAs ? await notebookEntitlements(sessionId) : ({ state: "none" } as const);
      if (owned.state === "unavailable") return errorPage(503, locale, { "Retry-After": "5" });
      if (!hasNotebook(owned, book.id)) notebookRewrite = `/${locale}/notebooks/${book.id}/preview/`;
    }
  }
  // Khoá học (features/course/gate.ts): chưa ra mắt thì 404 trừ người có cờ; ra mắt cho Mọi người thì khách xem trang giới thiệu
  // và chương 1. Chữ của chương trả phí do API quyết ở từng lượt mở (không có quyền thì API không trả), nên không có bản dựng sẵn.
  const isCourse = isCoursePath(normalized);
  let courseAsGuest = false;
  if (isCourse) {
    if (hasFileSuffix(pathname) || !isKnownCoursePath(normalized)) return errorPage(404, locale, MEMBER_HEADERS);
    const courseSession = await gateSession();
    const access = courseAccess(courseSession, await launchFor(courseSession, "course"));
    if (access === "unavailable") return errorPage(503, locale, { "Retry-After": "5" });
    if (access === "not_found") return errorPage(404, locale, MEMBER_HEADERS);
    courseAsGuest = access === "open" && courseSession?.state !== "valid";
  }
  // Vườn linh thú (features/pet/gate.ts): chưa ra mắt thì 404 cho ai không có cờ petGarden. Khách khi đã ra mắt: cổng đăng nhập của /me.
  if (isGardenPath(normalized)) {
    if (hasFileSuffix(pathname)) return new NextResponse(null, { status: 404, headers: MEMBER_HEADERS });
    const gardenSession = await gateSession();
    const access = gardenAccess(gardenSession, await launchFor(gardenSession, "petGarden"));
    if (access === "unavailable") return errorPage(503, locale, { "Retry-After": "5" });
    if (access === "not_found") return errorPage(404, locale, MEMBER_HEADERS);
  }
  // Sự cố production (features/incident-labs/gate.ts): cùng luật với Review PR, cờ incidentLabs riêng.
  const isIncidentLabs = isIncidentLabsPath(normalized);
  if (isIncidentLabs) {
    if (hasFileSuffix(pathname)) return new NextResponse(null, { status: 404, headers: MEMBER_HEADERS });
    const incidentSession = await gateSession();
    const access = incidentLabsAccess(incidentSession, await launchFor(incidentSession, "incidentLabs"));
    if (access === "unavailable") return errorPage(503, locale, { "Retry-After": "5" });
    if (access === "not_found") return errorPage(404, locale, MEMBER_HEADERS);
    if (access === "sign_in" && isIncidentLabsListPath(normalized)) return NextResponse.redirect(new URL(`${locale === "en" ? "/en" : ""}/practice/sample/incident-labs/`, request.url), { status: 307, headers: MEMBER_HEADERS });
    // Danh sách đã gộp vào Bài tập (tab Sự cố production, 11/12/2026); trang một bài giữ nguyên URL.
    if (access === "open" && isIncidentLabsListPath(normalized)) return NextResponse.redirect(new URL(incidentLabsListHref(locale), request.url), { status: 307, headers: MEMBER_HEADERS });
  }
  // Link mua cũ (/me/pro/?plan=…, trong email và bài đăng): qua giỏ hàng để xem lại đơn và đồng ý trước, khách cũng xem được.
  if (isCartEntry(normalized, request.nextUrl.searchParams)) return NextResponse.redirect(new URL(`${isEnglish ? "/en" : ""}${CART_PATH}${request.nextUrl.search}`, request.url), { status: 307, headers: MEMBER_HEADERS });
  const isGated = isGatedRequest(pathname) || content?.status === "members" || isReviewPr || isIncidentLabs || (isNotebook && !notebookAsGuest) || (isCourse && !courseAsGuest);

  // Đuôi file của Next (/roadmap.rsc, /book/x.prefetch.rsc, .segments/…, .html, .txt, .json) trên route cần đăng nhập:
  // trình duyệt không bao giờ gọi kiểu này (RSC đi qua ?_rsc= trên URL trang), nên chặn hẳn thay vì đoán.
  if (isGated && hasFileSuffix(pathname)) return new NextResponse(null, { status: 404, headers: MEMBER_HEADERS });
  // Bản xem trước của Mô phỏng / Bài tập (features/access/gate.ts): route nội bộ /preview/… gõ thẳng thì về URL chuẩn
  // (proxy tự chọn bản theo phiên). Trang một mục với đuôi file (.rsc, .html…) bị chặn như trang cần đăng nhập, để
  // không ai lấy được bản đầy đủ mà bỏ qua phần chọn bản ở dưới.
  if (isPreviewRoute(normalized)) {
    const previewTarget = previewRouteTarget(normalized);
    if (!previewTarget || hasFileSuffix(pathname)) return new NextResponse(null, { status: 404, headers: MEMBER_HEADERS });
    return NextResponse.redirect(new URL(`${isEnglish ? "/en" : ""}${guestPreviewPath(previewTarget)}${request.nextUrl.search}`, request.url), 308);
  }
  const guestPreview = isGated ? null : classifyGuestPreview(normalized);
  const previewItem = guestPreview && guestPreview.kind !== "list" ? guestPreview : null;
  if (previewItem && hasFileSuffix(pathname)) return new NextResponse(null, { status: 404, headers: MEMBER_HEADERS });
  // Bài Pro (access pro / pro_only, features/posts/paywall.ts): cùng URL hai bản (đầy đủ hay phần đầu bài) theo phiên, nên
  // mọi đuôi file (.rsc, /index.rsc, .txt, .html) đều chặn như trang một mục ở trên; route nội bộ /teaser gõ thẳng thì về URL bài.
  const teaserSlug = postTeaserTarget(normalized);
  if (teaserSlug) {
    if (hasFileSuffix(pathname)) return new NextResponse(null, { status: 404, headers: MEMBER_HEADERS });
    return NextResponse.redirect(new URL(`${isEnglish ? "/en" : ""}/posts/${teaserSlug}/${request.nextUrl.search}`, request.url), 308);
  }
  const postAccess: Access = target?.type === "post" && content ? content.access : "free";
  const isProPost = postAccess !== "free";
  if (isProPost && hasFileSuffix(pathname)) return new NextResponse(null, { status: 404, headers: MEMBER_HEADERS });
  // Bài học Pro của Lộ trình (features/learn/gate.ts): cùng cách với bài viết Pro, hai bản ở một URL.
  const lesson = lessonTarget(normalized);
  if (lesson && (lesson.isPro || lesson.isTeaser) && hasFileSuffix(pathname)) return new NextResponse(null, { status: 404, headers: MEMBER_HEADERS });
  if (lesson?.isTeaser) return NextResponse.redirect(new URL(`${isEnglish ? "/en" : ""}/learn/${lesson.slug}/${request.nextUrl.search}`, request.url), 308);
  if (pathname.startsWith("/_next/") || hasFileSuffix(pathname)) return NextResponse.next();

  // URL phỏng vấn cũ (ba tầng khu vực/bài/câu trước khi tách bộ câu hỏi, chủ đề đã tách): 301 sang URL mới trước cổng
  // đăng nhập, để khách cũng tới đúng địa chỉ mới (rồi mới bị mời đăng nhập như thường).
  // …/<slug>/locked/ (trang khoá gõ thẳng) cũng ba tầng nhưng không phải URL cũ: proxy đưa nó về URL chuẩn ở dưới.
  const proRoute = classifyProRoute(normalized);
  if (mayBeLegacyInterviewPath(pathname) && proRoute?.kind !== "locked" && proRoute?.kind !== "preview") {
    const target = await resolveLegacyInterviewPath(pathname);
    if (target) return NextResponse.redirect(new URL(`${target}${request.nextUrl.search}`, request.url), 301);
  }

  // Spring Boot trả lỗi đăng nhập về /?login=<mã>; hiện lỗi đó ở trang đăng nhập (trừ login=verified: đã vào được).
  const loginCode = request.nextUrl.searchParams.get("login");
  if (loginCode && loginCode !== "verified" && (pathname === "/" || pathname === "/en/")) {
    const url = request.nextUrl.clone();
    url.pathname = pathname === "/" ? "/login/" : "/en/login/";
    url.search = `?error=${encodeURIComponent(loginCode)}`;
    return NextResponse.redirect(url, 303);
  }

  // Phần học và luyện cần một phiên thật: hỏi API (có nhớ vài giây) trước khi trả HTML hay RSC.
  let session: EffectiveSession | null = null;
  if (isGated) {
    session = applyViewAs(await checkSession.info(sessionId), viewAsCookie);
    const state = session.state;
    if (state === "unavailable") return errorPage(503, locale, { "Retry-After": "5" });
    if (state === "invalid") {
      const url = request.nextUrl.clone();
      url.pathname = isEnglish ? "/en/login/" : "/login/";
      url.search = `?next=${encodeURIComponent(gatedNext(pathname, request.nextUrl.search))}`;
      return NextResponse.redirect(url, { status: 307, headers: MEMBER_HEADERS });
    }
    // Tài khoản mới chưa qua bước làm quen 60 giây (API báo onboarding=true): qua đó trước, trang này đi kèm ?next= (giữ cả
    // ?gift= / ?voucher=). Bất kể đăng nhập bằng gì (features/auth/post-auth.ts).
    const onboardingTarget = onboardingGate({
      path: normalized,
      isEnglish,
      onboarding: session.onboarding,
      viewAs: Boolean(session.viewAs) || Boolean(request.cookies.get(IMPERSONATION_COOKIE)?.value),
      isDone: request.cookies.get(ONBOARDED_COOKIE)?.value === "1",
      isNavigation: isHumanNavigation(request.headers) && !isPrefetch(request.headers),
      target: gatedNext(pathname, request.nextUrl.search),
    });
    if (onboardingTarget) return NextResponse.redirect(new URL(onboardingTarget, request.url), { status: 307, headers: MEMBER_HEADERS });
  } else {
    const limited = await limitGuest(request, sessionId, locale);
    if (limited) return limited;
  }
  // Trang một câu hỏi mở cho khách: có cookie phiên thì vẫn hỏi API, để thành viên nhận bản đầy đủ (cookie hỏng: bản khách).
  const isQuestionPage = !isGated && proRoute?.kind === "question";
  if ((isQuestionPage || previewItem || isProPost || lesson?.isPro) && sessionId && !session) {
    session = applyViewAs(await checkSession.info(sessionId), viewAsCookie);
    if (session.state === "unavailable") return errorPage(503, locale, { "Retry-After": "5" });
  }

  // Link cũ của khu quản trị (/admin/?tab=users, /admin/users/, /admin/pro/orders/… trước 05/12/2026): sang URL của tab mới, sau cổng đăng nhập.
  const adminTarget = legacyAdminRedirect(normalized, request.nextUrl.searchParams, locale);
  if (adminTarget) return NextResponse.redirect(new URL(adminTarget, request.url), { status: 308, headers: MEMBER_HEADERS });

  if (!pathname.endsWith("/")) {
    // Dựng URL bằng chuỗi: nextUrl.clone() theo cấu hình trailingSlash lại bỏ dấu / cuối, sinh vòng chuyển hướng.
    return NextResponse.redirect(new URL(`${pathname}/${request.nextUrl.search}`, request.url), 308);
  }
  // Vừa đăng nhập xong (Spring Boot đưa về trang chủ): lần đầu thì sang bước làm quen /welcome/?next=<trang định mở>, không thì
  // quay lại trang định mở (features/auth/post-auth.ts).
  const path = isEnglish ? pathname.slice(3) || "/" : pathname;
  const afterAuth = postAuthRedirect({ path, isEnglish, hasSession: Boolean(sessionId), nextCookie: request.cookies.get(NEXT_COOKIE)?.value, search: request.nextUrl.searchParams });
  if (afterAuth) {
    const response = NextResponse.redirect(new URL(afterAuth, request.url), 303);
    response.cookies.delete(NEXT_COOKIE);
    return response;
  }
  if (pathname === "/vi" || pathname.startsWith("/vi/")) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(3) || "/";
    return NextResponse.redirect(url, 308);
  }
  // Bí kíp Pro: chọn bản đầy đủ hay bản xem trước theo hạng của phiên (đã kiểm ở trên), sau khi URL đã chuẩn (dấu / cuối).
  const pro = session?.state === "valid" ? proRoute : null;
  let rewriteTo: string | null = notebookRewrite;
  let headers: Record<string, string> | null = isGated || isPreview || isLevelTest || isNotebook || (isCourse && !courseAsGuest) ? MEMBER_HEADERS : isCourse ? (isIndexableCourse(normalized) ? GUEST_PREVIEW_HEADERS : MEMBER_HEADERS) : isSharedDataPath(normalized) ? { "Cache-Control": DATA_CACHE_CONTROL } : null;
  if (isQuestionPage && proRoute?.kind === "question") {
    headers = MEMBER_HEADERS;
    if (session?.state !== "valid") {
      // Khách: câu free → bản xem trước (thẻ chốt, lập chỉ mục được); câu pro → trang khoá (chỉ tên câu, không lập chỉ mục).
      const { access } = await contentWatcher.resolve("question", proRoute.slug, locale);
      rewriteTo = `/${locale}/interview/${proRoute.topic}/${proRoute.slug}/${access === "free" ? "preview" : "locked"}/`;
      if (access === "free" && !isPreview) headers = GUEST_PREVIEW_HEADERS;
      // Khách gặp câu pro: trang khoá là bảng mời đăng ký dùng thử, một bước của phễu (đếm theo mã băm IP + trình duyệt).
      if (access !== "free" && isHumanNavigation(request.headers) && !isPrefetch(request.headers)) void countGuestUpsell(request);
    }
  }
  // Một luồng mô phỏng / một bài tập: thành viên nhận trang đầy đủ (không lập chỉ mục), khách (và máy tìm kiếm, cùng một bản)
  // nhận bản xem trước ở cùng URL. Cùng URL hai bản nên không bao giờ cache dùng chung.
  if (previewItem) {
    if (session?.state === "valid") {
      headers = MEMBER_HEADERS;
      // Bài tập theo hạng (features/access/exercise-gate.ts): bài pro_only (và bài dự án pro khi hết lượt thử) → thành viên
      // chưa Pro nhận bản xem trước ở cùng URL, kèm bảng mời Pro (không bao giờ có đề / các bước của bài).
      const locked = await gateExercise(request, previewItem, session, sessionId!, locale);
      if (locked instanceof Response) return locked;
      if (locked) rewriteTo = `/${locale}${PREVIEW_ROUTE_PREFIX}/${previewItem.kind}/${previewItem.slug}/`;
    } else {
      rewriteTo = `/${locale}${PREVIEW_ROUTE_PREFIX}/${previewItem.kind}/${previewItem.slug}/`;
      headers = GUEST_PREVIEW_HEADERS;
    }
  }
  if (isProPost && target) {
    const teaser = `/${locale}/posts/${target.slug}/teaser/`;
    const decision = await gatePost(request, target.slug, postAccess as Exclude<Access, "free">, session, sessionId);
    rewriteTo = decision === "full" ? null : teaser;
    // Khách và máy tìm kiếm nhận cùng bản phần đầu bài (lập chỉ mục được, không cloaking); người đăng nhập: không lập chỉ mục.
    headers = isGated || isPreview || session?.state === "valid" ? MEMBER_HEADERS : GUEST_PREVIEW_HEADERS;
  }
  if (lesson?.isPro) {
    // Lượt đọc thử chung với bài viết Pro; tiền tố để tên bài học không trùng tên bài viết.
    const decision = await gatePost(request, `learn-${lesson.slug}`, "pro", session, sessionId, "lesson_paywall");
    rewriteTo = decision === "full" ? null : `/${locale}/learn/${lesson.slug}/teaser/`;
    headers = session?.state === "valid" ? MEMBER_HEADERS : GUEST_PREVIEW_HEADERS;
  }
  if (pro && session) {
    const decision = await gatePro(request, pro, session, sessionId!, locale);
    if (decision instanceof Response) return decision;
    rewriteTo = decision;
  }
  // Luyện SQL: kết quả đúng và lời giải của bài pro chỉ cho Pro (trình duyệt tự chấm nên dữ liệu chấm là phần cần khoá).
  // Bài pro: Pro, hoặc một lượt thử chạy code Pro (API trừ, chung 3 lượt/ngày với bài Java); bài pro_only: chỉ Pro.
  const sqlData = session?.state === "valid" ? classifySqlDataRoute(normalized) : null;
  if (sqlData && session) {
    const access = sqlExerciseAccess(sqlData.slug);
    const gate = sqlDataGate({ access, isPro: session.tier === "PRO" || session.bypass === true });
    if (gate === "locked" || (gate === "trial" && session.viewAs)) return NextResponse.json({ error: "pro_required" }, { status: 403, headers: PRO_REQUIRED });
    if (gate === "trial") {
      if (isPrefetch(request.headers)) return new NextResponse(null, { status: 204, headers: MEMBER_HEADERS });
      const decision = await spendTrial(sessionId!, { item: `sql/${sqlData.slug}`, access: "pro" });
      if (decision.kind === "pro_required") return NextResponse.json({ error: "pro_required" }, { status: 403, headers: PRO_REQUIRED });
      if (decision.kind === "invalid") return NextResponse.json({ error: "unauthenticated" }, { status: 401, headers: PRO_REQUIRED });
      if (decision.kind !== "allowed") return NextResponse.json({ error: "unavailable" }, { status: 503, headers: { ...PRO_REQUIRED, "Retry-After": "5" } });
    }
  }
  // Thử thách hôm nay mở cho khách (trang đích để chia sẻ): đếm lượt khách xem, một lần mỗi khách mỗi ngày (API khử trùng).
  if (!sessionId && (pathname === "/thu-thach/" || pathname === "/en/challenge/") && isHumanNavigation(request.headers) && !isPrefetch(request.headers)) void countGuestUpsell(request, "guest", "challenge_viewed");
  // Thẻ kết quả /s/<mã>/ (features/share/result-card.ts): đếm share_viewed, một lần mỗi người xem, mỗi thẻ loại và ngày (API khử trùng).
  const shareId = shareIdOf(pathname);
  if (shareId && !request.cookies.has(IMPERSONATION_COOKIE) && isHumanNavigation(request.headers) && !isPrefetch(request.headers)) void countShareView(request, shareId);
  const url = request.nextUrl.clone();
  url.pathname = rewriteTo ?? `/vi${pathname}`;
  const response = rewriteTo || !isEnglish ? NextResponse.rewrite(url) : NextResponse.next();
  if (headers) for (const [name, value] of Object.entries(headers)) response.headers.set(name, value);
  return response;
}

const PRO_REQUIRED = { "Content-Type": "application/json", ...MEMBER_HEADERS };

// Trả Response (chặn / chuyển hướng), đường dẫn route để viết lại ngầm (bản khoá), hoặc null (trả route thường).
//   câu pro, prefetch               → 204 rỗng (không tốn lượt, không lưu nhầm bản khoá)
//   Pro (không bypass) + câu pro    → ghi lượt xem ở API trước (hạn mức ngày), rồi mới trả
//   chưa Pro + câu pro              → hỏi API: còn lượt dùng thử hôm nay thì trả bản đầy đủ (API trừ lượt),
//                                     hết lượt → /<lang>/interview/<chủ đề>/<slug>/locked/ (bảng mời Pro, cùng URL)
//   chưa Pro + đáp án JSON câu pro  → như trên, hết lượt thì 403 pro_required; ?mock=1 dùng lượt của buổi Phỏng vấn thử
//   Phỏng vấn thử                   → trả trang cho mọi thành viên; nút "Bắt đầu" xin lượt thử ở API (POST /api/pro/trial/mock)
// Câu free: ai đăng nhập cũng nhận bản đầy đủ, không đếm.
async function gatePro(request: NextRequest, pro: ProRoute, session: EffectiveSession, sessionId: string, locale: "vi" | "en"): Promise<Response | string | null> {
  const isPro = session.tier === "PRO" || session.bypass === true;
  if (pro.kind === "locked" || pro.kind === "preview") {
    return NextResponse.redirect(new URL(`${locale === "en" ? "/en" : ""}/interview/${pro.topic}/${pro.slug}/${request.nextUrl.search}`, request.url), 308);
  }
  if (pro.kind === "mock") return null;
  // Cờ truy cập đã tính (frontmatter + ghi đè ở trang quản trị, làm mới vài giây một lần); câu lạ coi như pro.
  const { access } = await contentWatcher.resolve("question", pro.slug, locale);
  if (access === "free") return null;
  const locked = pro.kind === "question" ? `/${locale}/interview/${pro.topic}/${pro.slug}/locked/` : null;
  // Câu max: trang khoá tự biết là câu Pro Max (catalog), JSON đáp án trả max_required để thẻ Ôn lại mời Max thay cho Pro.
  const denied = () => (locked ?? NextResponse.json({ error: access === "max" ? "max_required" : "pro_required" }, { status: 403, headers: PRO_REQUIRED }));
  // Quản trị bypass: đầy đủ. Quản trị xem với vai trò khác: thấy đúng trang của vai trò đó, không ghi lượt của ai. Câu
  // pro_only / max mà lượt thử không mở được, câu max với người không đọc được câu Max: trang khoá ngay (features/access/pro-gate.ts).
  const gate = questionGate({ access, isPro, bypass: session.bypass === true, viewAs: Boolean(session.viewAs), maxQuestions: session.maxQuestions === true });
  if (gate === "open") return null;
  if (gate === "locked") return denied();
  if (isPrefetch(request.headers)) return new NextResponse(null, { status: 204, headers: MEMBER_HEADERS });
  const purpose = pro.kind === "answer" && request.nextUrl.searchParams.get("mock") === "1" ? "mock" : undefined;
  const decision = await recordView(sessionId, { question: `${pro.topic}/${pro.slug}`, access, ip: clientIp(request.headers), country: request.headers.get("cf-ipcountry"), userAgent: request.headers.get("user-agent"), purpose });
  if (decision.kind === "allowed") return null;
  if (decision.kind === "pro_required") return denied();
  if (decision.kind === "limit") return pro.kind === "question" ? limitPage(locale, decision.resetAt) : NextResponse.json({ error: "daily_limit", resetAt: decision.resetAt }, { status: 429, headers: PRO_REQUIRED });
  if (decision.kind === "invalid") return NextResponse.redirect(new URL(locale === "en" ? "/en/login/" : "/login/", request.url), { status: 307, headers: MEMBER_HEADERS });
  return errorPage(503, locale, { "Retry-After": "5" });
}

// Trang một bài tập của thành viên (Java, SQL, dự án): true = trả bản xem trước có bảng mời Pro thay cho trang đầy đủ.
//   pro_only + chưa Pro                    → bản xem trước (không trừ lượt nào)
//   bài dự án pro + chưa Pro               → hỏi API trừ một lượt thử chạy code Pro; hết lượt / API lỗi → bản xem trước
//   prefetch của bài dự án cần lượt thử    → 204 rỗng (không tốn lượt)
//   quản trị "xem với vai trò"             → như vai trò đó thấy, không trừ lượt của ai
async function gateExercise(request: NextRequest, item: { kind: string; slug: string }, session: EffectiveSession, sessionId: string, locale: "vi" | "en"): Promise<Response | boolean> {
  if (item.kind !== "practice" && item.kind !== "sql" && item.kind !== "project") return false;
  const access = item.kind === "practice" ? practiceExerciseAccess(item.slug) : item.kind === "sql" ? sqlExerciseAccess(item.slug) : labAccess(item.slug);
  const gate = exercisePageGate({ kind: item.kind, access, isPro: session.tier === "PRO" || session.bypass === true });
  if (gate === "open") return false;
  if (gate === "locked" || session.viewAs) return true;
  if (isPrefetch(request.headers)) return new NextResponse(null, { status: 204, headers: MEMBER_HEADERS });
  const decision = await spendTrial(sessionId, { item: `lab/${item.slug}`, access: "pro" });
  if (decision.kind === "allowed") return false;
  if (decision.kind === "pro_required") return true;
  if (decision.kind === "invalid") return NextResponse.redirect(new URL(locale === "en" ? "/en/login/" : "/login/", request.url), { status: 307, headers: MEMBER_HEADERS });
  // API lỗi hay bản cũ chưa có route: không trả bài (fail closed) nhưng vẫn là một trang dùng được (bản khoá).
  return true;
}

// Bài Pro: "full" (bản đầy đủ) hay "teaser" (phần đầu bài + bảng mời Pro).
//   khách / phiên hỏng                 → teaser (đếm một lượt mời ở phễu: post_paywall, khi người thật tự mở trang)
//   Pro / quản trị (bypass)             → full, không đếm gì
//   quản trị "xem với vai trò"          → bản của vai trò đó, không trừ lượt của ai
//   chưa Pro + bài pro_only             → teaser, không hỏi API (lượt thử không mở được)
//   chưa Pro + bài pro, tự mở trang     → hỏi API: còn lượt hôm nay (hay bài đã mở hôm nay) thì full, hết lượt → teaser
//   chưa Pro + bài pro, RSC / prefetch  → chỉ hỏi bài đã mở hôm nay chưa (peek), không trừ lượt
async function gatePost(request: NextRequest, slug: string, access: Exclude<Access, "free">, session: EffectiveSession | null, sessionId: string | undefined, surface = "post_paywall"): Promise<"full" | "teaser"> {
  const isDocument = isDocumentRequest(request.headers, request.nextUrl.searchParams) && !isPrefetch(request.headers);
  if (session?.state !== "valid" || !sessionId) {
    if (isDocument && isHumanNavigation(request.headers)) void countGuestUpsell(request, surface);
    return "teaser";
  }
  const isPro = session.tier === "PRO" || session.bypass === true;
  if (session.bypass) return "full";
  if (session.viewAs || isPro) return isPro ? "full" : "teaser";
  // Bài viết không có mức max riêng: gắn max thì coi như pro_only (không lượt thử).
  if (!isPro && (access === "pro_only" || access === "max")) return "teaser";
  const decision = await readPost(sessionId, { post: slug, access: access === "max" ? "pro_only" : access, peek: !isDocument });
  return decision.kind === "allowed" ? "full" : "teaser";
}

// Khách: mỗi IP 120 lượt xem trang / 10 phút. Request do trình duyệt tự gọi bằng fetch (prefetch, chuyển trang phía client:
// Sec-Fetch-Dest: empty) chỉ tính 1/5 lượt. Có cookie phiên thì chỉ khi vượt hạn mức mới hỏi API, để người đăng nhập
// không chậm thêm và cookie giả không lách được giới hạn.
async function limitGuest(request: NextRequest, sessionId: string | undefined, locale: "vi" | "en") {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  // Màn xác thực không tính: trang 429 mời đăng nhập, nên lối đăng nhập phải luôn mở.
  if (AUTH_PREFIXES.some((prefix) => normalizeGatePath(request.nextUrl.pathname).startsWith(prefix))) return null;
  const weight = request.headers.get("sec-fetch-dest") === "empty" ? 0.2 : 1;
  const decision = guestViews.hit(clientIp(request.headers), weight);
  if (decision.allowed) return null;
  if (sessionId && (await checkSession(sessionId)) === "valid") return null;
  return errorPage(429, locale, { "Retry-After": String(decision.retryAfterSeconds) });
}

export const config = {
  // Bỏ qua API (Spring Boot), file build của Next, ảnh trong public/ và ảnh chia sẻ /card/ (chỉ chữ công khai). Mọi URL khác (kể cả .rsc, .html, .txt) đi qua đây.
  matcher: ["/((?!api(?:/|$)|_next/static/|_next/image|icons/|covers/|card/|about/avatar\\.webp$|favicon\\.svg$|manifest\\.webmanifest$).*)"],
};
