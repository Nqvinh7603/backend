import type { Notebook } from "../types";

// Sổ tay System design: cache, hàng đợi, mở rộng, nhất quán. Bối cảnh service Spring Boot + Redis + Kafka/RabbitMQ + PostgreSQL.
// Luật độ dài ở types.ts.
export const systemDesign: Notebook = {
  id: "system-design",
  title: { vi: "System design", en: "System design" },
  summary: {
    vi: "Cache với Redis, message queue, mở rộng hệ thống và nhất quán dữ liệu.",
    en: "Caching with Redis, message queues, scaling and data consistency.",
  },
  priceVnd: 19_000,
  pages: [
    {
      id: "caching",
      title: { vi: "Cache với Redis và Caffeine", en: "Caching with Redis and Caffeine" },
      topics: ["caching-redis"],
      blocks: [
        {
          id: "why-cache",
          title: { vi: "Cache giúp đọc nhanh và giảm tải database", en: "Caching speeds up reads and offloads the database" },
          key: {
            vi: "Cache giữ dữ liệu hay đọc ở nơi nhanh hơn, nhờ đó giảm tải cho database.",
            en: "A cache keeps frequently read data somewhere faster, which takes load off the database.",
          },
          points: [
            {
              vi: "Hợp với dữ liệu đọc nhiều, ghi ít và được phép cũ.",
              en: "It fits data that is read often, written rarely and allowed to be stale.",
            },
            {
              vi: "Mỗi instance có Caffeine riêng, nên dữ liệu có thể lệch nhau.",
              en: "Each instance has its own Caffeine cache, so instances can disagree.",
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
                note: { vi: "dữ liệu gốc, luôn đúng nhất", en: "source of truth" },
              },
            ],
          },
        },
        {
          id: "cache-aside",
          title: { vi: "Đọc dữ liệu theo mẫu cache-aside", en: "Reading data with cache-aside" },
          key: {
            vi: "Với cache-aside, app đọc cache trước; không có thì đọc DB rồi lưu vào cache.",
            en: "With cache-aside, the app reads the cache first; on a miss it reads the DB and fills the cache.",
          },
          hook: {
            vi: "Với read-through thì thư viện cache tự đọc DB; với cache-aside thì code của app đọc.",
            en: "In read-through the cache library loads from the DB; in cache-aside your application code does.",
          },
          points: [
            {
              vi: "`@Cacheable` của Spring làm sẵn các bước này cho một method.",
              en: "Spring's `@Cacheable` runs these steps for you around a method.",
            },
            {
              vi: "Lần đọc đầu tiên luôn chậm vì cache chưa có dữ liệu.",
              en: "The first read is always slow because the cache is still empty.",
            },
          ],
          art: {
            kind: "flow",
            steps: ["GET key", { vi: "không có (miss)", en: "miss" }, { vi: "đọc DB", en: "read DB" }, "SET key + TTL", { vi: "trả kết quả", en: "return the result" }],
          },
        },
        {
          id: "write-strategies",
          title: { vi: "So sánh cache-aside, write-through và write-behind", en: "Cache-aside vs write-through vs write-behind" },
          key: {
            vi: "Ba cách khác nhau ở chỗ DB được ghi trước, cùng lúc hay ghi sau.",
            en: "The three differ in whether the DB is written first, together with the cache, or later.",
          },
          points: [
            {
              vi: "Web thường chọn cache-aside vì cache lỗi vẫn đọc được DB.",
              en: "Web apps usually pick cache-aside: if the cache fails, the DB still answers.",
            },
          ],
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
                  vi: "gặp race thì cache giữ bản cũ tới hết TTL",
                  en: "a race can leave a stale value until the TTL ends",
                },
              ],
              [
                "Write-through",
                {
                  vi: "ghi cache và DB đồng bộ",
                  en: "write cache and DB synchronously",
                },
                { vi: "mỗi lần ghi chậm hơn", en: "every write is slower" },
              ],
              [
                "Write-behind",
                {
                  vi: "ghi cache, DB ghi sau theo lô",
                  en: "write cache, DB later in batches",
                },
                {
                  vi: "cache sập trước khi ghi DB thì mất dữ liệu",
                  en: "a cache crash before the DB write loses data",
                },
              ],
            ],
          },
        },
        {
          id: "invalidation",
          title: { vi: "Xoá key cache sau khi transaction commit", en: "Deleting the cache key after commit" },
          key: {
            vi: "Khi dữ liệu đổi, em cập nhật DB, đợi commit xong rồi xoá key trong cache.",
            en: "When data changes, I update the DB, wait for the commit, then delete the cache key.",
          },
          points: [
            {
              vi: "Nếu SET lại, giá trị cũ có thể đè giá trị mới.",
              en: "If you SET the key instead, an old value can overwrite a newer one.",
            },
            {
              vi: "Xoá trước commit thì request khác nạp lại dữ liệu cũ.",
              en: "Delete before the commit and another request reloads the old row.",
            },
            {
              vi: "Vẫn đặt TTL để dữ liệu cũ sót lại tự hết hạn.",
              en: "Still set a TTL so any stale value left behind expires by itself.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "@TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)",
                note: { vi: "chỉ chạy khi đã commit", en: "runs only after the commit" },
              },
              {
                code: 'void evict(OrderChanged e) { redis.delete("order:" + e.id()); }',
              },
            ],
          },
        },
        {
          id: "ttl-jitter",
          title: { vi: "Đặt TTL và cộng thêm jitter", en: "Setting a TTL with jitter" },
          key: {
            vi: "Em đặt TTL kèm thời gian ngẫu nhiên để các key không hết hạn cùng lúc.",
            en: "I set a TTL on every key and add a random amount so keys don't all expire together.",
          },
          points: [
            {
              vi: "TTL ngắn thì dữ liệu mới hơn nhưng phải đọc DB nhiều.",
              en: "A short TTL keeps data fresher but sends more reads to the DB.",
            },
            {
              vi: "Chọn TTL theo thời gian nghiệp vụ chấp nhận dữ liệu cũ.",
              en: "Choose the TTL by how long the business can accept stale data.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "ttl = 600 + random(0, 60)",
                note: {
                  vi: "đơn vị giây, mỗi key hết hạn một lúc khác nhau",
                  en: "in seconds; keys expire at different moments",
                },
              },
            ],
          },
        },
        {
          id: "cache-failures",
          title: { vi: "Cache stampede, avalanche và penetration", en: "Cache stampede, avalanche and penetration" },
          key: {
            vi: "Cả ba đều dồn request về DB, nhưng nguyên nhân và cách xử lý khác nhau.",
            en: "All three send a flood of requests to the DB, but the causes and fixes differ.",
          },
          points: [
            {
              vi: "`@Cacheable(sync = true)` thường chỉ khoá trong một instance.",
              en: "`@Cacheable(sync = true)` usually locks only within one instance.",
            },
            {
              vi: "Nhiều instance thì cần khoá chung, ví dụ `SET NX` trên Redis.",
              en: "Across instances you need a shared lock, such as `SET NX` in Redis.",
            },
          ],
          art: {
            kind: "table",
            head: [
              { vi: "Sự cố", en: "Failure" },
              { vi: "Nguyên nhân", en: "Cause" },
              { vi: "Cách xử lý", en: "Fix" },
            ],
            rows: [
              [
                "Stampede",
                {
                  vi: "một key được đọc nhiều hết hạn, mọi request cùng đọc DB",
                  en: "one hot key expires and every request reads the DB",
                },
                {
                  vi: "khoá để một request nạp lại, hoặc làm mới trước hạn",
                  en: "lock so one request reloads, or refresh before expiry",
                },
              ],
              [
                "Avalanche",
                {
                  vi: "nhiều key hết hạn cùng lúc, hoặc Redis sập",
                  en: "many keys expire at once, or Redis dies",
                },
                {
                  vi: "TTL có jitter, Redis có replica dự phòng, circuit breaker",
                  en: "TTL jitter, Redis with failover, circuit breaker",
                },
              ],
              [
                "Penetration",
                {
                  vi: "request hỏi id không tồn tại nên lần nào cũng xuống DB",
                  en: "requests for ids that don't exist always reach the DB",
                },
                {
                  vi: "cache kết quả rỗng với TTL ngắn, hoặc Bloom filter",
                  en: "cache the empty result with a short TTL, or a Bloom filter",
                },
              ],
            ],
          },
        },
        {
          id: "redis-memory",
          title: { vi: "Cấu hình maxmemory và eviction cho Redis", en: "Configuring maxmemory and eviction in Redis" },
          key: {
            vi: "Redis làm cache cần đặt maxmemory và chính sách xoá key, ví dụ allkeys-lru.",
            en: "Redis used as a cache needs maxmemory and an eviction policy such as allkeys-lru.",
          },
          points: [
            {
              vi: "Mặc định là `noeviction`: đầy bộ nhớ thì lệnh ghi báo lỗi.",
              en: "The default is `noeviction`: once memory is full, writes return errors.",
            },
            {
              vi: "Redis chạy lệnh trên một thread, lệnh chậm chặn mọi client.",
              en: "Redis runs commands on one thread, so a slow command blocks every client.",
            },
            {
              vi: "Tránh `KEYS *` và key quá lớn; dùng `SCAN`, `UNLINK`.",
              en: "Avoid `KEYS *` and very large keys; use `SCAN` and `UNLINK`.",
            },
          ],
        },
        {
          id: "when-not",
          title: { vi: "Khi nào không nên dùng cache", en: "When not to use a cache" },
          key: {
            vi: "Dữ liệu trong cache có thể cũ, nên khi trừ tiền phải kiểm tra DB.",
            en: "Cached data can be stale, so anything that charges money must check the DB.",
          },
          hook: {
            vi: "Số dư hiện trên màn hình có thể lấy từ cache; lúc trừ tiền phải kiểm tra lại trong transaction.",
            en: "The balance on screen may come from the cache; the charge must check it again inside a transaction.",
          },
          points: [
            {
              vi: "Hit ratio thấp thì cache chỉ thêm độ trễ và lỗi.",
              en: "With a low hit ratio, a cache only adds latency and bugs.",
            },
            {
              vi: "Nên sửa index và câu query chậm trước khi thêm cache.",
              en: "Fix missing indexes and slow queries before adding a cache.",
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
            vi: "Khi đọc, app tìm trong cache trước; không có thì đọc DB rồi lưu vào cache kèm TTL. Khi ghi, app cập nhật DB, commit xong thì xoá key để lần đọc sau nạp dữ liệu mới.",
            en: "On a read, the app checks the cache first; on a miss it reads the DB and stores the result with a TTL. On a write, it updates the DB and deletes the key after the commit, so the next read loads fresh data.",
          },
          question: { topic: "caching-redis", slug: "cache-aside-pattern" },
        },
        {
          q: {
            vi: "Write-through và write-behind khác nhau thế nào?",
            en: "What is the difference between write-through and write-behind?",
          },
          a: {
            vi: "Write-through ghi cả cache và DB rồi mới trả lời, nên an toàn hơn nhưng ghi chậm. Write-behind ghi cache rồi trả lời ngay, DB được ghi sau theo lô; ghi nhanh nhưng cache sập trước lúc đó thì mất dữ liệu.",
            en: "Write-through writes both the cache and the DB before it answers, so it is safer but slower. Write-behind writes the cache, answers right away and writes the DB later in batches; it is fast, but a cache crash before that loses data.",
          },
          question: { topic: "caching-redis", slug: "cache-write-strategies" },
        },
        {
          q: {
            vi: "Chống cache avalanche và stampede thế nào?",
            en: "How do you prevent cache avalanche and stampede?",
          },
          a: {
            vi: "Avalanche là nhiều key hết hạn cùng lúc hoặc Redis sập, nên em cộng jitter vào TTL và chạy Redis có replica dự phòng. Stampede là một key được đọc nhiều hết hạn, nên em dùng khoá để chỉ một request đọc DB và nạp lại.",
            en: "An avalanche is many keys expiring at once or Redis going down, so I add jitter to the TTL and run Redis with failover. A stampede is one hot key expiring, so I use a lock and let a single request read the DB and refill it.",
          },
          question: {
            topic: "caching-redis",
            slug: "cache-avalanche-breakdown",
          },
        },
      ],
      recall: [
        {
          vi: "Cache-aside: cache không có thì đọc DB rồi lưu.",
          en: "Cache-aside: on a miss, read the DB and fill the cache.",
        },
        {
          vi: "Cập nhật DB, commit xong mới xoá key cache.",
          en: "Update the DB, then delete the cache key after the commit.",
        },
        { vi: "Mọi key có TTL cộng thêm jitter ngẫu nhiên.", en: "Every key gets a TTL plus random jitter." },
        {
          vi: "Stampede: dùng khoá để một request nạp lại key.",
          en: "Stampede: use a lock so one request reloads the key.",
        },
        {
          vi: "Write-behind ghi nhanh nhưng có thể mất dữ liệu.",
          en: "Write-behind writes fast but can lose data.",
        },
        {
          vi: "Trừ tiền phải kiểm tra trong DB, không dùng cache.",
          en: "Charging money must check the DB, never the cache.",
        },
      ],
    },
    {
      id: "queues",
      title: { vi: "Message queue: Kafka và RabbitMQ", en: "Message queues: Kafka and RabbitMQ" },
      topics: ["messaging-kafka"],
      blocks: [
        {
          id: "why-broker",
          title: { vi: "Message broker giúp xử lý bất đồng bộ", en: "A message broker enables async processing" },
          key: {
            vi: "Message broker nhận tin từ producer và giữ lại để consumer xử lý sau.",
            en: "A message broker takes messages from producers and holds them for consumers to process later.",
          },
          points: [
            {
              vi: "Tải tăng đột ngột thì tin chờ trong broker, consumer không sập.",
              en: "In a traffic spike, messages wait in the broker and consumers stay up.",
            },
            {
              vi: "Đổi lại, lỗi khó lần theo và dữ liệu cập nhật trễ.",
              en: "In return, failures are harder to trace and data updates arrive late.",
            },
            {
              vi: "Cần kết quả ngay trong request thì nên gọi HTTP trực tiếp.",
              en: "If the request needs the result right away, call over HTTP instead.",
            },
          ],
          art: {
            kind: "flow",
            steps: ["producer", "broker", "consumer"],
          },
        },
        {
          id: "rabbit-vs-kafka",
          title: { vi: "Khác nhau giữa RabbitMQ và Kafka", en: "RabbitMQ vs Kafka" },
          key: {
            vi: "RabbitMQ xoá tin khi consumer ack; Kafka giữ tin trong log theo thời hạn lưu.",
            en: "RabbitMQ deletes a message once it is acked; Kafka keeps it in a log for the retention period.",
          },
          points: [
            {
              vi: "Kafka lưu offset theo consumer group, nên các group đọc độc lập.",
              en: "Kafka stores an offset per consumer group, so groups read independently.",
            },
          ],
          art: {
            kind: "table",
            head: ["", "RabbitMQ", "Kafka"],
            rows: [
              [
                { vi: "Nhận tin", en: "Delivery" },
                {
                  vi: "broker đẩy tới consumer",
                  en: "broker pushes to consumers",
                },
                { vi: "consumer tự gọi `poll()`", en: "consumers call `poll()`" },
              ],
              [
                { vi: "Đọc lại tin cũ", en: "Replay" },
                {
                  vi: "không, trừ khi dùng stream",
                  en: "no, unless you use streams",
                },
                {
                  vi: "có, đặt lại offset khi tin còn được lưu",
                  en: "yes, reset the offset while messages are retained",
                },
              ],
              [
                { vi: "Hợp với", en: "Fits" },
                {
                  vi: "job nền, định tuyến theo exchange",
                  en: "background jobs, routing through exchanges",
                },
                {
                  vi: "luồng sự kiện lớn, nhiều bên cùng đọc",
                  en: "large event streams with many readers",
                },
              ],
            ],
          },
        },
        {
          id: "delivery-semantics",
          title: { vi: "At-most-once, at-least-once và exactly-once", en: "At-most-once, at-least-once and exactly-once" },
          key: {
            vi: "Em thường chọn at-least-once và viết consumer idempotent để tin trùng không gây sai.",
            en: "I usually choose at-least-once and make the consumer idempotent so duplicates do no harm.",
          },
          hook: {
            vi: "Consumer sập giữa lúc xử lý: commit offset trước thì mất tin, commit sau thì nhận lại tin.",
            en: "If a consumer crashes mid-processing, committing first loses the message; committing after redelivers it.",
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
                { vi: "có thể mất tin", en: "messages may be lost" },
              ],
              [
                "At-least-once",
                {
                  vi: "xử lý xong mới commit / ack",
                  en: "process, then commit / ack",
                },
                { vi: "có thể nhận trùng tin", en: "messages may repeat" },
              ],
              [
                "Exactly-once",
                {
                  vi: "Kafka transaction: đọc topic, xử lý, ghi topic khác",
                  en: "Kafka transactions: read a topic, process, write another topic",
                },
                {
                  vi: "ghi DB hoặc gửi email vẫn có thể lặp",
                  en: "DB writes and emails can still repeat",
                },
              ],
            ],
          },
        },
        {
          id: "idempotent-consumer",
          title: { vi: "Viết consumer idempotent để chống xử lý trùng", en: "Writing an idempotent consumer to handle duplicates" },
          key: {
            vi: "Consumer idempotent nhận một tin hai lần thì kết quả vẫn như nhận một lần.",
            en: "An idempotent consumer can receive a message twice and end up as if it came once.",
          },
          points: [
            {
              vi: "Lưu id tin trong cùng transaction với thay đổi nghiệp vụ.",
              en: "Save the message id in the same transaction as the business change.",
            },
            {
              vi: "Có thể dùng unique constraint, ví dụ mỗi orderId một thanh toán.",
              en: "A business unique constraint also works, such as one payment per orderId.",
            },
            {
              vi: "Producer gửi lại phải giữ nguyên id tin cũ.",
              en: "When the producer resends, it must keep the same message id.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "INSERT INTO processed_msg(id) VALUES (?) ON CONFLICT DO NOTHING",
                note: { vi: "PostgreSQL, id là khoá chính", en: "PostgreSQL, id is the primary key" },
              },
              {
                code: "if (inserted == 0) return;",
                note: { vi: "tin này đã xử lý, bỏ qua", en: "already processed, skip it" },
              },
            ],
          },
        },
        {
          id: "outbox",
          title: { vi: "Gửi sự kiện an toàn với transactional outbox", en: "Publishing events safely with a transactional outbox" },
          key: {
            vi: "Outbox lưu sự kiện vào DB cùng transaction với dữ liệu, sau đó mới gửi Kafka.",
            en: "An outbox saves the event in the same DB transaction as the data, then sends it to Kafka.",
          },
          points: [
            {
              vi: "Nó tránh lỗi lưu DB xong nhưng gửi Kafka thất bại.",
              en: "It avoids the case where the DB commit succeeds but the Kafka send fails.",
            },
            {
              vi: "Relay có thể gửi trùng, nên consumer vẫn phải idempotent.",
              en: "The relay can send duplicates, so consumers still have to be idempotent.",
            },
            {
              vi: "Relay quét bảng outbox định kỳ, hoặc dùng CDC như Debezium.",
              en: "The relay polls the outbox table, or uses CDC such as Debezium.",
            },
          ],
          art: {
            kind: "flow",
            steps: [{ vi: "transaction: ghi orders và outbox", en: "transaction: write orders and outbox" }, { vi: "relay đọc outbox", en: "relay reads outbox" }, "Kafka", "consumer"],
          },
        },
        {
          id: "ordering",
          title: { vi: "Giữ thứ tự tin trong Kafka bằng key", en: "Keeping Kafka messages in order with a key" },
          key: {
            vi: "Kafka chỉ giữ thứ tự trong một partition, và tin cùng key vào cùng partition.",
            en: "Kafka keeps order only within a partition, and messages with the same key share a partition.",
          },
          points: [
            {
              vi: "Dùng orderId làm key thì sự kiện mỗi đơn đúng thứ tự.",
              en: "With orderId as the key, the events of one order stay in order.",
            },
            {
              vi: "Trong consumer group, mỗi partition chỉ giao cho một consumer.",
              en: "Within a consumer group, each partition goes to only one consumer.",
            },
            {
              vi: "Tăng số partition thì một key có thể chuyển sang partition khác.",
              en: "Adding partitions can move a key to a different partition.",
            },
          ],
        },
        {
          id: "retry-dlq",
          title: { vi: "Xử lý tin lỗi bằng retry và dead letter queue", en: "Handling failed messages with retry and a dead letter queue" },
          key: {
            vi: "Tin xử lý lỗi được retry vài lần, vẫn lỗi thì chuyển sang dead letter queue.",
            en: "A failing message is retried a few times, then moved to a dead letter queue.",
          },
          points: [
            {
              vi: "Lỗi mạng thì retry có backoff; dữ liệu sai thì chuyển ngay.",
              en: "Retry network errors with backoff; send bad data to the DLQ right away.",
            },
            {
              vi: "Spring Kafka dùng `DefaultErrorHandler` cùng `DeadLetterPublishingRecoverer`.",
              en: "Spring Kafka uses `DefaultErrorHandler` with `DeadLetterPublishingRecoverer`.",
            },
            {
              vi: "`@RetryableTopic` retry không chặn partition, nhưng không giữ được thứ tự.",
              en: "`@RetryableTopic` retries without blocking the partition, but loses ordering.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "xử lý lỗi", en: "processing fails" },
              { vi: "retry có backoff", en: "retry with backoff" },
              { vi: "vẫn lỗi: vào DLQ", en: "still failing: to the DLQ" },
              { vi: "cảnh báo, sửa lỗi, gửi lại tin", en: "alert, fix, resend" },
            ],
          },
        },
        {
          id: "consumer-lag",
          title: { vi: "Theo dõi và giảm consumer lag trong Kafka", en: "Monitoring and reducing Kafka consumer lag" },
          key: {
            vi: "Consumer lag là số tin chưa xử lý; lag tăng đều là consumer xử lý chậm.",
            en: "Consumer lag is the number of unprocessed messages; steady growth means consumers can't keep up.",
          },
          points: [
            {
              vi: "Số consumer vượt số partition thì các consumer thừa ngồi không.",
              en: "With more consumers than partitions, the extra consumers sit idle.",
            },
            {
              vi: "Xử lý lâu hơn `max.poll.interval.ms` thì consumer bị loại khỏi group.",
              en: "Take longer than `max.poll.interval.ms` and the consumer is removed from the group.",
            },
            {
              vi: "Nên tìm bước chậm trong consumer trước, thường là query hoặc API.",
              en: "Look for the slow step in the consumer first, often a query or an API call.",
            },
          ],
        },
      ],
      questions: [
        {
          q: {
            vi: "At-most-once, at-least-once và exactly-once khác nhau thế nào?",
            en: "How do at-most-once, at-least-once and exactly-once differ?",
          },
          a: {
            vi: "At-most-once commit offset trước khi xử lý nên có thể mất tin. At-least-once xử lý xong mới commit nên có thể nhận trùng. Exactly-once của Kafka chỉ áp dụng khi đọc và ghi đều trong Kafka, nên khi ghi DB em vẫn làm consumer idempotent.",
            en: "At-most-once commits the offset before processing, so it can lose messages. At-least-once commits after processing, so it can see duplicates. Kafka's exactly-once only covers reading from and writing to Kafka, so when I write to a DB I still make the consumer idempotent.",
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
            vi: "Em dùng transactional outbox: ghi sự kiện vào bảng outbox trong cùng transaction với dữ liệu, rồi một relay đọc bảng đó và gửi lên Kafka. Relay có thể gửi trùng nên consumer phải idempotent.",
            en: "I use a transactional outbox: the event is written to an outbox table in the same transaction as the data, and a relay reads that table and sends it to Kafka. The relay can send duplicates, so the consumer has to be idempotent.",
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
            vi: "Kafka chỉ đảm bảo thứ tự trong một partition. Các sự kiện cần đúng thứ tự thì em gửi với cùng một key, ví dụ orderId, để chúng vào cùng partition và do một consumer xử lý lần lượt.",
            en: "Kafka guarantees order only within a partition. For events that must stay in order, I send them with the same key, such as orderId, so they land in one partition and one consumer handles them in turn.",
          },
          question: {
            topic: "messaging-kafka",
            slug: "kafka-ordering-guarantees",
          },
        },
      ],
      recall: [
        {
          vi: "Chọn at-least-once và viết consumer idempotent.",
          en: "Choose at-least-once and write an idempotent consumer.",
        },
        {
          vi: "Exactly-once của Kafka không bao gồm việc ghi DB.",
          en: "Kafka's exactly-once doesn't cover DB writes.",
        },
        {
          vi: "Outbox lưu dữ liệu và sự kiện trong một transaction.",
          en: "An outbox saves data and event in one transaction.",
        },
        {
          vi: "Kafka giữ thứ tự trong partition, cùng key cùng partition.",
          en: "Kafka keeps order per partition; same key, same partition.",
        },
        {
          vi: "Tin vẫn lỗi sau vài lần retry thì vào DLQ.",
          en: "A message that still fails after a few retries goes to the DLQ.",
        },
        {
          vi: "Consumer nhiều hơn số partition thì bị thừa.",
          en: "Consumers beyond the partition count sit idle.",
        },
      ],
    },
    {
      id: "scaling",
      title: { vi: "Mở rộng hệ thống: load balancer, replica, sharding", en: "Scaling: load balancers, replicas, sharding" },
      topics: ["system-design"],
      blocks: [
        {
          id: "up-vs-out",
          title: { vi: "Khác nhau giữa scale up và scale out", en: "Scale up vs scale out" },
          key: {
            vi: "Scale up là dùng máy mạnh hơn; scale out là chạy thêm máy sau load balancer.",
            en: "Scaling up means a bigger machine; scaling out means more machines behind a load balancer.",
          },
          points: [
            {
              vi: "Database thường scale up trước vì khó chia dữ liệu.",
              en: "Databases usually scale up first because data is hard to split.",
            },
          ],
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
                  vi: "cấu hình máy có giới hạn, máy hỏng là dừng cả hệ thống",
                  en: "hardware has a limit, single point of failure",
                },
              ],
              [
                "Scale out",
                {
                  vi: "thêm máy dần được, một máy hỏng vẫn chạy",
                  en: "add machines gradually, survives losing one",
                },
                {
                  vi: "service phải stateless, vận hành phức tạp hơn",
                  en: "services must be stateless, more to operate",
                },
              ],
            ],
          },
        },
        {
          id: "stateless",
          title: { vi: "Stateless service và nơi lưu session", en: "Stateless services and where sessions live" },
          key: {
            vi: "Service stateless không giữ session trong bộ nhớ, nên instance nào cũng xử lý được request.",
            en: "A stateless service keeps no session in memory, so any instance can handle any request.",
          },
          hook: {
            vi: "Dấu hiệu chưa stateless: chạy hai instance thì người dùng thỉnh thoảng bị đăng xuất.",
            en: "A sign the service isn't stateless: with two instances, users get logged out now and then.",
          },
          points: [
            {
              vi: "Session nên để ở Redis, file tải lên để ở S3.",
              en: "Keep sessions in Redis and uploaded files in S3.",
            },
            {
              vi: "Dùng sticky session thì instance chết làm mất session trong bộ nhớ.",
              en: "With sticky sessions, a dead instance takes its in-memory sessions with it.",
            },
            {
              vi: "`@Scheduled` chạy trên mọi instance, cần khoá để chạy một lần.",
              en: "`@Scheduled` runs on every instance, so it needs a lock to run once.",
            },
          ],
        },
        {
          id: "load-balancer",
          title: { vi: "Load balancer L4, L7 và health check", en: "L4 and L7 load balancers and health checks" },
          key: {
            vi: "Load balancer chia request cho các instance và ngừng gửi tới instance không qua health check.",
            en: "A load balancer spreads requests across instances and skips any that fail the health check.",
          },
          points: [
            {
              vi: "Round robin xoay vòng; least connections chọn instance ít kết nối nhất.",
              en: "Round robin takes turns; least connections picks the least busy instance.",
            },
            {
              vi: "L4 chia theo IP và cổng; L7 đọc được path, header.",
              en: "L4 routes by IP and port; L7 can read the path and headers.",
            },
            {
              vi: "Bản thân load balancer cũng cần dự phòng.",
              en: "The load balancer itself needs a standby too.",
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
            vi: "Các bước xử lý khi database bị quá tải",
            en: "Steps to take when the database is overloaded",
          },
          key: {
            vi: "Em đo trước khi mở rộng, vì database thường quá tải trước app.",
            en: "I measure before scaling, because the database usually hits its limit before the app does.",
          },
          points: [
            {
              vi: "Pool size nhân số instance phải nhỏ hơn `max_connections` của DB.",
              en: "Pool size times instances must stay below the DB's `max_connections`.",
            },
            {
              vi: "PostgreSQL tìm query tốn thời gian nhất bằng `pg_stat_statements`.",
              en: "In PostgreSQL, `pg_stat_statements` shows which queries take the most time.",
            },
            {
              vi: "Thêm instance khi DB đang nghẽn làm DB chậm hơn.",
              en: "Adding instances while the DB is saturated makes the DB slower.",
            },
          ],
          art: {
            kind: "flow",
            steps: [{ vi: "thêm index, sửa query", en: "add indexes, fix queries" }, "cache", "read replica", "partition", "shard"],
          },
        },
        {
          id: "read-replicas",
          title: { vi: "Read replica và replication lag", en: "Read replicas and replication lag" },
          key: {
            vi: "Read replica nhận các câu đọc, còn mọi lệnh ghi vẫn vào một primary.",
            en: "Read replicas serve the reads, while every write still goes to one primary.",
          },
          points: [
            {
              vi: "Replication thường bất đồng bộ, replica có thể trả dữ liệu cũ.",
              en: "Replication is usually asynchronous, so a replica can return old data.",
            },
            {
              vi: "Người dùng vừa ghi xong thì đọc lại từ primary.",
              en: "Right after a user's own write, read from the primary.",
            },
            {
              vi: "Replica không giúp được khi hệ thống nghẽn vì ghi nhiều.",
              en: "Replicas don't help when the bottleneck is writes.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "app ghi", en: "app writes" },
              "primary",
              { vi: "gửi WAL, có độ trễ", en: "WAL stream, with some lag" },
              { vi: "replica phục vụ đọc", en: "replica serves reads" },
            ],
          },
        },
        {
          id: "sharding",
          title: { vi: "Sharding và cách chọn shard key", en: "Sharding and choosing a shard key" },
          key: {
            vi: "Sharding chia dữ liệu ra nhiều database theo shard key, mỗi database giữ một phần.",
            en: "Sharding splits data across databases by a shard key, and each database holds one part.",
          },
          hook: {
            vi: "Partitioning chia bảng trong cùng một database; sharding chia ra nhiều database.",
            en: "Partitioning splits a table inside one database; sharding splits it across several.",
          },
          points: [
            {
              vi: "Shard key tốt chia tải đều, query thường chỉ cần một shard.",
              en: "A good shard key spreads load evenly and keeps common queries on one shard.",
            },
            {
              vi: "Join và transaction qua nhiều shard chậm và khó viết.",
              en: "Joins and transactions across shards are slow and hard to write.",
            },
            {
              vi: "Hash chia đều nhưng khó query khoảng; range dễ dồn tải.",
              en: "Hashing is even but poor for range queries; ranges can overload one shard.",
            },
          ],
        },
        {
          id: "spikes",
          title: { vi: "Xử lý tải tăng đột ngột với rate limit và queue", en: "Handling traffic spikes with rate limits and queues" },
          key: {
            vi: "Autoscale cần thời gian khởi động, nên phải có rate limit và queue chịu tải trước.",
            en: "Autoscaling takes time to start instances, so rate limits and queues must take the load first.",
          },
          points: [
            {
              vi: "Vượt giới hạn thì trả 429 kèm header `Retry-After`.",
              en: "Over the limit, return 429 with a `Retry-After` header.",
            },
            {
              vi: "Việc chậm thì đưa vào queue và trả 202 Accepted ngay.",
              en: "Put slow work on a queue and return 202 Accepted right away.",
            },
            {
              vi: "Nhiều instance thì đếm rate limit chung trong Redis.",
              en: "With several instances, keep the rate limit counters in Redis.",
            },
          ],
        },
      ],
      questions: [
        {
          q: {
            vi: "Scale up và scale out khác nhau thế nào?",
            en: "What is the difference between scaling up and scaling out?",
          },
          a: {
            vi: "Scale up là nâng CPU, RAM cho một máy: đơn giản nhưng có giới hạn và máy đó hỏng thì hệ thống dừng. Scale out là chạy thêm nhiều máy sau load balancer: chịu lỗi tốt hơn, nhưng service phải stateless.",
            en: "Scaling up gives one machine more CPU and RAM: simple, but there is a limit, and if that machine fails the system stops. Scaling out runs more machines behind a load balancer: it tolerates failures better, but the service has to be stateless.",
          },
          question: { topic: "system-design", slug: "scale-up-vs-scale-out" },
        },
        {
          q: {
            vi: "Vì sao vừa ghi xong mà đọc từ replica lại không thấy?",
            en: "Why can't I see my own write when I read from a replica?",
          },
          a: {
            vi: "Vì replication thường bất đồng bộ: primary commit xong thì replica có thể chưa nhận được thay đổi. Với dữ liệu người dùng vừa ghi, em đọc từ primary; các trang khác vẫn đọc từ replica.",
            en: "Because replication is usually asynchronous: when the primary commits, the replica may not have the change yet. For data the user has just written, I read from the primary; other pages still read from the replica.",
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
            vi: "Em chọn cột có nhiều giá trị, chia tải đều và có mặt trong hầu hết query, để mỗi query chỉ cần một shard. Ví dụ hệ thống đơn hàng thường xem theo khách thì dùng customerId, và phải để ý khách có quá nhiều đơn.",
            en: "I pick a column with many distinct values that spreads load evenly and appears in most queries, so each query needs only one shard. If orders are mostly viewed per customer, I use customerId and watch for customers with far too many orders.",
          },
          question: {
            topic: "data-modeling",
            slug: "shard-key-selection-cross-shard-queries",
          },
        },
      ],
      recall: [
        {
          vi: "Scale up có giới hạn; scale out cần service stateless.",
          en: "Scaling up has a limit; scaling out needs stateless services.",
        },
        {
          vi: "Session để ở Redis, file để ở S3.",
          en: "Sessions go in Redis, files in S3.",
        },
        {
          vi: "DB quá tải: sửa index, thêm cache, rồi replica.",
          en: "Overloaded DB: fix indexes, add a cache, then replicas.",
        },
        {
          vi: "Vừa ghi xong thì đọc primary vì replica trễ.",
          en: "After a write, read the primary because replicas lag.",
        },
        {
          vi: "Shard key chia tải đều, query chỉ cần một shard.",
          en: "A shard key spreads load; queries need one shard.",
        },
        {
          vi: "Tải tăng đột ngột: rate limit, queue, rồi autoscale.",
          en: "Traffic spike: rate limit, queue, then autoscale.",
        },
      ],
    },
    {
      id: "consistency",
      title: { vi: "Nhất quán dữ liệu: CAP, 2PC và saga", en: "Data consistency: CAP, 2PC and saga" },
      topics: ["microservices", "system-design"],
      blocks: [
        {
          id: "strong-vs-eventual",
          title: { vi: "Strong consistency và eventual consistency", en: "Strong vs eventual consistency" },
          key: {
            vi: "Strong consistency luôn đọc thấy bản ghi mới nhất; eventual consistency có lúc đọc bản cũ.",
            en: "Strong consistency always reads the latest write; eventual consistency may read an old one for a while.",
          },
          points: [
            {
              vi: "Một hệ thống có thể dùng cả hai, tuỳ loại dữ liệu.",
              en: "One system can use both, depending on the data.",
            },
          ],
          art: {
            kind: "table",
            head: ["", { vi: "Đổi lại", en: "Cost" }, { vi: "Dùng cho", en: "Use for" }],
            rows: [
              [
                "Strong",
                {
                  vi: "chậm hơn, có thể từ chối request khi mất mạng giữa các node",
                  en: "slower, may refuse requests when nodes lose contact",
                },
                { vi: "số dư, đặt chỗ, tồn kho", en: "balances, bookings, stock" },
              ],
              [
                "Eventual",
                { vi: "có lúc đọc phải dữ liệu cũ", en: "reads are sometimes stale" },
                {
                  vi: "bảng tin, lượt thích, tìm kiếm",
                  en: "feeds, like counts, search",
                },
              ],
            ],
          },
        },
        {
          id: "cap",
          title: { vi: "Định lý CAP khi mạng bị chia cắt", en: "The CAP theorem during a network partition" },
          key: {
            vi: "Theo CAP, khi các node mất liên lạc, phải chọn nhất quán hoặc sẵn sàng.",
            en: "By CAP, when nodes lose contact, the system must choose consistency or availability.",
          },
          points: [
            {
              vi: "Mạng luôn có thể đứt, nên không thể bỏ qua P.",
              en: "Networks can always fail, so you can't opt out of P.",
            },
            {
              vi: "CP từ chối bớt request; AP có thể trả dữ liệu cũ.",
              en: "A CP system refuses some requests; an AP system may return old data.",
            },
            {
              vi: "C trong CAP là linearizability, khác với C trong ACID.",
              en: "The C in CAP is linearizability, which differs from the C in ACID.",
            },
          ],
        },
        {
          id: "pacelc",
          title: { vi: "PACELC mở rộng định lý CAP thế nào", en: "How PACELC extends the CAP theorem" },
          key: {
            vi: "PACELC bổ sung cho CAP: khi mạng bình thường phải chọn độ trễ hoặc nhất quán.",
            en: "PACELC adds to CAP: even when the network is fine, you trade latency against consistency.",
          },
          hook: {
            vi: "Đọc tên viết tắt: nếu Partition thì A hoặc C, Else thì Latency hoặc Consistency.",
            en: "Read the acronym: if Partition, then A or C; Else, Latency or Consistency.",
          },
          points: [
            {
              vi: "Cassandra chọn mức nhất quán theo từng query, ví dụ `QUORUM`.",
              en: "Cassandra sets the consistency level per query, for example `QUORUM`.",
            },
            {
              vi: "DynamoDB đọc eventual theo mặc định, bật `ConsistentRead` để đọc strong.",
              en: "DynamoDB reads are eventual by default; set `ConsistentRead` for strong reads.",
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
          title: { vi: "Two-phase commit (2PC) và nhược điểm", en: "Two-phase commit (2PC) and its drawbacks" },
          key: {
            vi: "Trong 2PC, coordinator hỏi mọi bên sẵn sàng chưa, tất cả đồng ý thì mới commit.",
            en: "In 2PC, a coordinator asks every participant to prepare and commits only if all agree.",
          },
          points: [
            {
              vi: "Các bên giữ khoá suốt hai pha nên request khác phải chờ.",
              en: "Participants hold locks through both phases, so other requests wait.",
            },
            {
              vi: "Coordinator chết sau prepare thì các bên giữ khoá chờ nó.",
              en: "If the coordinator dies after prepare, participants keep their locks and wait.",
            },
            {
              vi: "Kafka, RabbitMQ và REST API không tham gia được transaction XA.",
              en: "Kafka, RabbitMQ and REST APIs can't take part in an XA transaction.",
            },
          ],
          art: {
            kind: "flow",
            steps: ["coordinator", "prepare A, B", { vi: "A, B đều đồng ý", en: "A and B both agree" }, "commit A, B"],
          },
        },
        {
          id: "saga",
          title: { vi: "Saga và các bước hoàn tác (compensation)", en: "Saga and its compensating steps" },
          key: {
            vi: "Saga là chuỗi transaction cục bộ; một bước lỗi thì hoàn tác các bước trước.",
            en: "A saga is a chain of local transactions; if one step fails, the earlier ones are compensated.",
          },
          points: [
            {
              vi: "Saga không cô lập, nên đơn hàng cần trạng thái như PENDING.",
              en: "A saga has no isolation, so an order needs a state such as PENDING.",
            },
            {
              vi: "Bước hoàn tác phải idempotent vì có thể phải retry nhiều lần.",
              en: "Compensations must be idempotent because they may be retried many times.",
            },
            {
              vi: "Việc không hoàn tác được, như gửi email, nên để cuối.",
              en: "Put steps you can't undo, such as sending email, at the end.",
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
            vi: "Saga orchestration và saga choreography",
            en: "Saga orchestration vs saga choreography",
          },
          key: {
            vi: "Orchestration có một service điều khiển các bước; choreography để các service tự nghe sự kiện.",
            en: "Orchestration has one service driving the steps; in choreography, services react to events.",
          },
          points: [
            {
              vi: "Orchestrator lưu trạng thái vào DB để chạy tiếp sau sự cố.",
              en: "The orchestrator must store saga state in a DB so it can resume after a crash.",
            },
          ],
          art: {
            kind: "table",
            head: ["", { vi: "Ưu", en: "Pros" }, { vi: "Nhược", en: "Cons" }],
            rows: [
              [
                "Orchestration",
                {
                  vi: "toàn bộ luồng nằm ở một chỗ, dễ theo dõi",
                  en: "the whole flow is in one place, easy to trace",
                },
                {
                  vi: "orchestrator dễ phình to vì chứa nhiều logic",
                  en: "the orchestrator can collect too much logic",
                },
              ],
              [
                "Choreography",
                {
                  vi: "không cần service trung tâm, ít phụ thuộc nhau",
                  en: "no central service, loosely coupled",
                },
                {
                  vi: "khó thấy toàn bộ luồng, sự kiện dễ gọi vòng",
                  en: "the full flow is hard to see, events can loop",
                },
              ],
            ],
          },
        },
        {
          id: "in-practice",
          title: {
            vi: "Idempotency key và đối soát giữa các service",
            en: "Idempotency keys and reconciliation between services",
          },
          key: {
            vi: "Em dùng outbox, consumer idempotent và đối soát định kỳ để các service khớp dữ liệu.",
            en: "To keep services in agreement, I use an outbox, idempotent consumers and regular reconciliation.",
          },
          points: [
            {
              vi: "Client gửi idempotency key để retry không trừ tiền hai lần.",
              en: "The client sends an idempotency key so a retry doesn't charge twice.",
            },
            {
              vi: "Server lưu key với unique constraint và trả lại kết quả cũ.",
              en: "The server stores the key under a unique constraint and returns the first result.",
            },
            {
              vi: "Job đối soát so dữ liệu hai bên và báo chỗ lệch.",
              en: "A reconciliation job compares both sides and reports any mismatch.",
            },
          ],
        },
      ],
      questions: [
        {
          q: { vi: "Định lý CAP nói gì?", en: "What does the CAP theorem say?" },
          a: {
            vi: "Khi các node mất liên lạc với nhau, hệ thống phân tán chỉ giữ được một trong hai: nhất quán hoặc sẵn sàng. Chọn nhất quán thì node không chắc dữ liệu mới nhất sẽ từ chối request; chọn sẵn sàng thì vẫn trả lời nhưng dữ liệu có thể cũ.",
            en: "When nodes lose contact with each other, a distributed system can keep only one of two things: consistency or availability. With consistency, a node that can't be sure it has the latest data refuses the request; with availability it still answers, but the data may be old.",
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
            vi: "Vì các service phải giữ khoá tới khi mọi bên commit xong, và coordinator chết giữa chừng thì tất cả phải chờ. Ngoài ra Kafka và REST API không hỗ trợ XA. Em thường dùng saga kết hợp outbox.",
            en: "Because services hold locks until everyone has committed, and if the coordinator dies midway they all wait. Kafka and REST APIs don't support XA either. I usually use a saga with an outbox instead.",
          },
          question: {
            topic: "microservices",
            slug: "two-phase-commit-drawbacks",
          },
        },
        {
          q: {
            vi: "Khi nào chọn saga orchestration, khi nào chọn choreography?",
            en: "When do you choose saga orchestration over choreography?",
          },
          a: {
            vi: "Luồng nhiều bước, có nhiều nhánh lỗi thì em chọn orchestration, vì trạng thái nằm ở một chỗ và dễ tìm bước bị kẹt. Luồng chỉ hai, ba bước đơn giản thì choreography đủ dùng và không cần thêm service điều phối.",
            en: "For flows with many steps and failure branches I choose orchestration, because the state is in one place and a stuck step is easy to find. For a simple flow of two or three steps, choreography is enough and needs no coordinating service.",
          },
          question: {
            topic: "microservices",
            slug: "saga-orchestration-vs-choreography",
          },
        },
      ],
      recall: [
        {
          vi: "Strong consistency luôn đọc thấy bản ghi mới nhất.",
          en: "Strong consistency always reads the latest write.",
        },
        {
          vi: "CAP: mạng đứt thì chọn nhất quán hoặc sẵn sàng.",
          en: "CAP: in a partition, choose consistency or availability.",
        },
        {
          vi: "PACELC: mạng bình thường, chọn độ trễ hoặc nhất quán.",
          en: "PACELC: without a partition, still latency or consistency.",
        },
        {
          vi: "2PC giữ khoá lâu, coordinator chết thì phải chờ.",
          en: "2PC holds locks long and waits if the coordinator dies.",
        },
        {
          vi: "Saga gồm transaction cục bộ và các bước hoàn tác.",
          en: "A saga is local transactions plus compensating steps.",
        },
        {
          vi: "Bước hoàn tác và consumer đều phải idempotent.",
          en: "Compensating steps and consumers must both be idempotent.",
        },
      ],
    },
  ],
};
