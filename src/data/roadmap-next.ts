// Phần sau của lộ trình (/roadmap/, chặng 7 tới 12): học khi đã có một API đang chạy. Thứ tự là thứ tự hệ thống hay gặp chuyện: nhiều
// người dùng cùng lúc, chậm, database đỡ không nổi, việc phải chờ, hỏng lúc nửa đêm, rồi mới tới thiết kế cho lớn. Bài học
// "hoc-tiep-gi" (cuối chặng 6) kể cùng thứ tự này; đổi ở đây thì đổi cả ở đó.
//   post       bài viết trong thư viện (src/content/posts)
//   exercise   bài Java có máy chấm (apps/api/src/main/resources/exercises)
//   note       học bài này để làm gì, một câu
import type { Locale } from "../lib/i18n";

type Text = Record<Locale, string>;
export type NextStep = ({ post: string } | { exercise: string }) & { note: Text };
export type NextStage = {
  id: string;
  title: Text;
  // Học xong tự làm được gì.
  outcome: Text;
  // Chuyện xảy ra trong hệ thống đang chạy, dẫn tới chặng này.
  why: Text;
  // Chủ đề câu phỏng vấn đi cùng: /interview/<topic>/.
  topic: string;
  steps: NextStep[];
};

const post = (slug: string, vi: string, en: string): NextStep => ({ post: slug, note: { vi, en } });
const exercise = (slug: string, vi: string, en: string): NextStep => ({ exercise: slug, note: { vi, en } });

export const nextStages: NextStage[] = [
  {
    id: "nhieu-nguoi-cung-luc",
    title: { vi: "Nhiều người dùng cùng lúc", en: "Many users at the same moment" },
    outcome: { vi: "Tự gây ra lỗi sai số dư, chỉ đúng dòng gây lỗi, sửa rồi chứng minh bằng test", en: "Cause a wrong balance on purpose, point at the line that did it, fix it and prove it with a test" },
    why: {
      vi: "Hai request cùng đọc thấy còn 100.000, cùng cho chi 80.000. API của bạn gặp chuyện này từ ngày lên mạng, nên nó đứng đầu.",
      en: "Two requests both read 100,000 left and both approve 80,000. Your API has been exposed to this since the day it went online, so it comes first.",
    },
    topic: "concurrency",
    steps: [
      post("thread-va-concurrency-co-ban", "Tạo thread, và thấy hai việc chạy xen vào nhau.", "Start threads and watch two jobs interleave."),
      post("race-condition-volatile-deadlock", "Vì sao cộng một biến đếm cũng sai, và vì sao hai thread chờ nhau mãi.", "Why even adding to a counter goes wrong, and how two threads wait forever."),
      exercise("sua-ai-mat-cap-nhat-so-du", "Tìm dòng làm mất tiền trong đoạn code trông rất ổn.", "Find the line that loses money in code that looks fine."),
      post("executorservice-va-virtual-thread", "Giao việc cho một nhóm thread, chọn cỡ nhóm bao nhiêu.", "Hand work to a pool, and decide how big it should be."),
      post("transaction-isolation-locking", "Cùng lỗi đó, lần này nằm trong database.", "The same bug, this time inside the database."),
      post("optimistic-va-pessimistic-locking", "Khoá trước, hay cứ ghi rồi mới kiểm: đo trên bài đặt vé.", "Lock first, or write and check after: measured on a ticket sale."),
      exercise("sua-ai-deadlock-chuyen-tien", "Hai người chuyển tiền cho nhau cùng lúc thì treo.", "Two people send each other money and everything hangs."),
    ],
  },
  {
    id: "do-roi-moi-lam-nhanh",
    title: { vi: "Đo rồi mới làm cho nhanh", en: "Measure, then make it fast" },
    outcome: { vi: "Mở số liệu ra là chỉ được trang nào chậm, chậm ở câu SQL nào, và sửa xong nhanh lên bao nhiêu", en: "Open the metrics, name the slow page and the query behind it, and say how much faster it is after the fix" },
    why: {
      vi: "Có người nhắn \"hôm qua chậm lắm\". Không có số thì chỉ đoán, mà đoán thì hay sửa nhầm chỗ. Phần lớn ca chậm nằm ở câu SQL.",
      en: "Someone writes \"it was so slow yesterday\". Without numbers you guess, and guesses fix the wrong thing. Most slow pages come down to a query.",
    },
    topic: "sql-queries",
    steps: [
      post("spring-boot-actuator-va-giam-sat-production", "Cho app tự khai nó đang khoẻ hay yếu.", "Let the app report how it is doing."),
      post("observability-stack-prometheus-grafana-loki-tempo-hay-efk", "Gom số liệu và log về một chỗ, team nhỏ thì cần tới đâu.", "Collect metrics and logs in one place, and how much a small team needs."),
      post("database-phan-3", "Đọc EXPLAIN, thêm đúng index, phân trang cho bảng lớn.", "Read EXPLAIN, add the right index, page through a big table."),
      post("explain-analyze-postgres-thuc-hanh", "Đo từng loại index trên dữ liệu thật của một hãng bay.", "Measure each kind of index on a real airline dataset."),
      post("jpa-persistence-context-va-n-plus-1", "Một trang mà bắn cả trăm câu SQL thì lỗi nằm ở đâu.", "Where it goes wrong when one page sends a hundred queries."),
      exercise("sua-ai-n-cong-1-truy-van", "Đếm số câu truy vấn, rồi kéo nó xuống.", "Count the queries, then bring the number down."),
      post("connection-pool-hikaricp", "Database rảnh mà request vẫn xếp hàng.", "The database is idle and requests still queue."),
      post("garbage-collector-g1-zgc-va-oom", "App khựng từng nhịp, hoặc chết vì hết bộ nhớ.", "The app pauses in bursts, or dies out of memory."),
    ],
  },
  {
    id: "redis",
    title: { vi: "Đỡ việc cho database bằng Redis", en: "Take load off the database with Redis" },
    outcome: { vi: "Đặt cache đúng chỗ, tính được database nhẹ đi bao nhiêu, và biết lúc nào nó trả dữ liệu cũ", en: "Put a cache where it helps, work out how much load it removes, and know when it serves old data" },
    why: {
      vi: "Index đã đủ mà cùng một báo cáo vẫn bị tính lại hàng nghìn lần. Lúc này cất sẵn kết quả mới đáng, vì cache nào cũng kèm nguy cơ dữ liệu cũ.",
      en: "The indexes are right and the same report is still computed thousands of times. Now keeping the result is worth it, because every cache can go stale.",
    },
    topic: "caching-redis",
    steps: [
      post("cache-aside-va-invalidation", "Đọc qua cache, và xoá nó lúc nào thì người dùng không thấy số cũ.", "Read through a cache, and when to clear it so nobody sees old numbers."),
      post("redis-cau-truc-du-lieu-thuc-te", "Bảng xếp hạng, giỏ hàng, đếm lượt xem: mỗi việc một kiểu dữ liệu.", "Leaderboards, carts, view counts: each needs its own type."),
      exercise("tu-viet-lru-cache", "Tự viết một cache nhỏ để biết bên trong nó bỏ dữ liệu nào trước.", "Write a small cache and see what it throws away first."),
      post("su-co-cache-avalanche-breakdown-penetration", "Cache hết hạn cùng lúc, database lãnh đủ.", "The cache expires all at once and the database takes the hit."),
      post("redis-distributed-lock-review", "Khoá giữa nhiều server, sáu chỗ hay viết sai.", "A lock across servers, and six ways to get it wrong."),
      post("rate-limiting-thuat-toan-va-redis", "Một người gọi quá nhiều thì chặn thế nào cho công bằng.", "Slow down a heavy caller without hurting the rest."),
      exercise("sua-ai-rate-limit-cua-so-truot", "Bộ giới hạn cho lọt gấp đôi ở ranh giới hai phút.", "A limiter that lets double through at the minute boundary."),
    ],
  },
  {
    id: "hang-doi",
    title: { vi: "Việc nào chờ được thì để hàng đợi làm", en: "Let a queue do the work that can wait" },
    outcome: { vi: "Tách việc gửi mail, trừ kho ra khỏi request, mất mạng giữa chừng vẫn không mất đơn và không làm hai lần", en: "Move emails and stock updates out of the request, and survive a crash without losing an order or doing it twice" },
    why: {
      vi: "Khách bấm đăng ký mà phải đứng chờ máy chủ email 10 giây. Đẩy việc đó ra sau thì nhanh, đổi lại phải lo tin bị giao hai lần.",
      en: "A user signs up and waits 10 seconds for a mail server. Pushing that work back is fast, and in exchange a message can arrive twice.",
    },
    topic: "messaging-kafka",
    steps: [
      post("message-broker-va-cach-chon", "Bốn chuyện mà gọi thẳng sang nhau không lo nổi.", "Four problems that direct calls cannot solve."),
      exercise("producer-consumer-blockingqueue", "Tự viết một hàng đợi nhỏ trước khi đụng tới Kafka.", "Write a small queue before you touch Kafka."),
      post("kafka-vs-rabbitmq-khi-nao-chon", "Hai bên khác nhau ở đâu, và việc của bạn hợp với bên nào.", "Where the two differ, and which one fits your job."),
      post("idempotency-trong-he-thong-phan-tan", "Tin tới hai lần mà tiền chỉ trừ một lần.", "The message arrives twice and the money moves once."),
      post("kafka-consumer-group-rebalance-va-liveness", "Thêm máy đọc cho nhanh, và vì sao cả nhóm bỗng đứng lại.", "Add readers to go faster, and why the whole group sometimes stops."),
      post("kafka-dual-write-exactly-once-va-thu-tu", "Lưu đơn xong mà chưa kịp gửi tin thì sao.", "The order is saved but the message never left."),
      post("rabbitmq-ack-prefetch-dlx-retry", "Tin lỗi thì thử lại mấy lần, rồi để vào đâu.", "How often to retry a bad message, and where it goes after."),
    ],
  },
  {
    id: "van-hanh",
    title: { vi: "Chạy production mà vẫn ngủ được", en: "Run production and still sleep" },
    outcome: { vi: "Ra bản mới giữa giờ không rớt request, hỏng thì quay lại bản cũ trong vài phút và viết được vì sao hỏng", en: "Release in working hours without dropping requests, roll back in minutes, and write down why it broke" },
    why: {
      vi: "Hệ thống giờ có thêm Redis, Kafka và bên thứ ba, thứ nào cũng có lúc chết. Biết chúng chết thì mình ra sao là việc của người đi làm lâu.",
      en: "Your system now leans on Redis, Kafka and other companies' APIs, and each of them will fail some day. Knowing what happens then is what experience looks like.",
    },
    topic: "devops",
    steps: [
      post("timeout-retry-va-circuit-breaker", "Bên thứ ba treo thì mình không treo theo.", "Their service hangs and yours doesn't."),
      post("chien-luoc-deploy-rolling-blue-green-canary", "Đổi bản mới mà khách đang mua hàng không biết.", "Swap versions while customers are checking out."),
      post("kubernetes-cho-backend-dev", "Pod không lên thì gõ lệnh gì, đọc chỗ nào.", "The pod won't start: what to type and where to look."),
      post("logging-tap-trung-elk-va-structured-log", "Ghi log sao cho nửa đêm tìm một cái ra ngay.", "Log so you can find it at 2 a.m."),
      post("distributed-tracing-opentelemetry", "Một request đi qua năm service, dừng lâu ở đâu.", "One request, five services: where did the time go."),
      post("tan-cong-web-va-owasp-top-10", "Người ta phá web bằng những cách nào, và mình chặn ra sao.", "How sites get attacked, and how to stop it."),
      post("xu-ly-su-co-va-postmortem", "Lúc cháy nhà ai làm gì, và viết lại sao cho không cháy nữa.", "Who does what during an outage, and the write-up that prevents the next one."),
    ],
  },
  {
    id: "thiet-ke",
    title: { vi: "Thiết kế hệ thống và quyết định cho cả nhóm", en: "Design systems and decide for a team" },
    outcome: { vi: "Từ một đề mơ hồ hỏi ra yêu cầu, tính ra con số, vẽ được hệ thống và nói rõ mình đánh đổi gì", en: "Turn a vague brief into requirements and numbers, draw the system, and say what you gave up" },
    why: {
      vi: "Tới đây bạn đã tự dùng từng món một. Thiết kế là ghép chúng lại vừa đủ, và giải thích được cho người khác vì sao không thêm nữa.",
      en: "By now you have used each piece yourself. Design is putting just enough of them together, and explaining why you stopped there.",
    },
    topic: "system-design",
    steps: [
      post("phong-van-system-design-quy-trinh-va-yeu-cau", "Bốn bước đi từ đề bài tới bản vẽ.", "Four steps from the brief to the drawing."),
      post("uoc-luong-back-of-the-envelope", "Tính nhẩm xem cần một máy hay một trăm máy.", "Work out on paper whether it takes one machine or a hundred."),
      post("thiet-ke-url-shortener", "Bài đầu tiên nên tự thiết kế từ đầu tới cuối.", "The first system to design end to end yourself."),
      post("replication-primary-replica-va-tach-doc-ghi", "Thêm bản sao để đọc, rồi đọc ra dữ liệu cũ.", "Add a replica for reads, then read old data from it."),
      post("sharding-chon-shard-key-va-resharding", "Một database hết chỗ thì chia theo cái gì.", "One database is full: what do you split it by."),
      post("microservices-ranh-gioi-service", "Khi nào nên tách service, và khi nào đừng.", "When to split a service, and when to leave it alone."),
      post("distributed-transaction-saga-2pc-outbox", "Tách rồi thì một đơn hàng nằm ở ba database.", "After the split, one order lives in three databases."),
      post("code-review-hieu-qua", "Đọc code của người khác, và của AI, sao cho ra lỗi thật.", "Review people's code, and AI's, and find what matters."),
      post("phan-tich-trade-off-nhu-senior", "Nói được mình bỏ cái gì để lấy cái gì.", "Say what you gave up and what you got for it."),
    ],
  },
];
