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
      soon: true,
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
      soon: true,
    },
    {
      id: "n-plus-one",
      title: { vi: "N+1 query", en: "N+1 queries" },
      topics: ["jpa-hibernate"],
      soon: true,
    },
    {
      id: "normalization",
      title: { vi: "Chuẩn hoá", en: "Normalization" },
      topics: ["data-modeling"],
      soon: true,
    },
  ],
};
