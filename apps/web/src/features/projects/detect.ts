import { globToRegExp, techRank, TECHS, type Tech } from "./techs";

// Nhận ra stack từ file người dùng dán (07/12/2026): hàm thuần, quy tắc cố định trong techs.ts, không AI, không mạng.
// File chỉ được đọc ở trình duyệt rồi bỏ; hồ sơ chỉ lưu mã công nghệ (và phiên bản nếu đọc được).
// Năm loại file: pom.xml (Maven), build.gradle / build.gradle.kts (Gradle Groovy / Kotlin), docker-compose.yml,
// package.json, README. Loại file đoán theo tên nếu có, không thì theo nội dung.

export type FileKind = "maven" | "gradle" | "compose" | "npm" | "readme";

export const FILE_NAMES: Record<FileKind, string> = {
  maven: "pom.xml",
  gradle: "build.gradle",
  compose: "docker-compose.yml",
  npm: "package.json",
  readme: "README.md",
};

export type DetectedTech = { id: string; version?: string; sources: string[] };
export type FileResult = { kind: FileKind; name?: string; techs: DetectedTech[] };

// Toạ độ đọc được từ một file: group có thể rỗng (Maven để parent quản lý, accessor của version catalog Gradle).
type Coordinate = { group: string; artifact: string; version?: string; source: string };

// Chặn file khổng lồ dán nhầm (log, file nén mở ra): chỉ đọc 200 KB đầu.
export const MAX_FILE_CHARS = 200_000;

export function kindOf(text: string, fileName?: string): FileKind {
  const name = fileName?.toLowerCase().split(/[\\/]/).pop() ?? "";
  if (name === "pom.xml" || name.endsWith(".pom")) return "maven";
  if (/^build\.gradle(\.kts)?$/.test(name) || name === "settings.gradle" || name === "settings.gradle.kts") return "gradle";
  if (/(^|-)compose(\.[\w-]+)?\.ya?ml$/.test(name) || /^docker-compose/.test(name)) return "compose";
  if (name === "package.json") return "npm";
  if (/^readme/.test(name) || name.endsWith(".md")) return "readme";

  const head = text.slice(0, 5000);
  if (/<project[\s>]/.test(head) || /<artifactId>/.test(head)) return "maven";
  if (/^\s*\{/.test(text) && /"(dependencies|devDependencies|name)"\s*:/.test(head)) return "npm";
  if (/^\s*services\s*:/m.test(text) && /^\s+(image|build)\s*:/m.test(text)) return "compose";
  if (/^\s*(plugins|dependencies)\s*\{/m.test(text) || /\b(implementation|testImplementation|api|compileOnly|runtimeOnly)\s*[('"]/.test(text)) return "gradle";
  return "readme";
}

export function detectFile(raw: string, fileName?: string): FileResult {
  const text = raw.slice(0, MAX_FILE_CHARS);
  const kind = kindOf(text, fileName);
  switch (kind) {
    case "maven":
      return fromCoordinates(kind, mavenName(text), mavenCoordinates(text), FILE_NAMES.maven);
    case "gradle":
      return fromCoordinates(kind, gradleName(text), gradleCoordinates(text), fileName?.endsWith(".kts") || /\bid\(\s*"/.test(text) ? "build.gradle.kts" : FILE_NAMES.gradle);
    case "compose":
      return fromCompose(text);
    case "npm":
      return fromPackageJson(text);
    case "readme":
      return fromReadme(text);
  }
}

// Gộp kết quả nhiều file: một công nghệ một dòng, phiên bản lấy từ file đầu tiên có ghi, nguồn nối lại.
export function mergeResults(results: FileResult[]): DetectedTech[] {
  const merged = new Map<string, DetectedTech>();
  for (const result of results) {
    for (const tech of result.techs) {
      const existing = merged.get(tech.id);
      if (!existing) merged.set(tech.id, { ...tech, sources: [...tech.sources] });
      else {
        existing.version ??= tech.version;
        for (const source of tech.sources) if (!existing.sources.includes(source)) existing.sources.push(source);
      }
    }
  }
  return [...merged.values()].sort((a, b) => techRank(a.id) - techRank(b.id));
}

// ---------- Maven ----------

function stripXmlComments(text: string) {
  return text.replace(/<!--[\s\S]*?-->/g, "");
}

function tag(block: string, name: string) {
  return block.match(new RegExp(`<${name}>\\s*([^<]*?)\\s*</${name}>`))?.[1];
}

function literalVersion(value: string | undefined) {
  return value && !value.includes("${") ? value : undefined;
}

function mavenCoordinates(raw: string): Coordinate[] {
  const text = stripXmlComments(raw);
  const coordinates: Coordinate[] = [];
  for (const match of text.matchAll(/<(parent|dependency|plugin)>([\s\S]*?)<\/\1>/g)) {
    const artifact = tag(match[2], "artifactId");
    if (!artifact) continue;
    coordinates.push({ group: tag(match[2], "groupId") ?? "", artifact, version: literalVersion(tag(match[2], "version")), source: `pom.xml: ${artifact}` });
  }
  return coordinates;
}

// Tên dự án: <name> hoặc <artifactId> của chính project (bỏ parent, dependency, plugin, build).
function mavenName(raw: string) {
  const own = stripXmlComments(raw).replace(/<(parent|dependencies|dependencyManagement|build|profiles|plugins)>[\s\S]*?<\/\1>/g, "");
  return tag(own, "name") ?? tag(own, "artifactId");
}

// ---------- Gradle (Groovy và Kotlin DSL) ----------

const GRADLE_CONFIGS = "implementation|api|compileOnly|runtimeOnly|annotationProcessor|kapt|ksp|developmentOnly|testImplementation|testCompileOnly|testRuntimeOnly|testAnnotationProcessor|testFixturesImplementation|integrationTestImplementation|classpath";

function gradleCoordinates(text: string): Coordinate[] {
  const coordinates: Coordinate[] = [];
  const configs = new RegExp(`\\b(?:${GRADLE_CONFIGS})\\b\\s*\\(?\\s*(?:(?:enforcedPlatform|platform)\\s*\\(\\s*)?["']([^"']+)["']`, "g");
  // "group:artifact" hoặc "group:artifact:version" (chuỗi), Groovy lẫn Kotlin.
  for (const match of text.matchAll(configs)) {
    const [group, artifact, version] = match[1].split(":");
    if (!artifact) continue;
    coordinates.push({ group, artifact, version: literalVersion(version), source: `build.gradle: ${artifact}` });
  }
  // group: 'x', name: 'y', version: 'z' (Groovy dạng map).
  for (const match of text.matchAll(/group\s*[:=]\s*["']([^"']+)["']\s*,\s*name\s*[:=]\s*["']([^"']+)["'](?:\s*,\s*version\s*[:=]\s*["']([^"']+)["'])?/g)) {
    coordinates.push({ group: match[1], artifact: match[2], version: literalVersion(match[3]), source: `build.gradle: ${match[2]}` });
  }
  // Version catalog: libs.spring.boot.starter.web → artifact đoán "spring-boot-starter-web".
  for (const match of text.matchAll(new RegExp(`\\b(?:${GRADLE_CONFIGS})\\s*\\(?\\s*libs\\.([\\w.]+)`, "g"))) {
    const artifact = match[1].replace(/\./g, "-").replace(/_/g, "-");
    coordinates.push({ group: "", artifact, source: `build.gradle: libs.${match[1]}` });
  }
  // Plugin: id("org.springframework.boot") version "3.3.4", id 'x' version 'y', kotlin("jvm") version "2.0".
  for (const match of text.matchAll(/\bid\s*\(?\s*["']([\w.-]+)["']\s*\)?(?:\s*version\s*\(?\s*["']([^"']+)["'])?/g)) {
    coordinates.push({ group: "plugin", artifact: match[1], version: literalVersion(match[2]), source: `plugin ${match[1]}` });
  }
  for (const match of text.matchAll(/\bkotlin\s*\(\s*["']([\w.-]+)["']\s*\)(?:\s*version\s*["']([^"']+)["'])?/g)) {
    coordinates.push({ group: "plugin", artifact: `kotlin.${match[1]}`, version: literalVersion(match[2]), source: `plugin kotlin(${match[1]})` });
  }
  return coordinates;
}

function gradleName(text: string) {
  return text.match(/rootProject\.name\s*=\s*["']([^"']+)["']/)?.[1];
}

// ---------- So khớp toạ độ với quy tắc ----------

type Compiled = { tech: Tech; lib: { group?: RegExp; artifact: RegExp; isPlugin: boolean }[]; npm: RegExp[]; image: RegExp[] };

const COMPILED: Compiled[] = TECHS.map((tech) => ({
  tech,
  lib: (tech.detect.lib ?? []).map((pattern) => {
    if (pattern.startsWith("plugin:")) return { isPlugin: true, artifact: globToRegExp(pattern.slice("plugin:".length)) };
    const [group, artifact] = pattern.includes(":") ? pattern.split(":") : [undefined, pattern];
    return { isPlugin: false, group: group === undefined ? undefined : globToRegExp(group), artifact: globToRegExp(artifact) };
  }),
  npm: (tech.detect.npm ?? []).map(globToRegExp),
  image: (tech.detect.image ?? []).map(globToRegExp),
}));

function addTech(found: Map<string, DetectedTech>, id: string, source: string, version?: string) {
  const existing = found.get(id);
  if (!existing) found.set(id, { id, version, sources: [source] });
  else {
    existing.version ??= version;
    if (!existing.sources.includes(source)) existing.sources.push(source);
  }
}

function toResult(kind: FileKind, name: string | undefined, found: Map<string, DetectedTech>): FileResult {
  return { kind, name: name?.trim() || undefined, techs: [...found.values()].sort((a, b) => techRank(a.id) - techRank(b.id)) };
}

function fromCoordinates(kind: FileKind, name: string | undefined, coordinates: Coordinate[], fileLabel: string): FileResult {
  const found = new Map<string, DetectedTech>();
  for (const coordinate of coordinates) {
    const isPlugin = coordinate.group === "plugin";
    for (const { tech, lib } of COMPILED) {
      const hit = lib.some((rule) => (rule.isPlugin ? isPlugin && rule.artifact.test(coordinate.artifact) : !isPlugin && rule.artifact.test(coordinate.artifact) && (!rule.group || rule.group.test(coordinate.group))));
      if (!hit) continue;
      // Phiên bản chỉ tin ở toạ độ gốc của công nghệ (parent / plugin Spring Boot, thư viện chính), không lấy phiên bản của starter phụ.
      const version = versionFor(tech.id, coordinate);
      addTech(found, tech.id, coordinate.source.replace(/^pom\.xml|^build\.gradle/, fileLabel), version);
    }
  }
  return toResult(kind, name, found);
}

function versionFor(techId: string, coordinate: Coordinate) {
  if (!coordinate.version) return undefined;
  if (techId === "spring-boot") {
    return coordinate.artifact === "spring-boot-starter-parent" || coordinate.artifact === "spring-boot-dependencies" || coordinate.artifact === "org.springframework.boot" ? coordinate.version : undefined;
  }
  if (techId === "kotlin" && coordinate.group === "plugin") return coordinate.version;
  // Thư viện tự mang phiên bản (jjwt-api 0.12.6, kafka-clients 3.7.0): lấy, trừ starter Spring Boot (theo parent).
  return coordinate.artifact.startsWith("spring-boot-") || coordinate.group === "plugin" ? undefined : coordinate.version;
}

// ---------- docker-compose.yml ----------

// "ghcr.io/org/app:1.2" → { name: "org/app", tag: "1.2" }; "postgres:16-alpine" → { name: "postgres", tag: "16-alpine" }.
export function parseImage(reference: string) {
  const withoutDigest = reference.split("@")[0];
  const parts = withoutDigest.split("/");
  if (parts.length > 1 && /[.:]|^localhost$/.test(parts[0])) parts.shift();
  if (parts[0] === "library") parts.shift();
  const last = parts.pop() ?? "";
  const [base, tag] = last.split(":");
  return { name: [...parts, base].join("/").toLowerCase(), tag };
}

// Tag dạng "16-alpine", "7.4.1", "v3.7" → phần số đầu; "latest" hay biến môi trường → không có.
function imageVersion(tag: string | undefined) {
  const match = tag?.match(/^v?(\d+(?:\.\d+){0,2})/);
  return match?.[1];
}

function fromCompose(text: string): FileResult {
  const found = new Map<string, DetectedTech>();
  const images = [...text.matchAll(/^\s*-?\s*image\s*:\s*["']?([^"'\s#]+)/gm)].map((match) => match[1]);
  const names = images.map((image) => parseImage(image).name);
  addTech(found, "docker", `docker-compose.yml: ${names.join(", ") || "services"}`);
  for (const image of images) {
    const { name, tag } = parseImage(image);
    if (name.includes("${")) continue;
    for (const { tech, image: rules } of COMPILED) {
      if (rules.some((rule) => rule.test(name))) addTech(found, tech.id, `docker-compose.yml: ${name}${tag && !tag.includes("$") ? `:${tag}` : ""}`, imageVersion(tag));
    }
  }
  return toResult("compose", text.match(/^name\s*:\s*["']?([\w.-]+)/m)?.[1], found);
}

// ---------- package.json ----------

function fromPackageJson(text: string): FileResult {
  const found = new Map<string, DetectedTech>();
  let name: string | undefined;
  let packages: [string, string][] = [];
  try {
    const json = JSON.parse(text) as Record<string, unknown>;
    name = typeof json.name === "string" ? json.name : undefined;
    for (const field of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) {
      const deps = json[field];
      if (deps && typeof deps === "object") packages.push(...Object.entries(deps as Record<string, unknown>).map(([key, value]): [string, string] => [key, String(value)]));
    }
  } catch {
    // Dán thiếu một phần (chưa đóng ngoặc): đọc từng cặp "tên": "phiên bản".
    packages = [...text.matchAll(/"(@?[\w./-]+)"\s*:\s*"([~^>=<]*\d[^"]*)"/g)].map((match) => [match[1], match[2]]);
    name = text.match(/"name"\s*:\s*"([^"]+)"/)?.[1];
  }
  if (packages.length > 0) addTech(found, "nodejs", "package.json");
  for (const [pkg, range] of packages) {
    for (const { tech, npm } of COMPILED) {
      if (npm.some((rule) => rule.test(pkg))) addTech(found, tech.id, `package.json: ${pkg}`, range.match(/(\d+(?:\.\d+){0,2})/)?.[1]);
    }
  }
  return toResult("npm", name, found);
}

// ---------- README ----------

function fromReadme(text: string): FileResult {
  const found = new Map<string, DetectedTech>();
  // Bỏ khối code và link ảnh huy hiệu để không bắt nhầm lệnh ví dụ.
  const prose = text.replace(/```[\s\S]*?```/g, " ").replace(/!\[[^\]]*]\([^)]*\)/g, " ");
  for (const tech of TECHS) {
    const match = tech.detect.readme ? prose.match(tech.detect.readme) : null;
    if (match) addTech(found, tech.id, `README: ${match[0]}`);
  }
  return toResult("readme", text.match(/^#\s+(.+)$/m)?.[1]?.replace(/[*_`]/g, "").trim(), found);
}
