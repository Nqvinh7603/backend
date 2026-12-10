import type { Notebook } from "../types";

// Sổ tay Database: SQL, index, transaction, khoá, N+1, chuẩn hoá. Ví dụ theo PostgreSQL và MySQL InnoDB. Luật độ dài ở types.ts.
export const database: Notebook = {
  id: "database",
  title: { vi: "Database", en: "Databases" },
  summary: {
    vi: "SQL cơ bản, index, transaction và isolation, khoá, N+1, chuẩn hoá.",
    en: "SQL basics, indexes, transactions and isolation, locking, N+1, normalization.",
  },
  priceVnd: 49_000,
  pages: [
    {
      id: "sql-basics",
      title: { vi: "SQL cơ bản", en: "SQL basics" },
      topics: ["sql-queries"],
      blocks: [
        {
          id: "query-order",
          title: { vi: "Thứ tự chạy một câu SELECT", en: "The order a SELECT runs in" },
          key: {
            vi: "Viết SELECT trước, nhưng DB chạy FROM trước, SELECT gần cuối.",
            en: "You write SELECT first, but the DB runs FROM first and SELECT near the end.",
          },
          points: [
            {
              vi: "Vì vậy WHERE không dùng được alias đặt ở SELECT.",
              en: "That's why WHERE can't use an alias defined in SELECT.",
            },
          ],
          art: {
            kind: "flow",
            steps: ["FROM / JOIN", "WHERE", "GROUP BY", "HAVING", "SELECT", "ORDER BY", "LIMIT"],
          },
        },
        {
          id: "joins",
          title: "JOIN",
          key: {
            vi: "INNER giữ dòng khớp hai bên; LEFT giữ mọi dòng trái, thiếu thì NULL.",
            en: "INNER keeps rows matching on both sides; LEFT keeps every left row, NULLs where missing.",
          },
          points: [],
          art: {
            kind: "table",
            head: ["JOIN", { vi: "Giữ lại", en: "Keeps" }],
            rows: [
              ["INNER", { vi: "chỉ dòng khớp", en: "matching rows only" }],
              ["LEFT", { vi: "mọi dòng bảng trái", en: "every left row" }],
              ["FULL", { vi: "mọi dòng hai bên (MySQL không có)", en: "every row on both sides (not in MySQL)" }],
              ["CROSS", { vi: "mọi cặp, không điều kiện", en: "every pair, no condition" }],
            ],
          },
        },
        {
          id: "left-join-where",
          title: { vi: "Lọc LEFT JOIN: ON hay WHERE", en: "Filtering a LEFT JOIN: ON or WHERE" },
          key: {
            vi: "Lọc bảng phải trong WHERE sẽ loại dòng NULL: LEFT thành INNER.",
            en: "Filtering the right table in WHERE drops the NULL rows: LEFT becomes INNER.",
          },
          points: [
            {
              vi: "Ngoại lệ: `WHERE o.id IS NULL` để tìm dòng không khớp.",
              en: "Exception: `WHERE o.id IS NULL` to find unmatched rows.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "LEFT JOIN orders o ON o.user_id = u.id AND o.status = 'PAID'",
                note: { vi: "giữ mọi user", en: "keeps every user" },
              },
              {
                code: "LEFT JOIN orders o ON o.user_id = u.id WHERE o.status = 'PAID'",
                note: { vi: "mất user chưa có đơn", en: "drops users with no orders" },
              },
            ],
          },
        },
        {
          id: "where-having",
          title: "WHERE vs HAVING",
          key: {
            vi: "WHERE lọc dòng trước khi gom; HAVING lọc nhóm sau GROUP BY.",
            en: "WHERE filters rows before grouping; HAVING filters groups after GROUP BY.",
          },
          points: [
            {
              vi: "Lọc được ở WHERE thì đặt ở WHERE: gom ít dòng hơn.",
              en: "If WHERE can filter it, put it there: fewer rows to group.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "SELECT user_id, COUNT(*) FROM orders" },
              { code: "WHERE status = 'PAID' GROUP BY user_id" },
              { code: "HAVING COUNT(*) > 5;" },
            ],
          },
        },
        {
          id: "null",
          title: "NULL",
          key: {
            vi: "NULL là 'không biết': so sánh với NULL ra UNKNOWN, không phải true.",
            en: "NULL means unknown: comparing with NULL yields UNKNOWN, not true.",
          },
          points: [
            {
              vi: "Cột có thể NULL: dùng NOT EXISTS thay NOT IN.",
              en: "Nullable column: use NOT EXISTS instead of NOT IN.",
            },
          ],
          art: {
            kind: "table",
            head: [
              { vi: "Viết", en: "Write" },
              { vi: "Kết quả", en: "Result" },
            ],
            rows: [
              ["x = NULL", { vi: "không bao giờ khớp: dùng IS NULL", en: "never matches: use IS NULL" }],
              ["x NOT IN (1, NULL)", { vi: "không trả dòng nào", en: "returns no rows" }],
              ["COUNT(col), AVG(col)", { vi: "bỏ qua NULL", en: "skip NULLs" }],
            ],
          },
        },
        {
          id: "union",
          title: "UNION vs UNION ALL",
          key: {
            vi: "UNION bỏ dòng trùng (phải sort hoặc hash); UNION ALL giữ hết, nhanh hơn.",
            en: "UNION removes duplicates (a sort or hash); UNION ALL keeps everything and is faster.",
          },
          points: [
            {
              vi: "Biết chắc không trùng: dùng UNION ALL.",
              en: "Sure there are no duplicates: use UNION ALL.",
            },
          ],
        },
        {
          id: "window",
          title: "Window function",
          key: {
            vi: "Window function tính trên nhóm mà vẫn giữ từng dòng, khác GROUP BY.",
            en: "A window function computes over a group yet keeps every row, unlike GROUP BY.",
          },
          points: [
            {
              vi: "Cần xử lý đồng hạng: RANK hoặc DENSE_RANK.",
              en: "Ties matter: RANK or DENSE_RANK.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "ROW_NUMBER() OVER (PARTITION BY dept ORDER BY salary DESC) AS rn",
                note: { vi: "đánh số trong từng phòng", en: "numbers rows per dept" },
              },
              {
                code: "SELECT * FROM (…) t WHERE rn <= 3",
                note: { vi: "top 3 mỗi phòng", en: "top 3 per dept" },
              },
            ],
          },
        },
        {
          id: "pagination",
          title: { vi: "Phân trang", en: "Pagination" },
          key: {
            vi: "OFFSET lớn vẫn đọc rồi bỏ các dòng trước; keyset tra thẳng bằng index.",
            en: "A large OFFSET still reads and discards earlier rows; keyset seeks via the index.",
          },
          points: [
            {
              vi: "Keyset không nhảy thẳng tới trang N được.",
              en: "Keyset can't jump straight to page N.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "ORDER BY id LIMIT 20 OFFSET 100000",
                note: { vi: "đọc ~100 020 dòng", en: "reads ~100,020 rows" },
              },
              {
                code: "WHERE id > :lastId ORDER BY id LIMIT 20",
                note: { vi: "keyset: trang nào cũng nhanh", en: "keyset: every page is fast" },
              },
            ],
          },
        },
      ],
      questions: [
        {
          q: {
            vi: "Câu SELECT chạy theo thứ tự nào?",
            en: "In what order does a SELECT run?",
          },
          a: {
            vi: "FROM, WHERE, GROUP BY, HAVING, SELECT, ORDER BY, LIMIT.",
            en: "FROM, WHERE, GROUP BY, HAVING, SELECT, ORDER BY, LIMIT.",
          },
          question: { topic: "sql-queries", slug: "sql-logical-query-processing-order" },
        },
        {
          q: {
            vi: "Lọc LEFT JOIN ở ON khác ở WHERE thế nào?",
            en: "Filtering a LEFT JOIN in ON vs WHERE?",
          },
          a: {
            vi: "ON lọc lúc nối, giữ dòng trái; WHERE lọc sau, loại dòng NULL.",
            en: "ON filters while joining and keeps left rows; WHERE filters after and drops NULL rows.",
          },
          question: { topic: "sql-queries", slug: "left-join-filter-on-vs-where" },
        },
        {
          q: { vi: "Vì sao OFFSET lớn chậm?", en: "Why is a large OFFSET slow?" },
          a: {
            vi: "DB vẫn đọc rồi bỏ các dòng trước; keyset tra thẳng bằng index.",
            en: "The DB still reads and discards earlier rows; keyset seeks via the index.",
          },
          question: { topic: "sql-queries", slug: "offset-vs-keyset-pagination" },
        },
      ],
      recall: [
        { vi: "FROM chạy trước, SELECT gần cuối.", en: "FROM runs first, SELECT near the end." },
        { vi: "LEFT JOIN: lọc bảng phải ở ON.", en: "LEFT JOIN: filter the right table in ON." },
        { vi: "WHERE lọc dòng, HAVING lọc nhóm.", en: "WHERE filters rows, HAVING filters groups." },
        { vi: "So với NULL: dùng IS NULL.", en: "Compare with NULL: use IS NULL." },
        { vi: "NOT IN gặp NULL: rỗng.", en: "NOT IN meets NULL: empty result." },
        { vi: "Trang sâu: keyset thay OFFSET.", en: "Deep pages: keyset, not OFFSET." },
      ],
    },
    {
      id: "index",
      title: { vi: "Index", en: "Indexes" },
      topics: ["sql-queries"],
      blocks: [
        {
          id: "what-index",
          title: { vi: "Index là gì", en: "What an index is" },
          key: {
            vi: "Index mặc định là B-tree đã sắp xếp: tìm O(log n), khỏi quét bảng.",
            en: "The default index is a sorted B-tree: O(log n) lookups, no full scan.",
          },
          hook: {
            vi: "Như mục lục cuối sách: tra trang, khỏi lật từng tờ.",
            en: "Like a book's index: look up the page, skip flipping.",
          },
          points: [
            {
              vi: "Đọc nhanh hơn, đổi lại ghi chậm hơn và tốn chỗ.",
              en: "Faster reads, paid for with slower writes and space.",
            },
          ],
        },
        {
          id: "btree",
          title: { vi: "B-tree bên trong", en: "Inside a B-tree" },
          key: {
            vi: "Đi từ gốc xuống lá, vài bước là tới dòng cần tìm.",
            en: "Walk from root to leaf; a few hops reach the row.",
          },
          points: [
            {
              vi: "Lá nối nhau: lọc khoảng và ORDER BY nhanh.",
              en: "Leaves are linked: ranges and ORDER BY are fast.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "gốc", en: "root" },
              { vi: "nhánh", en: "branch" },
              { vi: "lá", en: "leaf" },
              { vi: "dòng", en: "row" },
            ],
          },
        },
        {
          id: "clustered",
          title: {
            vi: "Clustered và secondary index",
            en: "Clustered vs secondary index",
          },
          key: {
            vi: "Clustered chứa cả dòng; secondary chỉ trỏ về dòng.",
            en: "A clustered index holds the row; a secondary one points to it.",
          },
          points: [
            {
              vi: "PostgreSQL: bảng là heap, mọi index đều là secondary.",
              en: "PostgreSQL: tables are heaps, every index is secondary.",
            },
          ],
          art: {
            kind: "table",
            head: ["", { vi: "Lá chứa", en: "Leaf holds" }, { vi: "Số lượng", en: "Per table" }],
            rows: [
              [{ vi: "Clustered (PK InnoDB)", en: "Clustered (InnoDB PK)" }, { vi: "cả dòng", en: "the whole row" }, "1"],
              ["Secondary", { vi: "PK hoặc con trỏ dòng", en: "PK or row pointer" }, { vi: "nhiều", en: "many" }],
            ],
          },
        },
        {
          id: "composite",
          title: { vi: "Index nhiều cột", en: "Composite indexes" },
          key: {
            vi: "Index (a, b) tra được theo a, hoặc a + b; b riêng thường không.",
            en: "Index (a, b) seeks on a, or a + b; b alone usually not.",
          },
          hook: {
            vi: "Danh bạ xếp theo họ rồi tên: không tra nhanh được chỉ bằng tên.",
            en: "A phone book sorted by surname, then first name: no quick lookup by first name.",
          },
          points: [],
          art: {
            kind: "code",
            lines: [
              { code: "INDEX (status, created_at)" },
              {
                code: "WHERE status = 'NEW' AND created_at > ?",
                note: { vi: "dùng index", en: "uses the index" },
              },
              {
                code: "WHERE created_at > ?",
                note: { vi: "thường không dùng", en: "usually not" },
              },
            ],
          },
        },
        {
          id: "covering",
          title: "Covering index",
          key: {
            vi: "Index chứa đủ cột cần đọc thì khỏi chạm bảng.",
            en: "If the index holds every needed column, the table is skipped.",
          },
          points: [
            {
              vi: "EXPLAIN: PostgreSQL hiện Index Only Scan, MySQL hiện Using index.",
              en: "EXPLAIN: PostgreSQL shows Index Only Scan, MySQL shows Using index.",
            },
            {
              vi: "InnoDB: secondary index đã kèm sẵn cột PK.",
              en: "InnoDB: a secondary index already carries the PK columns.",
            },
          ],
        },
        {
          id: "sargable",
          title: {
            vi: "Vì sao index bị bỏ qua",
            en: "Why an index gets ignored",
          },
          key: {
            vi: "Bọc cột trong hàm thì index thường trên cột đó vô dụng.",
            en: "Wrapping the column in a function disables its plain index.",
          },
          points: [
            {
              vi: "`LIKE '%abc'` không dùng được B-tree.",
              en: "`LIKE '%abc'` cannot use a B-tree.",
            },
            {
              vi: "Cột ít giá trị khác nhau: index ít tác dụng.",
              en: "Low-cardinality columns gain little from an index.",
            },
            {
              vi: "Buộc phải lọc theo hàm: tạo index trên biểu thức.",
              en: "Must filter on a function: index the expression.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "WHERE YEAR(created_at) = 2025",
                note: { vi: "không dùng index", en: "index not used" },
              },
              {
                code: "WHERE created_at >= '2025-01-01' AND created_at < '2026-01-01'",
                note: { vi: "dùng index", en: "uses the index" },
              },
            ],
          },
        },
        {
          id: "explain",
          title: "EXPLAIN",
          key: {
            vi: "Đoán thì sai: đo bằng EXPLAIN ANALYZE.",
            en: "Don't guess: measure with EXPLAIN ANALYZE.",
          },
          points: [
            {
              vi: "Seq Scan trên bảng lớn: nghi thiếu index.",
              en: "Seq Scan on a big table: suspect a missing index.",
            },
            {
              vi: "So số dòng ước lượng với số dòng thật.",
              en: "Compare estimated rows with actual rows.",
            },
            {
              vi: "EXPLAIN ANALYZE chạy thật: cẩn thận với UPDATE, DELETE.",
              en: "EXPLAIN ANALYZE really runs it: careful with UPDATE, DELETE.",
            },
          ],
        },
      ],
      questions: [
        {
          q: { vi: "Index hoạt động thế nào?", en: "How does an index work?" },
          a: {
            vi: "B-tree sắp xếp theo khoá, tìm O(log n) thay vì quét bảng.",
            en: "A B-tree sorted by key: O(log n) instead of a full scan.",
          },
          question: {
            topic: "sql-queries",
            slug: "how-database-index-works-btree",
          },
        },
        {
          q: {
            vi: "Leftmost prefix của index nhiều cột là gì?",
            en: "What is the leftmost prefix rule?",
          },
          a: {
            vi: "Index (a, b) chỉ tra nhanh khi điều kiện có cột a.",
            en: "Index (a, b) only seeks well when the filter includes a.",
          },
          question: {
            topic: "sql-queries",
            slug: "composite-index-leftmost-prefix",
          },
        },
        {
          q: {
            vi: "Có index mà query vẫn chậm, vì sao?",
            en: "Why is a query slow despite an index?",
          },
          a: {
            vi: "Điều kiện không sargable: hàm trên cột, LIKE '%x', ép kiểu.",
            en: "The filter is not sargable: functions on columns, LIKE '%x', casts.",
          },
          question: {
            topic: "sql-queries",
            slug: "why-index-not-used-sargable-query",
          },
        },
      ],
      recall: [
        {
          vi: "Index mặc định B-tree, tìm O(log n).",
          en: "Default index: B-tree, O(log n) lookups.",
        },
        {
          vi: "Đọc nhanh, ghi chậm, tốn chỗ.",
          en: "Faster reads, slower writes, more space.",
        },
        { vi: "Clustered chứa cả dòng.", en: "Clustered holds the whole row." },
        {
          vi: "Index (a, b): thiếu cột a thường không dùng.",
          en: "Index (a, b): without a, usually unused.",
        },
        {
          vi: "Hàm trên cột làm mất index thường.",
          en: "Functions on a column kill a plain index.",
        },
        { vi: "Đo bằng EXPLAIN ANALYZE.", en: "Measure with EXPLAIN ANALYZE." },
      ],
    },
    {
      id: "transactions",
      title: {
        vi: "Transaction và isolation",
        en: "Transactions and isolation",
      },
      topics: ["transactions"],
      blocks: [
        {
          id: "acid",
          title: "ACID",
          key: {
            vi: "Transaction: làm hết hoặc không làm gì.",
            en: "A transaction: all or nothing.",
          },
          points: [],
          art: {
            kind: "table",
            head: ["", { vi: "Nghĩa", en: "Meaning" }],
            rows: [
              ["Atomicity", { vi: "hết hoặc không gì", en: "all or nothing" }],
              ["Consistency", { vi: "luôn đúng ràng buộc", en: "constraints always hold" }],
              [
                "Isolation",
                {
                  vi: "tx chạy song song không giẫm nhau",
                  en: "concurrent txs don't collide",
                },
              ],
              ["Durability", { vi: "commit rồi thì không mất", en: "committed means kept" }],
            ],
          },
        },
        {
          id: "anomalies",
          title: { vi: "Ba lỗi đọc", en: "Three read anomalies" },
          key: {
            vi: "Dirty read, non-repeatable read, phantom read.",
            en: "Dirty read, non-repeatable read, phantom read.",
          },
          points: [],
          art: {
            kind: "table",
            head: [
              { vi: "Lỗi", en: "Anomaly" },
              { vi: "Chuyện gì", en: "What happens" },
            ],
            rows: [
              ["Dirty read", { vi: "đọc dữ liệu chưa commit", en: "reads uncommitted data" }],
              [
                "Non-repeatable",
                {
                  vi: "đọc lại một dòng, giá trị đổi",
                  en: "re-read row has changed",
                },
              ],
              [
                "Phantom",
                {
                  vi: "đọc lại, có dòng mới xuất hiện",
                  en: "re-run query, new rows appear",
                },
              ],
            ],
          },
        },
        {
          id: "isolation",
          title: { vi: "Mức isolation", en: "Isolation levels" },
          key: {
            vi: "Mức càng cao càng ít lỗi đọc, càng chậm.",
            en: "Higher levels allow fewer anomalies and cost more.",
          },
          points: [
            {
              vi: "Mặc định: PostgreSQL Read Committed, MySQL Repeatable Read.",
              en: "Defaults: PostgreSQL Read Committed, MySQL Repeatable Read.",
            },
            {
              vi: "InnoDB RR: snapshot và gap lock chặn gần hết phantom.",
              en: "InnoDB RR: snapshots and gap locks block most phantoms.",
            },
            {
              vi: "PostgreSQL RR không có phantom; xung đột ghi thì báo lỗi.",
              en: "PostgreSQL RR has no phantoms; write conflicts raise an error.",
            },
          ],
          art: {
            kind: "table",
            head: [
              { vi: "Mức", en: "Level" },
              { vi: "Còn có thể gặp", en: "Still possible" },
            ],
            rows: [
              ["Read Uncommitted", { vi: "cả ba", en: "all three" }],
              ["Read Committed", "non-repeatable, phantom"],
              [
                "Repeatable Read",
                {
                  vi: "phantom (theo chuẩn SQL)",
                  en: "phantom (per the SQL standard)",
                },
              ],
              ["Serializable", { vi: "không", en: "none" }],
            ],
          },
        },
        {
          id: "mvcc",
          title: "MVCC",
          key: {
            vi: "MVCC: đọc theo bản chụp, đọc và ghi không chặn nhau.",
            en: "MVCC: reads use a snapshot; reads and writes don't block each other.",
          },
          points: [
            {
              vi: "RC chụp mỗi câu lệnh; RR chụp một lần cho cả tx.",
              en: "RC snapshots per statement; RR once per transaction.",
            },
            {
              vi: "Ghi tạo phiên bản mới; bản cũ dọn sau (VACUUM, purge).",
              en: "Writes create a new version; old ones are cleaned later (VACUUM, purge).",
            },
          ],
        },
        {
          id: "lost-update",
          title: "Lost update",
          key: {
            vi: "Hai tx đọc rồi cùng ghi: bản sau đè bản trước.",
            en: "Two txs read then write: the later one overwrites.",
          },
          points: [
            {
              vi: "Sửa: cập nhật nguyên tử, cột version hoặc khoá.",
              en: "Fix: an atomic update, a version column or a lock.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "UPDATE account SET balance = balance - 100",
                note: { vi: "nguyên tử", en: "atomic" },
              },
              { code: "WHERE id = 1 AND balance >= 100;" },
            ],
          },
        },
        {
          id: "locking",
          title: {
            vi: "Khoá lạc quan và bi quan",
            en: "Optimistic vs pessimistic locking",
          },
          key: {
            vi: "Ít tranh chấp: lạc quan. Tranh chấp nhiều: bi quan.",
            en: "Low contention: optimistic. High contention: pessimistic.",
          },
          points: [],
          art: {
            kind: "table",
            head: ["", { vi: "Cách", en: "How" }, { vi: "Khi va chạm", en: "On conflict" }],
            rows: [
              [
                { vi: "Lạc quan", en: "Optimistic" },
                { vi: "cột `version`", en: "a `version` column" },
                { vi: "báo lỗi, thử lại", en: "fail, retry" },
              ],
              [{ vi: "Bi quan", en: "Pessimistic" }, "SELECT … FOR UPDATE", { vi: "tx sau chờ", en: "the next tx waits" }],
            ],
          },
        },
        {
          id: "deadlock",
          title: "Deadlock",
          key: {
            vi: "Hai tx chờ khoá của nhau: DB rollback một bên.",
            en: "Two txs wait on each other's locks: the DB rolls one back.",
          },
          points: [
            {
              vi: "Khoá theo cùng một thứ tự.",
              en: "Lock rows in the same order.",
            },
            {
              vi: "Giữ tx ngắn, thử lại khi bị rollback.",
              en: "Keep txs short; retry when rolled back.",
            },
          ],
        },
      ],
      questions: [
        {
          q: { vi: "ACID là gì?", en: "What is ACID?" },
          a: {
            vi: "Nguyên tử, nhất quán, cô lập, bền vững: bốn cam kết của transaction.",
            en: "Atomicity, consistency, isolation, durability: a transaction's four promises.",
          },
          question: {
            topic: "transactions",
            slug: "acid-transaction-properties",
          },
        },
        {
          q: {
            vi: "Các mức isolation chặn lỗi đọc nào?",
            en: "Which anomalies does each isolation level stop?",
          },
          a: {
            vi: "RC chặn dirty read; RR chặn đọc lại bị đổi; Serializable chặn hết.",
            en: "RC stops dirty reads; RR stops non-repeatable reads; Serializable stops all.",
          },
          question: {
            topic: "transactions",
            slug: "isolation-levels-read-anomalies",
          },
        },
        {
          q: {
            vi: "Khoá lạc quan hay bi quan?",
            en: "Optimistic or pessimistic locking?",
          },
          a: {
            vi: "Ít tranh chấp dùng version; tranh chấp cao dùng SELECT FOR UPDATE.",
            en: "Low contention: version column; high contention: SELECT FOR UPDATE.",
          },
          question: {
            topic: "transactions",
            slug: "optimistic-vs-pessimistic-locking",
          },
        },
      ],
      recall: [
        { vi: "ACID: hết hoặc không gì.", en: "ACID: all or nothing." },
        {
          vi: "Dirty, non-repeatable, phantom: ba lỗi đọc.",
          en: "Dirty, non-repeatable, phantom: three anomalies.",
        },
        {
          vi: "PostgreSQL mặc định Read Committed.",
          en: "PostgreSQL defaults to Read Committed.",
        },
        {
          vi: "MySQL InnoDB mặc định Repeatable Read.",
          en: "MySQL InnoDB defaults to Repeatable Read.",
        },
        {
          vi: "MVCC: đọc không chặn ghi.",
          en: "MVCC: reads don't block writes.",
        },
        {
          vi: "Deadlock: khoá cùng thứ tự.",
          en: "Deadlock: lock in the same order.",
        },
      ],
    },
    {
      id: "locking",
      title: { vi: "Khoá", en: "Locking" },
      topics: ["transactions"],
      blocks: [
        {
          id: "row-locks",
          title: { vi: "Khoá dòng", en: "Row locks" },
          key: {
            vi: "InnoDB và PostgreSQL khoá theo dòng: sửa hai dòng khác nhau thường không chờ nhau.",
            en: "InnoDB and PostgreSQL lock rows: txs changing different rows usually don't wait for each other.",
          },
          points: [
            {
              vi: "Khoá dòng giữ tới commit hoặc rollback.",
              en: "Row locks are held until commit or rollback.",
            },
            {
              vi: "DDL như ALTER TABLE thường khoá cả bảng.",
              en: "DDL such as ALTER TABLE often locks the whole table.",
            },
          ],
        },
        {
          id: "shared-exclusive",
          title: { vi: "Khoá S và X", en: "S and X locks" },
          key: {
            vi: "S: nhiều tx cùng giữ để đọc; X: một tx, chặn cả S lẫn X.",
            en: "S lets many txs hold it to read; X is for one tx only and blocks both S and X.",
          },
          points: [
            {
              vi: "UPDATE, DELETE tự lấy khoá X trên dòng.",
              en: "UPDATE and DELETE take X locks on rows automatically.",
            },
            {
              vi: "PostgreSQL chia mịn hơn: bốn mức khoá dòng.",
              en: "PostgreSQL is finer-grained: four row-lock modes.",
            },
          ],
          art: {
            kind: "table",
            head: [{ vi: "Đang giữ / xin", en: "Held / requested" }, "S", "X"],
            rows: [
              ["S", { vi: "được", en: "granted" }, { vi: "chờ", en: "waits" }],
              ["X", { vi: "chờ", en: "waits" }, { vi: "chờ", en: "waits" }],
            ],
          },
        },
        {
          id: "plain-select",
          title: { vi: "SELECT thường không khoá", en: "A plain SELECT takes no locks" },
          key: {
            vi: "Ở RC, RR, SELECT thường đọc bản chụp MVCC: không khoá dòng, không chờ ghi.",
            en: "At RC and RR, a plain SELECT reads an MVCC snapshot: no row locks, no waiting on writers.",
          },
          points: [
            {
              vi: "InnoDB: khoá đọc thấy bản commit mới nhất, không theo snapshot.",
              en: "InnoDB: locking reads see the latest committed version, not the snapshot.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "SELECT … FOR UPDATE",
                note: { vi: "khoá X: đọc để sửa", en: "X lock: read to modify" },
              },
              {
                code: "SELECT … FOR SHARE",
                note: { vi: "khoá S: cấm người khác sửa", en: "S lock: nobody else may modify" },
              },
            ],
          },
        },
        {
          id: "intention",
          title: { vi: "Intention lock (InnoDB)", en: "Intention locks (InnoDB)" },
          key: {
            vi: "IS/IX là cờ ở mức bảng: báo 'bên trong có dòng đang bị khoá'.",
            en: "IS/IX are table-level flags saying 'some row inside is locked'.",
          },
          hook: {
            vi: "Biển 'trong phòng có người' treo ngoài cửa.",
            en: "An 'occupied' sign hung on the door.",
          },
          points: [
            {
              vi: "Khoá cả bảng chỉ cần xem cờ, khỏi duyệt từng dòng.",
              en: "A table lock checks the flag instead of every row.",
            },
            {
              vi: "IS và IX không chặn nhau.",
              en: "IS and IX don't block each other.",
            },
          ],
        },
        {
          id: "gap-next-key",
          title: "Record, gap, next-key lock",
          key: {
            vi: "InnoDB RR khoá cả khoảng trống giữa các khoá index để chặn phantom.",
            en: "InnoDB at RR also locks the gaps between index keys to stop phantoms.",
          },
          points: [
            {
              vi: "Gap lock chỉ chặn chèn, không chặn nhau.",
              en: "Gap locks only block inserts, never each other.",
            },
            {
              vi: "Read Committed: gần như tắt gap lock.",
              en: "Read Committed: gap locks mostly off.",
            },
          ],
          art: {
            kind: "table",
            head: [
              { vi: "Khoá", en: "Lock" },
              { vi: "Phủ", en: "Covers" },
            ],
            rows: [
              ["Record", { vi: "một bản ghi index", en: "one index record" }],
              ["Gap", { vi: "khoảng giữa hai bản ghi", en: "the gap between two records" }],
              ["Next-key", { vi: "bản ghi + khoảng ngay trước nó", en: "a record + the gap before it" }],
            ],
          },
        },
        {
          id: "no-index",
          title: { vi: "UPDATE thiếu index", en: "UPDATE without an index" },
          key: {
            vi: "InnoDB RR khoá mọi dòng nó quét: thiếu index là gần như khoá cả bảng.",
            en: "InnoDB at RR locks every row it scans: no index means nearly the whole table.",
          },
          points: [
            {
              vi: "PostgreSQL chỉ khoá dòng khớp, nhưng vẫn quét chậm.",
              en: "PostgreSQL locks only matching rows, but the scan is still slow.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "UPDATE users SET plan = 'PRO' WHERE email = ?",
                note: {
                  vi: "email không index: quét và khoá hết",
                  en: "email not indexed: scans and locks it all",
                },
              },
            ],
          },
        },
        {
          id: "skip-locked",
          title: "SKIP LOCKED / NOWAIT",
          key: {
            vi: "SKIP LOCKED bỏ qua dòng đang bị khoá: nhiều worker lấy việc không giẫm nhau.",
            en: "SKIP LOCKED skips locked rows: many workers take jobs without colliding.",
          },
          points: [
            {
              vi: "NOWAIT: dòng đang bị khoá thì báo lỗi ngay.",
              en: "NOWAIT: fails at once if the row is locked.",
            },
            {
              vi: "Có từ PostgreSQL 9.5 và MySQL 8.0.",
              en: "Available since PostgreSQL 9.5 and MySQL 8.0.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "SELECT * FROM jobs WHERE status = 'NEW'" },
              {
                code: "ORDER BY id LIMIT 10 FOR UPDATE SKIP LOCKED;",
                note: { vi: "mỗi worker một lô riêng", en: "each worker gets its own batch" },
              },
            ],
          },
        },
        {
          id: "lock-wait",
          title: { vi: "Chờ khoá và timeout", en: "Lock waits and timeouts" },
          key: {
            vi: "Luôn đặt giới hạn chờ khoá: một tx dài giữ khoá làm cả hàng chờ treo.",
            en: "Always cap lock waits: one long tx holding locks stalls everyone queued behind it.",
          },
          points: [
            {
              vi: "MySQL hết giờ chờ: mặc định chỉ rollback câu lệnh.",
              en: "MySQL wait timeout: by default rolls back only the statement.",
            },
          ],
          art: {
            kind: "table",
            head: ["", "PostgreSQL", "MySQL InnoDB"],
            rows: [
              [
                { vi: "Chờ khoá tối đa", en: "Max lock wait" },
                { vi: "lock_timeout (mặc định 0 = chờ mãi)", en: "lock_timeout (default 0 = forever)" },
                { vi: "innodb_lock_wait_timeout (mặc định 50s)", en: "innodb_lock_wait_timeout (default 50s)" },
              ],
              [
                "Deadlock",
                { vi: "tự phát hiện, rollback một tx", en: "detected, one tx rolled back" },
                { vi: "tự phát hiện, rollback một tx", en: "detected, one tx rolled back" },
              ],
            ],
          },
        },
      ],
      questions: [
        {
          q: {
            vi: "InnoDB có những loại khoá nào?",
            en: "What lock types does InnoDB have?",
          },
          a: {
            vi: "S và X trên dòng; IS, IX trên bảng báo ý định khoá dòng.",
            en: "S and X on rows; IS and IX on the table signal intent to lock rows.",
          },
          question: { topic: "transactions", slug: "innodb-shared-exclusive-intention-locks" },
        },
        {
          q: {
            vi: "Gap lock và next-key lock để làm gì?",
            en: "What are gap and next-key locks for?",
          },
          a: {
            vi: "Khoá khoảng giữa các khoá index ở RR, chặn chèn dòng phantom.",
            en: "They lock ranges between index keys at RR, blocking phantom inserts.",
          },
          question: { topic: "transactions", slug: "innodb-gap-lock-next-key-lock" },
        },
        {
          q: {
            vi: "Nhiều worker lấy job từ một bảng thế nào?",
            en: "How do many workers pull jobs from one table?",
          },
          a: {
            vi: "SELECT … FOR UPDATE SKIP LOCKED: mỗi worker khoá một lô khác nhau.",
            en: "SELECT … FOR UPDATE SKIP LOCKED: each worker locks a different batch.",
          },
          question: { topic: "transactions", slug: "select-for-update-skip-locked" },
        },
      ],
      recall: [
        { vi: "SELECT thường không khoá (MVCC).", en: "A plain SELECT takes no locks (MVCC)." },
        { vi: "S đọc chung được, X độc quyền.", en: "S is shared, X is exclusive." },
        { vi: "FOR UPDATE: khoá dòng để sửa.", en: "FOR UPDATE: lock rows to modify." },
        { vi: "InnoDB RR: gap lock chặn phantom.", en: "InnoDB RR: gap locks stop phantoms." },
        { vi: "UPDATE thiếu index: khoá tràn lan.", en: "UPDATE without an index: locks everywhere." },
        { vi: "Hàng đợi job: SKIP LOCKED.", en: "Job queue: SKIP LOCKED." },
      ],
    },
    {
      id: "n-plus-one",
      title: { vi: "N+1 query", en: "N+1 queries" },
      topics: ["jpa-hibernate"],
      blocks: [
        {
          id: "what",
          title: { vi: "N+1 là gì", en: "What N+1 is" },
          key: {
            vi: "1 query lấy N dòng cha, rồi N query lấy con: N+1 lượt về DB.",
            en: "1 query loads N parents, then N queries load their children: N+1 round trips.",
          },
          hook: {
            vi: "Đi chợ N lần, mỗi lần mua một món.",
            en: "N trips to the shop, one item each time.",
          },
          points: [],
          art: {
            kind: "code",
            lines: [
              { code: "List<Order> orders = orderRepo.findAll();", note: "1 query" },
              {
                code: "for (Order o : orders) o.getItems().size();",
                note: { vi: "+ N query", en: "+ N queries" },
              },
            ],
          },
        },
        {
          id: "why",
          title: { vi: "Vì sao xảy ra", en: "Why it happens" },
          key: {
            vi: "Quan hệ LAZY nạp lúc chạm tới, từng entity một.",
            en: "A LAZY association loads on first touch, one entity at a time.",
          },
          points: [
            {
              vi: "Mặc định: @ManyToOne EAGER, @OneToMany LAZY.",
              en: "Defaults: @ManyToOne EAGER, @OneToMany LAZY.",
            },
            {
              vi: "EAGER không cứu: JPQL vẫn thường bắn thêm N query.",
              en: "EAGER doesn't help: JPQL usually still fires N extra queries.",
            },
            {
              vi: "Nên để mọi quan hệ LAZY, nạp theo từng query.",
              en: "Make every association LAZY; decide fetching per query.",
            },
          ],
        },
        {
          id: "detect",
          title: { vi: "Phát hiện", en: "Spotting it" },
          key: {
            vi: "Đếm số câu SQL mỗi request; một câu lặp lại N lần là N+1.",
            en: "Count SQL statements per request; one statement repeated N times is N+1.",
          },
          points: [
            {
              vi: "Lúc dev: bật log SQL hoặc `hibernate.generate_statistics`.",
              en: "In dev: turn on SQL logs or `hibernate.generate_statistics`.",
            },
            {
              vi: "Viết test khẳng định số query.",
              en: "Write a test that asserts the query count.",
            },
          ],
        },
        {
          id: "join-fetch",
          title: "JOIN FETCH",
          key: {
            vi: "JOIN FETCH nạp cha và con trong một câu SQL.",
            en: "JOIN FETCH loads parents and children in one SQL statement.",
          },
          points: [
            {
              vi: "Hibernate 6 tự bỏ cha trùng; Hibernate 5 cần DISTINCT.",
              en: "Hibernate 6 dedupes parents itself; Hibernate 5 needs DISTINCT.",
            },
            {
              vi: "`join fetch` là INNER: đơn không có item biến mất.",
              en: "`join fetch` is INNER: orders without items vanish.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "@Query(\"select o from Order o join fetch o.items\")" },
              { code: "List<Order> findAllWithItems();" },
            ],
          },
        },
        {
          id: "entity-graph",
          title: "@EntityGraph",
          key: {
            vi: "@EntityGraph khai báo quan hệ cần nạp, khỏi viết JPQL.",
            en: "@EntityGraph declares which associations to load, no JPQL needed.",
          },
          points: [
            {
              vi: "Sinh LEFT JOIN; hợp với query sinh từ tên method.",
              en: "Generates a LEFT JOIN; fits derived query methods.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "@EntityGraph(attributePaths = \"items\")" },
              { code: "List<Order> findByStatus(Status status);" },
            ],
          },
        },
        {
          id: "batch-size",
          title: { vi: "Nạp theo lô", en: "Batch fetching" },
          key: {
            vi: "Batch size gom N query thành vài query `IN (…)`.",
            en: "Batch size turns N queries into a few `IN (…)` queries.",
          },
          points: [
            {
              vi: "Hợp khi phân trang hoặc cần nhiều collection.",
              en: "Good with paging or several collections.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "hibernate.default_batch_fetch_size=50",
                note: { vi: "≈ N/50 query", en: "≈ N/50 queries" },
              },
              {
                code: "@BatchSize(size = 50)",
                note: { vi: "cho từng quan hệ", en: "per association" },
              },
            ],
          },
        },
        {
          id: "fetch-pitfalls",
          title: { vi: "Bẫy khi fetch collection", en: "Collection fetch traps" },
          key: {
            vi: "JOIN FETCH collection kèm phân trang: Hibernate kéo hết rồi cắt trang trong RAM.",
            en: "JOIN FETCH a collection with paging: Hibernate loads everything and pages in memory.",
          },
          points: [
            {
              vi: "JOIN FETCH hai List cùng lúc: MultipleBagFetchException.",
              en: "JOIN FETCH two Lists at once: MultipleBagFetchException.",
            },
            {
              vi: "Sửa: phân trang lấy id trước, rồi fetch theo id.",
              en: "Fix: page the ids first, then fetch by those ids.",
            },
          ],
        },
        {
          id: "dto",
          title: { vi: "Chiếu ra DTO", en: "DTO projection" },
          key: {
            vi: "Chỉ đọc để trả API: select thẳng vào DTO, không còn lazy nào để nổ.",
            en: "Read-only API data: select straight into a DTO; nothing lazy left to trigger.",
          },
          points: [
            {
              vi: "Chỉ lấy cột cần, không qua persistence context.",
              en: "Only the needed columns, no persistence context.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "select new com.shop.OrderView(o.id, c.name)" },
              { code: "from Order o join o.customer c" },
            ],
          },
        },
      ],
      questions: [
        {
          q: { vi: "N+1 là gì, sửa thế nào?", en: "What is N+1 and how do you fix it?" },
          a: {
            vi: "1 query cha + N query con lazy; sửa bằng JOIN FETCH, EntityGraph, batch size.",
            en: "1 parent query + N lazy child queries; fix with JOIN FETCH, EntityGraph or batch size.",
          },
          question: { topic: "jpa-hibernate", slug: "jpa-n-plus-one-problem" },
        },
        {
          q: {
            vi: "@EntityGraph khác JOIN FETCH thế nào?",
            en: "How does @EntityGraph differ from JOIN FETCH?",
          },
          a: {
            vi: "Cùng nạp trong một query; EntityGraph khai báo, dùng được với query sinh từ tên.",
            en: "Both fetch in one query; EntityGraph is declarative and works with derived queries.",
          },
          question: { topic: "jpa-hibernate", slug: "jpa-entitygraph-vs-join-fetch" },
        },
        {
          q: { vi: "LAZY hay EAGER?", en: "LAZY or EAGER?" },
          a: {
            vi: "Mặc định LAZY cho mọi quan hệ; cần thì fetch theo từng query.",
            en: "LAZY for every association; fetch per query when needed.",
          },
          question: { topic: "jpa-hibernate", slug: "jpa-fetch-type-lazy-vs-eager" },
        },
      ],
      recall: [
        { vi: "N+1: 1 query cha, N query con.", en: "N+1: 1 parent query, N child queries." },
        { vi: "EAGER không sửa được N+1.", en: "EAGER doesn't fix N+1." },
        { vi: "Mọi quan hệ để LAZY.", en: "Every association LAZY." },
        { vi: "Sửa: JOIN FETCH hoặc @EntityGraph.", en: "Fix: JOIN FETCH or @EntityGraph." },
        { vi: "Có phân trang: batch size.", en: "With paging: batch size." },
        { vi: "Chỉ đọc: chiếu ra DTO.", en: "Read-only: project into a DTO." },
      ],
    },
    {
      id: "normalization",
      title: { vi: "Chuẩn hoá", en: "Normalization" },
      topics: ["data-modeling"],
      blocks: [
        {
          id: "why",
          title: { vi: "Chuẩn hoá để làm gì", en: "Why normalize" },
          key: {
            vi: "Mỗi sự thật lưu đúng một chỗ: sửa một lần, không bao giờ lệch.",
            en: "Store each fact once: change it once, never out of sync.",
          },
          points: [],
          art: {
            kind: "table",
            head: [
              { vi: "Lỗi khi lặp dữ liệu", en: "Anomaly from duplication" },
              { vi: "Ví dụ", en: "Example" },
            ],
            rows: [
              [{ vi: "Sửa", en: "Update" }, { vi: "đổi tên khách ở 1 trong 3 đơn", en: "renaming a customer in 1 of 3 orders" }],
              [{ vi: "Thêm", en: "Insert" }, { vi: "chưa có đơn thì không lưu được khách", en: "no order, no way to store the customer" }],
              [{ vi: "Xoá", en: "Delete" }, { vi: "xoá đơn cuối, mất luôn khách", en: "deleting the last order loses the customer" }],
            ],
          },
        },
        {
          id: "1nf",
          title: "1NF",
          key: {
            vi: "1NF: mỗi ô một giá trị, không có nhóm cột lặp.",
            en: "1NF: one value per cell, no repeating groups.",
          },
          points: [],
          art: {
            kind: "code",
            lines: [
              {
                code: "post.tags = 'java,sql'",
                note: { vi: "phạm 1NF", en: "breaks 1NF" },
              },
              {
                code: "post_tag(post_id, tag_id)",
                note: { vi: "bảng nối", en: "join table" },
              },
            ],
          },
        },
        {
          id: "2nf",
          title: "2NF",
          key: {
            vi: "2NF: cột thường phụ thuộc cả khoá ghép, không chỉ một phần.",
            en: "2NF: non-key columns depend on the whole composite key, not part of it.",
          },
          points: [
            {
              vi: "Mọi khoá chỉ một cột: đạt 1NF là đạt 2NF.",
              en: "Every key is single-column: 1NF already means 2NF.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "order_item(order_id, product_id, qty, product_name)" },
              {
                code: "product_id -> product_name",
                note: { vi: "chỉ theo một phần khoá: tách bảng", en: "depends on part of the key: split" },
              },
            ],
          },
        },
        {
          id: "3nf",
          title: "3NF",
          key: {
            vi: "3NF: cột thường không phụ thuộc cột thường khác (phụ thuộc bắc cầu).",
            en: "3NF: non-key columns don't depend on other non-key columns (transitively).",
          },
          hook: {
            vi: "Phụ thuộc vào khoá, cả khoá, và chỉ khoá.",
            en: "The key, the whole key, and nothing but the key.",
          },
          points: [],
          art: {
            kind: "code",
            lines: [
              { code: "employee(id, dept_id, dept_name)" },
              {
                code: "id -> dept_id -> dept_name",
                note: { vi: "bắc cầu: dời sang bảng dept", en: "transitive: move to a dept table" },
              },
            ],
          },
        },
        {
          id: "bcnf",
          title: "BCNF",
          key: {
            vi: "BCNF: cột nào quyết định cột khác thì phải chứa một khoá.",
            en: "BCNF: whatever determines another column must contain a key.",
          },
          points: [
            {
              vi: "Hầu hết bảng đạt 3NF cũng đạt BCNF.",
              en: "Most 3NF tables are already BCNF.",
            },
            {
              vi: "Thực tế: nhắm 3NF là đủ.",
              en: "In practice, aiming for 3NF is enough.",
            },
          ],
        },
        {
          id: "keys",
          title: { vi: "Khoá ngoại và quan hệ", en: "Foreign keys and relationships" },
          key: {
            vi: "1–n: khoá ngoại ở bên n; n–n: bảng nối có hai khoá ngoại.",
            en: "1–n: the foreign key sits on the many side; n–n: a join table with two FKs.",
          },
          points: [
            {
              vi: "Index cột FK: PostgreSQL không tự tạo, InnoDB tự tạo.",
              en: "FK column index: PostgreSQL won't create it; InnoDB will.",
            },
          ],
        },
        {
          id: "denormalize",
          title: { vi: "Khi nào phi chuẩn hoá", en: "When to denormalize" },
          key: {
            vi: "Phi chuẩn hoá khi đọc nhiều và đo thấy JOIN chậm; trả giá bằng đồng bộ.",
            en: "Denormalize when reads dominate and JOINs measure slow; you pay in syncing.",
          },
          points: [
            {
              vi: "Giá lúc đặt là sự thật riêng, lưu vào đơn là đúng.",
              en: "Price at order time is its own fact; storing it is right.",
            },
          ],
          art: {
            kind: "table",
            head: [
              { vi: "Cách", en: "Technique" },
              { vi: "Giữ đồng bộ bằng", en: "Kept in sync by" },
            ],
            rows: [
              [{ vi: "cột đếm sẵn", en: "counter column" }, { vi: "cập nhật trong cùng tx", en: "an update in the same tx" }],
              [{ vi: "bảng đọc riêng", en: "read-model table" }, { vi: "sự kiện hoặc job (trễ chút)", en: "events or jobs (slightly stale)" }],
              ["Materialized view (PostgreSQL)", { vi: "REFRESH định kỳ", en: "a periodic REFRESH" }],
            ],
          },
        },
      ],
      questions: [
        {
          q: {
            vi: "1NF, 2NF, 3NF khác nhau thế nào?",
            en: "How do 1NF, 2NF and 3NF differ?",
          },
          a: {
            vi: "1NF ô đơn trị; 2NF phụ thuộc cả khoá; 3NF không phụ thuộc bắc cầu.",
            en: "1NF single-valued cells; 2NF whole-key dependency; 3NF no transitive dependency.",
          },
          question: { topic: "data-modeling", slug: "database-normalization-1nf-2nf-3nf" },
        },
        {
          q: {
            vi: "Khi nào nên phi chuẩn hoá?",
            en: "When should you denormalize?",
          },
          a: {
            vi: "Khi đo thấy đọc chậm vì JOIN, và có cách giữ bản sao đồng bộ.",
            en: "When JOIN-heavy reads measure slow and you have a way to keep copies in sync.",
          },
          question: { topic: "data-modeling", slug: "when-to-denormalize-sql-schema" },
        },
        {
          q: {
            vi: "Quan hệ n–n lưu thế nào?",
            en: "How do you store a many-to-many relationship?",
          },
          a: {
            vi: "Bảng nối với hai khoá ngoại, khoá chính ghép từ hai cột đó.",
            en: "A join table with two foreign keys and a composite primary key over them.",
          },
          question: { topic: "data-modeling", slug: "foreign-keys-and-relationship-tables" },
        },
      ],
      recall: [
        { vi: "Một sự thật, một chỗ.", en: "One fact, one place." },
        { vi: "1NF: mỗi ô một giá trị.", en: "1NF: one value per cell." },
        { vi: "2NF: phụ thuộc cả khoá ghép.", en: "2NF: depend on the whole key." },
        { vi: "3NF: không phụ thuộc bắc cầu.", en: "3NF: no transitive dependencies." },
        { vi: "n–n: bảng nối hai khoá ngoại.", en: "n–n: a join table with two FKs." },
        { vi: "Phi chuẩn hoá: đo trước, đồng bộ sau.", en: "Denormalize: measure first, then sync." },
      ],
    },
  ],
};
