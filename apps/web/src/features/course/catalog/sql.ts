import type { CourseEntry, CourseLogo } from "./types";

const LOGOS = {
  postgres: { file: "postgresql", label: "PostgreSQL", color: "#336791" },
  docker: { file: "docker-icon", label: "Docker", color: "#2396ed" },
} satisfies Record<string, CourseLogo>;

// Số trong bảng là kết quả chạy thật của từng chương, ngày 01/01/2027 (PostgreSQL 19 và PostgreSQL trong trình duyệt ra cùng kết quả).
export const sql: CourseEntry = {
  vi: {
    metaTitle: "Khoá học SQL thực chiến với PostgreSQL",
    metaDescription: "Học SQL từ câu SELECT đầu tiên tới JOIN, window function, index và transaction trên dữ liệu một cửa hàng online. Chạy ngay trong trình duyệt, chương 1 miễn phí.",
    title: "SQL thực chiến với PostgreSQL",
    lead: "Bạn trả lời câu hỏi của một cửa hàng online bằng SQL, từ câu SELECT đầu tiên. Chín chương đầu chạy ngay trong trình duyệt, không phải cài gì.",
    pitch: "Từ câu SELECT đầu tiên tới JOIN, window function, index và transaction. Sửa và chạy câu SQL ngay trong bài.",
    tint: LOGOS.postgres.color,
    parts: [
      { from: 1, to: 3, title: "Đọc và sửa dữ liệu của một bảng", logos: [LOGOS.postgres] },
      { from: 4, to: 7, title: "Nối bảng, gom nhóm, làm báo cáo", logos: [LOGOS.postgres] },
      { from: 8, to: 9, title: "Thiết kế bảng và index", logos: [LOGOS.postgres] },
      { from: 10, to: 11, title: "Nhiều người cùng dùng một database", logos: [LOGOS.docker] },
      { from: 12, to: 12, title: "Bài cuối: báo cáo cho cửa hàng", logos: [LOGOS.postgres] },
    ],
    outcome: [
      { title: "Đổi một câu hỏi thành câu SQL", body: "Chốt nghĩa của từng từ trước khi viết, rồi kiểm kết quả bằng một con số đã biết chắc." },
      { title: "Nối bảng mà không đếm trùng", body: "Biết một dòng của kết quả đang là một đơn, một món hay một khách trước khi cộng." },
      { title: "Sửa dữ liệu mà không sợ nhầm", body: "Chạy SELECT với cùng điều kiện trước, sửa trong transaction, xem lại rồi mới lưu." },
      { title: "Tìm vì sao một câu chạy chậm", body: "Đọc EXPLAIN, chọn index một hay nhiều cột, và biết khi nào PostgreSQL bỏ qua index." },
      { title: "Giữ số liệu đúng khi nhiều người cùng mua", body: "Tự dựng lại cảnh hai người mua món cuối cùng, rồi sửa bằng khoá và transaction." },
    ],
    product: {
      place: "outcome",
      title: "Câu SQL chạy được nhưng sai số",
      lead: "Chương nào cũng có một câu do AI viết, chạy không báo lỗi mà ra kết quả sai. Bạn tìm chỗ sai rồi sửa:",
      figures: [
        {
          kind: "table",
          title: "Kết quả chạy",
          head: ["Yêu cầu", "Câu của AI", "Sau khi sửa"],
          rows: [
            ["Chương 3. Giá mới của máy xay cà phê", "56.60", "53.90"],
            ["Chương 5. Số sản phẩm của nhóm Toys", "1", "0"],
            ["Chương 6. Đơn tháng 11 do EcoPost chở", "6 đơn", "1 đơn"],
            ["Chương 10. Tổng tiền hai ví sau khi chuyển", "600", "800"],
            ["Chương 12. Tỉ trọng của laptop", "54,2%", "46,5%"],
          ],
          caption: "Chạy trên PostgreSQL 19. Dữ liệu cửa hàng và các câu SQL do SteelReed soạn cho khoá học.",
        },
      ],
    },
    steps: [
      { title: "Đọc một yêu cầu ngắn", body: "Mỗi chương bắt đầu từ một câu hỏi của người trong cửa hàng, rồi giải thích đúng phần SQL cần để trả lời." },
      { title: "Chạy và sửa câu SQL ngay trong bài", body: "Mỗi lần chạy là một bản dữ liệu mới, nên bạn cứ sửa, cứ xoá, không sợ hỏng gì." },
      { title: "Tự viết, rồi so với kết quả cần ra", body: "Bài tự làm cho trước bảng kết quả. Bí thì mở từng gợi ý, xong thì so với lời giải." },
    ],
    needs: [
      { title: "Kiến thức", body: "Không cần biết trước SQL hay Java. Chỉ cần từng thấy một bảng tính có hàng và cột." },
      { title: "Phần mềm", body: "Một trình duyệt là đủ cho chín chương đầu. Chương 10 và 11 cần Docker để mở nhiều kết nối cùng lúc." },
      { title: "Máy tính", body: "Nên học trên máy tính để dễ gõ. Phần Docker đã chạy trên macOS, chúng mình chưa chạy thử trên Windows." },
    ],
    includes: ["Câu SQL sửa và chạy được ngay trong bài", "Bài tự làm có gợi ý và lời giải ở mỗi chương", "Gói Docker cho chương 10 và 11"],
    files: { starter: "Code của chương", solution: "Lời giải" },
  },
  en: {
    metaTitle: "Course: SQL in practice with PostgreSQL",
    metaDescription: "Learn SQL from the first SELECT to joins, window functions, indexes and transactions on an online shop's data. Runs in your browser, chapter 1 is free.",
    title: "SQL in practice with PostgreSQL",
    lead: "You answer an online shop's questions with SQL, starting from the first SELECT. The first nine chapters run in your browser with nothing to install.",
    pitch: "From the first SELECT to joins, window functions, indexes and transactions. Edit and run the SQL inside each lesson.",
    tint: LOGOS.postgres.color,
    parts: [
      { from: 1, to: 3, title: "Read and change one table", logos: [LOGOS.postgres] },
      { from: 4, to: 7, title: "Join, group and build reports", logos: [LOGOS.postgres] },
      { from: 8, to: 9, title: "Table design and indexes", logos: [LOGOS.postgres] },
      { from: 10, to: 11, title: "Many people on one database", logos: [LOGOS.docker] },
      { from: 12, to: 12, title: "Final project: the shop's report", logos: [LOGOS.postgres] },
    ],
    outcome: [
      { title: "Turn a question into SQL", body: "Settle what each word means before writing, then check the result against a number you already trust." },
      { title: "Join tables without counting twice", body: "Know whether a result row is an order, an item or a customer before you add it up." },
      { title: "Change data without fear", body: "Run a SELECT with the same condition first, change inside a transaction, look again, then save." },
      { title: "Find why a query is slow", body: "Read EXPLAIN, choose an index on one or several columns, and know when PostgreSQL skips it." },
      { title: "Keep numbers right when many people buy at once", body: "Replay two people buying the last item, then fix it with locks and transactions." },
    ],
    product: {
      place: "outcome",
      title: "SQL that runs and returns the wrong number",
      lead: "Every chapter has a query written by AI that runs without an error and returns a wrong result. You find the mistake and fix it:",
      figures: [
        {
          kind: "table",
          title: "Results",
          head: ["Asked for", "AI's query", "After the fix"],
          rows: [
            ["Chapter 3. New price of the coffee grinder", "56.60", "53.90"],
            ["Chapter 5. Products in the Toys group", "1", "0"],
            ["Chapter 6. November orders carried by EcoPost", "6 orders", "1 order"],
            ["Chapter 10. Both wallets' total after a transfer", "600", "800"],
            ["Chapter 12. Laptops' share of revenue", "54.2%", "46.5%"],
          ],
          caption: "Run on PostgreSQL 19. SteelReed wrote the shop's data and the queries for this course.",
        },
      ],
    },
    steps: [
      { title: "Read a short request", body: "Each chapter starts from a question someone in the shop asks, then explains just the SQL needed to answer it." },
      { title: "Run and edit the SQL in the lesson", body: "Every run starts from fresh data, so you can change or delete anything without breaking it." },
      { title: "Write your own and compare", body: "Exercises show the result you should get. Open the hints one at a time, then compare with the solution." },
    ],
    needs: [
      { title: "Background", body: "No SQL or Java needed. Having seen a spreadsheet with rows and columns is enough." },
      { title: "Software", body: "A browser is enough for the first nine chapters. Chapters 10 and 11 need Docker to open several connections at once." },
      { title: "Computer", body: "Typing is easier on a computer. The Docker part was run on macOS, we have not tested it on Windows." },
    ],
    includes: ["SQL you can edit and run inside the lesson", "Exercises with hints and solutions in every chapter", "A Docker package for chapters 10 and 11"],
    files: { starter: "Chapter code", solution: "Solution" },
  },
};
