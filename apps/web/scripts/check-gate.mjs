// Kiểm cổng "phần cần đăng nhập" trên một bản build đang chạy (next build && next start), từ phía kẻ muốn đọc lén:
// khách không cookie, cookie giả (SESSION=x), header nội bộ của Next, mọi biến thể URL (/en, /vi, hoa thường, %xx, //,
// .rsc, .html, .segments, .txt, .json, ?_rsc=, RSC: 1, prefetch), file tĩnh, chunk JS của trang công khai,
// sitemap/robots/RSS, thư mục content/ và rate limit cho khách. Không có đoạn chữ nào của trang cần đăng nhập được lộ ra.
//
// Chạy (API giả cho /api/auth/session):
//   node scripts/mock-session-api.mjs 4790 &
//   API_ORIGIN=http://127.0.0.1:4790 npx next start -p 4791 &
//   node scripts/check-gate.mjs --base http://127.0.0.1:4791 --mock http://127.0.0.1:4790
// Với Spring Boot thật: bỏ --mock, truyền --session <giá trị cookie SESSION của một tài khoản> để lấy chữ mẫu.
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
function gatedPrefixes() {
  const source = fs.readFileSync(path.join(webDir, "src/features/access/gate.ts"), "utf8");
  const list = source.match(/GATED_PREFIXES\s*=\s*\[([^\]]*)\]/)?.[1] ?? "";
  return [...list.matchAll(/"([^"]+)"/g)].map((match) => match[1]);
}

// Các trang cụ thể dưới mỗi tiền tố: chính tiền tố, các trang con đặt tên cố định (Ôn lại, Phỏng vấn thử, /me/saved…),
// rồi vài trang mẫu đã prerender trong .next ở mỗi tầng (chương sách, bài tập, luồng mô phỏng, chủ đề → bộ → câu phỏng vấn).
// Lấy mẫu chứ không lấy hết: /interview có hàng trăm trang câu hỏi, mỗi trang thử hàng trăm biến thể URL.
const NAMED_PAGES = ["/interview/review/", "/interview/mock/", "/me/saved/"];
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

function textChunks(html) {
  const main = html.match(/<main[\s\S]*<\/main>/)?.[0] ?? html;
  return main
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

function leaked(body, markers) {
  return markers.find((marker) => body.includes(marker));
}

async function main() {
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
  const postFile = fs.readdirSync(path.join(webDir, "../../src/content/posts/vi")).find((file) => /^[^_].*\.mdx?$/.test(file));
  const postSlug = postFile?.replace(/\.mdx?$/, "");
  if (postSlug) {
    const res = await request(`/posts/${postSlug}/`);
    expect(res.status === 200, `public post /posts/${postSlug}/ should be 200, got ${res.status}`);
    expect(/<link rel="canonical" href="https:\/\/[^"]+\/posts\//.test(res.body), `post page should have a canonical URL`);
    publicBodies.push(res.body);
  }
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
  const questionIndex = await request("/search/questions/");
  try {
    const items = JSON.parse(questionIndex.body);
    expect(Array.isArray(items) && items.length > 0 && items.every((item) => Object.keys(item).sort().join(",") === "group,href,title"), "search index should hold only title, href, group");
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

  for (const warning of warnings) console.log(`warn: ${warning}`);
  if (failures.length) {
    console.log(`\nFAIL ${failures.length}/${checks} checks`);
    for (const failure of failures.slice(0, 60)) console.log(`  - ${failure}`);
    process.exit(1);
  }
  console.log(`\nPASS ${checks} checks, no gated text leaked`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
