import { SCENES } from "@/features/system-map/scenes";
import type { PartId } from "@/features/system-map/topology";
import type { Locale } from "@/lib/i18n";
import type { HeroSceneId } from "../hero";
import { ALL_ALIVE, without, type Alive, type Sim } from "./sim";

// Chữ của sân khấu: số dưới mỗi khối, lời giải thích cho từng cách hỏng, và kịch bản tự chạy.
export const SCENE_ALIVE: Record<HeroSceneId, Alive> = { redisDown: without("redis"), apiDown: without("api1"), workerDown: without("worker"), healthy: ALL_ALIVE };

// Tự chạy: khoẻ một nhịp, hỏng, hồi phục, sang sự cố kế tiếp. Giây.
export const SCRIPT: readonly { scene: HeroSceneId; seconds: number }[] = [
  { scene: "healthy", seconds: 1.8 },
  { scene: "redisDown", seconds: 8 },
  { scene: "healthy", seconds: 3.2 },
  { scene: "apiDown", seconds: 6 },
  { scene: "healthy", seconds: 2.4 },
  { scene: "workerDown", seconds: 7 },
  { scene: "healthy", seconds: 6 },
];

// Nghỉ (23/12/2026, chủ dự án: "web sao lag vậy"): vẽ canvas không ngừng tốn hai phần ba một nhân CPU ở Safari. Mô hình chạy hết một
// vòng rồi đứng yên lúc mọi khối còn sống; người xem chạm vào thì chạy tiếp, và nghỉ lại sau ngần này giây không ai chạm.
export const TOUCH_SECONDS = 20;
export type Cue = { index: number; spent: number };
export const FIRST_CUE: Cue = { index: 0, spent: 0 };
export function cueAfter({ index, spent }: Cue, seconds: number, isAuto: boolean): Cue | "rest" {
  const total = spent + seconds;
  if (total < (isAuto ? SCRIPT[index].seconds : TOUCH_SECONDS)) return { index, spent: total };
  return isAuto && index < SCRIPT.length - 1 ? { index: index + 1, spent: 0 } : "rest";
}

// Bấm vào khối nào thì câu phỏng vấn của tình huống nào hiện ra. CI/CD và người dùng không có câu riêng: giữ câu đang hiện.
export const PART_SCENE: Partial<Record<PartId, HeroSceneId>> = { lb: "apiDown", api1: "apiDown", api2: "apiDown", redis: "redisDown", db: "redisDown", kafka: "workerDown", worker: "workerDown" };

export const isSame = (a: Alive, b: Alive) => (Object.keys(a) as PartId[]).every((part) => a[part] === b[part]);
export const sceneOf = (alive: Alive) => (Object.keys(SCENE_ALIVE) as HeroSceneId[]).find((scene) => isSame(SCENE_ALIVE[scene], alive));

const number = (value: number, locale: Locale) => Math.round(value).toLocaleString(locale === "vi" ? "vi-VN" : "en-US");
// Số to thì làm tròn hàng chục để chữ số cuối không nhấp nháy.
const tens = (value: number, locale: Locale) => number(value >= 1_000 ? Math.round(value / 10) * 10 : value, locale);

export function metricOf(part: PartId, sim: Sim, alive: Alive, locale: Locale): string {
  const vi = locale === "vi";
  if (!alive[part]) {
    const dead: Record<PartId, string> = vi
      ? { client: "không ai vào", lb: "không nhận request", api1: "không trả lời", api2: "không trả lời", ci: "không deploy được", redis: "không trả lời", db: "không trả lời", kafka: "không nhận đơn", worker: "không chạy" }
      : { client: "nobody here", lb: "takes no requests", api1: "no reply", api2: "no reply", ci: "cannot deploy", redis: "no reply", db: "no reply", kafka: "takes no orders", worker: "not running" };
    return dead[part];
  }
  switch (part) {
    case "client":
      return sim.readErrors + sim.orderErrors > 60 ? (vi ? `${tens(sim.readErrors + sim.orderErrors, locale)} lỗi/giây` : `${tens(sim.readErrors + sim.orderErrors, locale)} errors/s`) : vi ? `${tens(sim.reads, locale)} đọc/giây` : `${tens(sim.reads, locale)} reads/s`;
    case "lb":
      return alive.api1 && alive.api2 ? (vi ? "chia đều hai máy" : "split evenly") : alive.api1 ? (vi ? "dồn về máy 1" : "all to box 1") : alive.api2 ? (vi ? "dồn về máy 2" : "all to box 2") : vi ? "không còn máy nào" : "no box left";
    case "api1":
    case "api2":
      return vi ? `${tens(sim[part], locale)}/giây` : `${tens(sim[part], locale)}/s`;
    case "ci":
      return vi ? "sẵn sàng deploy" : "ready to deploy";
    case "redis":
      return sim.hits > 100 ? (vi ? "hit 99%" : "99% hits") : vi ? "đang rảnh" : "idle";
    case "db":
      return vi ? `${tens(sim.dbReads, locale)} đọc/giây` : `${tens(sim.dbReads, locale)} reads/s`;
    case "kafka":
      return vi ? `${tens(sim.backlog, locale)} đơn chờ` : `${tens(sim.backlog, locale)} waiting`;
    case "worker":
      return sim.backlog > 100 ? (vi ? "đang xử lý bù" : "catching up") : vi ? "xử lý kịp" : "keeping up";
  }
}

export function latencyText({ p95: ms, reads, readErrors }: Sim, locale: Locale) {
  // Không request nào được trả lời thì không có thời gian phản hồi để đo.
  if (reads - readErrors < 100) return "–";
  if (ms < 1_000) return `${Math.round(ms)} ms`;
  return `${(ms / 1_000).toLocaleString(locale === "vi" ? "vi-VN" : "en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} ${locale === "vi" ? "giây" : "s"}`;
}
export const percentText = (rate: number) => `${Math.round(rate * 100)}%`;
export const backlogText = (sim: Sim, locale: Locale) => tens(sim.backlog, locale);

// Lời giải thích cho mọi cách tắt bật, chỗ hỏng nặng nhất nói trước.
// Khối vừa bấm nằm ngoài đường đọc (Kafka, worker, CI/CD) thì nói về chính nó, dù chỗ khác cũng đang hỏng.
export function explain(alive: Alive, locale: Locale, last?: PartId): string {
  if (last && !alive[last] && ["kafka", "worker", "ci"].includes(last)) return explain(without(last), locale);
  const vi = locale === "vi";
  if (!alive.client) return vi ? "Không ai vào thì không khối nào có việc." : "With no users, nothing has any work to do.";
  if (!alive.lb) return vi ? "Load balancer là cửa vào duy nhất. Nó chết thì mọi request lỗi, dù phía sau vẫn khoẻ." : "The load balancer is the only way in. When it dies every request fails, even with everything behind it healthy.";
  if (!alive.api1 && !alive.api2) return vi ? "Hết máy API: load balancer không còn chỗ gửi, mọi request lỗi." : "No API box left: the load balancer has nowhere to send requests, so they all fail.";
  if (!alive.redis && !alive.db) return vi ? "Mất cả cache lẫn database: không còn chỗ nào để đọc." : "Cache and database are both gone: there is nowhere left to read from.";
  if (!alive.redis) return SCENES.redisDown.caption[locale];
  if (!alive.db) return vi ? "PostgreSQL chết nhưng Redis vẫn trả 99% lượt đọc. Chỉ 100 lượt miss mỗi giây là lỗi." : "PostgreSQL is down, yet Redis still answers 99% of reads. Only the 100 misses a second fail.";
  if (!alive.kafka) return vi ? "API không gửi được đơn vào Kafka nên đặt đơn bị lỗi. Đọc dữ liệu vẫn bình thường." : "The API cannot hand orders to Kafka, so ordering fails. Reads still work.";
  if (!alive.worker) return SCENES.workerDown.caption[locale];
  if (!alive.api1) return SCENES.apiDown.caption[locale];
  if (!alive.api2) return vi ? "Load balancer thấy máy 2 trượt health check nên ngừng gửi vào đó. Máy 1 gánh cả 10.000 request mỗi giây." : "The load balancer sees box 2 fail its health check and stops sending to it. Box 1 takes all 10,000 requests a second.";
  if (!alive.ci) return vi ? "CI/CD hỏng thì chưa deploy bản mới được. Hệ thống đang chạy không bị ảnh hưởng." : "With CI/CD down you cannot ship a new version. The running system is not affected.";
  return SCENES.healthy.caption[locale];
}
