import type { Notebook } from "../types";

// Sổ tay System design: cache, hàng đợi, mở rộng, nhất quán, REST API, chịu lỗi. Bối cảnh service Spring Boot + Redis + Kafka/RabbitMQ + PostgreSQL.
// Luật độ dài ở types.ts.
export const systemDesign: Notebook = {
  id: "system-design",
  title: { vi: "System design", en: "System design" },
  summary: {
    vi: "Cache với Redis, message queue, mở rộng hệ thống, nhất quán dữ liệu, REST API, circuit breaker và distributed lock.",
    en: "Caching with Redis, message queues, scaling, data consistency, REST APIs, circuit breakers and distributed locks.",
  },
  priceVnd: 19_000,
  pages: [
    {
      id: "caching",
      title: { vi: "Cache với Redis và Caffeine", en: "Caching with Redis and Caffeine" },
      topics: ["caching-redis"],
      picture: "memory",
      blocks: [
        {
          id: "why-cache",
          title: { vi: "Cache giúp đọc nhanh và giảm tải database", en: "Caching speeds up reads and offloads the database" },
          key: {
            vi: "Cache giữ dữ liệu hay đọc ở nơi nhanh hơn, nhờ đó giảm tải cho database.",
            en: "A cache keeps frequently read data somewhere faster, which takes load off the database.",
          },
          hook: {
            vi: "Request đi từ lớp trên xuống, lớp nào có dữ liệu thì trả về ngay tại đó.",
            en: "A request goes from the top layer down, and the first layer that has the data answers.",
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
                label: { vi: "Trình duyệt, CDN", en: "Browser, CDN" },
                note: { vi: "ảnh, CSS, JS, gần người dùng nhất", en: "images, CSS, JS, closest to the user" },
              },
              {
                label: {
                  vi: "Caffeine (trong JVM)",
                  en: "Caffeine (in the JVM)",
                },
                note: {
                  vi: "không qua mạng, mỗi instance một bản",
                  en: "no network, one copy per instance",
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
            kind: "lanes",
            lanes: ["App", "Redis"],
            steps: [
              { lane: 0, text: "GET order:42", to: true },
              { lane: 1, text: { vi: "không có key (miss)", en: "no such key (miss)" }, to: true },
              { lane: 0, text: { vi: "đọc đơn 42 từ DB", en: "reads order 42 from the DB" } },
              { lane: 0, text: "SET order:42 EX 600", to: true },
              { lane: 1, text: { vi: "giữ 600 giây, lần sau trả ngay", en: "keeps it 600 s, next read is a hit" } },
            ],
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
            { vi: "Cache-aside: gặp race thì cache giữ bản cũ tới hết TTL.", en: "Cache-aside: a race can leave a stale value until the TTL ends." },
            { vi: "Write-through: mỗi lần ghi phải chờ cả cache và DB.", en: "Write-through: every write waits for both the cache and the DB." },
            { vi: "Write-behind: cache sập trước khi ghi DB thì mất dữ liệu.", en: "Write-behind: a cache crash before the DB write loses data." },
          ],
          hook: {
            vi: "Web thường chọn cache-aside vì cache lỗi vẫn đọc được DB.",
            en: "Web apps usually pick cache-aside: if the cache fails, the DB still answers.",
          },
          art: {
            kind: "slots",
            rows: [
              { label: "Cache-aside", items: [{ vi: "1. ghi DB", en: "1. write DB" }, { vi: "2. xoá key", en: "2. delete key" }, { vi: "3. trả lời", en: "3. respond" }] },
              { label: "Write-through", items: [{ vi: "1. ghi cache", en: "1. write cache" }, { vi: "2. ghi DB", en: "2. write DB" }, { vi: "3. trả lời", en: "3. respond" }] },
              { label: "Write-behind", items: [{ vi: "1. ghi cache", en: "1. write cache" }, { vi: "2. trả lời", en: "2. respond" }, { vi: "3. ghi DB theo lô", en: "3. write DB in batches" }] },
            ],
          },
          wide: true,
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
              vi: "Trong Spring, xoá key ở `@TransactionalEventListener`, mặc định chạy sau commit.",
              en: "In Spring, delete the key in a `@TransactionalEventListener`, which runs after commit by default.",
            },
            {
              vi: "Vẫn đặt TTL để dữ liệu cũ sót lại tự hết hạn.",
              en: "Still set a TTL so any stale value left behind expires by itself.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: [
              { vi: "Request ghi, xoá key sớm", en: "Writer, deletes too early" },
              { vi: "Request đọc", en: "Reader" },
            ],
            steps: [
              { lane: 0, text: { vi: "xoá key, chưa commit", en: "deletes the key, not committed yet" } },
              { lane: 1, text: { vi: "miss, đọc DB: giá 100", en: "miss, reads DB: price 100" } },
              { lane: 1, text: { vi: "SET giá 100 vào cache", en: "SETs price 100 in the cache" } },
              { lane: 0, text: { vi: "commit giá 120, cache vẫn là 100", en: "commits price 120, cache still says 100" }, bad: true },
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
          hook: {
            vi: "Nạp sẵn cache lúc khởi động mà TTL bằng nhau thì các key sẽ hết hạn cùng lúc.",
            en: "If you preload the cache at startup with one fixed TTL, those keys all expire together.",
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
            {
              vi: "Trong hình, jitter là số ngẫu nhiên từ 0 tới 60 giây.",
              en: "In the drawing, the jitter is a random 0 to 60 seconds.",
            },
          ],
          art: {
            kind: "slots",
            rows: [
              { label: { vi: "TTL cố định", en: "Fixed TTL" }, items: ["A: 600 s", "B: 600 s", "C: 600 s", "D: 600 s", "E: 600 s"] },
              { label: "TTL + jitter", items: ["A: 612 s", "B: 637 s", "C: 655 s", "D: 604 s", "E: 648 s"] },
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
            kind: "tree",
            root: {
              label: { vi: "Request dồn về database", en: "Requests flood the database" },
              children: [
                {
                  label: "Stampede",
                  note: { vi: "một key được đọc nhiều hết hạn", en: "one hot key expires" },
                  children: [
                    {
                      label: { vi: "Xử lý", en: "Fix" },
                      note: { vi: "khoá để một request nạp lại, hoặc làm mới trước hạn", en: "lock so one request reloads, or refresh before expiry" },
                    },
                  ],
                },
                {
                  label: "Avalanche",
                  note: { vi: "nhiều key hết hạn cùng lúc, hoặc Redis sập", en: "many keys expire at once, or Redis dies" },
                  children: [
                    {
                      label: { vi: "Xử lý", en: "Fix" },
                      note: { vi: "TTL có jitter, Redis có replica dự phòng, circuit breaker", en: "TTL jitter, Redis with failover, circuit breaker" },
                    },
                  ],
                },
                {
                  label: "Penetration",
                  note: { vi: "hỏi id không tồn tại, lần nào cũng xuống DB", en: "ids that don't exist always reach the DB" },
                  children: [
                    {
                      label: { vi: "Xử lý", en: "Fix" },
                      note: { vi: "cache kết quả rỗng với TTL ngắn, hoặc Bloom filter", en: "cache the empty result with a short TTL, or a Bloom filter" },
                    },
                  ],
                },
              ],
            },
          },
          wide: true,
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
              vi: "Redis chạy lệnh trên một thread, lệnh chậm chặn mọi client.",
              en: "Redis runs commands on one thread, so a slow command blocks every client.",
            },
            {
              vi: "Tránh `KEYS *` và key quá lớn; dùng `SCAN`, `UNLINK`.",
              en: "Avoid `KEYS *` and very large keys; use `SCAN` and `UNLINK`.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: "noeviction",
                items: [
                  { vi: "Chính sách mặc định", en: "The default policy" },
                  { vi: "Đầy bộ nhớ thì lệnh ghi báo lỗi", en: "Writes return errors once memory is full" },
                  { vi: "Hợp khi không được mất key", en: "Fits data you can't lose" },
                ],
              },
              {
                name: "allkeys-lru",
                items: [
                  { vi: "Phải tự cấu hình", en: "You have to configure it" },
                  { vi: "Đầy thì xoá key lâu chưa dùng", en: "Evicts keys not used for a long time" },
                  { vi: "Hợp khi Redis chỉ làm cache", en: "Fits Redis used only as a cache" },
                ],
              },
            ],
          },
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
            {
              vi: "Hình tính với Redis 1 ms, DB 10 ms mỗi lần đọc.",
              en: "The chart assumes 1 ms per Redis read and 10 ms per DB read.",
            },
          ],
          art: {
            kind: "bars",
            bars: [
              { label: { vi: "Không có cache", en: "No cache" }, value: 10, show: "10 ms" },
              { label: { vi: "Hit ratio 90%", en: "90% hit ratio" }, value: 2, show: "2 ms" },
              { label: { vi: "Hit ratio 5%", en: "5% hit ratio" }, value: 10.5, show: { vi: "10,5 ms", en: "10.5 ms" } },
            ],
          },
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
      picture: "distributed",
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
            kind: "lanes",
            lanes: ["order-service", "email-service"],
            steps: [
              { lane: 0, text: { vi: "lưu đơn, gửi tin vào broker", en: "saves the order, sends a message" }, to: true },
              { lane: 0, text: { vi: "trả 201 cho khách ngay", en: "returns 201 to the customer" } },
              { lane: 1, text: { vi: "nhận tin khi sẵn sàng", en: "takes the message when ready" } },
              { lane: 1, text: { vi: "gửi email, rồi ack", en: "sends the email, then acks" } },
            ],
          },
        },
        {
          id: "rabbit-vs-kafka",
          title: { vi: "Khác nhau giữa RabbitMQ và Kafka", en: "RabbitMQ vs Kafka" },
          key: {
            vi: "RabbitMQ xoá tin khi consumer ack; Kafka giữ tin trong log theo thời hạn lưu.",
            en: "RabbitMQ deletes a message once it is acked; Kafka keeps it in a log for the retention period.",
          },
          hook: {
            vi: "Nhiều service cần đọc lại cùng một sự kiện thì chọn Kafka; chỉ cần chia việc cho worker thì RabbitMQ đủ dùng.",
            en: "Pick Kafka when several services need to re-read the same events; RabbitMQ is enough for handing jobs to workers.",
          },
          points: [
            {
              vi: "Kafka lưu offset theo consumer group, nên các group đọc độc lập.",
              en: "Kafka stores an offset per consumer group, so groups read independently.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: "RabbitMQ",
                items: [
                  { vi: "Broker đẩy tin tới consumer", en: "The broker pushes to consumers" },
                  { vi: "Đọc lại tin cũ: chỉ với stream", en: "Replay: only with streams" },
                  { vi: "Hợp với job nền, định tuyến qua exchange", en: "Fits background jobs, routing through exchanges" },
                ],
              },
              {
                name: "Kafka",
                items: [
                  { vi: "Consumer tự gọi `poll()`", en: "Consumers call `poll()`" },
                  { vi: "Đọc lại: đặt lại offset, tin còn lưu", en: "Replay: reset the offset within retention" },
                  { vi: "Hợp với sự kiện lớn, nhiều bên đọc", en: "Fits large event streams with many readers" },
                ],
              },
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
          points: [
            { vi: "At-most-once: sập lúc đang xử lý thì mất tin.", en: "At-most-once: a crash while processing loses the message." },
            { vi: "At-least-once: sập trước khi commit thì nhận lại tin.", en: "At-least-once: a crash before the commit redelivers the message." },
            { vi: "Exactly-once: chỉ trong Kafka; ghi DB, gửi email vẫn lặp.", en: "Exactly-once: inside Kafka only; DB writes and emails can still repeat." },
          ],
          art: {
            kind: "slots",
            rows: [
              { label: "At-most-once", items: ["1. commit offset", { vi: "2. xử lý", en: "2. process" }] },
              { label: "At-least-once", items: [{ vi: "1. xử lý", en: "1. process" }, "2. commit offset"] },
              {
                label: "Exactly-once",
                items: [
                  { vi: "1. mở transaction", en: "1. begin transaction" },
                  { vi: "2. xử lý", en: "2. process" },
                  { vi: "3. ghi topic khác và offset", en: "3. write other topic and offset" },
                  { vi: "4. commit cả hai", en: "4. commit both" },
                ],
              },
            ],
          },
          wide: true,
        },
        {
          id: "idempotent-consumer",
          title: { vi: "Viết consumer idempotent để chống xử lý trùng", en: "Writing an idempotent consumer to handle duplicates" },
          key: {
            vi: "Consumer idempotent nhận một tin hai lần thì kết quả vẫn như nhận một lần.",
            en: "An idempotent consumer can receive a message twice and end up as if it came once.",
          },
          hook: {
            vi: "SELECT xem có id chưa rồi mới INSERT thì hai consumer vẫn có thể cùng xử lý một tin.",
            en: "If you SELECT to look for the id and then INSERT, two consumers can still process the same message.",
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
            kind: "lanes",
            lanes: ["order-service", "Relay"],
            steps: [
              { lane: 0, text: "INSERT orders" },
              { lane: 0, text: "INSERT outbox" },
              { lane: 0, text: { vi: "COMMIT cả hai", en: "COMMIT both" }, to: true },
              { lane: 1, text: { vi: "đọc dòng outbox chưa gửi", en: "reads unsent outbox rows" } },
              { lane: 1, text: { vi: "gửi Kafka, đánh dấu đã gửi", en: "sends to Kafka, marks them sent" } },
            ],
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
          art: {
            kind: "slots",
            rows: [
              {
                label: "partition 0",
                items: [
                  { vi: "đơn 7: tạo", en: "order 7: created" },
                  { vi: "đơn 7: trả tiền", en: "order 7: paid" },
                  { vi: "đơn 7: giao", en: "order 7: shipped" },
                ],
              },
              {
                label: "partition 1",
                items: [
                  { vi: "đơn 8: tạo", en: "order 8: created" },
                  { vi: "đơn 9: tạo", en: "order 9: created" },
                  { vi: "đơn 8: huỷ", en: "order 8: cancelled" },
                ],
              },
              { label: "partition 2", items: [] },
            ],
          },
          wide: true,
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
              vi: "Topic có 3 partition thì consumer thứ tư không nhận tin nào.",
              en: "If the topic has 3 partitions, a fourth consumer gets no messages.",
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
          art: {
            kind: "slots",
            rows: [
              { label: "consumer 1", items: ["partition 0"] },
              { label: "consumer 2", items: ["partition 1"] },
              { label: "consumer 3", items: ["partition 2"] },
              { label: "consumer 4", items: [] },
            ],
          },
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
      picture: "kubernetes",
      blocks: [
        {
          id: "up-vs-out",
          title: { vi: "Khác nhau giữa scale up và scale out", en: "Scale up vs scale out" },
          key: {
            vi: "Scale up là dùng máy mạnh hơn; scale out là chạy thêm máy sau load balancer.",
            en: "Scaling up means a bigger machine; scaling out means more machines behind a load balancer.",
          },
          hook: {
            vi: "Hệ thống nhỏ nên scale up trước, nhưng vẫn chạy hai instance để một máy hỏng không dừng dịch vụ.",
            en: "A small system can scale up first, but run two instances so one failure doesn't stop the service.",
          },
          points: [
            {
              vi: "Database thường scale up trước vì khó chia dữ liệu.",
              en: "Databases usually scale up first because data is hard to split.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: "Scale up",
                items: [
                  { vi: "Thêm CPU, RAM cho một máy", en: "More CPU and RAM for one machine" },
                  { vi: "Đơn giản, không đổi code", en: "Simple, no code change" },
                  { vi: "Cấu hình máy có giới hạn", en: "Hardware has a limit" },
                  { vi: "Máy hỏng là dừng cả hệ thống", en: "If it fails, the whole system stops" },
                ],
              },
              {
                name: "Scale out",
                items: [
                  { vi: "Thêm máy sau load balancer", en: "More machines behind a load balancer" },
                  { vi: "Service phải stateless", en: "Services must be stateless" },
                  { vi: "Thêm máy dần được, vận hành phức tạp hơn", en: "Grows step by step, more to operate" },
                  { vi: "Một máy hỏng, hệ thống vẫn chạy", en: "Survives losing one machine" },
                ],
              },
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
          art: {
            kind: "lanes",
            lanes: [
              { vi: "Người dùng", en: "User" },
              { vi: "Hai instance", en: "Two instances" },
            ],
            steps: [
              { lane: 0, text: { vi: "đăng nhập", en: "logs in" }, to: true },
              { lane: 1, text: { vi: "app 1 giữ session trong RAM", en: "app 1 keeps the session in RAM" } },
              { lane: 0, text: { vi: "mở trang đơn hàng", en: "opens the orders page" }, to: true },
              { lane: 1, text: { vi: "app 2 không có session: 401", en: "app 2 has no session: 401" }, bad: true },
            ],
          },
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
            kind: "tree",
            root: {
              label: "Load balancer",
              note: { vi: "gọi health check định kỳ", en: "runs health checks at intervals" },
              children: [
                { label: "app 1", note: { vi: "health check 200: nhận request", en: "health check 200: gets requests" } },
                { label: "app 2", note: { vi: "health check 200: nhận request", en: "health check 200: gets requests" } },
                { label: "app 3", note: { vi: "health check 503: ngừng nhận request", en: "health check 503: gets no requests" } },
              ],
            },
          },
          wide: true,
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
            kind: "layers",
            items: [
              { label: { vi: "1. Index, query", en: "1. Indexes, queries" }, note: { vi: "rẻ nhất, làm trước", en: "cheapest, do it first" } },
              { label: "2. Cache", note: { vi: "bớt lượt đọc vào DB", en: "fewer reads reach the DB" } },
              { label: "3. Read replica", note: { vi: "chia lượt đọc", en: "spreads the reads" } },
              { label: "4. Partition", note: { vi: "chia bảng lớn trong một DB", en: "splits a big table in one DB" } },
              { label: "5. Shard", note: { vi: "chia cả lượt ghi", en: "spreads the writes too" } },
            ],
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
            kind: "lanes",
            lanes: ["Primary", "Replica"],
            steps: [
              { lane: 0, text: { vi: "commit: tên mới là Lan", en: "commits: new name is Lan" } },
              { lane: 1, text: { vi: "đọc ngay: vẫn là tên cũ", en: "read right away: still the old name" }, bad: true },
              { lane: 0, text: { vi: "WAL tới replica", en: "WAL reaches the replica" }, to: true },
              { lane: 1, text: { vi: "áp dụng WAL", en: "applies WAL" } },
              { lane: 1, text: { vi: "đọc lại: Lan", en: "read again: Lan" } },
            ],
          },
        },
        {
          id: "sharding",
          title: { vi: "Sharding và cách chọn shard key", en: "Sharding and choosing a shard key" },
          key: {
            vi: "Sharding chia dữ liệu ra nhiều database theo shard key, ví dụ `customerId`.",
            en: "Sharding splits data across several databases by a shard key, such as `customerId`.",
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
          art: {
            kind: "slots",
            rows: [
              { label: "shard 0", items: [{ vi: "khách 3", en: "customer 3" }, { vi: "khách 6", en: "customer 6" }, { vi: "khách 9", en: "customer 9" }] },
              { label: "shard 1", items: [{ vi: "khách 1", en: "customer 1" }, { vi: "khách 4", en: "customer 4" }, { vi: "khách 7", en: "customer 7" }] },
              { label: "shard 2", items: [{ vi: "khách 2", en: "customer 2" }, { vi: "khách 5", en: "customer 5" }, { vi: "khách 8", en: "customer 8" }] },
            ],
          },
          wide: true,
        },
        {
          id: "consistent-hashing",
          title: { vi: "Consistent hashing khi thêm shard", en: "Consistent hashing when you add a shard" },
          key: {
            vi: "Consistent hashing giúp thêm một shard mà chỉ phải chuyển một phần nhỏ dữ liệu.",
            en: "With consistent hashing, adding a shard moves only a small part of the data.",
          },
          points: [
            { vi: "Với `hash % N`, N đổi thì hầu hết key đổi shard.", en: "With `hash % N`, most keys change shard when N changes." },
            { vi: "Consistent hashing đặt key và shard lên cùng một vòng tròn.", en: "Consistent hashing places keys and shards on the same ring." },
            { vi: "Mỗi shard có nhiều virtual node để dữ liệu chia đều hơn.", en: "Each shard gets many virtual nodes so data spreads more evenly." },
          ],
          art: {
            kind: "bars",
            bars: [
              { label: { vi: "`hash % N`, từ 4 lên 5 shard", en: "`hash % N`, from 4 to 5 shards" }, value: 80, show: { vi: "80% key phải chuyển", en: "80% of keys move" } },
              { label: { vi: "Consistent hashing, từ 4 lên 5 shard", en: "Consistent hashing, from 4 to 5 shards" }, value: 20, show: { vi: "khoảng 20%", en: "about 20%" } },
              { label: { vi: "`hash % N`, từ 9 lên 10 shard", en: "`hash % N`, from 9 to 10 shards" }, value: 90, show: "90%" },
              { label: { vi: "Consistent hashing, từ 9 lên 10 shard", en: "Consistent hashing, from 9 to 10 shards" }, value: 10, show: { vi: "khoảng 10%", en: "about 10%" } },
            ],
          },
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
          art: {
            kind: "flow",
            steps: [
              { vi: "rate limit chặn phần vượt", en: "rate limit stops the excess" },
              { vi: "queue giữ việc chậm", en: "queue holds slow work" },
              { vi: "worker xử lý dần", en: "workers drain the queue" },
              { vi: "autoscale thêm instance", en: "autoscaling adds instances" },
            ],
          },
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
      picture: "database",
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
            {
              vi: "Eventual: ngừng ghi thì các bản sao dần giống nhau.",
              en: "Eventual: once writes stop, the copies end up the same.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: "Strong",
                items: [
                  { vi: "Chậm hơn vì các node phải thống nhất", en: "Slower, because nodes must agree" },
                  { vi: "Mất mạng giữa các node: có thể từ chối", en: "May refuse requests when nodes lose contact" },
                  { vi: "Số dư, đặt chỗ, tồn kho", en: "Balances, bookings, stock" },
                ],
              },
              {
                name: "Eventual",
                items: [
                  { vi: "Nhanh hơn, không chờ các node khác", en: "Faster, no waiting for other nodes" },
                  { vi: "Mất mạng vẫn trả lời, có thể cũ", en: "Still answers, possibly with old data" },
                  { vi: "Bảng tin, lượt thích, tìm kiếm", en: "Feeds, like counts, search" },
                ],
              },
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
              vi: "C trong CAP là linearizability, khác với C trong ACID.",
              en: "The C in CAP is linearizability, which differs from the C in ACID.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: [
              { vi: "Nhóm đa số", en: "Majority side" },
              { vi: "Node bị tách", en: "Isolated node" },
            ],
            steps: [
              { lane: 0, text: { vi: "mạng đứt giữa hai bên", en: "the network between them is cut" }, bad: true },
              { lane: 0, text: { vi: "ghi tồn kho = 4", en: "writes stock = 4" } },
              { lane: 1, text: { vi: "vẫn đang giữ tồn kho = 5", en: "still holds stock = 5" } },
              { lane: 1, text: { vi: "hệ CP: từ chối đọc", en: "CP system: refuses the read" } },
              { lane: 1, text: { vi: "hệ AP: trả 5, dữ liệu cũ", en: "AP system: returns 5, stale" } },
            ],
          },
        },
        {
          id: "pacelc",
          title: { vi: "PACELC mở rộng định lý CAP thế nào", en: "How PACELC extends the CAP theorem" },
          key: {
            vi: "PACELC bổ sung cho CAP: khi mạng bình thường phải chọn độ trễ hoặc nhất quán.",
            en: "PACELC adds to CAP: even when the network is fine, you trade latency against consistency.",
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
            kind: "tree",
            root: {
              label: { vi: "Mạng có bị chia cắt không?", en: "Is there a network partition?" },
              children: [
                {
                  label: { vi: "Có (Partition)", en: "Yes (Partition)" },
                  children: [
                    { label: "Availability", note: "Cassandra, DynamoDB" },
                    { label: "Consistency", note: "HBase, Spanner" },
                  ],
                },
                {
                  label: { vi: "Không (Else)", en: "No (Else)" },
                  children: [
                    { label: "Latency", note: "Cassandra, DynamoDB" },
                    { label: "Consistency", note: "HBase, Spanner" },
                  ],
                },
              ],
            },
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
            steps: [
              { vi: "coordinator gửi PREPARE", en: "coordinator sends PREPARE" },
              { vi: "A, B giữ khoá, trả lời YES", en: "A and B hold locks, vote YES" },
              { vi: "coordinator gửi COMMIT", en: "coordinator sends COMMIT" },
              { vi: "A, B commit và nhả khoá", en: "A and B commit, release locks" },
            ],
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
            kind: "lanes",
            lanes: [
              { vi: "Các bước", en: "Steps" },
              { vi: "Hoàn tác", en: "Compensation" },
            ],
            steps: [
              { lane: 0, text: { vi: "1. tạo đơn PENDING", en: "1. create order as PENDING" } },
              { lane: 0, text: { vi: "2. trừ tiền", en: "2. charge the customer" } },
              { lane: 0, text: { vi: "3. giữ hàng: hết hàng", en: "3. reserve stock: sold out" }, to: true, bad: true },
              { lane: 1, text: { vi: "hoàn tiền của bước 2", en: "refund step 2" } },
              { lane: 1, text: { vi: "huỷ đơn của bước 1", en: "cancel the order from step 1" } },
            ],
          },
          wide: true,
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
            kind: "compare",
            sides: [
              {
                name: "Orchestration",
                items: [
                  { vi: "Toàn bộ luồng ở một chỗ, dễ theo dõi", en: "The whole flow in one place, easy to trace" },
                  { vi: "Orchestrator dễ phình to vì nhiều logic", en: "The orchestrator can collect too much logic" },
                  { vi: "Hợp luồng nhiều bước, nhiều nhánh lỗi", en: "Fits many steps and failure branches" },
                ],
              },
              {
                name: "Choreography",
                items: [
                  { vi: "Không có service trung tâm, ít phụ thuộc nhau", en: "No central service, loosely coupled" },
                  { vi: "Khó thấy cả luồng, sự kiện dễ vòng", en: "Full flow is hard to see, events can loop" },
                  { vi: "Hợp luồng hai, ba bước", en: "Fits flows of two or three steps" },
                ],
              },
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
              vi: "Job đối soát so đơn với cổng thanh toán, báo chỗ lệch.",
              en: "A reconciliation job compares orders with the payment gateway and reports mismatches.",
            },
          ],
          art: {
            kind: "slots",
            rows: [
              { label: { vi: "đơn 101", en: "order 101" }, items: ["PAID", { vi: "cổng: đã thu", en: "gateway: charged" }] },
              { label: { vi: "đơn 102", en: "order 102" }, items: ["PENDING", { vi: "cổng: đã thu", en: "gateway: charged" }, { vi: "lệch", en: "mismatch" }] },
              { label: { vi: "đơn 103", en: "order 103" }, items: ["PAID", { vi: "cổng: đã thu", en: "gateway: charged" }] },
            ],
          },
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
    {
      id: "rest-api",
      title: { vi: "Thiết kế REST API", en: "REST API design" },
      topics: ["web-api"],
      picture: "api",
      blocks: [
        {
          id: "resource-paths",
          title: { vi: "Đặt đường dẫn theo tài nguyên", en: "Naming paths after resources" },
          key: {
            vi: "Đường dẫn là danh từ chỉ tài nguyên, còn method HTTP nói hành động.",
            en: "The path is a noun that names the resource; the HTTP method says what to do.",
          },
          points: [
            { vi: "Dùng `POST /orders`, không dùng `/createOrder`.", en: "Use `POST /orders`, not `/createOrder`." },
            { vi: "Lọc và sắp xếp bằng query: `/orders?status=PAID&sort=-createdAt`.", en: "Filter and sort in the query: `/orders?status=PAID&sort=-createdAt`." },
            { vi: "Chỉ nên lồng một cấp; sâu hơn thì dùng đường dẫn riêng.", en: "Nest one level at most; for anything deeper, use a separate path." },
          ],
          art: {
            kind: "tree",
            root: {
              label: "/orders",
              note: { vi: "GET danh sách, POST tạo đơn", en: "GET the list, POST a new order" },
              children: [
                {
                  label: "/orders/42",
                  note: { vi: "GET, PUT, PATCH, DELETE một đơn", en: "GET, PUT, PATCH, DELETE one order" },
                  children: [
                    { label: "/orders/42/items", note: { vi: "các dòng hàng của đơn", en: "the order's line items" } },
                    { label: "/orders/42/cancellation", note: { vi: "POST để huỷ đơn", en: "POST to cancel the order" } },
                  ],
                },
              ],
            },
          },
        },
        {
          id: "methods",
          title: { vi: "HTTP method và tính idempotent", en: "HTTP methods and idempotency" },
          key: {
            vi: "Method idempotent gọi nhiều lần thì trạng thái server vẫn như gọi một lần.",
            en: "Calling an idempotent method many times leaves the server in the same state as calling it once.",
          },
          points: [
            { vi: "DELETE lần hai trả 404 vẫn là idempotent.", en: "A second DELETE that returns 404 is still idempotent." },
            { vi: "Client chỉ tự retry an toàn với method idempotent.", en: "Clients can safely retry on their own only for idempotent methods." },
          ],
          art: {
            kind: "table",
            head: ["Method", { vi: "Dùng để", en: "Used to" }, "Idempotent"],
            rows: [
              ["GET", { vi: "đọc, không đổi dữ liệu", en: "read, changes nothing" }, { vi: "có", en: "yes" }],
              ["PUT", { vi: "thay toàn bộ tài nguyên", en: "replace the whole resource" }, { vi: "có", en: "yes" }],
              ["DELETE", { vi: "xoá", en: "delete" }, { vi: "có", en: "yes" }],
              ["PATCH", { vi: "sửa vài field", en: "change some fields" }, { vi: "không đảm bảo", en: "not guaranteed" }],
              ["POST", { vi: "tạo mới, chạy một lệnh", en: "create, or run a command" }, { vi: "không", en: "no" }],
            ],
          },
        },
        {
          id: "status-codes",
          title: { vi: "Chọn HTTP status code", en: "Choosing an HTTP status code" },
          key: {
            vi: "4xx là client phải sửa request, 5xx là lỗi ở phía server.",
            en: "4xx means the client has to fix the request; 5xx means the server side failed.",
          },
          points: [
            { vi: "Tạo xong trả 201 kèm header `Location` tới tài nguyên mới.", en: "After a create, return 201 with a `Location` header for the new resource." },
            { vi: "Việc chạy nền thì trả 202, client hỏi kết quả sau.", en: "For background work, return 202 and let the client check later." },
            { vi: "Đừng trả 200 kèm lỗi trong body, monitoring sẽ không thấy.", en: "Don't return 200 with an error in the body; monitoring won't see it." },
          ],
          art: {
            kind: "slots",
            rows: [
              { label: { vi: "Thành công", en: "Success" }, items: ["200 OK", "201 Created", "202 Accepted", "204 No Content"] },
              {
                label: { vi: "Request sai", en: "Bad request" },
                items: [
                  { vi: "400 sai dữ liệu", en: "400 invalid data" },
                  { vi: "401 chưa xác thực", en: "401 not authenticated" },
                  { vi: "403 thiếu quyền", en: "403 not allowed" },
                  { vi: "404 không có", en: "404 not found" },
                ],
              },
              {
                label: { vi: "Chưa làm được", en: "Can't do it now" },
                items: [
                  { vi: "409 xung đột dữ liệu", en: "409 conflict" },
                  { vi: "412 sai phiên bản", en: "412 version mismatch" },
                  { vi: "429 gọi quá nhiều", en: "429 too many requests" },
                ],
              },
              {
                label: { vi: "Lỗi server", en: "Server error" },
                items: [
                  { vi: "500 lỗi trong code", en: "500 bug in the code" },
                  { vi: "503 đang quá tải", en: "503 overloaded" },
                  { vi: "504 gateway chờ quá lâu", en: "504 gateway timeout" },
                ],
              },
            ],
          },
          wide: true,
        },
        {
          id: "problem-detail",
          title: { vi: "Định dạng lỗi ProblemDetail (RFC 9457)", en: "The ProblemDetail error format (RFC 9457)" },
          key: {
            vi: "Mọi lỗi nên trả cùng một định dạng JSON để client chỉ xử lý một kiểu.",
            en: "Return every error in one JSON format so clients handle a single shape.",
          },
          points: [
            { vi: "Client rẽ nhánh theo `type`; `detail` để người đọc.", en: "Clients branch on `type`; `detail` is for people to read." },
            { vi: "`@ExceptionHandler` trong Spring trả về được object `ProblemDetail`.", en: "In Spring, an `@ExceptionHandler` can return a `ProblemDetail` object." },
            { vi: "Không đưa stack trace hay câu SQL vào response.", en: "Never put a stack trace or SQL in the response." },
          ],
          art: {
            kind: "code",
            lines: [
              { code: '{ "type": "https://example.com/errors/out-of-stock",', note: { vi: "mã loại lỗi, cố định", en: "stable error type" } },
              { code: '  "title": "Out of stock", "status": 409,' },
              { code: '  "detail": "SKU A12 has 0 left", "sku": "A12" }', note: { vi: "sku là field tự thêm", en: "sku is a custom field" } },
            ],
          },
        },
        {
          id: "pagination",
          title: { vi: "Phân trang bằng offset và cursor", en: "Offset and cursor pagination" },
          key: {
            vi: "Offset đọc rồi bỏ các dòng phía trước; cursor đi thẳng tới dòng cần đọc.",
            en: "Offset reads and throws away the earlier rows; a cursor goes straight to the rows it needs.",
          },
          points: [
            { vi: "Cursor: `WHERE (created_at, id) < (?, ?)`, có index hai cột này.", en: "Cursor: `WHERE (created_at, id) < (?, ?)`, with an index on both columns." },
            { vi: "Có dòng mới chèn vào thì trang offset bị lặp dòng.", en: "When new rows are inserted, offset pages repeat rows." },
            { vi: "Cursor không nhảy thẳng tới trang 50 được.", en: "A cursor can't jump straight to page 50." },
          ],
          art: {
            kind: "bars",
            bars: [
              { label: { vi: "Offset, trang 100 (20 dòng một trang)", en: "Offset, page 100 (20 rows a page)" }, value: 2000, show: { vi: "đọc 2.000 dòng", en: "2,000 rows read" } },
              { label: { vi: "Offset, trang 1.000", en: "Offset, page 1,000" }, value: 20000, show: { vi: "đọc 20.000 dòng", en: "20,000 rows read" } },
              { label: { vi: "Cursor, trang nào cũng vậy", en: "Cursor, any page" }, value: 20, show: { vi: "đọc 20 dòng", en: "20 rows read" } },
            ],
          },
        },
        {
          id: "idempotency-key",
          title: { vi: "Idempotency key cho lệnh tạo", en: "Idempotency keys for create requests" },
          key: {
            vi: "Client gửi kèm một key, server gặp lại key đó thì trả kết quả cũ.",
            en: "The client sends a key, and when the server sees it again it returns the first result.",
          },
          hook: {
            vi: "Đặt unique constraint trên (client_id, key), vì hai retry có thể tới cùng lúc.",
            en: "Put a unique constraint on (client_id, key), because two retries can arrive at once.",
          },
          points: [
            { vi: "Client sinh key khi người dùng bấm nút, retry giữ nguyên.", en: "The client creates the key on the user's click and keeps it for retries." },
            { vi: "Đơn hàng và response đã lưu phải commit trong cùng transaction.", en: "The order and the saved response must commit in the same transaction." },
            { vi: "Cùng key khác body thì trả 422; đang xử lý thì 409.", en: "Same key with a different body gets 422; still in progress gets 409." },
          ],
          art: {
            kind: "lanes",
            lanes: ["Client", "Server"],
            steps: [
              { lane: 0, text: "POST /orders, key k1", to: true },
              { lane: 1, text: { vi: "tạo đơn 42, lưu k1", en: "creates order 42, saves k1" } },
              { lane: 1, text: { vi: "trả 201 nhưng mạng đứt", en: "returns 201, but the network drops" }, bad: true },
              { lane: 0, text: { vi: "timeout, gửi lại với key k1", en: "times out, resends with key k1" }, to: true },
              { lane: 1, text: { vi: "đã có k1, không tạo đơn mới", en: "k1 exists, creates nothing" } },
              { lane: 1, text: { vi: "trả lại 201, đơn 42", en: "returns 201, order 42 again" }, to: true },
            ],
          },
          wide: true,
        },
        {
          id: "versioning",
          title: { vi: "Đổi phiên bản API", en: "API versioning" },
          key: {
            vi: "Chỉ mở v2 khi thay đổi làm hỏng client cũ, và chạy song song với v1.",
            en: "Open a v2 only when a change breaks existing clients, and run it alongside v1.",
          },
          points: [
            { vi: "Thêm field hay endpoint thường không làm hỏng client cũ.", en: "Adding a field or an endpoint usually breaks nobody." },
            { vi: "Xoá, đổi tên, đổi kiểu của field thì làm hỏng.", en: "Removing, renaming or retyping a field does." },
            { vi: 'Spring Framework 7 hỗ trợ sẵn: `@GetMapping(version = "2")`.', en: 'Spring Framework 7 has built-in support: `@GetMapping(version = "2")`.' },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "chạy /v2 cạnh /v1", en: "run /v2 next to /v1" },
              { vi: "/v1 trả header Deprecation, Sunset", en: "/v1 sends Deprecation and Sunset headers" },
              { vi: "đo ai còn gọi /v1", en: "measure who still calls /v1" },
              { vi: "tắt /v1", en: "turn off /v1" },
            ],
          },
        },
        {
          id: "etag",
          title: { vi: "Tránh ghi đè bằng ETag và If-Match", en: "Preventing lost updates with ETag and If-Match" },
          key: {
            vi: "Client gửi lại phiên bản đã đọc, server chỉ ghi khi phiên bản chưa đổi.",
            en: "The client sends back the version it read, and the server writes only if it hasn't changed.",
          },
          points: [
            { vi: "Dùng JPA thì lấy số `@Version` làm ETag.", en: "With JPA, use the `@Version` number as the ETag." },
            { vi: "GET kèm `If-None-Match`: chưa đổi thì trả 304, không có body.", en: "GET with `If-None-Match`: if nothing changed, return 304 with no body." },
          ],
          art: {
            kind: "lanes",
            lanes: ["Lan", "Minh"],
            steps: [
              { lane: 0, text: 'GET, ETag "5"' },
              { lane: 1, text: 'GET, ETag "5"' },
              { lane: 0, text: { vi: 'PUT, If-Match "5": ghi được', en: 'PUT, If-Match "5": saved' } },
              { lane: 1, text: { vi: 'PUT, If-Match "5": lỗi 412', en: 'PUT, If-Match "5": error 412' }, bad: true },
            ],
          },
        },
      ],
      questions: [
        {
          q: { vi: "Safe và idempotent khác nhau thế nào?", en: "What is the difference between safe and idempotent?" },
          a: {
            vi: "Safe là method không làm đổi dữ liệu, như GET. Idempotent là gọi nhiều lần thì trạng thái server vẫn như gọi một lần, như PUT và DELETE. POST không có cả hai tính chất nên retry có thể tạo trùng.",
            en: "A safe method doesn't change data, like GET. An idempotent one leaves the server in the same state no matter how many times you call it, like PUT and DELETE. POST is neither, so a retry can create a duplicate.",
          },
          question: { topic: "web-api", slug: "safe-vs-idempotent-http-methods" },
        },
        {
          q: { vi: "Client retry POST tạo đơn, làm sao để không tạo trùng?", en: "A client retries a POST that creates an order. How do you avoid a duplicate?" },
          a: {
            vi: "Client sinh một idempotency key cho mỗi lần bấm đặt hàng và giữ nguyên khi retry. Server lưu key với unique constraint, còn response thì commit cùng đơn hàng; gặp lại key cũ thì trả response đã lưu.",
            en: "The client creates one idempotency key per click on Place order and keeps it for retries. The server stores the key under a unique constraint, commits the response together with the order, and returns that saved response when it sees the key again.",
          },
          question: { topic: "web-api", slug: "idempotency-key-rest-api" },
        },
        {
          q: { vi: "Khi nào dùng cursor thay cho offset để phân trang?", en: "When do you use a cursor instead of an offset for paging?" },
          a: {
            vi: "Khi bảng lớn, người dùng cuộn sâu hoặc dữ liệu được thêm liên tục, vì offset phải đọc rồi bỏ các dòng phía trước và dễ lặp dòng. Trang quản trị ít dữ liệu, cần nhảy tới trang bất kỳ thì offset vẫn hợp.",
            en: "When the table is large, users scroll deep or rows are added all the time, because an offset reads and discards the earlier rows and can repeat some. For a small admin list where people jump to any page, offset is fine.",
          },
        },
      ],
      recall: [
        { vi: "Đường dẫn là danh từ, method nói hành động.", en: "Paths are nouns; the method says the action." },
        { vi: "GET, PUT, DELETE idempotent; POST thì không.", en: "GET, PUT and DELETE are idempotent; POST is not." },
        { vi: "401 chưa xác thực, 403 thiếu quyền, 409 xung đột.", en: "401 not authenticated, 403 not allowed, 409 conflict." },
        { vi: "Lỗi trả theo ProblemDetail, client đọc `type`.", en: "Errors use ProblemDetail; clients read `type`." },
        { vi: "Trang sâu thì dùng cursor thay cho offset.", en: "For deep pages, use a cursor instead of an offset." },
        { vi: "Retry lệnh tạo phải giữ nguyên idempotency key.", en: "Retries of a create keep the same idempotency key." },
      ],
    },
    {
      id: "resilience",
      title: { vi: "Distributed lock, circuit breaker và API gateway", en: "Distributed locks, circuit breakers and API gateways" },
      topics: ["microservices"],
      picture: "spring",
      blocks: [
        {
          id: "timeout",
          title: { vi: "Đặt timeout cho mọi lời gọi ra ngoài", en: "Setting a timeout on every outbound call" },
          key: {
            vi: "Không có timeout, một service chậm có thể giữ hết thread của bên gọi.",
            en: "Without a timeout, one slow service can hold every thread of its caller.",
          },
          points: [
            { vi: "Hình tính với 7 lời gọi mỗi giây, SMS chậm 30 giây.", en: "The chart assumes 7 SMS calls a second, each taking 30 seconds." },
            { vi: "Đặt cả connect timeout và read timeout, dựa theo p99.", en: "Set both a connect and a read timeout, based on the p99." },
            { vi: "`HttpClient` của JDK mặc định không có timeout.", en: "The JDK `HttpClient` has no timeout by default." },
          ],
          art: {
            kind: "bars",
            bars: [
              { label: { vi: "Không timeout: số thread cần giữ", en: "No timeout: threads needed" }, value: 210, show: "7 × 30 = 210" },
              { label: { vi: "Số thread tối đa mặc định của Tomcat", en: "Tomcat's default maximum" }, value: 200, show: "200" },
              { label: { vi: "Timeout 2 giây: số thread cần giữ", en: "2-second timeout: threads needed" }, value: 14, show: "7 × 2 = 14" },
            ],
          },
        },
        {
          id: "retry",
          title: { vi: "Retry có backoff và jitter", en: "Retry with backoff and jitter" },
          key: {
            vi: "Mỗi lần retry chờ lâu hơn và ngẫu nhiên, để client không gọi cùng lúc.",
            en: "Each retry waits longer, by a random amount, so clients don't all call back at once.",
          },
          points: [
            { vi: "Chỉ retry lỗi tạm thời như 503 và thao tác idempotent.", en: "Retry only temporary errors such as 503, on idempotent operations." },
            { vi: "Ba tầng cùng gọi 3 lần thì thành 27 lời gọi.", en: "Three layers that each try 3 times make 27 calls." },
            { vi: "Spring Framework 7 có sẵn `@Retryable`, bật bằng `@EnableResilientMethods`.", en: "Spring Framework 7 includes `@Retryable`, enabled with `@EnableResilientMethods`." },
          ],
          art: {
            kind: "slots",
            rows: [
              { label: { vi: "Lần 1", en: "Try 1" }, items: [{ vi: "gọi ngay", en: "call now" }, "503"] },
              { label: { vi: "Lần 2", en: "Try 2" }, items: [{ vi: "chờ 0 tới 1 giây", en: "wait 0 to 1 s" }, "503"] },
              { label: { vi: "Lần 3", en: "Try 3" }, items: [{ vi: "chờ 0 tới 2 giây", en: "wait 0 to 2 s" }, "503"] },
              { label: { vi: "Lần 4", en: "Try 4" }, items: [{ vi: "chờ 0 tới 4 giây", en: "wait 0 to 4 s" }, "200"] },
            ],
          },
        },
        {
          id: "circuit-breaker",
          title: { vi: "Ba trạng thái của circuit breaker", en: "The three states of a circuit breaker" },
          key: {
            vi: "Circuit breaker ngừng gọi một service đang lỗi, rồi gọi thử lại sau một lúc.",
            en: "A circuit breaker stops calling a failing service, then tries it again after a while.",
          },
          hook: {
            vi: "Các số trong hình là mặc định của Resilience4j; nên chỉnh lại theo từng service.",
            en: "The numbers in the drawing are Resilience4j defaults; tune them for each service.",
          },
          points: [
            { vi: "Gọi thử vẫn lỗi thì quay về OPEN và chờ tiếp.", en: "If the trial calls fail, it goes back to OPEN and waits again." },
            { vi: "Nên đếm cả lời gọi chậm, không chỉ lời gọi lỗi.", en: "Count slow calls as well as failed ones." },
            { vi: "Khi OPEN, trả fallback như dữ liệu cache cũ.", en: "While OPEN, return a fallback such as older cached data." },
          ],
          art: {
            kind: "lanes",
            lanes: [
              { vi: "Trạng thái", en: "State" },
              { vi: "Lời gọi", en: "Calls" },
            ],
            steps: [
              { lane: 0, text: "CLOSED" },
              { lane: 1, text: { vi: "gọi bình thường, đếm lỗi", en: "go through, failures are counted" } },
              { lane: 0, text: { vi: "từ 50% lỗi: OPEN", en: "50% or more fail: OPEN" } },
              { lane: 1, text: { vi: "bị từ chối ngay", en: "are rejected at once" }, bad: true },
              { lane: 0, text: { vi: "sau 60 giây: HALF_OPEN", en: "after 60 seconds: HALF_OPEN" } },
              { lane: 1, text: { vi: "cho 10 lời gọi thử", en: "10 trial calls are allowed" } },
              { lane: 0, text: { vi: "thử thành công: CLOSED", en: "trials succeed: CLOSED" } },
            ],
          },
          wide: true,
        },
        {
          id: "bulkhead",
          title: { vi: "Giới hạn lời gọi đồng thời bằng bulkhead", en: "Limiting concurrent calls with a bulkhead" },
          key: {
            vi: "Bulkhead giới hạn số lời gọi đồng thời tới mỗi service, giữ thread cho việc khác.",
            en: "A bulkhead caps concurrent calls to each service and keeps threads free for other work.",
          },
          points: [
            { vi: "Đủ giới hạn thì lời gọi mới phải chờ hoặc bị lỗi.", en: "At the limit, new calls are rejected or have to wait." },
            { vi: "Dùng virtual thread vẫn cần, vì connection pool có hạn.", en: "You still need it with virtual threads, because connection pools are limited." },
            { vi: "Spring Framework 7 có `@ConcurrencyLimit`; Resilience4j có `@Bulkhead`.", en: "Spring Framework 7 has `@ConcurrencyLimit`; Resilience4j has `@Bulkhead`." },
          ],
          art: {
            kind: "bars",
            bars: [
              { label: { vi: "SMS chậm, không có bulkhead", en: "Slow SMS, no bulkhead" }, value: 200, show: { vi: "giữ cả 200 thread", en: "holds all 200 threads" } },
              { label: { vi: "SMS chậm, bulkhead 20", en: "Slow SMS, bulkhead of 20" }, value: 20, show: { vi: "giữ 20 thread", en: "holds 20 threads" } },
              { label: { vi: "Khi đó còn lại cho thanh toán", en: "Then left for payments" }, value: 180, show: { vi: "180 thread", en: "180 threads" } },
            ],
          },
        },
        {
          id: "redis-lock",
          title: { vi: "Distributed lock bằng Redis", en: "A distributed lock with Redis" },
          key: {
            vi: "`SET NX PX` đặt khoá có hạn, nên instance giữ khoá chết thì khoá tự mất.",
            en: "`SET NX PX` creates a lock that expires, so it goes away if the instance holding it dies.",
          },
          points: [
            { vi: "Giá trị là mã ngẫu nhiên, tránh xoá nhầm khoá người khác.", en: "The value is a random id, so nobody deletes another holder's lock." },
            { vi: "So mã rồi xoá phải nằm trong một script Lua.", en: "Comparing the id and deleting must happen in one Lua script." },
            { vi: "Redisson tự gia hạn khoá nếu không đặt thời hạn riêng.", en: "Redisson renews the lock for you unless you set your own lease time." },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "SET lock:report 8f3a NX PX 30000", note: { vi: "chưa ai giữ thì lấy được, hạn 30 giây", en: "succeeds only if free, expires in 30 s" } },
              { code: 'if redis.call("GET", KEYS[1]) == ARGV[1] then' },
              { code: '  return redis.call("DEL", KEYS[1]) end', note: { vi: "chỉ xoá khoá của mình", en: "delete only your own lock" } },
            ],
          },
        },
        {
          id: "fencing-token",
          title: { vi: "Fencing token khi khoá hết hạn giữa chừng", en: "Fencing tokens for a lock that expires midway" },
          key: {
            vi: "Mỗi lần lấy khoá có số tăng dần, nơi lưu từ chối số cũ hơn.",
            en: "Each lock comes with a growing number, and the storage rejects writes with an older one.",
          },
          points: [
            { vi: "Kiểm khi ghi: `UPDATE … WHERE id = ? AND fence < ?`.", en: "Check on write: `UPDATE … WHERE id = ? AND fence < ?`." },
            { vi: "Tăng TTL chỉ làm lỗi hiếm hơn, không hết hẳn.", en: "A longer TTL makes the bug rarer but doesn't remove it." },
            { vi: "Redis failover cũng có thể mất khoá vì replica nhận trễ.", en: "A Redis failover can lose the lock too, because replication is asynchronous." },
          ],
          art: {
            kind: "lanes",
            lanes: ["Worker A", "Worker B"],
            steps: [
              { lane: 0, text: { vi: "lấy khoá, token 33", en: "gets the lock, token 33" } },
              { lane: 0, text: { vi: "GC dừng lâu, khoá hết hạn", en: "long GC pause, the lock expires" } },
              { lane: 1, text: { vi: "lấy khoá, token 34", en: "gets the lock, token 34" } },
              { lane: 1, text: { vi: "ghi với token 34: được", en: "writes with token 34: accepted" } },
              { lane: 0, text: { vi: "ghi với token 33: bị từ chối", en: "writes with token 33: rejected" }, bad: true },
            ],
          },
          wide: true,
        },
        {
          id: "database-lock",
          title: { vi: "Khi nào khoá trong database là đủ", en: "When a database lock is enough" },
          key: {
            vi: "Dữ liệu cần bảo vệ nằm trong một database thì dùng khoá của database đó.",
            en: "If the data you protect lives in one database, use that database's own locks.",
          },
          points: [
            { vi: "Trừ kho chỉ cần `UPDATE` có điều kiện `qty > 0`.", en: "Taking stock needs only an `UPDATE` with the condition `qty > 0`." },
            { vi: "ShedLock lưu được khoá cho `@Scheduled` ngay trong một bảng.", en: "ShedLock can keep the lock for `@Scheduled` jobs in a table." },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: { vi: "Khoá database", en: "Database lock" },
                items: [
                  { vi: "`FOR UPDATE` hoặc cột version", en: "`FOR UPDATE` or a version column" },
                  { vi: "Khoá dòng nhả khi commit, rollback", en: "Row locks end on commit or rollback" },
                  { vi: "Tồn kho, số dư, đặt chỗ", en: "Stock, balances, bookings" },
                ],
              },
              {
                name: { vi: "Khoá Redis", en: "Redis lock" },
                items: [
                  { vi: "`SET NX PX`, có thời hạn", en: "`SET NX PX`, with an expiry" },
                  { vi: "Có thể hết hạn khi đang làm", en: "Can expire while you are working" },
                  { vi: "Việc chạy trùng chỉ tốn công", en: "Work where a duplicate only wastes time" },
                ],
              },
            ],
          },
        },
        {
          id: "api-gateway",
          title: { vi: "Vai trò của API gateway", en: "What an API gateway does" },
          key: {
            vi: "API gateway xác thực, rate limit rồi chuyển request tới đúng service.",
            en: "An API gateway authenticates, rate limits and routes each request to the right service.",
          },
          points: [
            { vi: "Load balancer chọn instance; gateway biết client nào đang gọi.", en: "A load balancer picks an instance; a gateway knows which client is calling." },
            { vi: "Cần chạy nhiều instance gateway, vì mọi request đi qua đó.", en: "Run several gateway instances, because every request goes through it." },
            { vi: "Không đặt logic nghiệp vụ trong gateway.", en: "Keep business logic out of the gateway." },
          ],
          art: {
            kind: "layers",
            items: [
              { label: { vi: "Xác thực", en: "Authentication" }, note: { vi: "token sai thì trả 401", en: "bad token gets 401" } },
              { label: "Rate limit", note: { vi: "vượt hạn mức thì trả 429", en: "over quota gets 429" } },
              { label: { vi: "Định tuyến", en: "Routing" }, note: { vi: "`/orders/**` tới order-service", en: "`/orders/**` to order-service" } },
              { label: "order-service", note: { vi: "tự kiểm quyền trên từng đơn", en: "checks access to each order itself" } },
            ],
          },
        },
      ],
      questions: [
        {
          q: { vi: "Circuit breaker và bulkhead khác nhau thế nào?", en: "How do a circuit breaker and a bulkhead differ?" },
          a: {
            vi: "Circuit breaker theo dõi tỉ lệ lời gọi lỗi và chậm, vượt ngưỡng thì từ chối ngay trong một thời gian. Bulkhead giới hạn số lời gọi đồng thời tới từng service. Em dùng cả hai, kèm timeout cho mỗi lời gọi.",
            en: "A circuit breaker watches the rate of failed and slow calls and rejects calls for a while once it passes a threshold. A bulkhead caps how many calls run at once to each service. I use both, with a timeout on every call.",
          },
          question: { topic: "microservices", slug: "circuit-breaker-bulkhead-cascading-failure" },
        },
        {
          q: { vi: "Distributed lock bằng Redis làm thế nào, khi nào không nên dùng?", en: "How do you build a distributed lock with Redis, and when shouldn't you?" },
          a: {
            vi: "Em dùng `SET NX PX` với một mã ngẫu nhiên và nhả khoá bằng Lua để chỉ xoá khoá của mình. Khoá có thể hết hạn khi việc chưa xong, nên với tiền hay tồn kho trong một database em dùng khoá của database.",
            en: "I use `SET NX PX` with a random id and release it with Lua so I only delete my own lock. The lock can expire before the work is done, so for money or stock in one database I use the database's locks.",
          },
          question: { topic: "caching-redis", slug: "redis-distributed-lock-basics" },
        },
        {
          q: { vi: "API gateway khác load balancer thế nào?", en: "How is an API gateway different from a load balancer?" },
          a: {
            vi: "Load balancer chia request cho các instance còn khoẻ. API gateway hiểu lời gọi API: ai gọi, còn hạn mức không, vào service nào. Thường load balancer đứng trước một cụm gateway.",
            en: "A load balancer spreads requests across healthy instances. An API gateway understands the API call: who is calling, whether they have quota left and which service it goes to. Usually a load balancer sits in front of a group of gateways.",
          },
          question: { topic: "system-design", slug: "api-gateway-vs-load-balancer" },
        },
      ],
      recall: [
        { vi: "Mọi lời gọi ra ngoài đều có timeout.", en: "Every outbound call has a timeout." },
        { vi: "Retry có backoff, jitter và chỉ ở một tầng.", en: "Retry with backoff and jitter, in one layer only." },
        { vi: "Circuit breaker: CLOSED, OPEN, rồi HALF_OPEN để gọi thử.", en: "Circuit breaker: CLOSED, OPEN, then HALF_OPEN for trials." },
        { vi: "Bulkhead giới hạn lời gọi đồng thời tới từng service.", en: "A bulkhead caps concurrent calls to each service." },
        { vi: "Khoá Redis có thể hết hạn; cần fencing token.", en: "Redis locks can expire; fencing tokens stop old writes." },
        { vi: "Dữ liệu trong một DB thì dùng khoá DB.", en: "Data in one DB: use the DB's locks." },
      ],
    },
  ],
};
