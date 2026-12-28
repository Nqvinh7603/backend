import type { Notebook } from "../types";

// Sổ tay Database: SQL, index, transaction, khoá, N+1, chuẩn hoá. Ví dụ theo PostgreSQL và MySQL InnoDB. Luật độ dài ở types.ts.
export const database: Notebook = {
  id: "database",
  title: { vi: "Database", en: "Databases" },
  summary: {
    vi: "SQL cơ bản, index, transaction và isolation, khoá, N+1, chuẩn hoá.",
    en: "SQL basics, indexes, transactions and isolation, locking, N+1, normalization.",
  },
  priceVnd: 25_000,
  pages: [
    {
      id: "sql-basics",
      title: { vi: "Truy vấn SQL cơ bản", en: "SQL query basics" },
      topics: ["sql-queries"],
      blocks: [
        {
          id: "query-order",
          title: { vi: "Thứ tự thực thi câu SELECT", en: "SELECT execution order" },
          key: {
            vi: "Database xử lý FROM và WHERE trước, SELECT gần cuối, dù SELECT được viết đầu.",
            en: "The database handles FROM and WHERE first and SELECT near the end, even though SELECT is written first.",
          },
          points: [
            {
              vi: "WHERE chạy trước SELECT nên không dùng được alias của SELECT.",
              en: "WHERE runs before SELECT, so it can't use a SELECT alias.",
            },
            {
              vi: "ORDER BY chạy sau SELECT nên dùng được alias.",
              en: "ORDER BY runs after SELECT, so it can use the alias.",
            },
            {
              vi: "Đây là thứ tự logic, optimizer có thể chạy khác.",
              en: "This is the logical order; the optimizer may execute it differently.",
            },
          ],
          art: {
            kind: "flow",
            steps: ["FROM / JOIN", "WHERE", "GROUP BY", "HAVING", "SELECT", "ORDER BY", "LIMIT"],
          },
        },
        {
          id: "joins",
          title: "INNER JOIN, LEFT JOIN, FULL JOIN, CROSS JOIN",
          key: {
            vi: "INNER JOIN chỉ giữ dòng khớp, LEFT JOIN giữ cả dòng bảng trái không khớp.",
            en: "INNER JOIN keeps only matching rows; LEFT JOIN also keeps left rows that have no match.",
          },
          points: [
            {
              vi: "Dòng trái không khớp nhận NULL ở các cột bảng phải.",
              en: "An unmatched left row gets NULL in the right table's columns.",
            },
            {
              vi: "Một dòng trái khớp nhiều dòng phải thì bị lặp lại.",
              en: "A left row that matches several right rows is repeated.",
            },
          ],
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
          title: { vi: "Điều kiện ở ON và WHERE trong LEFT JOIN", en: "ON vs WHERE conditions in a LEFT JOIN" },
          key: {
            vi: "Lọc bảng phải trong WHERE làm LEFT JOIN cho kết quả như INNER JOIN.",
            en: "Filtering the right table in WHERE makes a LEFT JOIN return the same rows as an INNER JOIN.",
          },
          points: [
            {
              vi: "So sánh với NULL không đúng, nên WHERE loại dòng không khớp.",
              en: "A comparison with NULL is not true, so WHERE removes the unmatched rows.",
            },
            {
              vi: "`WHERE o.id IS NULL` dùng để tìm user chưa có đơn.",
              en: "Use `WHERE o.id IS NULL` to find users with no orders.",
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
          title: { vi: "Khác nhau giữa WHERE và HAVING", en: "WHERE vs HAVING" },
          key: {
            vi: "WHERE lọc từng dòng trước khi gom nhóm, HAVING lọc nhóm sau GROUP BY.",
            en: "WHERE filters rows before grouping; HAVING filters groups after GROUP BY.",
          },
          points: [
            {
              vi: "WHERE không dùng được COUNT, SUM vì nhóm chưa có.",
              en: "WHERE can't use COUNT or SUM because the groups don't exist yet.",
            },
            {
              vi: "Điều kiện không cần hàm gộp thì đặt ở WHERE.",
              en: "Put any condition that needs no aggregate in WHERE, so fewer rows get grouped.",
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
          title: { vi: "So sánh với NULL trong SQL", en: "Comparing with NULL in SQL" },
          key: {
            vi: "NULL là giá trị chưa biết, nên so sánh với NULL cho ra UNKNOWN.",
            en: "NULL is an unknown value, so comparing anything with NULL gives UNKNOWN.",
          },
          points: [
            {
              vi: "WHERE chỉ giữ dòng có điều kiện TRUE, nên UNKNOWN bị loại.",
              en: "WHERE keeps only rows where the condition is TRUE, so UNKNOWN is dropped.",
            },
            {
              vi: "Subquery có thể trả NULL thì dùng NOT EXISTS thay NOT IN.",
              en: "If the subquery can return NULL, use NOT EXISTS instead of NOT IN.",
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
          title: { vi: "Khác nhau giữa UNION và UNION ALL", en: "UNION vs UNION ALL" },
          key: {
            vi: "UNION loại dòng trùng nên tốn thêm công, UNION ALL giữ nguyên mọi dòng.",
            en: "UNION removes duplicate rows, which costs extra work; UNION ALL keeps every row.",
          },
          points: [
            {
              vi: "UNION phải sort hoặc hash toàn bộ kết quả để tìm trùng.",
              en: "UNION has to sort or hash the whole result to find duplicates.",
            },
            {
              vi: "Biết chắc không trùng thì dùng UNION ALL để nhanh hơn.",
              en: "When you know there are no duplicates, UNION ALL is faster.",
            },
            {
              vi: "Hai câu SELECT phải cùng số cột và kiểu tương thích.",
              en: "Both SELECTs need the same number of columns with compatible types.",
            },
          ],
        },
        {
          id: "window",
          title: { vi: "Window function và ROW_NUMBER()", en: "Window functions and ROW_NUMBER()" },
          key: {
            vi: "Window function tính trên một nhóm dòng nhưng vẫn giữ từng dòng, khác với GROUP BY.",
            en: "A window function computes over a group of rows but keeps every row, unlike GROUP BY.",
          },
          points: [
            {
              vi: "Hai dòng bằng nhau: RANK bỏ số kế tiếp, DENSE_RANK thì không.",
              en: "On a tie, RANK skips the next number and DENSE_RANK doesn't.",
            },
            {
              vi: "Không lọc `rn` trong WHERE cùng cấp, phải bọc subquery.",
              en: "You can't filter `rn` in the same query's WHERE; wrap it in a subquery.",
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
          title: { vi: "Phân trang bằng OFFSET và keyset", en: "OFFSET vs keyset pagination" },
          key: {
            vi: "OFFSET lớn chậm vì database vẫn đọc rồi bỏ các dòng đứng trước.",
            en: "A large OFFSET is slow because the database still reads and discards all the earlier rows.",
          },
          points: [
            {
              vi: "Keyset lọc theo id cuối của trang trước nên dùng được index.",
              en: "Keyset filters by the last id of the previous page, so it can use the index.",
            },
            {
              vi: "Keyset không nhảy thẳng tới trang N được.",
              en: "Keyset can't jump straight to page N.",
            },
            {
              vi: "Sắp xếp theo cột có trùng thì thêm `id` vào ORDER BY.",
              en: "If the sort column has ties, add `id` to ORDER BY.",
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
            vi: "Thứ tự logic là FROM, WHERE, GROUP BY, HAVING, SELECT, ORDER BY rồi LIMIT. Vì WHERE chạy trước SELECT nên WHERE không dùng được alias.",
            en: "Logically it goes FROM, WHERE, GROUP BY, HAVING, SELECT, ORDER BY, then LIMIT. WHERE runs before SELECT, so it can't use a SELECT alias.",
          },
          question: { topic: "sql-queries", slug: "sql-logical-query-processing-order" },
        },
        {
          q: {
            vi: "Lọc LEFT JOIN ở ON khác ở WHERE thế nào?",
            en: "How does filtering a LEFT JOIN in ON differ from WHERE?",
          },
          a: {
            vi: "Điều kiện ở ON áp dụng lúc nối nên vẫn giữ mọi dòng trái. Điều kiện trên bảng phải ở WHERE áp dụng sau khi nối nên loại các dòng có NULL.",
            en: "A condition in ON applies during the join, so every left row stays. A condition on the right table in WHERE applies after the join, so rows with NULLs are removed.",
          },
          question: { topic: "sql-queries", slug: "left-join-filter-on-vs-where" },
        },
        {
          q: { vi: "Vì sao OFFSET lớn chậm?", en: "Why is a large OFFSET slow?" },
          a: {
            vi: "Database phải đọc hết các dòng đứng trước rồi bỏ đi. Em đổi sang keyset: lọc theo id cuối của trang trước để tra thẳng bằng index.",
            en: "The database reads all the earlier rows and throws them away. I'd switch to keyset: filter by the last id of the previous page and seek straight there with the index.",
          },
          question: { topic: "sql-queries", slug: "offset-vs-keyset-pagination" },
        },
      ],
      recall: [
        { vi: "FROM chạy đầu tiên, SELECT chạy gần cuối.", en: "FROM runs first, SELECT runs near the end." },
        { vi: "LEFT JOIN thì lọc bảng phải ở ON.", en: "In a LEFT JOIN, filter the right table in ON." },
        { vi: "WHERE lọc dòng, HAVING lọc nhóm.", en: "WHERE filters rows, HAVING filters groups." },
        { vi: "Kiểm tra NULL bằng IS NULL, không dùng `=`.", en: "Check for NULL with IS NULL, never `=`." },
        { vi: "NOT IN có NULL thì không trả dòng nào.", en: "NOT IN with a NULL returns no rows." },
        { vi: "Phân trang sâu thì dùng keyset thay OFFSET.", en: "For deep pages, use keyset instead of OFFSET." },
      ],
    },
    {
      id: "index",
      title: { vi: "Index trong database", en: "Database indexes" },
      topics: ["sql-queries"],
      blocks: [
        {
          id: "what-index",
          title: { vi: "Index là gì và cái giá khi thêm index", en: "What an index is and what it costs" },
          key: {
            vi: "Index là cấu trúc sắp xếp sẵn giúp tìm dòng mà không quét cả bảng.",
            en: "An index is a sorted structure that finds rows without scanning the whole table.",
          },
          hook: {
            vi: "Lỗi hay gặp: tạo index cho mọi cột, ghi chậm đi mà nhiều index không được dùng.",
            en: "Common mistake: indexing every column, which slows writes while many of the indexes go unused.",
          },
          points: [
            {
              vi: "PostgreSQL và InnoDB mặc định dùng B-tree, tìm trong O(log n).",
              en: "PostgreSQL and InnoDB use a B-tree by default, with O(log n) lookups.",
            },
            {
              vi: "Mỗi INSERT phải cập nhật các index, nên ghi chậm hơn.",
              en: "Each INSERT has to update the indexes, so writes get slower.",
            },
          ],
        },
        {
          id: "btree",
          title: { vi: "Cấu trúc B-tree của index", en: "How a B-tree index is structured" },
          key: {
            vi: "Database đi từ nút gốc xuống nút lá, thường chỉ qua vài tầng.",
            en: "The database walks from the root node down to a leaf, usually through only a few levels.",
          },
          points: [
            {
              vi: "Các nút lá nối nhau nên quét khoảng và ORDER BY nhanh.",
              en: "Leaf nodes are linked, so range scans and ORDER BY are fast.",
            },
            {
              vi: "Hash index chỉ tìm bằng, không lọc được khoảng.",
              en: "A hash index only handles equality; it can't serve ranges.",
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
            vi: "Clustered index và secondary index",
            en: "Clustered vs secondary index",
          },
          key: {
            vi: "Nút lá của clustered index chứa cả dòng, secondary index chỉ trỏ tới dòng.",
            en: "A clustered index stores the whole row in its leaves; a secondary index only points to the row.",
          },
          points: [
            {
              vi: "PostgreSQL lưu bảng dạng heap, nên mọi index đều là secondary.",
              en: "PostgreSQL stores tables as heaps, so every index is secondary.",
            },
            {
              vi: "InnoDB tra secondary index xong phải tra tiếp theo PK.",
              en: "InnoDB looks up the secondary index, then looks up the row by PK.",
            },
            {
              vi: "InnoDB nên giữ PK ngắn vì mọi secondary index đều chứa PK.",
              en: "Keep InnoDB PKs short, because every secondary index stores the PK.",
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
          title: { vi: "Index nhiều cột và quy tắc leftmost prefix", en: "Composite indexes and the leftmost prefix rule" },
          key: {
            vi: "Index (a, b) tra nhanh khi lọc theo a, hoặc theo cả a và b.",
            en: "An index on (a, b) is fast when you filter by a, or by both a and b.",
          },
          hook: {
            vi: "Lỗi hay gặp: đã có index (a, b) mà vẫn tạo thêm index (a), thường là thừa.",
            en: "Common mistake: adding an index on (a) when (a, b) already exists; it is usually redundant.",
          },
          points: [
            {
              vi: "Cột so sánh bằng đặt trước, cột lọc khoảng đặt sau.",
              en: "Put equality columns first and the range column after them.",
            },
            {
              vi: "PostgreSQL 18+ có skip scan khi cột đầu ít giá trị.",
              en: "PostgreSQL 18+ can skip scan when the first column has few distinct values.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "INDEX (user_id, created_at)" },
              {
                code: "WHERE user_id = ? AND created_at > ?",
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
          title: { vi: "Covering index và Index Only Scan", en: "Covering indexes and Index Only Scan" },
          key: {
            vi: "Covering index chứa đủ các cột câu truy vấn cần nên không phải đọc bảng.",
            en: "A covering index holds every column the query needs, so the table isn't read.",
          },
          points: [
            {
              vi: "EXPLAIN: PostgreSQL hiện Index Only Scan, MySQL hiện Using index.",
              en: "EXPLAIN: PostgreSQL shows Index Only Scan, MySQL shows Using index.",
            },
            {
              vi: "Secondary index của InnoDB đã chứa sẵn các cột khoá chính.",
              en: "An InnoDB secondary index already contains the primary key columns.",
            },
            {
              vi: "PostgreSQL vẫn đọc bảng nếu page chưa được VACUUM đánh dấu.",
              en: "PostgreSQL still reads the table for pages VACUUM hasn't marked all-visible.",
            },
          ],
        },
        {
          id: "sargable",
          title: {
            vi: "Khi nào database không dùng index",
            en: "When the database doesn't use an index",
          },
          key: {
            vi: "Gọi hàm trên cột trong WHERE thì index thường của cột đó không dùng được.",
            en: "Calling a function on a column in WHERE stops the database from using that column's plain index.",
          },
          points: [
            {
              vi: "`LIKE '%abc'` không tra được B-tree vì thiếu phần đầu.",
              en: "`LIKE '%abc'` can't seek in a B-tree because the prefix is unknown.",
            },
            {
              vi: "Điều kiện khớp phần lớn bảng thì quét cả bảng rẻ hơn.",
              en: "If the condition matches most of the table, a full scan is cheaper.",
            },
            {
              vi: "Bắt buộc lọc theo hàm thì tạo index trên biểu thức.",
              en: "If you must filter by a function, index the expression.",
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
          title: { vi: "Đọc kế hoạch truy vấn với EXPLAIN ANALYZE", en: "Reading a query plan with EXPLAIN ANALYZE" },
          key: {
            vi: "EXPLAIN ANALYZE chạy câu truy vấn và cho biết kế hoạch cùng thời gian thật.",
            en: "EXPLAIN ANALYZE runs the query and shows its plan with the actual timings.",
          },
          points: [
            {
              vi: "Seq Scan bảng lớn để lấy vài dòng thường là thiếu index.",
              en: "A Seq Scan on a big table to fetch a few rows usually means a missing index.",
            },
            {
              vi: "Số dòng ước lượng lệch xa thực tế thì chạy ANALYZE.",
              en: "If estimated rows are far from actual rows, run ANALYZE to refresh statistics.",
            },
            {
              vi: "Trong PostgreSQL, đo UPDATE thì bọc trong BEGIN và ROLLBACK.",
              en: "In PostgreSQL, wrap an UPDATE you measure in BEGIN and ROLLBACK.",
            },
          ],
        },
      ],
      questions: [
        {
          q: { vi: "Index hoạt động thế nào?", en: "How does an index work?" },
          a: {
            vi: "Index mặc định là B-tree sắp xếp theo khoá. Database đi từ gốc xuống lá trong O(log n) rồi lấy dòng, không phải quét cả bảng. Đổi lại, ghi chậm hơn và tốn thêm dung lượng.",
            en: "The default index is a B-tree sorted by key. The database walks from root to leaf in O(log n) and fetches the row instead of scanning the table. The cost is slower writes and extra storage.",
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
            vi: "Index (a, b) sắp theo a trước rồi mới tới b, nên thường chỉ tra nhanh khi điều kiện có a. Lọc riêng b thì chỉ nhờ được skip scan, khi a có ít giá trị.",
            en: "An index on (a, b) is sorted by a first, then b, so it usually seeks well only when the filter includes a. Filtering by b alone depends on a skip scan, which helps when a has few distinct values.",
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
            vi: "Thường do điều kiện không tra được index: gọi hàm trên cột, LIKE '%x' hoặc ép kiểu cột. Cũng có thể query lấy quá nhiều dòng. Em xem EXPLAIN ANALYZE để biết chắc.",
            en: "Often the filter can't use the index: a function on the column, LIKE '%x' or a cast on the column. The query may also return too many rows. I'd check EXPLAIN ANALYZE to be sure.",
          },
          question: {
            topic: "sql-queries",
            slug: "why-index-not-used-sargable-query",
          },
        },
      ],
      recall: [
        {
          vi: "Index mặc định là B-tree, tìm trong O(log n).",
          en: "The default index is a B-tree with O(log n) lookups.",
        },
        {
          vi: "Index giúp đọc nhanh nhưng làm ghi chậm hơn.",
          en: "Indexes speed up reads but slow down writes.",
        },
        { vi: "Clustered index chứa cả dòng ở nút lá.", en: "A clustered index stores whole rows in its leaves." },
        {
          vi: "Index (a, b) cần điều kiện có cột a.",
          en: "An index on (a, b) needs a filter on a.",
        },
        {
          vi: "Gọi hàm trên cột thì index thường không dùng được.",
          en: "A function on the column rules out its plain index.",
        },
        { vi: "Query chậm thì xem EXPLAIN ANALYZE trước.", en: "For a slow query, check EXPLAIN ANALYZE first." },
      ],
    },
    {
      id: "transactions",
      title: {
        vi: "Transaction và isolation level",
        en: "Transactions and isolation levels",
      },
      topics: ["transactions"],
      blocks: [
        {
          id: "acid",
          title: { vi: "Bốn tính chất ACID của transaction", en: "The four ACID properties of a transaction" },
          key: {
            vi: "ACID gồm nguyên tử, nhất quán, cô lập và bền vững, bốn cam kết của transaction.",
            en: "ACID stands for atomicity, consistency, isolation and durability, the four promises of a transaction.",
          },
          points: [
            {
              vi: "Consistency còn phụ thuộc ràng buộc và code của ứng dụng.",
              en: "Consistency also depends on your constraints and application code.",
            },
            {
              vi: "Database ghi log trước khi báo commit để giữ Durability.",
              en: "The database writes its log before confirming a commit, which gives durability.",
            },
          ],
          art: {
            kind: "table",
            head: ["", { vi: "Nghĩa", en: "Meaning" }],
            rows: [
              ["Atomicity", { vi: "mọi lệnh cùng thành công hoặc cùng bị huỷ", en: "all statements succeed or all are undone" }],
              ["Consistency", { vi: "dữ liệu luôn đúng ràng buộc", en: "the data always satisfies its constraints" }],
              [
                "Isolation",
                {
                  vi: "transaction song song ít ảnh hưởng nhau, tuỳ mức isolation",
                  en: "concurrent transactions are kept apart, depending on the isolation level",
                },
              ],
              ["Durability", { vi: "đã commit thì không mất dù sập máy", en: "committed data survives a crash" }],
            ],
          },
        },
        {
          id: "anomalies",
          title: { vi: "Dirty read, non-repeatable read và phantom read", en: "Dirty, non-repeatable and phantom reads" },
          key: {
            vi: "Ba lỗi đọc xảy ra khi transaction khác ghi dữ liệu mình đang đọc.",
            en: "These three read anomalies happen when another transaction writes data you are reading.",
          },
          points: [
            {
              vi: "Non-repeatable read là dòng cũ đổi, phantom là tập dòng đổi.",
              en: "Non-repeatable read: an existing row changes. Phantom: the set of rows changes.",
            },
          ],
          art: {
            kind: "table",
            head: [
              { vi: "Lỗi", en: "Anomaly" },
              { vi: "Biểu hiện", en: "What happens" },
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
                  vi: "chạy lại query, thêm hoặc mất dòng khớp",
                  en: "re-run the query, matching rows appear or vanish",
                },
              ],
            ],
          },
        },
        {
          id: "isolation",
          title: { vi: "Bốn mức isolation và lỗi đọc còn lại", en: "The four isolation levels and what they still allow" },
          key: {
            vi: "Isolation level càng cao càng ít lỗi đọc, nhưng dễ phải chờ hoặc chạy lại.",
            en: "A higher isolation level allows fewer anomalies, but you wait or retry more often.",
          },
          points: [
            {
              vi: "Mặc định: PostgreSQL là Read Committed, InnoDB là Repeatable Read.",
              en: "Defaults: PostgreSQL uses Read Committed, InnoDB uses Repeatable Read.",
            },
            {
              vi: "Repeatable Read của InnoDB chặn gần hết phantom bằng snapshot, gap lock.",
              en: "InnoDB's Repeatable Read blocks most phantoms with snapshots and gap locks.",
            },
            {
              vi: "Repeatable Read của PostgreSQL chặn phantom nhưng vẫn bị write skew.",
              en: "PostgreSQL's Repeatable Read blocks phantoms but still allows write skew.",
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
              ["Serializable", { vi: "không còn lỗi nào", en: "none" }],
            ],
          },
        },
        {
          id: "mvcc",
          title: { vi: "MVCC và snapshot khi đọc", en: "MVCC and read snapshots" },
          key: {
            vi: "MVCC giữ nhiều phiên bản của dòng nên đọc và ghi không chặn nhau.",
            en: "MVCC keeps several versions of a row, so reads and writes don't block each other.",
          },
          points: [
            {
              vi: "Read Committed tạo snapshot mới cho mỗi câu lệnh.",
              en: "Read Committed takes a new snapshot for each statement.",
            },
            {
              vi: "Repeatable Read giữ một snapshot từ lần đọc đầu tiên.",
              en: "Repeatable Read keeps one snapshot from the first read.",
            },
            {
              vi: "PostgreSQL dọn phiên bản cũ bằng VACUUM, InnoDB bằng purge.",
              en: "PostgreSQL cleans up old versions with VACUUM, InnoDB with purge.",
            },
          ],
          hook: {
            vi: "Lỗi hay gặp: để transaction mở quá lâu, database không dọn được phiên bản cũ.",
            en: "Common mistake: leaving a transaction open too long, so old versions can't be cleaned up.",
          },
        },
        {
          id: "lost-update",
          title: { vi: "Lost update khi hai transaction cùng ghi", en: "Lost updates when two transactions write" },
          key: {
            vi: "Hai transaction cùng đọc một giá trị rồi ghi, lần ghi sau đè lần trước.",
            en: "Two transactions read the same value and then write it; the later write overwrites the earlier one.",
          },
          points: [
            {
              vi: "Cách sửa: UPDATE nguyên tử, cột version hoặc SELECT FOR UPDATE.",
              en: "Fix it with an atomic UPDATE, a version column or SELECT FOR UPDATE.",
            },
            {
              vi: "Repeatable Read của PostgreSQL báo lỗi, của InnoDB thì không.",
              en: "PostgreSQL's Repeatable Read raises an error; InnoDB's doesn't.",
            },
            {
              vi: "UPDATE dưới đây sửa 0 dòng nghĩa là số dư không đủ.",
              en: "If the UPDATE below changes 0 rows, the balance was too low.",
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
            vi: "Optimistic locking và pessimistic locking",
            en: "Optimistic vs pessimistic locking",
          },
          key: {
            vi: "Ít xung đột thì dùng optimistic locking, nhiều xung đột thì dùng pessimistic locking.",
            en: "Use optimistic locking when conflicts are rare and pessimistic locking when they are common.",
          },
          points: [
            {
              vi: "Trong JPA, `@Version` bật optimistic locking cho entity.",
              en: "In JPA, `@Version` turns on optimistic locking for an entity.",
            },
            {
              vi: "Optimistic locking không giữ khoá trong lúc người dùng sửa form.",
              en: "Optimistic locking holds no lock while a user edits a form.",
            },
          ],
          art: {
            kind: "table",
            head: ["", { vi: "Cách làm", en: "How" }, { vi: "Khi xung đột", en: "On conflict" }],
            rows: [
              [
                { vi: "Optimistic (lạc quan)", en: "Optimistic" },
                { vi: "so cột `version` khi UPDATE", en: "check a `version` column on UPDATE" },
                { vi: "báo lỗi, ứng dụng thử lại", en: "it fails and the app retries" },
              ],
              [{ vi: "Pessimistic (bi quan)", en: "Pessimistic" }, "SELECT … FOR UPDATE", { vi: "transaction sau phải chờ", en: "the next transaction waits" }],
            ],
          },
        },
        {
          id: "deadlock",
          title: { vi: "Deadlock giữa hai transaction", en: "Deadlock between two transactions" },
          key: {
            vi: "Deadlock là hai transaction chờ khoá của nhau, database phải huỷ một bên.",
            en: "In a deadlock, two transactions wait for each other's locks and the database has to roll one back.",
          },
          points: [
            {
              vi: "Khoá các dòng theo cùng thứ tự, ví dụ id tăng dần.",
              en: "Lock rows in the same order, for example by ascending id.",
            },
            {
              vi: "Giữ transaction ngắn và chạy lại cả transaction bị huỷ.",
              en: "Keep transactions short and rerun the whole one that was rolled back.",
            },
          ],
          hook: {
            vi: "Phân biệt: chờ khoá thường tự hết khi transaction kia commit, deadlock thì không.",
            en: "Tell them apart: an ordinary lock wait ends when the other transaction commits; a deadlock never does.",
          },
        },
      ],
      questions: [
        {
          q: { vi: "ACID là gì?", en: "What is ACID?" },
          a: {
            vi: "ACID là bốn tính chất của transaction: các lệnh cùng thành công hoặc cùng huỷ, dữ liệu luôn đúng ràng buộc, các transaction song song được cô lập, và đã commit thì không mất.",
            en: "ACID is four properties of a transaction: all statements succeed or none do, constraints always hold, concurrent transactions are isolated, and committed data isn't lost.",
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
            vi: "Theo chuẩn SQL, Read Committed chặn dirty read, Repeatable Read chặn thêm non-repeatable read, Serializable chặn cả phantom. PostgreSQL chặn phantom ngay từ Repeatable Read.",
            en: "By the SQL standard, Read Committed stops dirty reads, Repeatable Read also stops non-repeatable reads, and Serializable stops phantoms too. PostgreSQL already stops phantoms at Repeatable Read.",
          },
          question: {
            topic: "transactions",
            slug: "isolation-levels-read-anomalies",
          },
        },
        {
          q: {
            vi: "Khi nào dùng optimistic locking, khi nào dùng pessimistic locking?",
            en: "When do you use optimistic locking and when pessimistic?",
          },
          a: {
            vi: "Ít xung đột thì em dùng cột version và thử lại khi lỗi. Nhiều request cùng sửa một dòng thì em dùng SELECT FOR UPDATE để request sau chờ, tránh thử lại liên tục.",
            en: "When conflicts are rare I use a version column and retry on failure. When many requests change the same row I use SELECT FOR UPDATE, so later requests wait instead of retrying over and over.",
          },
          question: {
            topic: "transactions",
            slug: "optimistic-vs-pessimistic-locking",
          },
        },
      ],
      recall: [
        { vi: "ACID: nguyên tử, nhất quán, cô lập, bền vững.", en: "ACID: atomicity, consistency, isolation, durability." },
        {
          vi: "Ba lỗi đọc: dirty, non-repeatable và phantom.",
          en: "Three read anomalies: dirty, non-repeatable and phantom.",
        },
        {
          vi: "PostgreSQL mặc định là Read Committed.",
          en: "PostgreSQL defaults to Read Committed.",
        },
        {
          vi: "MySQL InnoDB mặc định là Repeatable Read.",
          en: "MySQL InnoDB defaults to Repeatable Read.",
        },
        {
          vi: "Nhờ MVCC, đọc và ghi không chặn nhau.",
          en: "With MVCC, reads and writes don't block each other.",
        },
        {
          vi: "Tránh deadlock bằng cách khoá theo cùng thứ tự.",
          en: "Avoid deadlocks by locking in the same order.",
        },
      ],
    },
    {
      id: "locking",
      title: { vi: "Khoá (lock) trong database", en: "Database locks" },
      topics: ["transactions"],
      blocks: [
        {
          id: "row-locks",
          title: { vi: "Khoá dòng (row lock) và khoá bảng (table lock)", en: "Row locks and table locks" },
          key: {
            vi: "InnoDB và PostgreSQL khoá từng dòng, nên sửa hai dòng khác nhau thường không chờ nhau.",
            en: "InnoDB and PostgreSQL lock individual rows, so changes to different rows usually don't wait for each other.",
          },
          points: [
            {
              vi: "Khoá dòng được giữ tới khi commit hoặc rollback.",
              en: "Row locks are held until commit or rollback.",
            },
            {
              vi: "ALTER TABLE có thể khoá cả bảng, nên chạy lúc ít tải.",
              en: "ALTER TABLE can lock the whole table, so run it when traffic is low.",
            },
          ],
        },
        {
          id: "shared-exclusive",
          title: { vi: "Shared lock (S) và exclusive lock (X)", en: "Shared (S) and exclusive (X) locks" },
          key: {
            vi: "Nhiều transaction giữ chung được khoá S, còn khoá X chỉ một transaction giữ.",
            en: "Many transactions can share an S lock, but only one can hold an X lock.",
          },
          points: [
            {
              vi: "UPDATE và DELETE tự lấy khoá X trên dòng.",
              en: "UPDATE and DELETE take X locks on rows automatically.",
            },
            {
              vi: "PostgreSQL có bốn mức khoá dòng, FOR UPDATE là mạnh nhất.",
              en: "PostgreSQL has four row-lock modes; FOR UPDATE is the strongest.",
            },
          ],
          hook: {
            vi: "Lỗi hay gặp: hai transaction cùng giữ khoá S rồi cùng UPDATE dòng đó sẽ bị deadlock.",
            en: "Common mistake: two transactions hold an S lock on a row, then both UPDATE it and deadlock.",
          },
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
          title: { vi: "SELECT thường, FOR UPDATE và FOR SHARE", en: "Plain SELECT, FOR UPDATE and FOR SHARE" },
          key: {
            vi: "SELECT thường đọc snapshot MVCC nên không khoá dòng và không chờ transaction đang ghi.",
            en: "A plain SELECT reads an MVCC snapshot, so it locks no rows and doesn't wait for writers.",
          },
          points: [
            {
              vi: "Ngoại lệ: trong transaction Serializable của InnoDB, SELECT lấy khoá S.",
              en: "Exception: inside an InnoDB Serializable transaction, SELECT takes S locks.",
            },
            {
              vi: "InnoDB: FOR UPDATE đọc bản commit mới nhất, bỏ qua snapshot.",
              en: "InnoDB: FOR UPDATE reads the latest committed version, not the snapshot.",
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
          title: { vi: "Intention lock IS và IX trong InnoDB", en: "Intention locks IS and IX in InnoDB" },
          key: {
            vi: "IS và IX đặt trên bảng để báo rằng transaction sắp khoá dòng bên trong.",
            en: "IS and IX are set on the table to say a transaction is about to lock rows inside it.",
          },
          hook: {
            vi: "Lỗi hay gặp: nghĩ IX khoá cả bảng. Nhiều transaction vẫn cùng giữ IX trên một bảng được.",
            en: "Common mistake: thinking IX locks the whole table. Many transactions can hold IX on one table at once.",
          },
          points: [
            {
              vi: "InnoDB xét khoá bảng mà không phải kiểm tra từng dòng.",
              en: "InnoDB can decide on a table lock without checking every row.",
            },
            {
              vi: "IS và IX không chặn nhau, chỉ xung đột với khoá bảng.",
              en: "IS and IX don't block each other; they only conflict with table locks.",
            },
            {
              vi: "SELECT FOR UPDATE lấy IX, SELECT FOR SHARE lấy IS.",
              en: "SELECT FOR UPDATE takes IX; SELECT FOR SHARE takes IS.",
            },
          ],
        },
        {
          id: "gap-next-key",
          title: { vi: "Record lock, gap lock và next-key lock trong InnoDB", en: "Record, gap and next-key locks in InnoDB" },
          key: {
            vi: "Ở Repeatable Read, InnoDB khoá cả khoảng giữa các bản ghi index để chặn phantom.",
            en: "At Repeatable Read, InnoDB also locks the gaps between index records to stop phantoms.",
          },
          points: [
            {
              vi: "Gap lock chỉ chặn INSERT, hai gap lock không chặn nhau.",
              en: "Gap locks only block INSERT; two gap locks never block each other.",
            },
            {
              vi: "Read Committed chỉ dùng gap lock khi kiểm tra FK, trùng khoá.",
              en: "Read Committed uses gap locks only for foreign-key and duplicate-key checks.",
            },
            {
              vi: "Tìm bằng trên unique index thì chỉ khoá bản ghi đó.",
              en: "An equality match on a unique index locks just that record.",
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
          title: { vi: "UPDATE thiếu index khoá gần cả bảng trong InnoDB", en: "UPDATE without an index locks most of an InnoDB table" },
          key: {
            vi: "InnoDB khoá mọi dòng nó quét, nên UPDATE thiếu index gần như khoá cả bảng.",
            en: "InnoDB locks every row it scans, so an UPDATE without an index locks nearly the whole table.",
          },
          points: [
            {
              vi: "Đây là hành vi ở mức mặc định Repeatable Read.",
              en: "This is the behaviour at the default level, Repeatable Read.",
            },
            {
              vi: "PostgreSQL chỉ khoá dòng khớp, nhưng vẫn phải quét cả bảng.",
              en: "PostgreSQL locks only matching rows but still scans the whole table.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "UPDATE users SET plan = 'PRO' WHERE email = ?",
                note: {
                  vi: "email chưa có index: quét và khoá mọi dòng",
                  en: "email not indexed: scans and locks it all",
                },
              },
            ],
          },
        },
        {
          id: "skip-locked",
          title: { vi: "SELECT FOR UPDATE với SKIP LOCKED và NOWAIT", en: "SELECT FOR UPDATE with SKIP LOCKED and NOWAIT" },
          key: {
            vi: "SKIP LOCKED bỏ qua dòng đang bị khoá, giúp nhiều worker lấy việc khác nhau.",
            en: "SKIP LOCKED passes over locked rows, so many workers can pick up different jobs.",
          },
          points: [
            {
              vi: "NOWAIT báo lỗi ngay nếu dòng đang bị khoá.",
              en: "NOWAIT fails immediately if the row is locked.",
            },
            {
              vi: "Đổi status trong cùng transaction, vì commit xong là hết khoá.",
              en: "Change the status in the same transaction, because the lock ends at commit.",
            },
            {
              vi: "SKIP LOCKED có từ PostgreSQL 9.5 và MySQL 8.0.",
              en: "SKIP LOCKED has existed since PostgreSQL 9.5 and MySQL 8.0.",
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
          title: { vi: "Giới hạn thời gian chờ khoá (lock timeout)", en: "Limiting lock waits with a lock timeout" },
          key: {
            vi: "Nên đặt giới hạn chờ khoá để một transaction dài không làm treo request khác.",
            en: "Set a lock timeout so one long transaction can't hang the other requests.",
          },
          points: [
            {
              vi: "Hết thời gian chờ, InnoDB mặc định chỉ rollback câu lệnh đó.",
              en: "On timeout, InnoDB by default rolls back only that statement.",
            },
            {
              vi: "PostgreSQL báo lỗi câu lệnh, cả transaction phải rollback.",
              en: "PostgreSQL fails the statement and the whole transaction must roll back.",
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
            vi: "InnoDB có khoá S để đọc chung và khoá X để ghi, thường đặt trên dòng. Trên bảng có IS và IX, báo rằng transaction sắp khoá dòng bên trong. Ngoài ra có gap lock và next-key lock để chặn phantom.",
            en: "InnoDB has S locks for shared reads and X locks for writes, usually on rows. On the table there are IS and IX, which announce that a transaction is about to lock rows. It also has gap and next-key locks to stop phantoms.",
          },
          question: { topic: "transactions", slug: "innodb-shared-exclusive-intention-locks" },
        },
        {
          q: {
            vi: "Gap lock và next-key lock để làm gì?",
            en: "What are gap and next-key locks for?",
          },
          a: {
            vi: "Ở Repeatable Read, gap lock khoá khoảng giữa hai bản ghi index, còn next-key lock khoá bản ghi cùng khoảng ngay trước nó. Nhờ vậy transaction khác không chèn được dòng phantom.",
            en: "At Repeatable Read, a gap lock covers the space between two index records, and a next-key lock covers a record plus the gap before it. Other transactions then can't insert phantom rows.",
          },
          question: { topic: "transactions", slug: "innodb-gap-lock-next-key-lock" },
        },
        {
          q: {
            vi: "Nhiều worker lấy job từ một bảng thế nào?",
            en: "How do many workers pull jobs from one table?",
          },
          a: {
            vi: "Mỗi worker chạy SELECT … FOR UPDATE SKIP LOCKED kèm LIMIT để khoá một lô riêng, rồi đổi trạng thái job trong cùng transaction. Dòng worker khác đang giữ thì bị bỏ qua.",
            en: "Each worker runs SELECT … FOR UPDATE SKIP LOCKED with a LIMIT to lock its own batch, then updates the job status in the same transaction. Rows held by other workers are skipped.",
          },
          question: { topic: "transactions", slug: "select-for-update-skip-locked" },
        },
      ],
      recall: [
        { vi: "SELECT thường không khoá dòng nhờ MVCC.", en: "Thanks to MVCC, a plain SELECT locks no rows." },
        { vi: "Khoá S giữ chung được, khoá X thì không.", en: "S locks can be shared, X locks can't." },
        { vi: "FOR UPDATE khoá dòng trước khi sửa.", en: "FOR UPDATE locks rows before you change them." },
        { vi: "Gap lock của InnoDB chặn INSERT gây phantom.", en: "InnoDB gap locks block inserts that cause phantoms." },
        { vi: "UPDATE thiếu index khoá gần cả bảng InnoDB.", en: "An unindexed UPDATE locks most of an InnoDB table." },
        { vi: "Nhiều worker lấy job thì dùng SKIP LOCKED.", en: "Use SKIP LOCKED when many workers pull jobs." },
      ],
    },
    {
      id: "n-plus-one",
      title: { vi: "N+1 query trong JPA và Hibernate", en: "N+1 queries in JPA and Hibernate" },
      topics: ["jpa-hibernate"],
      blocks: [
        {
          id: "what",
          title: { vi: "Lỗi N+1 query là gì", en: "What the N+1 query problem is" },
          key: {
            vi: "N+1 là một query lấy N dòng cha, rồi thêm N query lấy dòng con.",
            en: "N+1 means one query loads N parent rows, then N more queries load their children.",
          },
          hook: {
            vi: "Dấu hiệu: API chậm dần khi danh sách dài ra, dù từng câu SQL đều nhanh.",
            en: "The sign: the API slows down as the list grows, although each SQL statement is fast.",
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
          title: { vi: "Quan hệ LAZY và EAGER gây ra N+1", en: "How LAZY and EAGER associations cause N+1" },
          key: {
            vi: "Hibernate nạp quan hệ LAZY khi code dùng tới, mỗi entity cha một query.",
            en: "Hibernate loads a LAZY association when the code first uses it, with one query per parent entity.",
          },
          points: [
            {
              vi: "Mặc định `@ManyToOne` là EAGER, `@OneToMany` là LAZY.",
              en: "By default `@ManyToOne` is EAGER and `@OneToMany` is LAZY.",
            },
            {
              vi: "Đổi sang EAGER không hết N+1 khi chạy JPQL.",
              en: "Switching to EAGER doesn't remove N+1 when you run JPQL.",
            },
            {
              vi: "Nên đặt LAZY hết rồi chọn cách nạp cho từng query.",
              en: "Make everything LAZY, then choose what to fetch per query.",
            },
          ],
        },
        {
          id: "detect",
          title: { vi: "Phát hiện N+1 bằng log SQL và test", en: "Detecting N+1 with SQL logs and tests" },
          key: {
            vi: "Đếm câu SQL mỗi request, một câu lặp lại theo số dòng là N+1.",
            en: "Count the SQL statements per request; one that repeats once per row is N+1.",
          },
          points: [
            {
              vi: "Khi dev, bật log SQL hoặc `hibernate.generate_statistics`.",
              en: "In development, turn on SQL logs or `hibernate.generate_statistics`.",
            },
            {
              vi: "Viết test kiểm tra số query để N+1 không quay lại.",
              en: "Write a test that checks the query count so N+1 doesn't come back.",
            },
          ],
        },
        {
          id: "join-fetch",
          title: { vi: "Sửa N+1 bằng JOIN FETCH", en: "Fixing N+1 with JOIN FETCH" },
          key: {
            vi: "JOIN FETCH nạp entity cha và các entity con trong cùng một câu SQL.",
            en: "JOIN FETCH loads the parent entities and their children in a single SQL statement.",
          },
          points: [
            {
              vi: "Từ Hibernate 6, entity cha trùng được tự loại, khỏi cần DISTINCT.",
              en: "Since Hibernate 6, duplicate parents are removed for you, without DISTINCT.",
            },
            {
              vi: "JOIN FETCH là INNER, cần đơn trống thì dùng LEFT JOIN FETCH.",
              en: "JOIN FETCH is an INNER join; use LEFT JOIN FETCH to keep orders without items.",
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
          title: { vi: "Sửa N+1 bằng @EntityGraph", en: "Fixing N+1 with @EntityGraph" },
          key: {
            vi: "@EntityGraph khai báo quan hệ cần nạp ngay trên method của repository.",
            en: "@EntityGraph declares which associations to load, right on the repository method.",
          },
          points: [
            {
              vi: "Hibernate sinh LEFT JOIN, nên giữ cả đơn không có item.",
              en: "Hibernate generates a LEFT JOIN, so orders without items are kept.",
            },
            {
              vi: "Dùng được với method như `findByStatus`, không cần viết JPQL.",
              en: "It works on methods like `findByStatus`, with no JPQL to write.",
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
          title: { vi: "Sửa N+1 bằng batch fetching (@BatchSize)", en: "Fixing N+1 with batch fetching (@BatchSize)" },
          key: {
            vi: "Batch fetching gom nhiều id cha vào một query thay vì mỗi cha một query.",
            en: "Batch fetching puts many parent ids into one query instead of one query per parent.",
          },
          points: [
            {
              vi: "100 đơn, batch size 50 thì còn 2 query lấy item.",
              en: "With 100 orders and batch size 50, loading items takes 2 queries.",
            },
            {
              vi: "Hợp khi phân trang hoặc cần nạp nhiều collection.",
              en: "It suits paging and loading several collections.",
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
          title: { vi: "JOIN FETCH với phân trang và nhiều List", en: "JOIN FETCH with pagination and several Lists" },
          key: {
            vi: "JOIN FETCH collection kèm phân trang làm Hibernate tải hết rồi cắt trang trong RAM.",
            en: "JOIN FETCH on a collection with paging makes Hibernate load everything and cut the page in memory.",
          },
          points: [
            {
              vi: "Dấu hiệu là cảnh báo HHH90003004 trong log.",
              en: "The sign is warning HHH90003004 in the log.",
            },
            {
              vi: "Cách sửa: phân trang lấy id trước, rồi fetch theo id.",
              en: "Fix it by paging the ids first, then fetching by those ids.",
            },
            {
              vi: "JOIN FETCH hai `List` cùng lúc gây MultipleBagFetchException.",
              en: "JOIN FETCH on two `List`s at once throws MultipleBagFetchException.",
            },
          ],
        },
        {
          id: "dto",
          title: { vi: "Tránh N+1 bằng DTO projection", en: "Avoiding N+1 with a DTO projection" },
          key: {
            vi: "API chỉ đọc nên select thẳng ra DTO, vì DTO không có quan hệ lazy.",
            en: "A read-only API should select straight into a DTO, because a DTO has no lazy associations.",
          },
          points: [
            {
              vi: "Query chỉ lấy cột cần, Hibernate không theo dõi thay đổi.",
              en: "The query reads only the needed columns, and Hibernate tracks no changes.",
            },
            {
              vi: "Sửa DTO không lưu xuống database, muốn sửa thì nạp entity.",
              en: "Changing a DTO saves nothing; load the entity when you need to update.",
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
            vi: "N+1 là một query lấy N entity cha rồi mỗi cha thêm một query lấy con. Em sửa bằng JOIN FETCH hoặc @EntityGraph, còn khi phân trang thì dùng batch fetching.",
            en: "One query loads N parents, then each parent triggers another query for its children. I fix it with JOIN FETCH or @EntityGraph, and with batch fetching when the list is paged.",
          },
          question: { topic: "jpa-hibernate", slug: "jpa-n-plus-one-problem" },
        },
        {
          q: {
            vi: "@EntityGraph khác JOIN FETCH thế nào?",
            en: "How does @EntityGraph differ from JOIN FETCH?",
          },
          a: {
            vi: "Cả hai thường nạp quan hệ trong cùng một query. JOIN FETCH viết trong JPQL và mặc định là INNER JOIN. @EntityGraph đặt trên method, sinh LEFT JOIN và dùng được với query sinh từ tên method.",
            en: "Both usually load the association in the same query. JOIN FETCH is written in JPQL and is an INNER JOIN by default. @EntityGraph sits on the method, generates a LEFT JOIN and works with derived queries.",
          },
          question: { topic: "jpa-hibernate", slug: "jpa-entitygraph-vs-join-fetch" },
        },
        {
          q: { vi: "Nên chọn LAZY hay EAGER cho quan hệ JPA?", en: "Should a JPA association be LAZY or EAGER?" },
          a: {
            vi: "Em đặt LAZY cho mọi quan hệ, kể cả @ManyToOne vốn mặc định là EAGER. Chỗ nào cần dữ liệu liên quan thì nạp bằng JOIN FETCH hoặc @EntityGraph trong query đó.",
            en: "I make every association LAZY, including @ManyToOne, which is EAGER by default. Where I need the related data, I load it with JOIN FETCH or @EntityGraph in that query.",
          },
          question: { topic: "jpa-hibernate", slug: "jpa-fetch-type-lazy-vs-eager" },
        },
      ],
      recall: [
        { vi: "N+1 là 1 query cha và N query con.", en: "N+1 is 1 parent query plus N child queries." },
        { vi: "Đổi sang EAGER không sửa được N+1.", en: "Switching to EAGER doesn't fix N+1." },
        { vi: "Nên đặt mọi quan hệ là LAZY.", en: "Make every association LAZY." },
        { vi: "Sửa N+1 bằng JOIN FETCH hoặc @EntityGraph.", en: "Fix N+1 with JOIN FETCH or @EntityGraph." },
        { vi: "Có phân trang thì dùng batch fetching.", en: "With paging, use batch fetching." },
        { vi: "API chỉ đọc thì select thẳng ra DTO.", en: "For a read-only API, select straight into a DTO." },
      ],
    },
    {
      id: "normalization",
      title: { vi: "Chuẩn hoá database", en: "Database normalization" },
      topics: ["data-modeling"],
      blocks: [
        {
          id: "why",
          title: { vi: "Mục đích của chuẩn hoá database", en: "What database normalization is for" },
          key: {
            vi: "Chuẩn hoá để mỗi thông tin lưu một chỗ, sửa một lần là đủ.",
            en: "Normalization stores each piece of information in one place, so you change it only once.",
          },
          points: [
            {
              vi: "Dữ liệu lặp gây ba lỗi khi sửa, thêm và xoá.",
              en: "Duplicated data causes three anomalies: on update, insert and delete.",
            },
          ],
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
          title: { vi: "Dạng chuẩn 1 (1NF)", en: "First normal form (1NF)" },
          key: {
            vi: "1NF yêu cầu mỗi ô chứa một giá trị và không có nhóm cột lặp.",
            en: "1NF requires a single value in each cell and no repeating groups of columns.",
          },
          points: [
            {
              vi: "Nhóm cột lặp là kiểu `phone1`, `phone2`, `phone3`.",
              en: "A repeating group looks like `phone1`, `phone2`, `phone3`.",
            },
            {
              vi: "Chuỗi 'java,sql' khó đánh index và khó JOIN theo tag.",
              en: "A string like 'java,sql' is hard to index and hard to join by tag.",
            },
          ],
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
          title: { vi: "Dạng chuẩn 2 (2NF)", en: "Second normal form (2NF)" },
          key: {
            vi: "2NF yêu cầu cột không khoá phụ thuộc cả khoá ghép, không chỉ một phần.",
            en: "2NF requires non-key columns to depend on the whole composite key, not just part of it.",
          },
          points: [
            {
              vi: "Mọi khoá chỉ có một cột thì đạt 1NF là đạt 2NF.",
              en: "If every key is a single column, a 1NF table is already in 2NF.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "order_item(order_id, product_id, qty, product_name)" },
              {
                code: "product_id -> product_name",
                note: { vi: "phụ thuộc một phần khoá: tách bảng product", en: "depends on part of the key: move to a product table" },
              },
            ],
          },
        },
        {
          id: "3nf",
          title: { vi: "Dạng chuẩn 3 (3NF)", en: "Third normal form (3NF)" },
          key: {
            vi: "3NF yêu cầu cột không khoá không phụ thuộc qua một cột không khoá khác.",
            en: "3NF requires that no non-key column depends on the key through another non-key column.",
          },
          hook: {
            vi: "Phân biệt: 2NF xét phụ thuộc một phần khoá ghép, 3NF xét phụ thuộc bắc cầu.",
            en: "Tell them apart: 2NF is about depending on part of a composite key, 3NF about transitive dependencies.",
          },
          points: [
            {
              vi: "Vi phạm 3NF: đổi tên phòng phải sửa mọi nhân viên.",
              en: "When 3NF is broken, renaming a department means updating every employee in it.",
            },
          ],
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
          title: { vi: "Dạng chuẩn Boyce-Codd (BCNF)", en: "Boyce-Codd normal form (BCNF)" },
          key: {
            vi: "BCNF yêu cầu tập cột nào quyết định cột khác phải chứa một khoá.",
            en: "BCNF requires any set of columns that determines another column to contain a key.",
          },
          points: [
            {
              vi: "Hầu hết bảng đạt 3NF cũng đạt BCNF.",
              en: "Most tables in 3NF are also in BCNF.",
            },
            {
              vi: "Hai dạng chỉ khác khi có nhiều khoá ghép chung cột.",
              en: "They differ only when a table has several composite keys that share columns.",
            },
            {
              vi: "Thiết kế thực tế thường dừng ở 3NF.",
              en: "Real designs usually stop at 3NF.",
            },
          ],
        },
        {
          id: "keys",
          title: { vi: "Khoá ngoại trong quan hệ 1–n và n–n", en: "Foreign keys in 1–n and n–n relationships" },
          key: {
            vi: "Quan hệ 1–n đặt khoá ngoại ở bảng n, quan hệ n–n cần bảng nối.",
            en: "In a 1–n relationship the foreign key goes on the many side; an n–n relationship needs a join table.",
          },
          points: [
            {
              vi: "Quan hệ 1–1 là khoá ngoại có thêm UNIQUE.",
              en: "A 1–1 relationship is a foreign key with a UNIQUE constraint.",
            },
            {
              vi: "InnoDB tự tạo index cho khoá ngoại, PostgreSQL thì không.",
              en: "InnoDB creates an index for the foreign key; PostgreSQL doesn't.",
            },
          ],
        },
        {
          id: "denormalize",
          title: { vi: "Khi nào nên phi chuẩn hoá (denormalization)", en: "When to denormalize a schema" },
          key: {
            vi: "Phi chuẩn hoá khi đo thấy JOIN chậm, và phải tự giữ dữ liệu đồng bộ.",
            en: "Denormalize when you have measured slow JOINs, and accept keeping the copies in sync yourself.",
          },
          points: [
            {
              vi: "Nên thử thêm index trước khi phi chuẩn hoá.",
              en: "Try adding an index before you denormalize.",
            },
            {
              vi: "Đơn hàng vẫn nên lưu giá lúc đặt, vì giá sẽ đổi.",
              en: "An order should still store the price at purchase, because prices change later.",
            },
          ],
          art: {
            kind: "table",
            head: [
              { vi: "Cách", en: "Technique" },
              { vi: "Giữ đồng bộ bằng", en: "Kept in sync by" },
            ],
            rows: [
              [{ vi: "cột đếm sẵn", en: "counter column" }, { vi: "cập nhật trong cùng transaction", en: "an update in the same transaction" }],
              [{ vi: "bảng đọc riêng", en: "read-model table" }, { vi: "event hoặc job, dữ liệu trễ một chút", en: "events or jobs, slightly stale" }],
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
            vi: "1NF yêu cầu mỗi ô một giá trị. 2NF thêm điều kiện cột không khoá phụ thuộc cả khoá ghép. 3NF thêm điều kiện không có phụ thuộc bắc cầu qua cột không khoá khác.",
            en: "1NF requires one value per cell. 2NF adds that non-key columns depend on the whole composite key. 3NF adds that there is no transitive dependency through another non-key column.",
          },
          question: { topic: "data-modeling", slug: "database-normalization-1nf-2nf-3nf" },
        },
        {
          q: {
            vi: "Khi nào nên phi chuẩn hoá?",
            en: "When should you denormalize?",
          },
          a: {
            vi: "Khi em đã đo thấy query đọc chậm vì JOIN, đã thử index mà chưa đủ, và có cách giữ bản sao đồng bộ, ví dụ cập nhật cột đếm trong cùng transaction.",
            en: "When I've measured that reads are slow because of JOINs, indexes weren't enough, and I have a way to keep the copy in sync, such as updating a counter column in the same transaction.",
          },
          question: { topic: "data-modeling", slug: "when-to-denormalize-sql-schema" },
        },
        {
          q: {
            vi: "Quan hệ n–n lưu thế nào?",
            en: "How do you store a many-to-many relationship?",
          },
          a: {
            vi: "Em tạo bảng nối có hai khoá ngoại và lấy hai cột đó làm khoá chính ghép để không bị trùng cặp. Em thêm index cho cột thứ hai để tra theo chiều ngược lại.",
            en: "I create a join table with two foreign keys and make them the composite primary key, so no pair repeats. I also index the second column to look up from the other side.",
          },
          question: { topic: "data-modeling", slug: "foreign-keys-and-relationship-tables" },
        },
      ],
      recall: [
        { vi: "Chuẩn hoá để mỗi thông tin lưu một chỗ.", en: "Normalize so each piece of information lives in one place." },
        { vi: "1NF: mỗi ô chỉ chứa một giá trị.", en: "1NF: each cell holds one value." },
        { vi: "2NF: cột không khoá phụ thuộc cả khoá ghép.", en: "2NF: non-key columns depend on the whole key." },
        { vi: "3NF: không có phụ thuộc bắc cầu.", en: "3NF: there are no transitive dependencies." },
        { vi: "Quan hệ n–n cần bảng nối hai khoá ngoại.", en: "An n–n relationship needs a join table with two foreign keys." },
        { vi: "Đo thấy JOIN chậm rồi mới phi chuẩn hoá.", en: "Denormalize only after measuring slow JOINs." },
      ],
    },
  ],
};
