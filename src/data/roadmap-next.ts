// Phần sau của lộ trình (/roadmap/, chặng 8 tới 13): học khi đã có một API đang chạy. Tên chặng là tên kỹ thuật người học đọc là biết học gì
// (chủ dự án chốt 28/12/2026), không viết kiểu ví von: đa luồng, giám sát, cache, message queue, vận hành, thiết kế hệ thống. Bài học
// "hoc-tiep-gi" (cuối chặng 7) kể cùng thứ tự này; đổi ở đây thì đổi cả ở đó.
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
    title: { vi: "Đa luồng và transaction", en: "Concurrency and transactions" },
    outcome: { vi: "Tìm và sửa được race condition, deadlock, chọn được loại lock phù hợp", en: "Find and fix race conditions and deadlocks, and choose the right kind of lock" },
    why: {
      vi: "Chặng này học về đa luồng: thread, lock và cách tránh race condition. Ví dụ hay gặp là số dư còn 100.000đ, hai request cùng rút 80.000đ và cả hai đều thành công.",
      en: "This stage covers concurrency: threads, locks and how to avoid race conditions. A common example: the balance is 100,000, two requests each withdraw 80,000, and both succeed.",
    },
    topic: "concurrency",
    steps: [
      post("thread-va-concurrency-co-ban", "Tạo và chạy thread, hiểu thứ tự chạy của các thread.", "Create and run threads, and see in what order they run."),
      post("race-condition-volatile-deadlock", "Ba lỗi đa luồng hay gặp và cách sửa từng lỗi.", "Three common threading bugs and how to fix each one."),
      exercise("sua-ai-mat-cap-nhat-so-du", "Sửa đoạn code cập nhật số dư bị sai khi nhiều request chạy cùng lúc.", "Fix a balance update that goes wrong when requests run together."),
      post("executorservice-va-virtual-thread", "Dùng thread pool, cách chọn số thread, khi nào dùng virtual thread.", "Use a thread pool, choose its size, and know when to use virtual threads."),
      post("transaction-isolation-locking", "Các mức isolation và cách khoá dòng trong database.", "Isolation levels and row locks in the database."),
      post("optimistic-va-pessimistic-locking", "So sánh hai cách khoá qua ví dụ đặt vé, có số đo.", "Compare the two kinds of lock on a ticket sale, with measurements."),
      exercise("sua-ai-deadlock-chuyen-tien", "Sửa deadlock khi hai người chuyển tiền cho nhau cùng lúc.", "Fix the deadlock when two people send each other money."),
    ],
  },
  {
    id: "do-roi-moi-lam-nhanh",
    title: { vi: "Giám sát và tối ưu hiệu năng", en: "Monitoring and performance" },
    outcome: { vi: "Tìm được API chậm, câu SQL gây chậm và thêm đúng index", en: "Find the slow endpoint, the query behind it, and add the right index" },
    why: {
      vi: "Khi người dùng báo web chậm, cần có số đo để biết chậm ở đâu. Nguyên nhân thường gặp là câu SQL thiếu index hoặc bị gọi lặp lại quá nhiều lần.",
      en: "When users say the site is slow, you need numbers to know where. The usual causes are a query without an index and a query that runs too many times.",
    },
    topic: "sql-queries",
    steps: [
      post("spring-boot-actuator-va-giam-sat-production", "Bật health check và số đo cho ứng dụng Spring Boot.", "Turn on health checks and metrics in a Spring Boot app."),
      post("observability-stack-prometheus-grafana-loki-tempo-hay-efk", "Chọn bộ công cụ giám sát phù hợp với quy mô team.", "Choose monitoring tools that fit the size of your team."),
      post("database-phan-3", "Đọc EXPLAIN, thêm đúng index, phân trang cho bảng lớn.", "Read EXPLAIN, add the right index, page through a big table."),
      post("explain-analyze-postgres-thuc-hanh", "Thực hành EXPLAIN ANALYZE với từng loại index trên dữ liệu của một hãng bay.", "Practise EXPLAIN ANALYZE with each kind of index on an airline dataset."),
      post("jpa-persistence-context-va-n-plus-1", "Hiểu persistence context và cách sửa lỗi N+1.", "Understand the persistence context and fix the N+1 problem."),
      exercise("sua-ai-n-cong-1-truy-van", "Đếm số câu SQL và sửa code để giảm xuống.", "Count the queries and change the code to run fewer."),
      post("connection-pool-hikaricp", "Cấu hình connection pool và xử lý khi hết connection.", "Configure the connection pool and handle running out of connections."),
      post("garbage-collector-g1-zgc-va-oom", "Chọn garbage collector và tìm nguyên nhân OutOfMemoryError.", "Choose a garbage collector and find the cause of an OutOfMemoryError."),
    ],
  },
  {
    id: "redis",
    title: { vi: "Cache với Redis", en: "Caching with Redis" },
    outcome: { vi: "Biết dữ liệu nào nên cache, khi nào phải xoá cache, xử lý được khi nhiều key hết hạn cùng lúc", en: "Know what to cache, when to invalidate it, and what to do when many keys expire at once" },
    why: {
      vi: "Có những câu SQL đã tối ưu nhưng vẫn chạy hàng nghìn lần cho cùng một kết quả. Lưu kết quả đó vào Redis giúp giảm tải cho database, nhưng phải biết cách tránh trả về dữ liệu cũ.",
      en: "Some queries are already tuned but still run thousands of times for the same result. Storing that result in Redis takes load off the database, but you have to avoid serving stale data.",
    },
    topic: "caching-redis",
    steps: [
      post("cache-aside-va-invalidation", "Cách đọc qua cache và thời điểm xoá cache khi dữ liệu thay đổi.", "Read through a cache, and when to clear it after data changes."),
      post("redis-cau-truc-du-lieu-thuc-te", "Chọn kiểu dữ liệu Redis cho bảng xếp hạng, giỏ hàng, đếm lượt xem.", "Choose the Redis type for leaderboards, carts and view counts."),
      exercise("tu-viet-lru-cache", "Tự viết LRU cache để hiểu cách cache loại bỏ dữ liệu.", "Write an LRU cache to see how a cache evicts data."),
      post("su-co-cache-avalanche-breakdown-penetration", "Ba sự cố cache hay gặp và cách phòng tránh.", "Three common cache failures and how to prevent them."),
      post("redis-distributed-lock-review", "Khoá giữa nhiều server và sáu lỗi hay gặp khi tự viết.", "Lock across servers, and six common mistakes."),
      post("rate-limiting-thuat-toan-va-redis", "Các thuật toán giới hạn số request và cách làm bằng Redis.", "Rate limiting algorithms and how to build one with Redis."),
      exercise("sua-ai-rate-limit-cua-so-truot", "Sửa bộ giới hạn request bị cho qua gấp đôi ở thời điểm chuyển phút.", "Fix a rate limiter that lets double through when the minute changes."),
    ],
  },
  {
    id: "hang-doi",
    title: { vi: "Message queue: Kafka và RabbitMQ", en: "Message queues: Kafka and RabbitMQ" },
    outcome: { vi: "Gửi mail, trừ kho bất đồng bộ qua queue mà không mất message và không xử lý trùng", en: "Send emails and update stock through a queue without losing or repeating a message" },
    why: {
      vi: "Nếu API đăng ký phải đợi gửi mail xong mới trả lời, người dùng cũng phải đợi theo. Đưa việc gửi mail vào queue thì API trả lời ngay, nhưng phải xử lý trường hợp một message đến hai lần.",
      en: "If sign-up waits for the email to be sent, the user waits too. With a queue the API answers at once, but you have to handle a message that arrives twice.",
    },
    topic: "messaging-kafka",
    steps: [
      post("message-broker-va-cach-chon", "Message broker dùng để làm gì và cách chọn.", "What a message broker is for and how to choose one."),
      exercise("producer-consumer-blockingqueue", "Tự viết producer, consumer bằng BlockingQueue trước khi học Kafka.", "Write a producer and consumer with BlockingQueue before learning Kafka."),
      post("kafka-vs-rabbitmq-khi-nao-chon", "So sánh Kafka với RabbitMQ và cách chọn theo bài toán.", "Compare Kafka with RabbitMQ and choose by the problem."),
      post("idempotency-trong-he-thong-phan-tan", "Xử lý message trùng để không trừ tiền hai lần.", "Handle duplicate messages so money is never taken twice."),
      post("kafka-consumer-group-rebalance-va-liveness", "Consumer group chia việc thế nào và vì sao bị rebalance.", "How a consumer group splits work and why it rebalances."),
      post("kafka-dual-write-exactly-once-va-thu-tu", "Lưu database xong nhưng gửi message lỗi thì xử lý thế nào.", "What to do when the row is saved but the message fails to send."),
      post("rabbitmq-ack-prefetch-dlx-retry", "Cách retry message lỗi và chuyển vào dead letter queue.", "Retry a failed message, then move it to a dead letter queue."),
    ],
  },
  {
    id: "van-hanh",
    title: { vi: "Vận hành production", en: "Running in production" },
    outcome: { vi: "Deploy không gián đoạn, rollback khi bản mới lỗi, tra được log và trace khi có sự cố", en: "Deploy without downtime, roll back a bad release, and use logs and traces during an incident" },
    why: {
      vi: "Redis, Kafka hay API của bên thứ ba đều có lúc lỗi. Chặng này học cách giữ hệ thống chạy khi một phần bị lỗi, và cách tìm nguyên nhân.",
      en: "Redis, Kafka and third-party APIs all fail sometimes. This stage is about keeping the system up when one part fails, and finding out why it did.",
    },
    topic: "devops",
    steps: [
      post("timeout-retry-va-circuit-breaker", "Giữ API vẫn trả lời khi bên thứ ba bị lỗi.", "Keep your API answering when a third party fails."),
      post("chien-luoc-deploy-rolling-blue-green-canary", "Ba cách deploy không gián đoạn và khi nào dùng cách nào.", "Three ways to deploy without downtime and when to use each."),
      post("kubernetes-cho-backend-dev", "Khái niệm cần biết và các lệnh tìm lỗi khi pod không chạy.", "The concepts you need and the commands for a pod that won't start."),
      post("logging-tap-trung-elk-va-structured-log", "Ghi log có cấu trúc và tìm log của nhiều server ở một nơi.", "Write structured logs and search all servers in one place."),
      post("distributed-tracing-opentelemetry", "Theo dõi một request qua nhiều service để biết chậm ở đâu.", "Follow one request across services to find the slow part."),
      post("tan-cong-web-va-owasp-top-10", "Các kiểu tấn công web phổ biến và cách phòng chống.", "Common web attacks and how to defend against them."),
      post("xu-ly-su-co-va-postmortem", "Các bước xử lý sự cố và cách viết postmortem.", "The steps for handling an incident and writing the postmortem."),
    ],
  },
  {
    id: "thiet-ke",
    title: { vi: "Thiết kế hệ thống", en: "System design" },
    outcome: { vi: "Làm được một bài system design: hỏi yêu cầu, ước lượng tải, vẽ kiến trúc và giải thích lựa chọn", en: "Work through a system design question: requirements, load estimates, architecture and reasons" },
    why: {
      vi: "Chặng này kết hợp cache, queue và index đã học để giải một bài toán lớn. Đây cũng là dạng câu hỏi thường gặp ở vòng phỏng vấn Senior.",
      en: "This stage combines the caches, queues and indexes you have learned to solve a bigger problem. Senior interviews often ask this kind of question.",
    },
    topic: "system-design",
    steps: [
      post("phong-van-system-design-quy-trinh-va-yeu-cau", "Bốn bước làm một bài system design.", "The four steps of a system design answer."),
      post("uoc-luong-back-of-the-envelope", "Ước lượng số request, dung lượng và số server cần có.", "Estimate requests, storage and the number of servers."),
      post("thiet-ke-url-shortener", "Bài system design cơ bản, nên làm đầu tiên.", "A basic system design problem, a good first one."),
      post("replication-primary-replica-va-tach-doc-ghi", "Tách đọc ghi bằng replica và xử lý độ trễ dữ liệu.", "Split reads and writes with a replica and handle its lag."),
      post("sharding-chon-shard-key-va-resharding", "Chia dữ liệu ra nhiều database và cách chọn shard key.", "Split data across databases and choose the shard key."),
      post("microservices-ranh-gioi-service", "Khi nào nên tách microservice và chia ranh giới thế nào.", "When to split out a microservice and where to draw the line."),
      post("distributed-transaction-saga-2pc-outbox", "Giữ dữ liệu nhất quán khi một đơn hàng nằm ở nhiều service.", "Keep data consistent when one order spans several services."),
      post("code-review-hieu-qua", "Cách review code của đồng nghiệp và code do AI viết.", "How to review a colleague's code and code written by AI."),
      post("phan-tich-trade-off-nhu-senior", "Cách so sánh các phương án và giải thích lựa chọn.", "Compare options and explain your choice."),
    ],
  },
];
