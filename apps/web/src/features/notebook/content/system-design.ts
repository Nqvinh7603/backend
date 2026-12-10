import type { Notebook } from "../types";

// Sổ tay System design: cache, hàng đợi, mở rộng, nhất quán. Bối cảnh service Spring Boot + Redis + Kafka/RabbitMQ + PostgreSQL.
// Luật độ dài ở types.ts.
export const systemDesign: Notebook = {
  id: "system-design",
  title: { vi: "System design", en: "System design" },
  summary: {
    vi: "Cache, hàng đợi, mở rộng hệ thống và nhất quán dữ liệu.",
    en: "Caching, queues, scaling and data consistency.",
  },
  priceVnd: 79_000,
  pages: [
    {
      id: "caching",
      title: { vi: "Cache", en: "Caching" },
      topics: ["caching-redis"],
      blocks: [
        {
          id: "why-cache",
          title: { vi: "Cache để làm gì", en: "Why cache" },
          key: {
            vi: "Cache giữ dữ liệu nóng gần app: đọc nhanh hơn, DB đỡ tải.",
            en: "A cache keeps hot data near the app: faster reads, less DB load.",
          },
          points: [
            {
              vi: "Hợp với dữ liệu đọc nhiều, ghi ít, chịu được hơi cũ.",
              en: "Fits data that is read often, written rarely, may be slightly stale.",
            },
          ],
          art: {
            kind: "layers",
            items: [
              {
                label: {
                  vi: "Caffeine (trong JVM)",
                  en: "Caffeine (in the JVM)",
                },
                note: {
                  vi: "nhanh nhất, mỗi instance một bản",
                  en: "fastest, one copy per instance",
                },
              },
              {
                label: "Redis",
                note: {
                  vi: "dùng chung, đi qua mạng",
                  en: "shared, over the network",
                },
              },
              {
                label: "PostgreSQL",
                note: { vi: "nguồn sự thật", en: "source of truth" },
              },
            ],
          },
        },
        {
          id: "cache-aside",
          title: "Cache-aside",
          key: {
            vi: "Cache-aside: đọc cache, trượt thì đọc DB rồi nạp lại cache.",
            en: "Cache-aside: read the cache; on a miss, read the DB and fill the cache.",
          },
          hook: {
            vi: "Nạp lười: chỉ thứ thật sự được đọc mới vào cache.",
            en: "Lazy loading: only what is actually read gets cached.",
          },
          points: [
            {
              vi: "App tự lo cache; `@Cacheable` của Spring chạy kiểu này.",
              en: "The app manages the cache; Spring's `@Cacheable` works this way.",
            },
          ],
          art: {
            kind: "flow",
            steps: ["GET key", "miss", { vi: "đọc DB", en: "read DB" }, { vi: "SET key + TTL", en: "SET key + TTL" }, { vi: "trả về", en: "return" }],
          },
        },
        {
          id: "write-strategies",
          title: { vi: "Ba cách ghi", en: "Three write strategies" },
          key: {
            vi: "Khác nhau ở thứ tự ghi: DB trước, ghi cả hai, hay cache trước.",
            en: "They differ in write order: DB first, both together, or cache first.",
          },
          points: [],
          art: {
            kind: "table",
            head: [
              { vi: "Mẫu", en: "Pattern" },
              { vi: "Khi ghi", en: "On write" },
              { vi: "Rủi ro", en: "Risk" },
            ],
            rows: [
              [
                "Cache-aside",
                { vi: "ghi DB, rồi xoá key", en: "write DB, then delete key" },
                {
                  vi: "đọc cũ ngắn khi có race",
                  en: "brief stale read on a race",
                },
              ],
              [
                "Write-through",
                {
                  vi: "ghi cache và DB đồng bộ",
                  en: "write cache and DB synchronously",
                },
                { vi: "ghi chậm hơn", en: "slower writes" },
              ],
              [
                "Write-behind",
                {
                  vi: "ghi cache, DB ghi sau theo lô",
                  en: "write cache, DB later in batches",
                },
                {
                  vi: "cache sập trước khi ghi DB là mất",
                  en: "a crash before the flush loses data",
                },
              ],
            ],
          },
        },
        {
          id: "invalidation",
          title: { vi: "Xoá cache khi ghi", en: "Invalidation on write" },
          key: {
            vi: "Khi ghi: cập nhật DB, commit xong mới xoá key; đừng set lại.",
            en: "On write: update the DB, delete the key after commit; don't set it.",
          },
          points: [
            {
              vi: "Set lại dễ bị ghi đè giá trị mới bằng cũ.",
              en: "Setting it races: an old value can overwrite a new one.",
            },
            {
              vi: "Xoá trước commit: request khác nạp lại bản cũ.",
              en: "Delete before commit: another request reloads the old row.",
            },
            {
              vi: "Race hiếm vẫn còn: TTL là lưới an toàn cuối.",
              en: "Rare races remain: TTL is the last safety net.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "@TransactionalEventListener(phase = AFTER_COMMIT)",
                note: { vi: "chạy sau commit", en: "runs after commit" },
              },
              {
                code: 'void evict(OrderChanged e) { redis.delete("order:" + e.id()); }',
              },
            ],
          },
        },
        {
          id: "ttl-jitter",
          title: { vi: "TTL và jitter", en: "TTL and jitter" },
          key: {
            vi: "Luôn đặt TTL, cộng jitter ngẫu nhiên để key không hết hạn cùng lúc.",
            en: "Always set a TTL, plus random jitter so keys don't expire together.",
          },
          points: [
            {
              vi: "TTL ngắn: tươi nhưng trượt nhiều; dài: nhanh nhưng cũ lâu.",
              en: "Short TTL: fresh but more misses; long: fast but stale longer.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "ttl = 600 + random(0, 60)",
                note: {
                  vi: "giây; rải đều thời điểm hết hạn",
                  en: "seconds; spreads expiry out",
                },
              },
            ],
          },
        },
        {
          id: "cache-failures",
          title: { vi: "Ba sự cố kinh điển", en: "Three classic failures" },
          key: {
            vi: "Stampede, avalanche, penetration: ba kiểu dồn tải về DB, chữa khác nhau.",
            en: "Stampede, avalanche, penetration: three ways load hits the DB, three cures.",
          },
          points: [
            {
              vi: "`@Cacheable(sync = true)` thường chỉ chặn trùng trong một instance.",
              en: "`@Cacheable(sync = true)` usually dedupes only within one instance.",
            },
          ],
          art: {
            kind: "table",
            head: [
              { vi: "Sự cố", en: "Failure" },
              { vi: "Là gì", en: "What" },
              { vi: "Chữa", en: "Cure" },
            ],
            rows: [
              [
                "Stampede",
                {
                  vi: "một key nóng hết hạn, nghìn request trượt",
                  en: "one hot key expires, thousands miss",
                },
                {
                  vi: "một request nạp lại (lock), làm mới sớm",
                  en: "one request reloads (lock), refresh early",
                },
              ],
              [
                "Avalanche",
                {
                  vi: "nhiều key hết hạn cùng lúc, hoặc Redis sập",
                  en: "many keys expire at once, or Redis dies",
                },
                {
                  vi: "TTL jitter, Redis HA, circuit breaker",
                  en: "TTL jitter, Redis HA, circuit breaker",
                },
              ],
              [
                "Penetration",
                {
                  vi: "hỏi key không tồn tại, luôn trượt",
                  en: "lookups for missing keys always miss",
                },
                {
                  vi: "cache giá trị rỗng TTL ngắn, Bloom filter",
                  en: "cache empty result briefly, Bloom filter",
                },
              ],
            ],
          },
        },
        {
          id: "redis-memory",
          title: { vi: "Redis đầy bộ nhớ", en: "When Redis is full" },
          key: {
            vi: "Dùng Redis làm cache: đặt maxmemory và chính sách xoá, ví dụ allkeys-lru.",
            en: "Using Redis as a cache: set maxmemory and an eviction policy like allkeys-lru.",
          },
          points: [
            {
              vi: "Mặc định `noeviction`: chạm maxmemory thì lệnh ghi báo lỗi.",
              en: "Default `noeviction`: at maxmemory, writes return errors.",
            },
            {
              vi: "Key quá lớn hoặc quá nóng làm nghẽn Redis đơn luồng.",
              en: "Big or very hot keys stall single-threaded Redis.",
            },
          ],
        },
        {
          id: "when-not",
          title: { vi: "Khi nào đừng cache", en: "When not to cache" },
          key: {
            vi: "Cache là bản sao có thể cũ: quyết định về tiền luôn đọc DB.",
            en: "A cache is a possibly stale copy: money decisions always read the DB.",
          },
          hook: {
            vi: "Hiển thị thì đọc cache, trừ tiền thì đọc DB.",
            en: "Display from cache; charge from the DB.",
          },
          points: [
            {
              vi: "Hit ratio thấp: cache chỉ thêm độ trễ và độ phức tạp.",
              en: "Low hit ratio: the cache only adds latency and complexity.",
            },
            {
              vi: "Chưa đo chậm ở đâu thì chưa cần cache.",
              en: "No measured bottleneck yet means no cache yet.",
            },
          ],
        },
      ],
      questions: [
        {
          q: {
            vi: "Cache-aside hoạt động thế nào?",
            en: "How does cache-aside work?",
          },
          a: {
            vi: "Đọc cache, trượt thì đọc DB rồi nạp; ghi thì cập nhật DB rồi xoá key.",
            en: "Read the cache, on a miss load from DB; on write update DB then delete the key.",
          },
          question: { topic: "caching-redis", slug: "cache-aside-pattern" },
        },
        {
          q: {
            vi: "Write-through và write-behind khác nhau thế nào?",
            en: "Write-through vs write-behind?",
          },
          a: {
            vi: "Write-through ghi DB đồng bộ; write-behind ghi DB sau, nhanh nhưng có thể mất.",
            en: "Write-through writes the DB synchronously; write-behind writes later, faster but can lose data.",
          },
          question: { topic: "caching-redis", slug: "cache-write-strategies" },
        },
        {
          q: {
            vi: "Chống cache avalanche và stampede thế nào?",
            en: "How do you prevent cache avalanche and stampede?",
          },
          a: {
            vi: "TTL có jitter, Redis HA; key nóng thì chỉ một request nạp lại.",
            en: "Jittered TTLs and Redis HA; for a hot key, let one request reload it.",
          },
          question: {
            topic: "caching-redis",
            slug: "cache-avalanche-breakdown",
          },
        },
      ],
      recall: [
        {
          vi: "Cache-aside: trượt thì đọc DB, nạp cache.",
          en: "Cache-aside: on a miss, load DB, fill cache.",
        },
        {
          vi: "Ghi: cập nhật DB, commit xong xoá key.",
          en: "Write: update DB, delete the key after commit.",
        },
        { vi: "Luôn có TTL, thêm jitter.", en: "Always a TTL, plus jitter." },
        {
          vi: "Key nóng hết hạn: một request nạp lại.",
          en: "Hot key expires: one request reloads.",
        },
        {
          vi: "Write-behind nhanh nhưng có thể mất dữ liệu.",
          en: "Write-behind is fast but can lose data.",
        },
        {
          vi: "Quyết định về tiền luôn đọc DB.",
          en: "Money decisions always read the DB.",
        },
      ],
    },
    {
      id: "queues",
      title: { vi: "Hàng đợi", en: "Queues" },
      topics: ["messaging-kafka"],
      blocks: [
        {
          id: "why-broker",
          title: { vi: "Vì sao cần broker", en: "Why a broker" },
          key: {
            vi: "Hàng đợi tách bên gửi khỏi bên xử lý: chạy bất đồng bộ, đỡ tải đỉnh.",
            en: "A queue decouples sender from worker: async processing, absorbs traffic peaks.",
          },
          points: [
            {
              vi: "Đổi lại: khó debug, dữ liệu nhất quán sau, thêm hạ tầng.",
              en: "The price: harder debugging, eventual consistency, more infrastructure.",
            },
          ],
          art: {
            kind: "flow",
            steps: ["producer", "broker", "consumer"],
          },
        },
        {
          id: "rabbit-vs-kafka",
          title: { vi: "RabbitMQ và Kafka", en: "RabbitMQ vs Kafka" },
          key: {
            vi: "RabbitMQ: hàng đợi, ack là xoá; Kafka: log bền, consumer tự giữ offset.",
            en: "RabbitMQ: a queue, ack deletes; Kafka: a durable log, consumers track offsets.",
          },
          points: [],
          art: {
            kind: "table",
            head: ["", "RabbitMQ", "Kafka"],
            rows: [
              [
                { vi: "Lấy tin", en: "Delivery" },
                {
                  vi: "broker đẩy tới consumer",
                  en: "broker pushes to consumers",
                },
                { vi: "consumer kéo (poll)", en: "consumers pull (poll)" },
              ],
              [
                { vi: "Đọc lại", en: "Replay" },
                {
                  vi: "queue thường: không, ack là xoá",
                  en: "classic queues: no, ack removes it",
                },
                {
                  vi: "có, tua offset trong thời hạn lưu",
                  en: "yes, seek offsets within retention",
                },
              ],
              [
                { vi: "Hợp với", en: "Fits" },
                {
                  vi: "task, định tuyến linh hoạt",
                  en: "tasks, flexible routing",
                },
                {
                  vi: "luồng sự kiện, throughput cao",
                  en: "event streams, high throughput",
                },
              ],
            ],
          },
        },
        {
          id: "delivery-semantics",
          title: { vi: "Đảm bảo giao tin", en: "Delivery semantics" },
          key: {
            vi: "Thực tế chọn at-least-once, rồi làm consumer idempotent.",
            en: "In practice: pick at-least-once, then make the consumer idempotent.",
          },
          hook: {
            vi: "Mất hay trùng? Chọn trùng, rồi khử trùng.",
            en: "Lose or duplicate? Duplicate, then dedupe.",
          },
          points: [],
          art: {
            kind: "table",
            head: [
              { vi: "Mức", en: "Level" },
              { vi: "Cách làm", en: "How" },
              { vi: "Hệ quả", en: "Effect" },
            ],
            rows: [
              [
                "At-most-once",
                {
                  vi: "commit offset rồi mới xử lý",
                  en: "commit offset, then process",
                },
                { vi: "có thể mất", en: "may lose" },
              ],
              [
                "At-least-once",
                {
                  vi: "xử lý xong mới commit / ack",
                  en: "process, then commit / ack",
                },
                { vi: "có thể trùng", en: "may duplicate" },
              ],
              [
                "Exactly-once",
                {
                  vi: "Kafka transaction: đọc-xử lý-ghi trong Kafka",
                  en: "Kafka transactions: read-process-write in Kafka",
                },
                {
                  vi: "ghi ra DB, email vẫn có thể trùng",
                  en: "DB writes, emails can still repeat",
                },
              ],
            ],
          },
        },
        {
          id: "idempotent-consumer",
          title: { vi: "Consumer idempotent", en: "Idempotent consumer" },
          key: {
            vi: "Nhận một tin hai lần, kết quả vẫn như nhận một lần.",
            en: "Receiving a message twice ends the same as receiving it once.",
          },
          points: [
            {
              vi: "Ghi id tin trong cùng transaction với thay đổi nghiệp vụ.",
              en: "Record the message id in the same transaction as the business change.",
            },
            {
              vi: "Hoặc dùng unique key nghiệp vụ, upsert, cập nhật theo version.",
              en: "Or use a business unique key, upsert, or a version check.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "INSERT INTO processed_msg(id) VALUES (?) ON CONFLICT DO NOTHING",
                note: { vi: "PostgreSQL", en: "PostgreSQL" },
              },
              {
                code: "if (inserted == 0) return;",
                note: { vi: "đã xử lý rồi, bỏ qua", en: "already done, skip" },
              },
            ],
          },
        },
        {
          id: "outbox",
          title: "Transactional outbox",
          key: {
            vi: "Outbox: ghi dữ liệu và sự kiện trong một transaction, relay gửi sau.",
            en: "Outbox: write data and event in one transaction; a relay publishes later.",
          },
          points: [
            {
              vi: "Tránh dual write: lưu DB xong, gửi Kafka lỗi thì mất.",
              en: "Avoids dual writes: DB saved, Kafka send fails, event lost.",
            },
            {
              vi: "Relay có thể gửi trùng: bên nhận phải idempotent.",
              en: "The relay can resend: consumers must be idempotent.",
            },
          ],
          art: {
            kind: "flow",
            steps: [{ vi: "tx: orders + outbox", en: "tx: orders + outbox" }, { vi: "relay (poll hoặc CDC)", en: "relay (poll or CDC)" }, "Kafka", "consumer"],
          },
        },
        {
          id: "ordering",
          title: { vi: "Thứ tự tin", en: "Ordering" },
          key: {
            vi: "Kafka chỉ giữ thứ tự trong một partition: cùng key thì cùng partition.",
            en: "Kafka orders only within a partition: same key, same partition.",
          },
          points: [
            {
              vi: "Chọn key theo thực thể cần thứ tự, ví dụ orderId.",
              en: "Key by the entity that needs order, e.g. orderId.",
            },
            {
              vi: "Mỗi partition một consumer trong group: song song tối đa = số partition.",
              en: "One consumer per partition in a group: parallelism caps at the partition count.",
            },
            {
              vi: "Tăng số partition: key có thể sang partition khác.",
              en: "Adding partitions can move a key to another partition.",
            },
          ],
        },
        {
          id: "retry-dlq",
          title: { vi: "Retry và DLQ", en: "Retry and DLQ" },
          key: {
            vi: "Tin lỗi mãi (poison pill): retry có giới hạn, rồi chuyển sang DLQ.",
            en: "A message that always fails (poison pill): bounded retries, then the DLQ.",
          },
          points: [
            {
              vi: "Lỗi tạm thì retry có backoff; lỗi dữ liệu thì DLQ ngay.",
              en: "Transient errors: retry with backoff; bad data: straight to the DLQ.",
            },
            {
              vi: "Spring Kafka: `DefaultErrorHandler` + `DeadLetterPublishingRecoverer`.",
              en: "Spring Kafka: `DefaultErrorHandler` + `DeadLetterPublishingRecoverer`.",
            },
            {
              vi: "Retry qua topic riêng không chặn, nhưng mất thứ tự.",
              en: "Retry topics don't block, but they break ordering.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "xử lý lỗi", en: "processing fails" },
              { vi: "retry + backoff", en: "retry + backoff" },
              { vi: "topic DLQ", en: "DLQ topic" },
              { vi: "cảnh báo, xem tay, replay", en: "alert, inspect, replay" },
            ],
          },
        },
        {
          id: "consumer-lag",
          title: "Consumer lag",
          key: {
            vi: "Lag tăng đều nghĩa là xử lý chậm hơn tốc độ ghi vào.",
            en: "Steadily growing lag means processing is slower than the write rate.",
          },
          points: [
            {
              vi: "Thêm consumer chỉ giúp đến khi bằng số partition.",
              en: "More consumers help only up to the partition count.",
            },
            {
              vi: "Xử lý quá `max.poll.interval.ms`: bị đá khỏi group, rebalance.",
              en: "Exceeding `max.poll.interval.ms`: kicked from the group, rebalance.",
            },
          ],
        },
      ],
      questions: [
        {
          q: {
            vi: "At-most, at-least, exactly-once khác nhau thế nào?",
            en: "At-most vs at-least vs exactly-once?",
          },
          a: {
            vi: "Khác ở commit trước hay sau xử lý; exactly-once của Kafka chỉ trong Kafka.",
            en: "Commit before or after processing; Kafka's exactly-once covers only Kafka.",
          },
          question: {
            topic: "messaging-kafka",
            slug: "messaging-delivery-semantics",
          },
        },
        {
          q: {
            vi: "Lưu DB rồi gửi Kafka sao cho không mất sự kiện?",
            en: "How do you save to the DB and publish without losing events?",
          },
          a: {
            vi: "Outbox: sự kiện vào bảng outbox cùng transaction, relay gửi sau.",
            en: "Outbox: the event goes in an outbox table in the same transaction; a relay sends it.",
          },
          question: {
            topic: "messaging-kafka",
            slug: "kafka-dual-write-outbox",
          },
        },
        {
          q: {
            vi: "Kafka đảm bảo thứ tự thế nào?",
            en: "How does Kafka guarantee ordering?",
          },
          a: {
            vi: "Chỉ trong một partition; cùng key thì vào cùng partition.",
            en: "Only within a partition; the same key lands in the same partition.",
          },
          question: {
            topic: "messaging-kafka",
            slug: "kafka-ordering-guarantees",
          },
        },
      ],
      recall: [
        {
          vi: "Mặc định: at-least-once + consumer idempotent.",
          en: "Default: at-least-once + idempotent consumer.",
        },
        {
          vi: "Exactly-once của Kafka chỉ trong Kafka.",
          en: "Kafka's exactly-once stays inside Kafka.",
        },
        {
          vi: "Outbox: dữ liệu và sự kiện chung transaction.",
          en: "Outbox: data and event share a transaction.",
        },
        {
          vi: "Thứ tự chỉ trong một partition, theo key.",
          en: "Order only within a partition, by key.",
        },
        {
          vi: "Lỗi mãi: retry giới hạn rồi DLQ.",
          en: "Always failing: bounded retries, then DLQ.",
        },
        {
          vi: "Song song tối đa bằng số partition.",
          en: "Parallelism caps at the partition count.",
        },
      ],
    },
    {
      id: "scaling",
      title: { vi: "Mở rộng hệ thống", en: "Scaling" },
      topics: ["system-design"],
      blocks: [
        {
          id: "up-vs-out",
          title: { vi: "Scale up và scale out", en: "Scale up vs scale out" },
          key: {
            vi: "Scale up: máy mạnh hơn; scale out: thêm máy sau load balancer.",
            en: "Scale up: a bigger machine; scale out: more machines behind a load balancer.",
          },
          points: [],
          art: {
            kind: "table",
            head: ["", { vi: "Ưu", en: "Pros" }, { vi: "Nhược", en: "Cons" }],
            rows: [
              [
                "Scale up",
                {
                  vi: "đơn giản, không đổi code",
                  en: "simple, no code change",
                },
                {
                  vi: "có trần, một điểm chết",
                  en: "hits a ceiling, single point of failure",
                },
              ],
              [
                "Scale out",
                {
                  vi: "thêm dần được, chịu lỗi tốt",
                  en: "grows step by step, tolerates failures",
                },
                {
                  vi: "cần stateless, vận hành phức tạp",
                  en: "needs statelessness, more ops",
                },
              ],
            ],
          },
        },
        {
          id: "stateless",
          title: "Stateless service",
          key: {
            vi: "Service stateless thì instance nào cũng xử lý được mọi request.",
            en: "With a stateless service, any instance can serve any request.",
          },
          hook: {
            vi: "Instance là gia súc, không phải thú cưng: chết thì thay.",
            en: "Instances are cattle, not pets: replace the dead ones.",
          },
          points: [
            {
              vi: "Session, file, cache cục bộ: chuyển ra Redis, S3.",
              en: "Sessions, files, local caches: move them to Redis, S3.",
            },
            {
              vi: "Sticky session: instance chết là mất phiên.",
              en: "Sticky sessions: an instance dies, sessions die.",
            },
          ],
        },
        {
          id: "load-balancer",
          title: "Load balancer",
          key: {
            vi: "Load balancer chia tải và loại instance hỏng nhờ health check.",
            en: "A load balancer spreads load and drops unhealthy instances via health checks.",
          },
          points: [
            {
              vi: "Thuật toán: round robin, least connections.",
              en: "Algorithms: round robin, least connections.",
            },
            {
              vi: "L4 theo IP và cổng; L7 theo path, header.",
              en: "L4 routes by IP and port; L7 by path, header.",
            },
          ],
          art: {
            kind: "flow",
            steps: ["client", "LB", "app 1 … n", "PostgreSQL"],
          },
        },
        {
          id: "bottleneck",
          title: {
            vi: "Nghẽn thường ở DB",
            en: "The DB is usually the bottleneck",
          },
          key: {
            vi: "Đo trước khi mở rộng: nghẽn thường ở DB, không ở app.",
            en: "Measure before scaling: the bottleneck is usually the DB, not the app.",
          },
          points: [
            {
              vi: "Pool × số instance phải dưới `max_connections` của DB.",
              en: "Pool size × instances must stay under the DB's `max_connections`.",
            },
          ],
          art: {
            kind: "flow",
            steps: [{ vi: "index, sửa query", en: "indexes, fix queries" }, "cache", "read replica", { vi: "partition, shard", en: "partition, shard" }],
          },
        },
        {
          id: "read-replicas",
          title: "Read replica",
          key: {
            vi: "Replica gánh đọc; mọi lệnh ghi vẫn vào một primary.",
            en: "Replicas take reads; every write still goes to one primary.",
          },
          points: [
            {
              vi: "Replication thường bất đồng bộ: replica trễ, đọc có thể cũ.",
              en: "Replication is usually async: replicas lag, reads may be stale.",
            },
            {
              vi: "Vừa ghi xong cần đọc lại: đọc từ primary.",
              en: "Reading right after your own write: read the primary.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "app ghi", en: "app writes" },
              "primary",
              { vi: "WAL (trễ)", en: "WAL (lag)" },
              { vi: "replica cho đọc", en: "replica serves reads" },
            ],
          },
        },
        {
          id: "sharding",
          title: "Sharding",
          key: {
            vi: "Sharding chia dữ liệu theo shard key ra nhiều DB, mỗi DB giữ một phần.",
            en: "Sharding splits data by a shard key across DBs, each holding a part.",
          },
          hook: {
            vi: "Shard là bước cuối: gần như không quay lại được.",
            en: "Sharding is the last step: there is hardly a way back.",
          },
          points: [
            {
              vi: "Key tốt: tải đều, query thường chỉ chạm một shard.",
              en: "A good key: even load, common queries hit one shard.",
            },
            {
              vi: "Join, transaction chéo shard rất đắt.",
              en: "Cross-shard joins and transactions are expensive.",
            },
            {
              vi: "Hash: tải đều, khó query khoảng; range: dễ có điểm nóng.",
              en: "Hash: even, poor range queries; range: prone to hot spots.",
            },
          ],
        },
        {
          id: "spikes",
          title: { vi: "Đỡ tải đột biến", en: "Absorbing spikes" },
          key: {
            vi: "Autoscale cần vài phút; rate limit và hàng đợi đỡ cú đỉnh trước.",
            en: "Autoscaling takes minutes; rate limits and queues absorb the spike first.",
          },
          points: [
            {
              vi: "Rate limit trả 429 thay vì sập cả hệ thống.",
              en: "Rate limits return 429 instead of taking everything down.",
            },
            {
              vi: "Việc chậm đẩy vào hàng đợi, trả 202 Accepted.",
              en: "Push slow work to a queue, return 202 Accepted.",
            },
          ],
        },
      ],
      questions: [
        {
          q: {
            vi: "Scale up và scale out khác nhau thế nào?",
            en: "Scale up vs scale out?",
          },
          a: {
            vi: "Up là máy mạnh hơn, có trần; out là thêm máy, cần stateless.",
            en: "Up is a bigger machine with a ceiling; out adds machines and needs statelessness.",
          },
          question: { topic: "system-design", slug: "scale-up-vs-scale-out" },
        },
        {
          q: {
            vi: "Vừa ghi xong đọc từ replica không thấy, vì sao?",
            en: "Why can't I read my write from a replica?",
          },
          a: {
            vi: "Replication bất đồng bộ nên replica trễ; đọc sau ghi thì đọc primary.",
            en: "Async replication lags; read your own writes from the primary.",
          },
          question: {
            topic: "data-modeling",
            slug: "primary-replica-replication-lag",
          },
        },
        {
          q: {
            vi: "Chọn shard key thế nào?",
            en: "How do you choose a shard key?",
          },
          a: {
            vi: "Tải đều, và query phổ biến chỉ cần một shard.",
            en: "Even load, and common queries need only one shard.",
          },
          question: {
            topic: "data-modeling",
            slug: "shard-key-selection-cross-shard-queries",
          },
        },
      ],
      recall: [
        {
          vi: "Scale up có trần; scale out cần stateless.",
          en: "Scale up has a ceiling; scale out needs statelessness.",
        },
        {
          vi: "State ra Redis, S3; instance thay được.",
          en: "State to Redis, S3; instances are replaceable.",
        },
        {
          vi: "Nghẽn thường ở DB: index, cache, replica.",
          en: "DB is the usual bottleneck: index, cache, replica.",
        },
        {
          vi: "Replica trễ: vừa ghi thì đọc primary.",
          en: "Replicas lag: after a write, read the primary.",
        },
        {
          vi: "Shard key: tải đều, query một shard.",
          en: "Shard key: even load, one-shard queries.",
        },
        {
          vi: "Đột biến: rate limit, hàng đợi, autoscale.",
          en: "Spikes: rate limits, queues, autoscaling.",
        },
      ],
    },
    {
      id: "consistency",
      title: { vi: "Nhất quán dữ liệu", en: "Consistency" },
      topics: ["microservices", "system-design"],
      blocks: [
        {
          id: "strong-vs-eventual",
          title: { vi: "Strong và eventual", en: "Strong vs eventual" },
          key: {
            vi: "Strong: đọc luôn thấy ghi mới nhất; eventual: các bản sao khớp sau một lúc.",
            en: "Strong: reads always see the latest write; eventual: replicas converge after a while.",
          },
          points: [],
          art: {
            kind: "table",
            head: ["", { vi: "Đổi lại", en: "Cost" }, { vi: "Dùng cho", en: "Use for" }],
            rows: [
              [
                "Strong",
                {
                  vi: "chậm hơn, kém sẵn sàng khi chia mạng",
                  en: "slower, less available under partitions",
                },
                { vi: "số dư, giữ chỗ", en: "balances, reservations" },
              ],
              [
                "Eventual",
                { vi: "có thể đọc thấy bản cũ", en: "reads may be stale" },
                {
                  vi: "feed, lượt like, search",
                  en: "feeds, like counts, search",
                },
              ],
            ],
          },
        },
        {
          id: "cap",
          title: "CAP",
          key: {
            vi: "CAP: khi mạng bị chia cắt (P), phải chọn C hoặc A.",
            en: "CAP: during a network partition (P), choose C or A.",
          },
          points: [
            {
              vi: "P không phải lựa chọn: hệ phân tán phải chịu chia mạng.",
              en: "P is not optional: distributed systems must tolerate partitions.",
            },
            {
              vi: "Chọn C: từ chối bớt request; A: vẫn trả, có thể cũ.",
              en: "Choose C: refuse some requests; choose A: answer, maybe stale.",
            },
            {
              vi: "C của CAP là linearizability, khác C của ACID.",
              en: "CAP's C is linearizability, not ACID's C.",
            },
          ],
        },
        {
          id: "pacelc",
          title: "PACELC",
          key: {
            vi: "PACELC: có P thì chọn A hay C; còn lại (E) chọn L hay C.",
            en: "PACELC: if Partitioned, A or C; Else, Latency or Consistency.",
          },
          hook: {
            vi: "CAP nói lúc sự cố; PACELC nói cả ngày thường.",
            en: "CAP covers failures; PACELC covers normal days too.",
          },
          points: [
            {
              vi: "Nhiều DB chỉnh được mức nhất quán: phân loại tuỳ cấu hình.",
              en: "Many DBs tune consistency per query: the label depends on config.",
            },
          ],
          art: {
            kind: "table",
            head: [
              { vi: "Kiểu", en: "Type" },
              { vi: "Ví dụ (mặc định)", en: "Example (defaults)" },
            ],
            rows: [
              ["PA/EL", "Cassandra, DynamoDB"],
              ["PC/EC", "HBase, Spanner"],
            ],
          },
        },
        {
          id: "two-pc",
          title: "Two-phase commit (2PC)",
          key: {
            vi: "2PC: coordinator hỏi prepare mọi bên; tất cả đồng ý mới commit.",
            en: "2PC: the coordinator asks everyone to prepare; commit only if all agree.",
          },
          points: [
            {
              vi: "Giữ khoá suốt hai pha: chậm; coordinator chết thì các bên treo.",
              en: "Locks held across both phases: slow; a dead coordinator blocks everyone.",
            },
            {
              vi: "Broker và REST API thường không tham gia được XA.",
              en: "Brokers and REST APIs usually can't join XA.",
            },
          ],
          art: {
            kind: "flow",
            steps: ["coordinator", { vi: "prepare A, B", en: "prepare A, B" }, { vi: "tất cả yes", en: "all yes" }, "commit A, B"],
          },
        },
        {
          id: "saga",
          title: "Saga",
          key: {
            vi: "Saga: chuỗi transaction cục bộ; bước sau lỗi thì chạy bước bù ngược lại.",
            en: "Saga: a chain of local transactions; on failure, run compensations backwards.",
          },
          points: [
            {
              vi: "Không cô lập: bên khác thấy trạng thái giữa chừng (PENDING).",
              en: "No isolation: others see in-between states (PENDING).",
            },
            {
              vi: "Bước bù phải idempotent, retry được đến khi xong.",
              en: "Compensations must be idempotent and retried until done.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "tạo đơn", en: "create order" },
              { vi: "trừ tiền", en: "charge" },
              { vi: "giữ hàng: lỗi", en: "reserve stock: fails" },
              { vi: "hoàn tiền", en: "refund" },
              { vi: "huỷ đơn", en: "cancel order" },
            ],
          },
        },
        {
          id: "saga-styles",
          title: {
            vi: "Orchestration và choreography",
            en: "Orchestration vs choreography",
          },
          key: {
            vi: "Orchestration có nhạc trưởng ra lệnh; choreography các service tự nghe sự kiện.",
            en: "Orchestration has a conductor giving orders; in choreography services react to events.",
          },
          points: [],
          art: {
            kind: "table",
            head: ["", { vi: "Ưu", en: "Pros" }, { vi: "Nhược", en: "Cons" }],
            rows: [
              [
                "Orchestration",
                {
                  vi: "luồng rõ ở một chỗ, dễ theo dõi",
                  en: "flow in one place, easy to trace",
                },
                {
                  vi: "orchestrator ôm nhiều logic",
                  en: "the orchestrator grows heavy",
                },
              ],
              [
                "Choreography",
                {
                  vi: "lỏng, ít service trung tâm",
                  en: "loose, no central service",
                },
                {
                  vi: "khó nhìn toàn luồng, dễ vòng lặp",
                  en: "hard to see the whole flow, cycles",
                },
              ],
            ],
          },
        },
        {
          id: "in-practice",
          title: {
            vi: "Nhất quán trong thực tế",
            en: "Consistency in practice",
          },
          key: {
            vi: "Eventual an toàn nhờ outbox, consumer idempotent và đối soát định kỳ.",
            en: "Eventual consistency stays safe with outbox, idempotent consumers and reconciliation.",
          },
          points: [
            {
              vi: "Idempotency key cho API ghi: retry không trừ tiền hai lần.",
              en: "Idempotency keys on write APIs: retries never charge twice.",
            },
            {
              vi: "Job đối soát bắt các lệch còn sót.",
              en: "A reconciliation job catches leftover mismatches.",
            },
          ],
        },
      ],
      questions: [
        {
          q: { vi: "Giải thích định lý CAP?", en: "Explain the CAP theorem." },
          a: {
            vi: "Khi chia mạng, chọn nhất quán (từ chối) hoặc sẵn sàng (trả bản có thể cũ).",
            en: "Under a partition, choose consistency (refuse) or availability (maybe stale answers).",
          },
          question: {
            topic: "system-design",
            slug: "cap-theorem-in-system-design",
          },
        },
        {
          q: {
            vi: "Vì sao microservices ít dùng 2PC?",
            en: "Why do microservices avoid 2PC?",
          },
          a: {
            vi: "Khoá lâu, coordinator là điểm treo, broker và API không hỗ trợ XA.",
            en: "Long locks, a blocking coordinator, and brokers and APIs lack XA.",
          },
          question: {
            topic: "microservices",
            slug: "two-phase-commit-drawbacks",
          },
        },
        {
          q: {
            vi: "Saga orchestration hay choreography?",
            en: "Saga orchestration or choreography?",
          },
          a: {
            vi: "Luồng nhiều bước, cần theo dõi: orchestration; luồng ngắn, lỏng: choreography.",
            en: "Long, traceable flows: orchestration; short, loose flows: choreography.",
          },
          question: {
            topic: "microservices",
            slug: "saga-orchestration-vs-choreography",
          },
        },
      ],
      recall: [
        {
          vi: "Strong: luôn đọc thấy bản mới nhất.",
          en: "Strong: always read the latest write.",
        },
        {
          vi: "CAP: chia mạng thì chọn C hoặc A.",
          en: "CAP: under a partition, C or A.",
        },
        {
          vi: "PACELC: ngày thường chọn độ trễ hay nhất quán.",
          en: "PACELC: normally, latency or consistency.",
        },
        {
          vi: "2PC: khoá lâu, coordinator chết thì treo.",
          en: "2PC: long locks, blocks if coordinator dies.",
        },
        {
          vi: "Saga: transaction cục bộ cộng bước bù.",
          en: "Saga: local transactions plus compensations.",
        },
        {
          vi: "Bước bù và consumer phải idempotent.",
          en: "Compensations and consumers must be idempotent.",
        },
      ],
    },
  ],
};
