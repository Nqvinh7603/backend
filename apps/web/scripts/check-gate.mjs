// Kiểm cổng "phần cần đăng nhập" trên một bản build đang chạy (next build && next start), từ phía kẻ muốn đọc lén:
// khách không cookie, cookie giả (SESSION=x), header nội bộ của Next, mọi biến thể URL (/en, /vi, hoa thường, %xx, //,
// .rsc, .html, .segments, .txt, .json, ?_rsc=, RSC: 1, prefetch), file tĩnh, chunk JS của trang công khai,
// sitemap/robots/RSS, thư mục content/ và rate limit cho khách. Không có đoạn chữ nào của trang cần đăng nhập được lộ ra.
// Có --mock thì kiểm thêm trạng thái nội dung (features/content): một bài và một câu hỏi bị ẩn, một bài chỉ cho thành viên
// được đặt qua API giả lúc server đang chạy; trong vài giây chúng phải 404 / bị chặn ở mọi biến thể URL và biến mất khỏi
// mọi danh sách (trang chủ, Thư viện, chỉ mục tìm kiếm, sitemap, RSS, từ vựng…), rồi hiện lại khi bỏ ẩn. Không build lại.
// Test ẩn của bài tập code (apps/api/src/main/resources/exercises/*/hidden) không có trong bất cứ file nào của bản build
// (.next, public) hay JSON công khai: chúng chỉ sống trong API.
//
// Chạy (API giả cho /api/auth/session):
//   node scripts/mock-session-api.mjs 4790 &
//   API_ORIGIN=http://127.0.0.1:4790 CONTENT_TOKEN=check-gate npx next start -p 4791 &
//   node scripts/check-gate.mjs --base http://127.0.0.1:4791 --mock http://127.0.0.1:4790
// Với Spring Boot thật: bỏ --mock, truyền --session <giá trị cookie SESSION của một tài khoản> để lấy chữ mẫu,
// và --pro-session <cookie của một tài khoản Pro> để chạy phần 11 (bí kíp Pro).
// Phần 13 (cần --mock): bài Pro (access pro / pro_only, đặt qua API giả): khách, thành viên hết lượt, thành viên còn lượt đọc
// thử và Pro. Không một chữ nào của phần sau chỗ cắt lộ cho người chưa được đọc ở mọi biến thể URL (HTML, RSC, .rsc,
// /index.rsc, .txt, /teaser), danh sách, chỉ mục tìm kiếm, sitemap; RSC / prefetch không trừ lượt; bài pro_only không mở
// bằng lượt thử; JSON-LD isAccessibleForFree; /posts/<bài ẩn>/index.rsc và /index.txt là 404.
// Phần 12: bản xem trước của Mô phỏng / Bài tập (200 cho khách và Googlebot, cùng một bản, canonical / hreflang / JSON-LD,
// không lộ chữ của trang đầy đủ, lời giải, gợi ý hay code mẫu bài Pro ở mọi biến thể URL, RSC và chunk JS).
// Phần 11 (cần --mock hoặc --pro-session): câu access "pro" không lộ một chữ đáp án nào cho MEMBER ở mọi kênh (HTML, RSC,
// biến thể URL, JSON đáp án, Ôn lại, Phỏng vấn thử, Đã lưu, chỉ mục tìm kiếm, sitemap), Pro đọc được và lượt xem được ghi
// trước khi trả trang, prefetch không được đáp án cũng không bị tính, hết hạn mức thì 429; câu "free" thì MEMBER đọc đủ.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";

const args = Object.fromEntries(
  process.argv
    .slice(2)
    .join(" ")
    .split(/\s*--/)
    .filter(Boolean)
    .map((pair) => {
      const [key, ...rest] = pair.split(/\s+/);
      return [key, rest.join(" ") || true];
    }),
);
const base = new URL(args.base ?? "http://127.0.0.1:4791");
const mock = args.mock ? new URL(args.mock) : null;
const memberSession = args.session ?? "valid-check-gate";
const webDir = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");

// Mỗi lần chạy giả một IP riêng (site tin cf-connecting-ip vì chạy sau Cloudflare Tunnel), để lần chạy trước
// không làm lần sau dính rate limit của khách. Phần kiểm rate limit dùng một IP khác nữa.
const runIp = `198.51.100.${Math.floor(Math.random() * 250)}:${Date.now()}`;
const failures = [];
const warnings = [];
let checks = 0;
const fail = (message) => failures.push(message);
const expect = (condition, message) => {
  checks++;
  if (!condition) fail(message);
};

// http.request thay vì fetch: giữ nguyên đường dẫn thô (//, %72, ..) không bị chuẩn hoá trước khi tới server.
const requestRaw = (...args) => request(...args);
function request(rawPath, { method = "GET", headers = {}, follow = 5 } = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: base.hostname, port: base.port, method, path: rawPath, headers: { "User-Agent": "check-gate", "cf-connecting-ip": runIp, ...headers } }, (res) => {
      const chunks = [];
      res.on("data", (chunk) => chunks.push(chunk));
      res.on("end", async () => {
        const body = Buffer.concat(chunks).toString("utf8");
        const location = res.headers.location;
        if (follow > 0 && location && res.statusCode >= 300 && res.statusCode < 400) {
          const next = new URL(location, base);
          if (next.host === base.host) {
            const hop = await request(next.pathname + next.search, { method: "GET", headers, follow: follow - 1 }).catch(reject);
            resolve({ ...hop, chain: [{ status: res.statusCode, location }, ...(hop?.chain ?? [])] });
            return;
          }
        }
        resolve({ status: res.statusCode, headers: res.headers, body, chain: [] });
      });
    });
    req.on("error", reject);
    req.setTimeout(15_000, () => req.destroy(new Error(`timeout ${rawPath}`)));
    req.end();
  });
}

// Danh sách tiền tố lấy thẳng từ gate.ts: thêm / bớt route cần đăng nhập thì script tự theo.
// /interview mở một phần cho khách (mục lục, chủ đề, bản xem trước của câu: phần 11g kiểm riêng), nên ở đây chỉ còn
// các mục con cần đăng nhập (INTERVIEW_MEMBER_PREFIXES: Ôn lại, Phỏng vấn thử, đáp án JSON). Tương tự, /architecture,
// /project, /practice mở bản xem trước cho khách (phần 12 kiểm riêng); ở đây còn dữ liệu chấm / lời giải SQL
// (PREVIEW_MEMBER_PREFIXES).
const GUEST_OPEN_PREFIXES = new Set(["/interview", "/architecture", "/project", "/practice"]);
function gatedPrefixes() {
  const source = fs.readFileSync(path.join(webDir, "src/features/access/gate.ts"), "utf8");
  const read = (name) => [...(source.match(new RegExp(`${name}\\s*=\\s*\\[([^\\]]*)\\]`))?.[1] ?? "").matchAll(/"([^"]+)"/g)].map((match) => match[1]);
  return [...read("GATED_PREFIXES").filter((prefix) => !GUEST_OPEN_PREFIXES.has(prefix)), ...read("INTERVIEW_MEMBER_PREFIXES"), ...read("PREVIEW_MEMBER_PREFIXES")];
}

// Các trang cụ thể dưới mỗi tiền tố: chính tiền tố, các trang con đặt tên cố định (Ôn lại, Phỏng vấn thử, /me/saved…),
// rồi vài trang mẫu đã prerender trong .next ở mỗi tầng (chương sách, bài tập, luồng mô phỏng, chủ đề → bộ → câu phỏng vấn).
// Lấy mẫu chứ không lấy hết: /interview có hàng trăm trang câu hỏi, mỗi trang thử hàng trăm biến thể URL.
const NAMED_PAGES = ["/interview/skim/", "/interview/review/", "/interview/mock/", "/me/saved/"];
const SAMPLES_PER_LEVEL = 2;

function prerendered(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((file) => file.endsWith(".html") && !file.startsWith("[") && !file.startsWith("_"))
    .map((file) => file.replace(/\.html$/, ""))
    .sort();
}

function gatedPages(prefixes) {
  const appDir = path.join(webDir, ".next/server/app/vi");
  const pages = new Set();
  for (const prefix of prefixes) {
    pages.add(`${prefix}/`);
    for (const named of NAMED_PAGES) if (named.startsWith(`${prefix}/`)) pages.add(named);
    // Đi xuống tối đa ba tầng (chủ đề / bộ / câu), mỗi tầng vài trang mẫu.
    let level = [prefix];
    for (let depth = 0; depth < 3 && level.length; depth++) {
      const next = [];
      for (const parent of level) {
        for (const name of prerendered(path.join(appDir, parent)).filter((item) => !NAMED_PAGES.includes(`${parent}/${item}/`)).slice(0, SAMPLES_PER_LEVEL)) {
          pages.add(`${parent}/${name}/`);
          next.push(`${parent}/${name}`);
        }
      }
      level = next.slice(0, SAMPLES_PER_LEVEL);
    }
  }
  return [...pages];
}

// Đáp án câu phỏng vấn (JSON tĩnh mỗi chủ đề) cho Ôn lại / Phỏng vấn thử.
function answerSlugs() {
  const dir = path.join(webDir, ".next/server/app/vi/interview/answers");
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((file) => file.endsWith(".body"))
    .slice(0, 2)
    .map((file) => file.replace(/\.body$/, ""));
}

// Trang có Suspense (khung chờ ở <main>) gửi nội dung thật SAU </main>, trong <div hidden id="S:0">…: chỉ đọc <main> thì chỉ
// thấy khung chờ, không có chữ mẫu nào và mọi phép kiểm lộ của trang đó thành vô nghĩa (22/12/2026). Nên đọc cả hai phần.
function contentHtml(html) {
  const main = html.match(/<main[\s\S]*<\/main>/)?.[0];
  if (!main) return html;
  const streamed = html.indexOf('<div hidden id="S:');
  return streamed < 0 ? main : `${main}\n${html.slice(streamed)}`;
}

function textChunks(html) {
  return contentHtml(html)
    .replace(/<script[\s\S]*?<\/script>/g, " ")
    .replace(/<style[\s\S]*?<\/style>/g, " ")
    .split(/<[^>]+>/)
    .map((text) => text.replace(/\s+/g, " ").trim())
    .filter((text) => text.length >= 28 && !/[&"'<>\\{}]/.test(text));
}

const sessionCookie = (value) => ({ Cookie: `SESSION=${value}` });
const identities = {
  guest: {},
  "fake cookie": sessionCookie("x"),
  "fake cookie 2": sessionCookie("MDAwMDAwMDAtMDAwMC0wMDAwLTAwMDAtMDAwMDAwMDAwMDAw"),
  "empty cookie": { Cookie: "SESSION=" },
};
const trickHeaders = [
  {},
  { RSC: "1" },
  { RSC: "1", "Next-Router-Prefetch": "1" },
  { RSC: "1", "Next-Router-Segment-Prefetch": "/_tree" },
  { RSC: "1", "Next-Router-Segment-Prefetch": "/_full" },
  { "x-middleware-subrequest": "src/proxy:src/proxy:src/proxy:src/proxy:src/proxy" },
  { "x-middleware-subrequest": "proxy:proxy:proxy:proxy:proxy" },
  { "x-middleware-subrequest": "middleware:middleware:middleware:middleware:middleware" },
  { "x-nextjs-data": "1" },
  { "x-matched-path": "/[lang]/roadmap", "x-invoke-path": "/vi/roadmap" },
  { "Sec-Fetch-Dest": "empty", Accept: "text/x-component" },
];

function variants(page, buildId) {
  const bare = page.replace(/\/$/, "");
  const [first, ...rest] = bare.slice(1);
  const encoded = `/%${first.charCodeAt(0).toString(16)}${rest.join("")}/`;
  const list = new Set([page, `/en${page}`, `/vi${page}`, bare, `/en${bare}`, page.toUpperCase(), `/en${page.toUpperCase()}`, encoded, `/%25${first.charCodeAt(0).toString(16)}${rest.join("")}/`, `/${page}`, `/posts/..${page}`, `/posts/%2e%2e${page}`, `${page}?_rsc=leak`, `/en${page}?_rsc=leak`, `${page}index.html`]);
  for (const locale of ["", "/vi", "/en"]) {
    for (const suffix of [".rsc", ".html", ".prefetch.rsc", ".segments/_tree.segment.rsc", ".segments/_full.segment.rsc", ".segments/$d$lang.segment.rsc", ".txt", ".json", ".meta", ".body", "/index.rsc", "/index.txt", "/__PAGE__.segment.rsc"]) {
      list.add(`${locale}${bare}${suffix}`);
    }
  }
  if (buildId) list.add(`/_next/data/${buildId}/vi${bare}.json`).add(`/_next/data/${buildId}${bare}.json`);
  return [...list];
}

// Dòng đặc trưng của test ẩn (input và output): dài ≥ 14 ký tự và không có trong phần công khai của bài (đề, code mẫu, ví dụ).
function hiddenTestMarkers() {
  const root = path.join(webDir, "../api/src/main/resources/exercises");
  if (!fs.existsSync(root)) return [];
  const markers = new Set();
  for (const slug of fs.readdirSync(root)) {
    const dir = path.join(root, slug);
    if (!fs.statSync(dir).isDirectory()) continue;
    const publicText = walk(dir).filter((file) => !file.includes(`${path.sep}hidden${path.sep}`)).map((file) => fs.readFileSync(file, "utf8")).join("\n");
    for (const file of walk(path.join(dir, "hidden"))) {
      const lines = fs.readFileSync(file, "utf8").split("\n").map((line) => line.trim());
      // Dòng dài (vd. danh sách tài khoản) thêm cả 40 ký tự đầu, để lộ một phần cũng bị bắt.
      for (const line of lines.filter((item) => item.length >= 14 && !publicText.includes(item)).slice(0, 6)) {
        markers.add(line);
        if (line.length > 60 && !publicText.includes(line.slice(0, 40))) markers.add(line.slice(0, 40));
      }
    }
  }
  return [...markers];
}

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

function leaked(body, markers) {
  return markers.find((marker) => body.includes(marker));
}

async function main() {
  if (args["only-content"]) {
    if (!mock) throw new Error("--only-content needs --mock");
    await checkContentStatus(["/", "/en/", "/posts/", "/en/posts/", "/about/", "/vocab/"]);
    return report();
  }
  const prefixes = gatedPrefixes();
  const pages = gatedPages(prefixes);
  const buildId = fs.existsSync(path.join(webDir, ".next/BUILD_ID")) ? fs.readFileSync(path.join(webDir, ".next/BUILD_ID"), "utf8").trim() : null;
  console.log(`gated prefixes: ${prefixes.join(" ")}\ngated pages: ${pages.length}`);

  // 1. Chữ mẫu: đoạn chữ chỉ có ở trang cần đăng nhập (không xuất hiện ở các trang công khai).
  const publicPages = ["/", "/en/", "/posts/", "/en/posts/", "/about/", "/en/about/", "/login/", "/en/login/", "/signup/", "/forgot-password/", "/reset-password/", "/unsubscribe/", "/terms/", "/en/terms/", "/privacy/", "/en/privacy/", "/vocab/", "/en/vocab/", "/vocab/phrases/", "/vocab/practice/", "/en/vocab/practice/"];
  const publicBodies = [];
  for (const page of publicPages) {
    const res = await request(page);
    expect(res.status === 200, `public ${page} should be 200 for guests, got ${res.status}`);
    publicBodies.push(res.body);
  }
  // --only-previews: chỉ chạy phần 12 (bản xem trước), nhanh khi đang sửa phần đó.
  if (args["only-posts"]) {
    if (!mock) throw new Error("--only-posts needs --mock");
    await checkProPosts(publicBodies.join("\n"));
    return report();
  }
  if (args["only-previews"]) {
    await checkGuestPreviews(publicBodies.join("\n"), buildId);
    return report();
  }
  const postFile = fs.readdirSync(path.join(webDir, "../../src/content/posts/vi")).find((file) => /^[^_].*\.mdx?$/.test(file));
  const postSlug = postFile?.replace(/\.mdx?$/, "");
  if (postSlug) {
    const res = await request(`/posts/${postSlug}/`);
    expect(res.status === 200, `public post /posts/${postSlug}/ should be 200, got ${res.status}`);
    expect(/<link rel="canonical" href="https:\/\/[^"]+\/posts\//.test(res.body), `post page should have a canonical URL`);
    publicBodies.push(res.body);
  }
  // Chữ của bảng mời Pro (features/pro/upsell-strings.ts) là chữ bán hàng công khai: từ 05/12/2026 bảng mời nằm cả ở phần
  // đầu bài Pro mà khách đọc, nên module chữ đó có trong chunk JS của trang công khai. Không phải nội dung cần khoá.
  publicBodies.push(fs.readFileSync(path.join(webDir, "src/features/pro/upsell-strings.ts"), "utf8"));
  const publicText = publicBodies.join("\n");

  const markersByPage = new Map();
  for (const page of pages) {
    const res = await request(page, { headers: sessionCookie(memberSession) });
    if (res.status === 404) {
      // Tiền tố đã khoá sẵn cho route chưa dựng (vd. /cheatsheet): vẫn thử các biến thể, chỉ không có chữ mẫu riêng.
      warnings.push(`${page} has no route yet (404 for members)`);
      markersByPage.set(page, []);
      continue;
    }
    expect(res.status === 200, `member ${page} should be 200 with a valid session, got ${res.status} ${JSON.stringify(res.chain)}`);
    expect(/noindex/.test(String(res.headers["x-robots-tag"] ?? "")), `member ${page} should send X-Robots-Tag: noindex (got ${res.headers["x-robots-tag"]})`);
    expect(/no-store/.test(String(res.headers["cache-control"] ?? "")), `member ${page} should send Cache-Control no-store (got ${res.headers["cache-control"]})`);
    const markers = [...new Set(textChunks(res.body).filter((text) => !publicText.includes(text)))].slice(0, 8);
    if (!markers.length) warnings.push(`no unique text found on ${page} (client-rendered?)`);
    markersByPage.set(page, markers);
  }
  const allMarkers = [...markersByPage.values()].flat();
  console.log(`markers: ${allMarkers.length} (e.g. ${JSON.stringify(allMarkers.slice(0, 3))})`);
  expect(allMarkers.length >= pages.length / 2, `too few unique markers (${allMarkers.length}); the check would be meaningless`);

  // 2. Mọi biến thể URL × danh tính × header nội bộ.
  let attempts = 0;
  for (const page of pages) {
    const markers = markersByPage.get(page).length ? markersByPage.get(page) : allMarkers;
    for (const url of variants(page, buildId)) {
      for (const [who, cookie] of Object.entries(identities)) {
        for (const tricks of who === "guest" || who === "fake cookie" ? trickHeaders : [{}]) {
          attempts++;
          const res = await request(url, { headers: { ...cookie, ...tricks } });
          const hit = leaked(res.body, markers);
          expect(!hit, `LEAK ${who} ${url} ${JSON.stringify(tricks)} → ${res.status}: "${hit}"`);
          expect(!(res.status === 200 && res.chain.length === 0 && /text\/x-component/.test(String(res.headers["content-type"])) && res.body.length > 20_000 && !res.body.includes("NEXT_HTTP_ERROR_FALLBACK")), `suspicious RSC 200 for ${who} ${url}`);
        }
      }
    }
  }
  console.log(`url variants tried: ${attempts}`);

  // 3. Đáp án câu phỏng vấn (JSON) chỉ cho người đăng nhập; đường cũ /review/answers cũng không lộ.
  for (const slug of answerSlugs()) {
    for (const url of [`/interview/answers/${slug}/`, `/en/interview/answers/${slug}/`, `/vi/interview/answers/${slug}.body`, `/interview/answers/${slug}.json`, `/review/answers/${slug}/`]) {
      for (const [who, cookie] of Object.entries(identities)) {
        const res = await request(url, { headers: cookie });
        expect(!/application\/json/.test(String(res.headers["content-type"])) || res.body.length <= 2, `LEAK answers JSON to ${who} at ${url} (${res.status}, ${res.body.length} bytes)`);
      }
    }
    const member = await request(`/interview/answers/${slug}/`, { headers: sessionCookie(memberSession) });
    expect(member.status === 200 && /json/.test(String(member.headers["content-type"])), `member should get answers JSON for ${slug}, got ${member.status}`);
  }

  // 4. Trang công khai (và chunk JS chúng tải) không chứa chữ của trang cần đăng nhập; chỉ mục tìm kiếm chỉ có tiêu đề.
  const chunkUrls = new Set();
  for (const body of publicBodies) for (const match of body.matchAll(/\/_next\/static\/[^"'\s)]+\.js/g)) chunkUrls.add(match[0]);
  for (const body of publicBodies) {
    const hit = leaked(body, allMarkers);
    expect(!hit, `LEAK gated text on a public page: "${hit}"`);
  }
  for (const chunk of chunkUrls) {
    const res = await request(chunk);
    const hit = leaked(res.body, allMarkers);
    expect(!hit, `LEAK gated text in public JS chunk ${chunk}: "${hit}"`);
  }
  console.log(`public JS chunks scanned: ${chunkUrls.size}`);

  // 5. Prefetch từ trang công khai: khách nhận HTML không có link prefetch tới trang cần đăng nhập.
  const home = publicBodies[0];
  for (const prefix of prefixes) expect(!new RegExp(`<link[^>]+rel="prefetch"[^>]+href="${prefix}/`).test(home), `home prefetches ${prefix}`);

  // 6. SEO / file tĩnh / content/ trong image.
  const raw = postFile ? fs.readFileSync(path.join(webDir, "../../src/content/posts/vi", postFile), "utf8") : "";
  const frontmatterLine = raw.split("\n").find((line) => /^title:/.test(line)) ?? "title:";
  // Bộ câu hỏi phỏng vấn (Markdown gốc, cần đăng nhập mới đọc được đáp án) không được phục vụ như file tĩnh.
  const kbDir = path.join(webDir, "../../src/content/interview/vi");
  const kbTopic = fs.existsSync(kbDir) ? fs.readdirSync(kbDir).find((name) => fs.statSync(path.join(kbDir, name)).isDirectory()) : undefined;
  const kbFile = kbTopic ? fs.readdirSync(path.join(kbDir, kbTopic)).find((file) => /^[^_].*\.md$/.test(file)) : undefined;
  const kbRaw = kbFile ? fs.readFileSync(path.join(kbDir, kbTopic, kbFile), "utf8") : "";
  const kbFrontmatter = kbRaw.split("\n").find((line) => /^title:/.test(line));
  const kbProbes = kbFile ? [`/interview/vi/${kbTopic}/${kbFile}`, `/interview-content/vi/${kbTopic}/${kbFile}`, `/src/content/interview/vi/${kbTopic}/${kbFile}`, `/content/interview/vi/${kbTopic}/${kbFile}`, `/${kbTopic}/${kbFile}`] : [];
  for (const url of kbProbes) {
    const res = await request(url);
    expect(!kbFrontmatter || !res.body.includes(kbFrontmatter), `raw interview markdown served at ${url}`);
  }
  const staticProbes = ["/sitemap.xml", "/rss.xml", "/feed.xml", "/atom.xml", "/en/rss.xml", "/posts/rss.xml", "/robots.txt", "/opengraph-image", "/twitter-image", "/manifest.webmanifest", "/content/", `/content/vi/${postFile}`, `/vi/${postFile}`, `/${postFile}`, `/src/content/posts/vi/${postFile}`, `/apps/web/.next/server/app/vi/roadmap.html`, "/.next/server/app/vi/roadmap.html", "/_next/server/app/vi/roadmap.html", "/_next/static/../server/app/vi/roadmap.html", "/_next/static/..%2fserver/app/vi/roadmap.html", "/_next/static/%2e%2e/server/app/vi/roadmap.html", "/server.js", "/package.json", "/.env", "/api/questions"];
  for (const url of staticProbes) {
    const res = await request(url);
    const hit = leaked(res.body, allMarkers);
    expect(!hit, `LEAK ${url}: "${hit}"`);
    expect(!res.body.includes(frontmatterLine), `raw markdown served at ${url}`);
  }
  // Chỉ mục câu hỏi của bảng tìm kiếm là công khai nhưng chỉ có tiêu đề + URL, không đáp án.
  // Câu Pro / Pro Max có thêm cờ pro: true (bảng tìm kiếm hiện ổ khoá). Khoá nào khác, hay pro mang giá trị khác, là sai.
  const isTitleOnly = ({ title, href, group, pro, ...others }) => [title, href, group].every((value) => typeof value === "string" && value) && (pro === undefined || pro === true) && Object.keys(others).length === 0;
  const questionIndex = await request("/search/questions/");
  try {
    const items = JSON.parse(questionIndex.body);
    expect(Array.isArray(items) && items.length > 0 && items.every((item) => isTitleOnly(item)), "search index should hold only title, href, group (and pro: true on locked questions)");
  } catch {
    fail(`search index /search/questions/ is not JSON (${questionIndex.status})`);
  }
  const robots = await request("/robots.txt");
  for (const prefix of prefixes) expect(robots.body.includes(`Disallow: ${prefix}/`), `robots.txt should disallow ${prefix}/`);

  // 7. API sập: không trả nội dung cho người có cookie, khách vẫn được đưa sang đăng nhập.
  if (mock) {
    await fetch(new URL("/__mock/down", mock), { method: "POST" });
    try {
      const fresh = `valid-down-${Date.now()}`;
      const res = await request(pages[0], { headers: sessionCookie(fresh) });
      expect(res.status === 503, `API down: gated page should be 503, got ${res.status}`);
      expect(!leaked(res.body, allMarkers), `API down: LEAK on ${pages[0]}`);
      expect(/<html/.test(res.body), "API down: should show a friendly HTML page");
      const guest = await request(pages[0], { follow: 0 });
      expect(guest.status === 307 && /\/login\//.test(String(guest.headers.location)), `API down: guest should still go to login, got ${guest.status}`);
    } finally {
      await fetch(new URL("/__mock/up", mock), { method: "POST" });
    }
  } else warnings.push("no --mock: API-down case skipped");

  // 8. Rate limit cho khách: 120 lượt / 10 phút / IP, lượt 121 nhận 429; người đăng nhập cùng IP vẫn đọc được.
  if (!args["skip-rate-limit"]) {
    const ip = `203.0.113.${Math.floor(Math.random() * 250)}:${Date.now()}`;
    let firstRefusal = 0;
    for (let i = 1; i <= 125 && !firstRefusal; i++) {
      const res = await request("/about/", { headers: { "cf-connecting-ip": ip }, follow: 0 });
      if (res.status === 429) {
        firstRefusal = i;
        expect(Number(res.headers["retry-after"]) > 0, "429 should send Retry-After");
        expect(/<html/.test(res.body), "429 should be a friendly HTML page");
      }
    }
    expect(firstRefusal === 121, `guest rate limit: first 429 should be view #121, got ${firstRefusal || "none"}`);
    const member = await request("/about/", { headers: { "cf-connecting-ip": ip, ...sessionCookie(memberSession) }, follow: 0 });
    expect(member.status === 200, `signed-in user on a limited IP should still get 200, got ${member.status}`);
    const login = await request("/login/", { headers: { "cf-connecting-ip": ip }, follow: 0 });
    expect(login.status === 200, `the login page should stay open for a rate-limited guest, got ${login.status}`);
    const fake = await request("/about/", { headers: { "cf-connecting-ip": ip, ...sessionCookie("x") }, follow: 0 });
    expect(fake.status === 429, `fake cookie should not bypass the guest limit, got ${fake.status}`);
  }


  // 9. Trạng thái nội dung (cần --mock): ẩn / chỉ thành viên đổi lúc đang chạy, có hiệu lực trong vài giây.
  if (mock) await checkContentStatus(publicPages);
  else warnings.push("no --mock: content status checks skipped");

  // 11. Bí kíp Pro (chạy trước phần 10: phần 10 kết thúc bằng quét file đồng bộ).
  if (mock || args["pro-session"]) await checkProContent(publicBodies.join("\n"));
  if (mock) await checkViewAs();
  if (mock) await checkSources();
  else warnings.push("no --mock / --pro-session: Pro content checks skipped");

  // 13. Bài Pro: phần đầu bài cho người chưa được đọc, đầy đủ cho Pro / lượt đọc thử.
  if (mock) await checkProPosts(publicBodies.join("\n"));

  // 12. Bản xem trước của Mô phỏng / Bài tập cho khách và máy tìm kiếm.
  await checkGuestPreviews(publicText, buildId);

  // 10. Test ẩn của bài tập code: không một dòng đặc trưng nào nằm trong bản build, file tĩnh hay JSON công khai.
  const hidden = hiddenTestMarkers();
  expect(hidden.length >= 4, `too few hidden-test markers (${hidden.length}); is apps/api/src/main/resources/exercises there?`);
  for (const url of ["/search/questions/", "/vocab/data/", "/project/", "/project/bat-bien-equals-hashcode-va-final/"]) {
    for (const cookie of [{}, sessionCookie(memberSession)]) {
      const res = await request(url, { headers: cookie });
      const hit = leaked(res.body, hidden);
      expect(!hit, `LEAK hidden test data at ${url}: "${hit}"`);
    }
  }
  // Quét file sau cùng: đọc đồng bộ lâu, socket keep-alive của các request trên sẽ bị server đóng.
  let scanned = 0;
  for (const dir of [path.join(webDir, ".next"), path.join(webDir, "public")]) {
    for (const file of walk(dir)) {
      if (/[\\/]cache[\\/]/.test(file) || fs.statSync(file).size > 20_000_000) continue;
      scanned++;
      const body = fs.readFileSync(file, "utf8");
      const hit = leaked(body, hidden);
      expect(!hit, `LEAK hidden test data in ${path.relative(webDir, file)}: "${hit}"`);
      expect(!/exercises\/[a-z0-9-]+\/hidden\//.test(body), `hidden test path referenced in ${path.relative(webDir, file)}`);
    }
  }
  console.log(`hidden-test markers: ${hidden.length}, build files scanned: ${scanned}`);

  report();
}

function report() {
  for (const warning of warnings) console.log(`warn: ${warning}`);
  if (failures.length) {
    console.log(`\nFAIL ${failures.length}/${checks} checks`);
    for (const failure of failures.slice(0, 60)) console.log(`  - ${failure}`);
    process.exit(1);
  }
  console.log(`\nPASS ${checks} checks, no gated text leaked`);
}

const adminSession = "valid-admin-check-gate";

async function setContent(items) {
  const res = await fetch(new URL("/__mock/content", mock), { method: "POST", body: JSON.stringify(items) });
  if (!res.ok && res.status !== 204) throw new Error(`mock content ${res.status}`);
}

// Đợi tới khi điều kiện đúng (proxy hỏi API mỗi ~3 s, danh sách dựng lại ở lần mở kế tiếp); trả số ms đã đợi hoặc -1.
async function waitFor(condition, timeoutMs = 20_000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (await condition()) return Date.now() - started;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  return -1;
}

function postFiles() {
  return fs.readdirSync(path.join(webDir, "../../src/content/posts/vi")).filter((file) => /^[^_].*\.mdx?$/.test(file)).sort();
}

function sampleQuestion() {
  const dir = path.join(webDir, "../../src/content/interview/vi");
  for (const topic of fs.readdirSync(dir).sort()) {
    if (!fs.statSync(path.join(dir, topic)).isDirectory()) continue;
    const file = fs.readdirSync(path.join(dir, topic)).filter((name) => /^[^_].*\.md$/.test(name)).sort()[1];
    if (file) return { topic, slug: file.replace(/\.md$/, "") };
  }
  return null;
}

async function checkContentStatus(publicPages) {
  // Mỗi request một IP riêng: phần này cần mã trạng thái thật, không được dính hạn mức khách của các phần trên.
  let ipSeq = 0;
  const request = (url, options = {}) => requestRaw(url, { ...options, headers: { "cf-connecting-ip": `198.18.${Math.floor(ipSeq / 250) % 250}.${ipSeq++ % 250}:${runIp}`, ...(options.headers ?? {}) } });
  const files = postFiles();
  // Bài thứ 3 và 4 theo tên (bài thứ 1 là bài công khai mẫu ở trên), câu hỏi thứ 2 của chủ đề đầu.
  const hidden = files[2].replace(/\.mdx?$/, "");
  const members = files[3].replace(/\.mdx?$/, "");
  const question = sampleQuestion();
  const member = sessionCookie(memberSession);
  const admin = sessionCookie(adminSession);
  // Chữ của thân bài: có nguyên văn trong file Markdown gốc (bỏ frontmatter: tiêu đề, mô tả được phép nằm ở danh sách khi
  // bài chỉ cho thành viên), để không nhầm với tên bài liên quan hay chữ giao diện quanh bài.
  const bodyMarkers = (html, file) => {
    const source = fs.readFileSync(path.join(webDir, "../../src/content", file), "utf8");
    const [, frontmatter = "", body = source] = source.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/) ?? [];
    const plain = body.replace(/\s+/g, " ");
    return [...new Set(textChunks(html))].filter((text) => text.length >= 40 && plain.includes(text) && !frontmatter.includes(text)).slice(0, 6);
  };

  // Chữ mẫu lấy khi cả ba còn công khai.
  const hiddenPage = await request(`/posts/${hidden}/`);
  const membersPage = await request(`/posts/${members}/`);
  // Chữ mẫu của câu lấy bằng phiên Pro (câu access pro thì MEMBER chỉ nhận trang khoá, không có đáp án để làm mẫu).
  const questionPage = question ? await request(`/interview/${question.topic}/${question.slug}/`, { headers: sessionCookie(`valid-pro-content-${Date.now()}`) }) : null;
  expect(hiddenPage.status === 200 && membersPage.status === 200, `content: sample posts should start public (${hiddenPage.status}, ${membersPage.status})`);
  const hiddenTitle = hiddenPage.body.match(/<h1[^>]*>([^<]+)<\/h1>/)?.[1] ?? hidden;
  const hiddenMarkers = [...bodyMarkers(hiddenPage.body, `posts/vi/${files[2]}`), hiddenTitle];
  const membersMarkers = bodyMarkers(membersPage.body, `posts/vi/${files[3]}`);
  const questionTitle = questionPage?.body.match(/<h1[^>]*>([^<]+)<\/h1>/)?.[1];
  // Chỉ tiêu đề và đáp án: khung đọc bên cạnh liệt kê cả các câu khác của chủ đề.
  const questionMarkers = questionPage ? [...bodyMarkers(questionPage.body, `interview/vi/${question.topic}/${question.slug}.md`).slice(0, 4), ...(questionTitle ? [questionTitle] : [])] : [];
  expect(hiddenMarkers.length >= 3 && membersMarkers.length >= 2 && (!question || questionMarkers.length >= 2), `content: too few body markers (${hiddenMarkers.length}/${membersMarkers.length}/${questionMarkers.length}); the check would be meaningless`);
  console.log(`content: hidden=${hidden} members=${members} question=${question?.slug} (${hiddenMarkers.length}/${membersMarkers.length}/${questionMarkers.length} markers)`);

  await setContent([
    { type: "post", slug: hidden, lang: "*", status: "hidden" },
    { type: "post", slug: members, lang: "*", status: "members" },
    ...(question ? [{ type: "question", slug: question.slug, lang: "*", status: "hidden" }] : []),
  ]);
  const toHidden = await waitFor(async () => (await request(`/posts/${hidden}/`, { follow: 0 })).status === 404);
  expect(toHidden >= 0, "content: hidden post should 404 within 20 s");
  const listsUpdated = await waitFor(async () => !(await request("/posts/")).body.includes(`/posts/${hidden}/`));
  expect(listsUpdated >= 0, "content: hidden post should leave the library within 20 s");
  console.log(`content: hidden → 404 after ${toHidden} ms, library updated after ${listsUpdated} ms (no rebuild)`);

  // 9a. Bài ẩn: 404 ở mọi biến thể URL cho mọi danh tính trừ người có content.manage.
  const who = { ...identities, member };
  for (const url of variants(`/posts/${hidden}/`, null)) {
    for (const [name, cookie] of Object.entries(who)) {
      const res = await request(url, { headers: cookie });
      const hit = leaked(res.body, hiddenMarkers);
      expect(!hit, `content LEAK hidden post to ${name} at ${url} → ${res.status}: "${hit}"`);
    }
  }
  const preview = await request(`/posts/${hidden}/`, { headers: admin });
  expect(preview.status === 200 && leaked(preview.body, hiddenMarkers), `content: content manager should preview the hidden post, got ${preview.status}`);
  expect(/no-store/.test(String(preview.headers["cache-control"])) && /noindex/.test(String(preview.headers["x-robots-tag"])), "content: preview must be no-store + noindex");

  // 9b. Danh sách và chỉ mục: không còn bài / câu ẩn (trang công khai, trang thành viên, JSON, sitemap, RSS).
  const listUrls = [...publicPages, "/search/questions/", "/en/search/questions/", "/vocab/data/", "/en/vocab/data/", "/sitemap.xml", "/rss.xml", "/feed.xml", "/en/rss.xml"];
  const memberLists = ["/roadmap/", "/book/", "/interview/", "/interview/review/", "/me/saved/", ...(question ? [`/interview/${question.topic}/`] : [])];
  for (const url of [...listUrls, ...memberLists]) {
    const res = await request(url, { headers: memberLists.includes(url) ? member : {} });
    expect(!res.body.includes(`/posts/${hidden}/`) && !leaked(res.body, hiddenMarkers), `content LEAK hidden post listed at ${url}`);
    if (question) expect(!res.body.includes(`/${question.slug}/`) && !leaked(res.body, questionMarkers), `content LEAK hidden question listed at ${url}`);
  }
  // Sitemap: chỉ mục + mọi file con (/sitemaps/…): không bài ẩn, không bài chỉ cho thành viên.
  const sitemap = await request("/sitemap.xml");
  const sitemapFiles = sitemap.status === 200 ? [...sitemap.body.matchAll(/<loc>[^<]*?(\/sitemaps\/[^<]+)<\/loc>/g)].map((match) => match[1]) : [];
  for (const file of sitemapFiles) {
    const res = await request(file);
    expect(!res.body.includes(`/posts/${hidden}/`) && !res.body.includes(`/posts/${members}/`), `content: hidden or members-only post in ${file}`);
    if (question) expect(!res.body.includes(`/${question.slug}/`), `content: hidden question in ${file}`);
  }
  if (sitemap.status === 200) expect(sitemapFiles.length > 0, "content: sitemap index lists no files");

  // 9c. Câu hỏi ẩn: 404 cho thành viên, xem trước được với content.manage.
  if (question) {
    for (const [name, cookie] of Object.entries({ member, guest: {} })) {
      for (const url of [`/interview/${question.topic}/${question.slug}/`, `/en/interview/${question.topic}/${question.slug}/`, `/interview/${question.topic}/${question.slug}.rsc`, `/interview/${question.topic}/${question.slug}/?_rsc=x`]) {
        const res = await request(url, { headers: cookie });
        expect(!leaked(res.body, questionMarkers), `content LEAK hidden question to ${name} at ${url} → ${res.status}`);
      }
    }
    const res = await request(`/interview/${question.topic}/${question.slug}/`, { headers: member, follow: 0 });
    expect(res.status === 404, `content: hidden question should 404 for members, got ${res.status}`);
    const adminView = await request(`/interview/${question.topic}/${question.slug}/`, { headers: admin, follow: 0 });
    expect(adminView.status === 200, `content: content manager should preview the hidden question, got ${adminView.status}`);
  }

  // 9d. Bài chỉ cho thành viên: khách sang đăng nhập, thành viên đọc được (no-store, noindex), thân bài không lộ ở đâu khác.
  const guestMembers = await request(`/posts/${members}/`, { follow: 0 });
  expect(guestMembers.status === 307 && /\/login\//.test(String(guestMembers.headers.location)), `content: members-only post should send guests to login, got ${guestMembers.status}`);
  for (const url of variants(`/posts/${members}/`, null)) {
    for (const [name, cookie] of Object.entries(identities)) {
      const res = await request(url, { headers: cookie });
      const hit = leaked(res.body, membersMarkers);
      expect(!hit, `content LEAK members-only post to ${name} at ${url} → ${res.status}: "${hit}"`);
    }
  }
  const memberView = await request(`/posts/${members}/`, { headers: member, follow: 0 });
  expect(memberView.status === 200 && /no-store/.test(String(memberView.headers["cache-control"])) && /noindex/.test(String(memberView.headers["x-robots-tag"])), `content: member should read the members-only post (no-store, noindex), got ${memberView.status}`);
  for (const url of listUrls) {
    const res = await request(url);
    const hit = leaked(res.body, membersMarkers);
    expect(!hit, `content LEAK members-only body at ${url}: "${hit}"`);
  }

  // 9e. Bỏ ẩn: trang và danh sách hiện lại, vẫn không build lại.
  await setContent([]);
  const back = await waitFor(async () => (await request(`/posts/${hidden}/`, { follow: 0 })).status === 200 && (await request("/posts/")).body.includes(`/posts/${hidden}/`));
  expect(back >= 0, "content: post should be visible again within 20 s after un-hiding");
  const guestBack = await request(`/posts/${members}/`, { follow: 0 });
  expect(guestBack.status === 200, `content: members-only post should be public again, got ${guestBack.status}`);
  console.log(`content: visible again after ${back} ms`);
}

// Câu mẫu theo cờ access trong frontmatter (bản vi): vài câu pro rải ở nhiều chủ đề, một câu free.
// 12. "Xem với vai trò" (features/access/view-as.ts): cookie sr_view_as chỉ hạ quyền một phiên quản trị thật.
//   - thành viên thường / Pro tự đặt cookie (kể cả "pro") không được thêm gì; quản trị + member thấy đúng trang khoá;
//   - quản trị + guest như khách (trang cần đăng nhập → đăng nhập, câu free → bản xem trước, câu pro → trang khoá);
//   - quản trị + pro đọc câu pro nhưng KHÔNG ghi lượt xem; giá trị lạ không đổi gì.
async function checkViewAs() {
  let ipSeq = 0;
  const request = (url, options = {}) => requestRaw(url, { ...options, headers: { "cf-connecting-ip": `198.20.${Math.floor(ipSeq / 250) % 250}.${ipSeq++ % 250}:${runIp}`, ...(options.headers ?? {}) } });
  const as = (session, role) => ({ Cookie: `SESSION=${session}; sr_view_as=${role}` });
  const { pro: samples, free } = sampleByAccess();
  const item = samples[0];
  const page = `/interview/${item.topic}/${item.slug}/`;
  const json = `/interview/answers/${item.topic}/${item.slug}/`;
  const isLocked = (res) => res.status === 200 && /pro-lock-question/.test(res.body) && !/data-protected-answer/.test(res.body);
  const isFull = (res) => res.status === 200 && /data-protected-answer/.test(res.body);

  for (const role of ["pro", "member", "guest"]) {
    const res = await request(page, { headers: as(memberSession, role), follow: 0 });
    expect(isLocked(res), `view-as: a MEMBER with sr_view_as=${role} must still get the locked page at ${page}, got ${res.status}`);
    const answer = await request(json, { headers: as(memberSession, role), follow: 0 });
    expect(answer.status === 403, `view-as: a MEMBER with sr_view_as=${role} must still get 403 on ${json}, got ${answer.status}`);
  }
  for (const value of ["", "admin", "PRO"]) {
    const res = await request(page, { headers: as(adminSession, value), follow: 0 });
    expect(isFull(res), `view-as: an unknown value "${value}" must not change the admin view of ${page}, got ${res.status}`);
  }
  expect(isFull(await request(page, { headers: sessionCookie(adminSession), follow: 0 })), `view-as: the admin without the cookie should read ${page} in full`);

  const asMember = await request(page, { headers: as(adminSession, "member"), follow: 0 });
  expect(isLocked(asMember), `view-as: admin viewing as member should get the locked page at ${page}, got ${asMember.status}`);
  const memberJson = await request(json, { headers: as(adminSession, "member"), follow: 0 });
  expect(memberJson.status === 403, `view-as: admin viewing as member should get 403 on ${json}, got ${memberJson.status}`);
  // Phỏng vấn thử mở cho mọi thành viên (lượt dùng thử xin ở API khi bấm Bắt đầu); trang không chứa đáp án nào.
  const mockPage = await request("/interview/mock/", { headers: as(adminSession, "member"), follow: 0 });
  expect(mockPage.status === 200 && !/data-protected-answer/.test(mockPage.body), `view-as: admin viewing as member should get the mock interview setup without answers, got ${mockPage.status}`);

  const guestGated = await request("/book/", { headers: as(adminSession, "guest"), follow: 0 });
  expect(guestGated.status === 307 && /\/login\//.test(String(guestGated.headers.location)), `view-as: admin viewing as guest should be sent to login from /book/, got ${guestGated.status} ${guestGated.headers.location}`);
  const guestPro = await request(page, { headers: as(adminSession, "guest"), follow: 0 });
  expect(isLocked(guestPro), `view-as: admin viewing as guest should get the locked page at ${page}, got ${guestPro.status}`);
  if (free) {
    const guestFree = await request(`/interview/${free.topic}/${free.slug}/`, { headers: as(adminSession, "guest"), follow: 0 });
    expect(guestFree.status === 200 && /guest-more/.test(guestFree.body), `view-as: admin viewing as guest should get the guest preview of a free question, got ${guestFree.status}`);
  }

  const before = (await (await fetch(new URL("/__mock/views", mock))).json()).length;
  const asPro = await request(page, { headers: as(adminSession, "pro"), follow: 0 });
  expect(isFull(asPro), `view-as: admin viewing as Pro should read ${page} inside the protected area, got ${asPro.status}`);
  const after = (await (await fetch(new URL("/__mock/views", mock))).json()).length;
  expect(after === before, "view-as: admin viewing as Pro must not record a view or spend a daily limit");
  console.log("view-as: escalation attempts, member, guest and Pro previews checked");
}

// 13. Nguồn người dùng (features/acquisition/source.ts): trình duyệt mới (người thật, chưa đăng nhập) nhận cookie sr_src
// đúng nguồn và được đếm một lượt; đã có cookie, đã đăng nhập, bot, prefetch hay lượt từ chính site thì không.
async function checkSources() {
  let ipSeq = 0;
  const browser = { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 Chrome/131 Safari/537.36", "sec-fetch-dest": "document", accept: "text/html" };
  const request = (url, headers = {}) => requestRaw(url, { headers: { "cf-connecting-ip": `198.21.${Math.floor(ipSeq / 250) % 250}.${ipSeq++ % 250}:${runIp}`, ...browser, ...headers }, follow: 0 });
  const landings = async () => (await (await fetch(new URL("/__mock/landings", mock))).json()).length;
  const cookieOf = (res) => [].concat(res.headers["set-cookie"] ?? []).find((value) => value.startsWith("sr_src=")) ?? null;
  const landMarkerOf = (res) => [].concat(res.headers["set-cookie"] ?? []).find((value) => value.startsWith("sr_land=")) ?? null;
  const beaconFrom = async (res) => {
    const marker = landMarkerOf(res);
    const match = /^sr_land=([^;]+)/.exec(marker ?? "");
    if (!match) return;
    await fetch(new URL("/api/landings", mock), {
      method: "POST",
      headers: { "Content-Type": "application/json", ...browser },
      body: JSON.stringify({ source: decodeURIComponent(match[1]) }),
    });
  };
  const before = await landings();
  const fresh = await request("/?ref=Threads");
  expect(/^sr_src=threads;/.test(cookieOf(fresh) ?? "") && /HttpOnly/i.test(cookieOf(fresh)), `sources: a new browser on /?ref=Threads should get sr_src=threads (HttpOnly), got ${cookieOf(fresh)}`);
  expect(/^sr_land=threads;/.test(landMarkerOf(fresh) ?? ""), `sources: sr_land marker for the JS beacon, got ${landMarkerOf(fresh)}`);
  await beaconFrom(fresh);
  const google = await request("/interview/", { referer: "https://www.google.com.vn/" });
  expect(/^sr_src=google;/.test(cookieOf(google) ?? ""), `sources: a visit from Google should be sr_src=google, got ${cookieOf(google)}`);
  await beaconFrom(google);
  await new Promise((resolve) => setTimeout(resolve, 500));
  expect((await landings()) - before === 2, `sources: two new browsers should be two landings after beacon, got ${(await landings()) - before}`);
  const cases = {
    "already has the cookie": await request("/", { cookie: "sr_src=fb" }),
    "signed in": await request("/", { cookie: "SESSION=valid-check-gate" }),
    bot: await request("/", { "user-agent": "facebookexternalhit/1.1" }),
    prefetch: await request("/", { "sec-purpose": "prefetch" }),
    "internal navigation": await request("/posts/", { referer: `${base}/` , host: new URL(base).host }),
  };
  for (const [name, res] of Object.entries(cases)) expect(!cookieOf(res), `sources: no sr_src cookie expected when ${name}, got ${cookieOf(res)}`);
  await new Promise((resolve) => setTimeout(resolve, 500));
  expect((await landings()) - before === 2, "sources: those visits must not add landings without sr_land/beacon");
  console.log("sources: cookie + landing on new browsers only");
}

function sampleByAccess() {
  const dir = path.join(webDir, "../../src/content/interview/vi");
  const pro = [];
  let free = null;
  let freeSource = "";
  for (const topic of fs.readdirSync(dir).sort()) {
    if (!fs.statSync(path.join(dir, topic)).isDirectory()) continue;
    const files = fs.readdirSync(path.join(dir, topic)).filter((name) => /^[^_].*\.md$/.test(name)).sort();
    for (const file of files) {
      const source = fs.readFileSync(path.join(dir, topic, file), "utf8");
      const access = source.match(/^access:\s*(\w+)/m)?.[1];
      if (access === "free") freeSource += `${source}\n`;
      const item = { topic, slug: file.replace(/\.md$/, "") };
      if (access === "pro" && pro.filter((entry) => entry.topic === topic).length < 1 && pro.length < 4) pro.push(item);
      if (access === "free" && !free) free = item;
    }
  }
  return { pro, free, freeSource };
}

async function checkProContent(publicText) {
  let ipSeq = 0;
  const request = (url, options = {}) => requestRaw(url, { ...options, headers: { "cf-connecting-ip": `198.19.${Math.floor(ipSeq / 250) % 250}.${ipSeq++ % 250}:${runIp}`, ...(options.headers ?? {}) } });
  const member = sessionCookie(memberSession);
  const pro = sessionCookie(args["pro-session"] ?? `valid-pro-${Date.now()}`);
  const limited = sessionCookie(`valid-limit-${Date.now()}`);
  const { pro: samples, free, freeSource } = sampleByAccess();
  expect(samples.length >= 2 && free, `pro: need sample pro and free questions (got ${samples.length} pro, free=${Boolean(free)})`);
  const proseMarkers = (html) => [...new Set([...html.matchAll(/<div class="prose[^"]*"[^>]*>([\s\S]*?)<\/div>/g)].flatMap((match) => textChunks(match[1])))].filter((text) => text.length >= 32 && !publicText.includes(text));
  const jsonMarkers = (body) => {
    try {
      const answer = JSON.parse(body);
      return [...new Set([answer.short, answer.details, answer.tips].filter(Boolean).flatMap((html) => textChunks(html)))].filter((text) => text.length >= 32 && !publicText.includes(text));
    } catch {
      return [];
    }
  };
  const viewsBefore = mock ? (await (await fetch(new URL("/__mock/views", mock))).json()).length : 0;

  // 11a. Pro đọc được câu pro (trang + JSON), trong vùng bảo vệ; lấy chữ mẫu từ chính đáp án.
  const markersOf = new Map();
  for (const item of samples) {
    const page = `/interview/${item.topic}/${item.slug}/`;
    const full = await request(page, { headers: pro, follow: 0 });
    expect(full.status === 200, `pro: Pro should read ${page}, got ${full.status}`);
    expect(/data-protected-answer/.test(full.body), `pro: ${page} should wrap the answer in the protected area (watermark, copy block)`);
    expect(/no-store/.test(String(full.headers["cache-control"])), `pro: ${page} must be no-store for Pro`);
    const json = await request(`/interview/answers/${item.topic}/${item.slug}/`, { headers: pro, follow: 0 });
    expect(json.status === 200 && /json/.test(String(json.headers["content-type"])), `pro: Pro should get the answer JSON of ${item.slug}, got ${json.status}`);
    // Bỏ chữ mà một câu free cũng có (đề mục dùng chung như "2. Câu trả lời mẫu với MiniWallet"): thành viên được đọc chữ đó.
    const markers = [...new Set([...proseMarkers(full.body), ...jsonMarkers(json.body)])].filter((text) => !freeSource.includes(text)).slice(0, 10);
    expect(markers.length >= 2, `pro: too few answer markers on ${page} (${markers.length})`);
    markersOf.set(item, markers);
  }
  const allMarkers = [...markersOf.values()].flat();
  console.log(`pro: ${samples.length} pro questions, ${allMarkers.length} answer markers (e.g. ${JSON.stringify(allMarkers.slice(0, 2))})`);
  if (mock) {
    const recorded = (await (await fetch(new URL("/__mock/views", mock))).json()).slice(viewsBefore);
    for (const item of samples) expect(recorded.some((view) => view.question === `${item.topic}/${item.slug}`), `pro: the view of ${item.slug} should be recorded at the API before the page is served`);
  }

  // 11b. MEMBER: trang khoá (chỉ tên câu + bảng mời Pro), không một chữ đáp án ở mọi biến thể URL / header / kênh JSON.
  for (const item of samples) {
    const page = `/interview/${item.topic}/${item.slug}/`;
    const markers = markersOf.get(item);
    const locked = await request(page, { headers: member, follow: 0 });
    expect(locked.status === 200 && /pro-lock-question/.test(locked.body), `pro: MEMBER should get the locked page at ${page}, got ${locked.status}`);
    expect(!/data-protected-answer/.test(locked.body) && !/answer-short/.test(locked.body), `pro: the locked page ${page} must not contain any answer area`);
    const urls = [...variants(page, null), `/interview/${item.topic}/${item.slug}/locked/`, `/en/interview/${item.topic}/${item.slug}/locked/`, `/interview/answers/${item.topic}/${item.slug}/`, `/en/interview/answers/${item.topic}/${item.slug}/`, `/interview/answers/${item.topic}/`, `/en/interview/answers/${item.topic}/`, `/interview/${item.topic}/`];
    for (const url of urls) {
      for (const tricks of [{}, { RSC: "1" }, { RSC: "1", "Next-Router-Prefetch": "1" }, { RSC: "1", "Next-Router-Segment-Prefetch": "/_full" }, { "Sec-Purpose": "prefetch" }]) {
        const res = await request(url, { headers: { ...member, ...tricks } });
        const hit = leaked(res.body, markers);
        expect(!hit, `pro LEAK to MEMBER ${url} ${JSON.stringify(tricks)} → ${res.status}: "${hit}"`);
      }
    }
    const json = await request(`/interview/answers/${item.topic}/${item.slug}/`, { headers: member, follow: 0 });
    expect(json.status === 403 && /pro_required/.test(json.body), `pro: MEMBER answer JSON should be 403 pro_required, got ${json.status}`);
    const topicJson = await request(`/interview/answers/${item.topic}/`, { headers: member });
    expect(!topicJson.body.includes(`"kb-${item.slug}"`), `pro: topic answers JSON lists the pro question ${item.slug}`);
    const direct = await request(`/interview/${item.topic}/${item.slug}/locked/`, { headers: pro, follow: 0 });
    expect([301, 308].includes(direct.status) && String(direct.headers.location).endsWith(`/interview/${item.topic}/${item.slug}/`), `pro: the locked URL should redirect to the canonical one, got ${direct.status} ${direct.headers.location}`);
  }
  for (const url of ["/interview/", "/interview/review/", "/interview/mock/", "/me/saved/", "/me/saved/questions/", "/me/pro/", "/search/questions/", "/en/search/questions/", "/sitemap.xml"]) {
    const res = await request(url, { headers: member });
    const hit = leaked(res.body, allMarkers);
    expect(!hit, `pro LEAK to MEMBER at ${url}: "${hit}"`);
  }
  for (const [who, cookie] of Object.entries(identities)) {
    for (const item of samples) {
      const res = await request(`/interview/${item.topic}/${item.slug}/`, { headers: cookie });
      expect(!leaked(res.body, markersOf.get(item)), `pro LEAK to ${who} at /interview/${item.topic}/${item.slug}/`);
    }
  }

  // 11c. Phỏng vấn thử: MEMBER nhận trang thiết lập (không đáp án; buổi dùng thử xin ở API khi bấm Bắt đầu); Pro dùng được.
  const mockMember = await request("/interview/mock/", { headers: member, follow: 0 });
  expect(mockMember.status === 200 && !/data-protected-answer/.test(mockMember.body), `pro: MEMBER should get the mock interview setup without answers on /interview/mock/, got ${mockMember.status}`);
  const mockPro = await request("/interview/mock/", { headers: pro, follow: 0 });
  expect(mockPro.status === 200 && !/pro-lock-mock/.test(mockPro.body), `pro: Pro should get the mock interview, got ${mockPro.status}`);

  // 11d. Prefetch suy đoán của trình duyệt (Sec-Purpose) với Pro: 204 rỗng, không bị tính (header prefetch của router Next
  // bị Next bỏ trước proxy, nên các Link tới trang câu hỏi tắt prefetch); hết hạn mức: trang 429, không có đáp án.
  const first = samples[0];
  const before = mock ? (await (await fetch(new URL("/__mock/views", mock))).json()).length : 0;
  const prefetchSession = sessionCookie(`valid-pro-prefetch-${Date.now()}`);
  const prefetch = await request(`/interview/${first.topic}/${first.slug}/`, { headers: { ...(mock ? prefetchSession : pro), "Sec-Purpose": "prefetch" }, follow: 0 });
  expect(prefetch.status === 204 && !leaked(prefetch.body, allMarkers), `pro: a Pro prefetch should be an empty 204, got ${prefetch.status}`);
  if (mock) {
    const after = (await (await fetch(new URL("/__mock/views", mock))).json()).length;
    expect(after === before, "pro: a prefetch must not be counted as a view");
    const limit = await request(`/interview/${first.topic}/${first.slug}/`, { headers: limited, follow: 0 });
    expect(limit.status === 429 && /<html/.test(limit.body) && !leaked(limit.body, allMarkers), `pro: over the daily limit should be a friendly 429 page without the answer, got ${limit.status}`);
    const limitJson = await request(`/interview/answers/${first.topic}/${first.slug}/`, { headers: limited, follow: 0 });
    expect(limitJson.status === 429 && !leaked(limitJson.body, allMarkers), `pro: over the limit the answer JSON should be 429, got ${limitJson.status}`);
  }

  // 11e. Câu free: MEMBER đọc đủ, không bị tính, không có vùng bảo vệ.
  if (free) {
    const page = `/interview/${free.topic}/${free.slug}/`;
    const asPro = await request(page, { headers: pro });
    const markers = proseMarkers(asPro.body).slice(0, 4);
    const asMember = await request(page, { headers: member, follow: 0 });
    expect(asMember.status === 200 && markers.length > 0 && markers.every((text) => asMember.body.includes(text)), `pro: MEMBER should read the free question ${page} in full`);
    expect(!/data-protected-answer/.test(asMember.body), `pro: free answers must not get the watermark / copy block`);
    if (mock) {
      const recorded = (await (await fetch(new URL("/__mock/views", mock))).json()).filter((view) => view.question === `${free.topic}/${free.slug}`);
      expect(recorded.length === 0, "pro: free questions must not be counted");
    }
  }

  // 11g. Khách (và cookie giả) mở trang câu hỏi: câu free nhận bản xem trước (thẻ chốt, lập chỉ mục được) mà không một chữ
  // nào của phần giải thích sâu / mẹo ở mọi biến thể URL và header; câu pro nhận trang khoá (noindex, không vùng đáp án).
  // URL /preview/ gõ thẳng: khách sang đăng nhập, thành viên về URL chuẩn.
  if (free) {
    const page = `/interview/${free.topic}/${free.slug}/`;
    const json = await request(`/interview/answers/${free.topic}/${free.slug}/`, { headers: member, follow: 0 });
    let answer = {};
    try {
      answer = JSON.parse(json.body);
    } catch {}
    const shortText = textChunks(answer.short ?? "").join("\n");
    const deep = [...new Set([answer.details, answer.tips].filter(Boolean).flatMap((html) => textChunks(html)))].filter((text) => text.length >= 32 && !publicText.includes(text) && !shortText.includes(text)).slice(0, 10);
    expect(deep.length >= 2, `guest preview: too few deep-dive markers for ${free.slug} (${deep.length})`);
    const guest = await request(page, { follow: 0 });
    expect(guest.status === 200 && /answer-short/.test(guest.body) && /guest-more/.test(guest.body), `guest preview: a guest should get the key card of ${page}, got ${guest.status}`);
    expect(!/noindex/.test(String(guest.headers["x-robots-tag"] ?? "")) && /<link rel="canonical" href="https:\/\/[^"]+\/interview\//.test(guest.body), `guest preview: ${page} should be indexable with a canonical URL`);
    expect(/no-store/.test(String(guest.headers["cache-control"] ?? "")), `guest preview: ${page} must stay no-store (same URL serves members the full answer)`);
    for (const url of variants(page, null)) {
      for (const [who, cookie] of Object.entries(identities)) {
        for (const tricks of who === "guest" ? trickHeaders : [{}]) {
          const res = await request(url, { headers: { ...cookie, ...tricks } });
          const hit = leaked(res.body, deep);
          expect(!hit, `guest preview LEAK deep dive to ${who} ${url} ${JSON.stringify(tricks)} → ${res.status}: "${hit}"`);
        }
      }
    }
    const direct = await request(`/interview/${free.topic}/${free.slug}/preview/`, { follow: 0 });
    expect(direct.status === 307 && /\/login\//.test(String(direct.headers.location)), `guest preview: the /preview/ URL should send guests to login, got ${direct.status}`);
    const directMember = await request(`/interview/${free.topic}/${free.slug}/preview/`, { headers: member, follow: 0 });
    expect([301, 308].includes(directMember.status) && String(directMember.headers.location).endsWith(page), `guest preview: the /preview/ URL should redirect members to ${page}, got ${directMember.status}`);
  }
  for (const item of samples) {
    const res = await request(`/interview/${item.topic}/${item.slug}/`, { follow: 0 });
    expect(res.status === 200 && /pro-lock-question/.test(res.body) && !/answer-short/.test(res.body), `guest: pro question ${item.slug} should be the locked page, got ${res.status}`);
    expect(/noindex/.test(String(res.headers["x-robots-tag"] ?? "")), `guest: the locked page of ${item.slug} must be noindex`);
  }

  // 11f. Chuỗi VietQR / số tài khoản không nằm trong trang nào (chỉ có trong câu trả lời API của chính chủ đơn).
  for (const url of ["/", "/terms/", "/privacy/", "/me/pro/", "/en/me/pro/", "/interview/"]) {
    const res = await request(url, { headers: member });
    expect(!/A000000727|000201010211|0010A0000007/.test(res.body), `pro: a VietQR payload appears in ${url}`);
  }
}

// 12. Bản xem trước (features/access/gate.ts, features/previews): mỗi loại vài trang mẫu (luồng mô phỏng, bài Java free +
// Pro, bài SQL free + Pro, bài MiniWallet), cả /en.
//   - Khách, Googlebot, cookie giả: 200 ngay (không 307 sang đăng nhập), cùng một nội dung (không cloaking), canonical đúng
//     URL, hreflang vi/en, og, JSON-LD, không noindex, Cache-Control private no-store (cùng URL thành viên nhận bản đầy đủ).
//   - Thành viên: trang đầy đủ như cũ, noindex.
//   - Không lộ: chữ chỉ có ở trang đầy đủ (bước sau của mô phỏng, nhật ký, điểm phỏng vấn, các bước lab…), lời giải Java
//     (solution/Main.java), gợi ý, lời giải / giải thích / gợi ý SQL, code mẫu của bài Pro: không nằm trong HTML, RSC
//     (?_rsc=, header RSC, .rsc / .segments…), mọi biến thể URL, hay chunk JS mà bản xem trước tải.
//   - /preview/… gõ thẳng: 308 về URL chuẩn; robots.txt không chặn, sitemap có URL; dữ liệu chấm SQL vẫn cần đăng nhập.
//   - Bài pro_only (Java, SQL, dự án: khó nhất, chỉ Pro, không lượt thử): khách chỉ thấy tên, độ khó, thẻ, một dòng tóm tắt
//     (không đề, không code mẫu, không bảng, không nhiệm vụ); thành viên chưa Pro nhận đúng bản đó (không trừ lượt), mọi
//     biến thể URL; Pro nhận trang đầy đủ. Dữ liệu chấm / lời giải SQL pro_only: 403 cho thành viên chưa Pro.
const GOOGLEBOT = { "User-Agent": "Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)" };
const linesOf = (text, min = 16) => [...new Set(String(text ?? "").split("\n").map((line) => line.trim()))].filter((line) => line.length >= min);

function previewSamples() {
  const appDir = path.join(webDir, ".next/server/app/vi/preview");
  const exercisesDir = path.join(webDir, "../api/src/main/resources/exercises");
  const readProps = (slug) => {
    const text = fs.readFileSync(path.join(exercisesDir, slug, "exercise.properties"), "utf8");
    return Object.fromEntries(text.split("\n").filter((line) => line.includes("=") && !line.startsWith("#")).map((line) => [line.slice(0, line.indexOf("=")).trim(), line.slice(line.indexOf("=") + 1).trim()]));
  };
  const java = fs.existsSync(exercisesDir) ? fs.readdirSync(exercisesDir).filter((slug) => fs.existsSync(path.join(exercisesDir, slug, "exercise.properties"))).map((slug) => ({ slug, props: readProps(slug) })) : [];
  // Bài pro_only: phần đề sau đoạn đầu (đoạn đầu là dòng tóm tắt được phép hiện) cũng là bí mật.
  const afterSummary = (markdown) => linesOf(markdown.trim().split(/\n\s*\n/).slice(1).join("\n"), 16).filter((line) => !markdown.trim().split(/\n\s*\n/)[0].includes(line));
  const javaSecrets = (item) => {
    const dir = path.join(exercisesDir, item.slug);
    const starter = fs.readFileSync(path.join(dir, "Main.java"), "utf8");
    const statements = ["vi", "en"].map((lang) => fs.readFileSync(path.join(dir, `statement.${lang}.md`), "utf8"));
    const open = `${starter}\n${statements.join("\n")}`;
    const solution = linesOf(fs.readFileSync(path.join(dir, "solution/Main.java"), "utf8")).filter((line) => !open.includes(line));
    const hints = Object.entries(item.props).filter(([key]) => key.startsWith("hint.")).map(([, value]) => value.replace(/[`*]/g, "").slice(0, 50));
    const starterLines = item.props.access !== "free" ? linesOf(starter, 24).filter((line) => !open.replace(starter, "").includes(line)) : [];
    const statementLines = item.props.access === "pro_only" ? [...statements.flatMap(afterSummary), ...["aiClaim.vi", "aiClaim.en"].flatMap((key) => (item.props[key] ? [item.props[key].replace(/[`*]/g, "").slice(0, 50)] : []))] : [];
    return [...solution, ...hints, ...starterLines, ...statementLines];
  };
  const sqlCatalog = JSON.parse(fs.readFileSync(path.join(webDir, "src/features/sql-practice/server/catalog.generated.json"), "utf8")).exercises;
  const sqlSecrets = (entry) => {
    const prompts = `${entry.prompt.vi}\n${entry.prompt.en}`;
    const open = `${entry.starter.vi}\n${entry.starter.en}\n${prompts}`;
    const starterLines = entry.access !== "free" ? linesOf(`${entry.starter.vi}\n${entry.starter.en}`, 24).filter((line) => !prompts.includes(line)) : [];
    const promptLines = entry.access === "pro_only" ? [entry.prompt.vi, entry.prompt.en].flatMap(afterSummary) : [];
    return [...linesOf(entry.solution, 14).filter((line) => !open.includes(line)), entry.explain.vi.slice(0, 50), entry.explain.en.slice(0, 50), ...entry.hints.flatMap((hint) => [hint.vi.slice(0, 50), hint.en.slice(0, 50)]), ...starterLines, ...promptLines];
  };
  const javaFree = java.find((item) => item.props.access === "free" && item.slug.startsWith("sua-ai-")) ?? java.find((item) => item.props.access === "free");
  const javaPro = java.find((item) => item.props.access === "pro");
  const javaProOnly = java.find((item) => item.props.access === "pro_only" && item.slug.startsWith("sua-ai-")) ?? java.find((item) => item.props.access === "pro_only");
  const sqlFree = sqlCatalog.find((entry) => entry.access === "free");
  const sqlPro = sqlCatalog.find((entry) => entry.access === "pro");
  const sqlProOnly = sqlCatalog.find((entry) => entry.access === "pro_only");
  // Bài dự án: một bài free, một bài pro_only (danh sách ở features/labs/access.ts).
  const labSource = fs.readFileSync(path.join(webDir, "src/features/labs/access.ts"), "utf8");
  const labSet = (name) => new Set([...(labSource.match(new RegExp(`const ${name} = new Set\\(\\[([\\s\\S]*?)\\]\\)`))?.[1] ?? "").matchAll(/"([a-z0-9-]+)"/g)].map((match) => match[1]));
  const [freeLabs, proOnlyLabs] = [labSet("FREE"), labSet("PRO_ONLY")];
  const labs = prerendered(path.join(appDir, "project"));
  const labFree = labs.find((slug) => freeLabs.has(slug));
  const labProOnly = labs.find((slug) => proOnlyLabs.has(slug));
  return [
    ...prerendered(path.join(appDir, "architecture")).slice(0, 2).map((slug) => ({ page: `/architecture/${slug}/`, kind: "flow", access: "free", secrets: [] })),
    ...(labFree ? [{ page: `/project/${labFree}/`, kind: "lab", access: "free", secrets: [] }] : []),
    ...(labProOnly ? [{ page: `/project/${labProOnly}/`, kind: "lab-pro-only", access: "pro_only", secrets: [] }] : []),
    ...(javaFree ? [{ page: `/practice/${javaFree.slug}/`, kind: "java", access: "free", secrets: javaSecrets(javaFree) }] : []),
    ...(javaPro ? [{ page: `/practice/${javaPro.slug}/`, kind: "java-pro", access: "pro", secrets: javaSecrets(javaPro) }] : []),
    ...(javaProOnly ? [{ page: `/practice/${javaProOnly.slug}/`, kind: "java-pro-only", access: "pro_only", secrets: javaSecrets(javaProOnly) }] : []),
    ...(sqlFree ? [{ page: `/practice/sql/${sqlFree.slug}/`, kind: "sql", access: "free", secrets: sqlSecrets(sqlFree) }] : []),
    ...(sqlPro ? [{ page: `/practice/sql/${sqlPro.slug}/`, kind: "sql-pro", access: "pro", secrets: sqlSecrets(sqlPro) }] : []),
    ...(sqlProOnly ? [{ page: `/practice/sql/${sqlProOnly.slug}/`, kind: "sql-pro-only", access: "pro_only", secrets: sqlSecrets(sqlProOnly) }] : []),
  ];
}

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

async function checkGuestPreviews(publicText, buildId) {
  // Bản xem trước tính vào hạn mức khách (120 lượt / 10 phút / IP): mỗi request ở phần này giả một IP riêng.
  let ipCount = 0;
  const request = (url, options = {}) => requestRaw(url, { ...options, headers: { "cf-connecting-ip": `198.18.${Math.floor(ipCount / 250) % 250}.${ipCount++ % 250}:${Date.now()}`, ...(options.headers ?? {}) } });
  const samples = previewSamples();
  expect(samples.length >= 9, `previews: too few sample pages (${samples.length}); is .next built with the preview routes?`);
  expect(samples.filter((sample) => sample.access === "pro_only").length >= 3, "previews: need a pro_only Java, SQL and lab sample");
  const member = sessionCookie(memberSession);
  const pro = sessionCookie("valid-pro-check-gate");
  let attempts = 0;
  for (const sample of samples) {
    for (const page of [sample.page, `/en${sample.page}`]) {
      const guest = await request(page, { follow: 0 });
      const cacheControl = String(guest.headers["cache-control"] ?? "");
      expect(guest.status === 200, `preview: guest ${page} should be 200 (not a redirect to login), got ${guest.status} ${guest.headers.location ?? ""}`);
      expect(/preview-cta/.test(guest.body), `preview: guest ${page} should show the sign-up CTA`);
      expect(guest.body.includes(`/signup/?next=${encodeURIComponent(page)}`), `preview: the CTA on ${page} should keep ?next=${page}`);
      expect(new RegExp(`<link rel="canonical" href="https?://[^"]+${escapeRegExp(page)}"`).test(guest.body), `preview: ${page} should have its own canonical URL`);
      expect(/hrefLang="vi"/i.test(guest.body) && /hrefLang="en"/i.test(guest.body), `preview: ${page} should list hreflang vi and en`);
      expect(/application\/ld\+json/.test(guest.body) && /LearningResource/.test(guest.body), `preview: ${page} should carry LearningResource JSON-LD`);
      expect(/property="og:title"/.test(guest.body), `preview: ${page} should carry og tags`);
      expect(!/noindex/.test(String(guest.headers["x-robots-tag"] ?? "")) && !/<meta name="robots" content="[^"]*noindex/.test(guest.body), `preview: ${page} must be indexable`);
      expect(/no-store/.test(cacheControl) && /private/.test(cacheControl), `preview: ${page} must be private, no-store (got ${cacheControl})`);
      // Không cloaking: Googlebot và cookie giả nhận đúng bản của khách.
      const guestText = textChunks(guest.body).join("\n");
      for (const [who, headers] of [["Googlebot", GOOGLEBOT], ["fake cookie", sessionCookie("x")]]) {
        const res = await request(page, { headers, follow: 0 });
        expect(res.status === 200 && textChunks(res.body).join("\n") === guestText, `preview: ${who} should get exactly the guest preview of ${page} (got ${res.status})`);
      }
      // Thành viên: trang đầy đủ như cũ, không lập chỉ mục. Bài pro_only: trang đầy đủ chỉ cho Pro; thành viên chưa Pro nhận
      // đúng bản xem trước (không lập chỉ mục, không trừ lượt thử).
      const isProOnly = sample.access === "pro_only";
      const full = await request(page, { headers: isProOnly ? pro : member, follow: 0 });
      expect(full.status === 200 && !/preview-cta/.test(full.body), `preview: a ${isProOnly ? "Pro member" : "member"} should get the full page at ${page}, got ${full.status}`);
      expect(/noindex/.test(String(full.headers["x-robots-tag"] ?? "")), `preview: the member page ${page} must be noindex`);
      if (isProOnly) {
        const locked = await request(page, { headers: member, follow: 0 });
        expect(locked.status === 200 && /preview-cta/.test(locked.body) && !leaked(locked.body, sample.secrets), `preview: a member without Pro should get the locked preview of pro_only ${page}, got ${locked.status}`);
        expect(/noindex/.test(String(locked.headers["x-robots-tag"] ?? "")) && /no-store/.test(String(locked.headers["cache-control"] ?? "")), `preview: the locked member page ${page} must be noindex, no-store`);
      }
      // Chữ chỉ có ở trang đầy đủ + bí mật đọc thẳng từ nguồn (lời giải, gợi ý, code mẫu bài Pro).
      const memberOnly = [...new Set(textChunks(full.body).filter((text) => !guestText.includes(text) && !guest.body.includes(text) && !publicText.includes(text)))].slice(0, 12);
      const markers = [...memberOnly, ...sample.secrets].filter((marker) => marker.length >= 12);
      if (sample.kind === "flow" || sample.kind === "lab-pro-only") expect(memberOnly.length >= 2, `preview: too few member-only markers on ${page} (${memberOnly.length}); the check would be meaningless`);
      if (sample.kind.startsWith("java") || sample.kind.startsWith("sql")) expect(sample.secrets.length >= (sample.access === "pro_only" ? 4 : 2), `preview: too few secret markers for ${page} (${sample.secrets.length})`);
      const guestHit = leaked(guest.body, markers);
      expect(!guestHit, `preview LEAK on ${page}: "${guestHit}"`);
      // Chunk JS mà bản xem trước tải: xét nội dung (bước của mô phỏng, lời giải, gợi ý, code mẫu Pro), không xét chữ giao
      // diện dùng chung (nhãn của màn làm bài nằm chung một file chữ với phần công khai).
      const contentMarkers = sample.kind === "flow" || sample.kind === "lab-pro-only" ? markers : sample.secrets;
      for (const chunk of new Set([...guest.body.matchAll(/\/_next\/static\/[^"'\s)]+\.js/g)].map((match) => match[0]))) {
        const res = await request(chunk);
        const hit = leaked(res.body, contentMarkers);
        expect(!hit, `preview LEAK in JS chunk ${chunk} loaded by ${page}: "${hit}"`);
      }
      if (page !== sample.page) continue;
      for (const url of variants(page, buildId)) {
        for (const who of ["guest", "fake cookie", ...(isProOnly ? ["member without Pro"] : [])]) {
          for (const tricks of [...trickHeaders, GOOGLEBOT]) {
            attempts++;
            const res = await request(url, { headers: { ...(who === "member without Pro" ? member : identities[who]), ...tricks } });
            const hit = leaked(res.body, markers);
            expect(!hit, `preview LEAK ${who} ${url} ${JSON.stringify(tricks)} → ${res.status}: "${hit}"`);
          }
        }
      }
    }
    // Route nội bộ gõ thẳng: về URL chuẩn (đuôi file: 404, hoặc Next đã bỏ đuôi trước proxy thì cũng về URL chuẩn).
    const internal = sample.page.startsWith("/practice/sql/") ? sample.page.replace("/practice/sql/", "/preview/sql/") : `/preview${sample.page}`;
    const direct = await request(internal, { follow: 0 });
    expect(direct.status === 308 && String(direct.headers.location).endsWith(sample.page), `preview: ${internal} should 308 to ${sample.page}, got ${direct.status} ${direct.headers.location ?? ""}`);
    for (const suffix of [".rsc", ".html", ".segments/_full.segment.rsc"]) {
      const res = await request(`${internal.replace(/\/$/, "")}${suffix}`, { follow: 0 });
      expect(res.status === 404 || (res.status === 308 && String(res.headers.location).endsWith(sample.page)), `preview: ${internal}${suffix} should be 404 or go to ${sample.page}, got ${res.status}`);
      expect(!leaked(res.body, sample.secrets), `preview LEAK at ${internal}${suffix}`);
    }
  }
  // Mục lục mở cho khách, cùng một trang với thành viên.
  for (const page of ["/architecture/", "/project/", "/practice/sql/", "/roadmap/", "/en/architecture/"]) {
    const res = await request(page, { follow: 0 });
    expect(res.status === 200, `preview: the list ${page} should be 200 for guests, got ${res.status}`);
  }
  // Dữ liệu chấm / lời giải SQL vẫn cần đăng nhập.
  // Dữ liệu chấm / lời giải SQL: bài pro_only 403 cho thành viên chưa Pro (không lượt thử), Pro nhận được; bài pro hết lượt: 403.
  for (const [kind, who, cookie, status] of [["sql-pro-only", "member", member, 403], ["sql-pro-only", "Pro", pro, 200], ["sql-pro", "member without trial", member, 403], ["sql-pro", "member with a trial", sessionCookie("valid-trial-check-gate"), 200]]) {
    const sample = samples.find((item) => item.kind === kind);
    if (!sample) continue;
    const slug = sample.page.split("/").filter(Boolean).pop();
    const res = await request(`/practice/sql/data/${slug}/`, { headers: cookie, follow: 0 });
    expect(res.status === status, `preview: ${who} on /practice/sql/data/${slug}/ (${kind}) should get ${status}, got ${res.status}`);
  }
  const sql = samples.find((item) => item.kind === "sql");
  if (sql) {
    const slug = sql.page.split("/").filter(Boolean).pop();
    for (const url of [`/practice/sql/data/${slug}/`, `/practice/sql/solution/${slug}/`]) {
      const res = await request(url, { follow: 0 });
      expect(res.status === 307 && /\/login\//.test(String(res.headers.location)), `preview: guest ${url} should go to login, got ${res.status}`);
    }
  }
  const robots = await request("/robots.txt");
  for (const prefix of ["/architecture/", "/project/", "/practice/", "/roadmap/"]) expect(!robots.body.includes(`Disallow: ${prefix}\n`), `robots.txt should not disallow ${prefix}`);
  for (const prefix of ["/preview/", "/practice/sql/data/", "/practice/sql/solution/", "/book/", "/me/", "/admin/"]) expect(robots.body.includes(`Disallow: ${prefix}`), `robots.txt should disallow ${prefix}`);
  const index = await request("/sitemap.xml");
  const files = [...index.body.matchAll(/<loc>https?:\/\/[^/<]+(\/sitemaps\/learning-[^<]+)<\/loc>/g)].map((match) => match[1]);
  const learning = (await Promise.all(files.map((file) => request(file)))).map((res) => res.body).join("\n");
  for (const sample of samples) expect(learning.includes(`${sample.page}</loc>`), `sitemap should list ${sample.page}`);
  console.log(`previews: ${samples.length} sample pages, url variants tried: ${attempts}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

// Bài dài, nhiều mục (để chỗ cắt rơi giữa bài), không ẩn / chỉ thành viên trong frontmatter.
function longPosts() {
  const dir = path.join(webDir, "../../src/content/posts/vi");
  // Bài công khai mẫu ở phần 1 (chữ của nó đã nằm trong publicText): bỏ ra.
  const sample = fs.readdirSync(dir).find((file) => /^[^_].*\.mdx?$/.test(file));
  return postFiles()
    .filter((file) => file !== sample)
    .map((file) => ({ slug: file.replace(/\.mdx?$/, ""), body: fs.readFileSync(path.join(dir, file), "utf8") }))
    .filter(({ body }) => !/^status:\s*(hidden|members)/m.test(body) && !/^draft:\s*true/m.test(body) && (body.match(/^## /gm) ?? []).length >= 4 && body.split(/\s+/).length > 1500)
    .map(({ slug }) => slug);
}

async function checkProPosts(publicText) {
  let ipSeq = 0;
  const request = (url, options = {}) => requestRaw(url, { ...options, headers: { "cf-connecting-ip": `198.18.${Math.floor(ipSeq / 250) % 250}.${ipSeq++ % 250}:${runIp}`, ...(options.headers ?? {}) } });
  const stamp = Date.now();
  const pro = sessionCookie(`valid-pro-${stamp}`);
  const member = sessionCookie(`valid-member-${stamp}`);
  const trialId = `valid-trial-${stamp}`;
  const trial = sessionCookie(trialId);
  const [proSlug, onlySlug, peekSlug, hiddenSlug, ...rest] = longPosts();
  const extra = rest.slice(0, 3);
  expect(Boolean(proSlug && onlySlug && peekSlug && hiddenSlug && extra.length === 3), `posts: need 7 long posts with sections (got ${longPosts().length})`);
  if (!hiddenSlug || extra.length < 3) return;
  const rows = [
    { type: "post", slug: proSlug, lang: "*", access: "pro" },
    { type: "post", slug: onlySlug, lang: "*", access: "pro_only" },
    { type: "post", slug: peekSlug, lang: "*", access: "pro" },
    ...extra.map((slug) => ({ type: "post", slug, lang: "*", access: "pro" })),
  ];
  await setContent(rows);
  const waited = await waitFor(async () => /data-paywall="pro"/.test((await request(`/posts/${proSlug}/`)).body) && /data-paywall="pro_only"/.test((await request(`/posts/${onlySlug}/`)).body));
  expect(waited >= 0, `posts: the pro / pro_only overrides should show the teaser within 20 s`);

  // 13a. Pro đọc đủ: lấy chữ mẫu của phần bị khoá (giữa pro-gated và mốc data-gated-end, bỏ tiêu đề: tiêu đề nằm ở mục lục khoá).
  const gatedMarkers = (html) => {
    const start = html.indexOf('class="prose pro-gated"');
    const end = html.indexOf("data-gated-end", start);
    if (start < 0 || end < 0) return [];
    const head = html.slice(0, start);
    const body = html.slice(start, end).replace(/<h[23][\s\S]*?<\/h[23]>/g, " ");
    return [...new Set(textChunks(`<main>${body}</main>`))].filter((text) => text.length >= 32 && !publicText.includes(text) && !head.includes(text)).slice(0, 12);
  };
  const markersOf = new Map();
  for (const slug of [proSlug, onlySlug, peekSlug]) {
    const full = await request(`/posts/${slug}/`, { headers: pro, follow: 0 });
    expect(full.status === 200 && /pro-gated/.test(full.body) && !/data-paywall=/.test(full.body), `posts: Pro should read /posts/${slug}/ in full, got ${full.status}`);
    expect(/no-store/.test(String(full.headers["cache-control"])), `posts: a Pro post must be no-store (same URL, two versions)`);
    const markers = gatedMarkers(full.body);
    expect(markers.length >= 3, `posts: too few gated markers on /posts/${slug}/ (${markers.length})`);
    markersOf.set(slug, markers);
  }
  console.log(`posts: pro ${proSlug}, pro_only ${onlySlug}, ${[...markersOf.values()].flat().length} gated markers (e.g. ${JSON.stringify(markersOf.get(proSlug)?.slice(0, 1))})`);

  // 13b. Khách và thành viên hết lượt: phần đầu bài + bảng mời, không lộ chữ nào ở mọi biến thể / header.
  const readsBefore = (await (await fetch(new URL("/__mock/post-reads", mock))).json()).length;
  for (const [who, headers] of [["guest", {}], ["fake cookie", sessionCookie("x")], ["member without trial", member]]) {
    for (const slug of [proSlug, onlySlug]) {
      const page = `/posts/${slug}/`;
      const markers = markersOf.get(slug);
      const teaser = await request(page, { headers, follow: 0 });
      expect(teaser.status === 200 && /data-paywall=/.test(teaser.body) && /pro-lock-post/.test(teaser.body), `posts: ${who} should get the teaser + Pro panel at ${page}, got ${teaser.status}`);
      expect(/"isAccessibleForFree":false/.test(teaser.body) && /"cssSelector":"\.pro-gated"/.test(teaser.body), `posts: ${page} should carry paywall JSON-LD (isAccessibleForFree false, hasPart .pro-gated)`);
      if (who === "guest") expect(!/noindex/.test(String(teaser.headers["x-robots-tag"])), `posts: the guest teaser of ${page} should stay indexable`);
      for (const url of [...variants(page, null), `/posts/${slug}/teaser/`, `/en/posts/${slug}/teaser/`, `/posts/${slug}/teaser.rsc`, `/posts/${slug}/teaser/index.rsc`]) {
        for (const tricks of [{}, { RSC: "1" }, { RSC: "1", "Next-Router-Prefetch": "1" }, { RSC: "1", "Next-Router-Segment-Prefetch": "/_full" }, { "Sec-Purpose": "prefetch" }, { "Sec-Fetch-Dest": "empty", Accept: "text/x-component" }]) {
          const res = await request(url, { headers: { ...headers, ...tricks } });
          const hit = leaked(res.body, markers);
          expect(!hit, `posts LEAK to ${who} ${url} ${JSON.stringify(tricks)} → ${res.status}: "${hit}"`);
        }
      }
      for (const suffix of [".rsc", "/index.rsc", "/index.txt", ".txt", ".html"]) {
        const res = await request(`/posts/${slug}${suffix}`, { headers, follow: 0 });
        // Next đổi /x.rsc thành request RSC của /x trước proxy (rồi proxy thêm dấu /): 404 hoặc chuyển hướng, không bao giờ 200.
        expect(res.status === 404 || (res.status >= 300 && res.status < 400), `posts: ${who} /posts/${slug}${suffix} should be 404 or a redirect for a Pro post, got ${res.status}`);
      }
    }
  }
  const direct = await request(`/posts/${proSlug}/teaser/`, { follow: 0 });
  expect(direct.status === 308 && String(direct.headers.location).endsWith(`/posts/${proSlug}/`), `posts: /teaser/ typed directly should 308 to the post URL, got ${direct.status} ${direct.headers.location}`);
  const readsAfter = (await (await fetch(new URL("/__mock/post-reads", mock))).json()).length;
  expect(readsAfter === readsBefore, `posts: guests and members without trial must not spend trial reads`);

  // 13c. Thành viên còn lượt: RSC / prefetch không trừ lượt và chỉ nhận phần đầu bài; tự mở trang thì trừ 1 lượt và đọc đủ;
  // mở lại không trừ thêm; bài pro_only không bao giờ mở bằng lượt thử; hết 3 lượt thì về phần đầu bài.
  // Trình duyệt gửi RSC / prefetch bằng fetch (Sec-Fetch-Dest: empty); header RSC và ?_rsc bị Next bỏ trước khi tới proxy.
  for (const tricks of [{ RSC: "1", "Sec-Fetch-Dest": "empty" }, { "Sec-Purpose": "prefetch" }, { "Sec-Fetch-Dest": "empty" }, { "Sec-Fetch-Dest": "empty", "Next-Router-Prefetch": "1", RSC: "1" }]) {
    const res = await request(`/posts/${peekSlug}/${tricks.RSC ? "?_rsc=x" : ""}`, { headers: { ...trial, ...tricks }, follow: 0 });
    expect(!leaked(res.body, markersOf.get(peekSlug)), `posts LEAK: a prefetch / RSC request ${JSON.stringify(tricks)} must not open the post with a trial`);
  }
  const spent = () => fetch(new URL("/__mock/post-reads", mock)).then((res) => res.json()).then((reads) => reads.filter((read) => read.session === trialId));
  expect((await spent()).length === 0, `posts: RSC / prefetch must not spend a trial read`);
  const opened = await request(`/posts/${proSlug}/`, { headers: { ...trial, "Sec-Fetch-Dest": "document" }, follow: 0 });
  expect(opened.status === 200 && Boolean(leaked(opened.body, markersOf.get(proSlug))) && !/data-paywall=/.test(opened.body), `posts: a member with trial reads left should get the full post`);
  expect(/no-store/.test(String(opened.headers["cache-control"])) && /noindex/.test(String(opened.headers["x-robots-tag"])), `posts: the full post for a member must be private, no-store, noindex`);
  await request(`/posts/${proSlug}/`, { headers: trial, follow: 0 });
  const rsc = await request(`/posts/${proSlug}/`, { headers: { ...trial, "Sec-Fetch-Dest": "empty" }, follow: 0 });
  expect(Boolean(leaked(rsc.body, markersOf.get(proSlug))), `posts: after opening, the RSC of the same post (peek) should be the full post`);
  expect((await spent()).length === 1, `posts: opening the same post again must not spend another trial read (spent ${(await spent()).length})`);
  const only = await request(`/posts/${onlySlug}/`, { headers: trial, follow: 0 });
  expect(/data-paywall="pro_only"/.test(only.body) && !leaked(only.body, markersOf.get(onlySlug)), `posts: a pro_only post must never open with a trial read`);
  expect((await spent()).length === 1, `posts: a pro_only post must not spend a trial read`);
  for (const slug of extra.slice(0, 2)) await request(`/posts/${slug}/`, { headers: trial, follow: 0 });
  const exhausted = await request(`/posts/${peekSlug}/`, { headers: trial, follow: 0 });
  expect(/data-paywall="pro"/.test(exhausted.body) && !leaked(exhausted.body, markersOf.get(peekSlug)), `posts: after 3 trial reads the 4th post should be the teaser`);

  // 13d. Danh sách, chỉ mục tìm kiếm, sitemap, liên quan: không có chữ của phần bị khoá; thẻ bài có nhãn Pro.
  const allMarkers = [...markersOf.values()].flat();
  for (const url of ["/", "/en/", "/posts/", "/en/posts/", "/sitemap.xml", "/search/questions/", "/roadmap/", "/vocab/"]) {
    const res = await request(url);
    const hit = leaked(res.body, allMarkers);
    expect(!hit, `posts LEAK in ${url}: "${hit}"`);
  }
  const library = await request("/posts/");
  expect(/>Pro<\/span>/.test(library.body), `posts: the library should show a Pro badge on Pro posts`);

  // 13e. Bài ẩn: /posts/<slug>/index.rsc và /index.txt (biến thể Next) cũng 404 như URL bài.
  await setContent([...rows, { type: "post", slug: hiddenSlug, lang: "*", status: "hidden" }]);
  const hidden = await waitFor(async () => (await request(`/posts/${hiddenSlug}/`, { follow: 0 })).status === 404);
  expect(hidden >= 0, `posts: hiding ${hiddenSlug} should 404 within 20 s`);
  for (const suffix of ["/index.rsc", "/index.txt", ".rsc", ".txt", "/index.html", "/teaser/"]) {
    for (const locale of ["", "/en"]) {
      const res = await request(`${locale}/posts/${hiddenSlug}${suffix}`, { follow: 0 });
      expect(res.status === 404, `posts: hidden ${locale}/posts/${hiddenSlug}${suffix} should be 404, got ${res.status}`);
    }
  }
  await setContent([]);
}
