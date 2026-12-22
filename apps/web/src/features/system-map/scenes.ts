import type { EdgeId, PartId, Text } from "./topology";

// Tình huống chạy trên bản đồ. Số liệu lấy từ chính câu phỏng vấn miễn phí tương ứng (cache-aside: tải DB = QPS × (1 − hit rate);
// message broker: 10.000 đơn/giây vào, worker xử lý 2.000/giây), không số nào bịa riêng cho hình.
export type PartState = "ok" | "hot" | "down";
// count: con số tăng dần theo giây khi hình đang chạy ("{n} đơn chờ"), dừng ở max.
export type PartScene = { state?: PartState; metric?: Text; count?: { from: number; perSecond: number; max: number } };
export type Scene = {
  name: Text;
  caption: Text;
  focus: readonly PartId[];
  parts: Partial<Record<PartId, PartScene>>;
  // Lượng gói tin trên đường: 0 không có, 1 thưa, 3 dày.
  flows: Partial<Record<EdgeId, 0 | 1 | 2 | 3>>;
};

const t = (vi: string, en: string): Text => ({ vi, en });
const perSecond = (n: string, en = n.replace(/\./g, ",")) => t(`${n}/giây`, `${en}/s`);

const HEALTHY: Pick<Scene, "parts" | "flows"> = {
  parts: {
    client: { metric: t("10.000 đọc/giây", "10,000 reads/s") },
    lb: { metric: t("chia đều hai máy", "split evenly") },
    api1: { metric: perSecond("5.000") },
    api2: { metric: perSecond("5.000") },
    ci: { metric: t("không deploy", "no deploy") },
    redis: { metric: t("hit 99%", "99% hits") },
    db: { metric: t("100 đọc/giây", "100 reads/s") },
    kafka: { metric: t("0 đơn chờ", "0 waiting") },
    worker: { metric: t("xử lý kịp", "keeping up") },
  },
  flows: { in: 2, lb1: 2, lb2: 2, redis: 2, db: 1, kafka: 1, work: 1 },
};

const scene = (name: Text, caption: Text, focus: readonly PartId[], parts: Scene["parts"] = {}, flows: Scene["flows"] = {}): Scene => ({ name, caption, focus, parts: { ...HEALTHY.parts, ...parts }, flows: { ...HEALTHY.flows, ...flows } });

export const SCENES = {
  healthy: scene(
    t("Bình thường", "Healthy"),
    t("Redis đỡ 99% lượt đọc, nên PostgreSQL chỉ nhận 100 lượt mỗi giây.", "Redis absorbs 99% of reads, so PostgreSQL only sees 100 a second."),
    [],
  ),
  redisDown: scene(
    t("Redis chết", "Redis dies"),
    t("Không còn cache, 10.000 lượt đọc mỗi giây dồn thẳng xuống PostgreSQL, gấp 100 lần lúc thường.", "With no cache, all 10,000 reads a second land on PostgreSQL, 100 times the usual load."),
    ["redis"],
    { redis: { state: "down", metric: t("không trả lời", "no reply") }, db: { state: "hot", metric: t("10.000 đọc/giây", "10,000 reads/s") } },
    { redis: 0, db: 3 },
  ),
  apiDown: scene(
    t("Mất một máy API", "One API box dies"),
    t("Load balancer thấy máy 1 trượt health check nên ngừng gửi vào đó. Máy 2 gánh cả 10.000 request mỗi giây.", "The load balancer sees box 1 fail its health check and stops sending to it. Box 2 takes all 10,000 requests a second."),
    ["lb"],
    { lb: { metric: t("dồn về máy 2", "all to box 2") }, api1: { state: "down", metric: t("trượt health check", "health check fails") }, api2: { state: "hot", metric: perSecond("10.000") } },
    { lb1: 0, lb2: 3 },
  ),
  workerDown: scene(
    t("Worker dừng", "Worker stops"),
    t("Đơn vẫn được nhận và nằm chờ trong Kafka. Worker chạy lại thì xử lý tiếp, không mất đơn nào.", "Orders are still accepted and wait in Kafka. When the worker comes back it carries on, and no order is lost."),
    ["kafka"],
    { client: { metric: t("vẫn đặt được đơn", "can still order") }, kafka: { state: "hot", metric: t("{n} đơn chờ", "{n} waiting"), count: { from: 2000, perSecond: 2000, max: 50000 } }, worker: { state: "down", metric: t("không chạy", "not running") } },
    { kafka: 2, work: 0 },
  ),
  // Từng ý phải nói của câu "Message broker là gì…" (messaging-kafka/why-message-broker).
  brokerBurst: scene(
    t("Flash sale", "Flash sale"),
    t("10.000 đơn vào mỗi giây, worker vẫn xử lý đều 2.000. Phần dư xếp hàng chứ không làm sập worker.", "10,000 orders arrive each second and the worker still handles a steady 2,000. The rest queue up instead of crashing it."),
    ["kafka"],
    { client: { metric: t("10.000 đơn/giây", "10,000 orders/s") }, db: { metric: t("ghi theo worker", "paced by worker") }, kafka: { state: "hot", metric: t("{n} đơn chờ", "{n} waiting"), count: { from: 8000, perSecond: 8000, max: 50000 } }, worker: { metric: t("đều 2.000/giây", "steady 2,000/s") } },
    { in: 3, lb1: 3, lb2: 3, kafka: 3, work: 1 },
  ),
  brokerCost: scene(
    t("Cái giá", "The price"),
    t("50.000 đơn đang chờ, mỗi giây xử lý 2.000: đơn mới phải đợi khoảng 25 giây. Worker chết trước khi ack thì đơn bị giao lại.", "50,000 orders waiting at 2,000 a second: a new one waits about 25 seconds. If the worker dies before its ack, the order is delivered again."),
    ["worker"],
    { client: { metric: t("đợi khoảng 25 giây", "waits about 25 s") }, kafka: { state: "hot", metric: t("50.000 đơn chờ", "50,000 waiting") }, worker: { metric: t("có thể nhận trùng", "may get duplicates") } },
    { work: 2 },
  ),
  // Từng ý phải nói của câu cache-aside (caching-redis/cache-aside-pattern).
  cacheWrite: scene(
    t("Ghi dữ liệu", "A write"),
    t("Sửa PostgreSQL trước, xong mới xoá key trong Redis. Lần đọc sau bị miss và nạp lại bản mới.", "Update PostgreSQL first, then delete the key in Redis. The next read misses and loads the new value."),
    ["db"],
    { client: { metric: t("sửa hồ sơ", "edits profile") }, db: { metric: t("1. sửa dữ liệu", "1. update row") }, redis: { metric: t("2. xoá key", "2. delete key") } },
    { redis: 1, db: 1 },
  ),
  cacheHitDrop: scene(
    t("Hit rate còn 95%", "Hit rate drops to 95%"),
    t("Hit rate chỉ giảm 4 điểm, nhưng PostgreSQL từ 100 lên 500 lượt đọc mỗi giây: gấp 5.", "Hits fall by only 4 points, yet PostgreSQL goes from 100 to 500 reads a second: five times more."),
    ["db"],
    { redis: { metric: t("hit 95%", "95% hits") }, db: { state: "hot", metric: t("500 đọc/giây", "500 reads/s") } },
    { db: 2 },
  ),
  // Từng ý phải nói của câu load balancer (system-design/load-balancer-how-it-works).
  lbLeastConnections: scene(
    t("Request dài ngắn khác nhau", "Uneven requests"),
    t("Máy 1 đang giữ nhiều request dài. Least connections gửi request mới sang máy 2, nơi đang rảnh hơn.", "Box 1 is holding several long requests. Least connections sends new ones to box 2, which has more room."),
    ["lb"],
    { lb: { metric: t("least connections", "least connections") }, api1: { state: "hot", metric: t("nhiều request dài", "long requests") }, api2: { metric: t("đang rảnh hơn", "has more room") } },
    { lb1: 1, lb2: 3 },
  ),
  lbStateless: scene(
    t("App không giữ phiên", "Stateless app"),
    t("Phiên đăng nhập nằm ở Redis, nên máy nào phục vụ cũng được và không cần sticky session.", "Sessions live in Redis, so any box can serve any request and sticky sessions are not needed."),
    ["api1", "api2"],
    { lb: { metric: t("gửi máy nào cũng được", "any box works") }, api1: { metric: t("không giữ phiên", "no session") }, api2: { metric: t("không giữ phiên", "no session") }, redis: { metric: t("giữ phiên", "holds sessions") } },
  ),
} satisfies Record<string, Scene>;

export type SceneId = keyof typeof SCENES;

// Câu có tình huống riêng cho từng "ý phải nói", đúng thứ tự ý trong đáp án. Chỉ câu miễn phí.
export const QUESTION_SCENES: Record<string, readonly SceneId[]> = {
  "messaging-kafka/why-message-broker": ["workerDown", "brokerBurst", "brokerCost"],
  "caching-redis/cache-aside-pattern": ["cacheWrite", "redisDown", "cacheHitDrop"],
  "system-design/load-balancer-how-it-works": ["apiDown", "lbLeastConnections", "lbStateless"],
};
