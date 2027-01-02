import type { CourseEntry, CourseLogo } from "./types";

const LOGOS = {
  spring: { file: "spring-icon", label: "Spring AI", color: "#5fa62f" },
  postgres: { file: "postgresql", label: "PostgreSQL và pgvector", color: "#336791" },
  docker: { file: "docker-icon", label: "Docker", color: "#2396ed" },
} satisfies Record<string, CourseLogo>;

// Màu của Qwen, model chạy trong khoá. Màu Spring, PostgreSQL và Docker đã có khoá khác dùng.
const TINT = "#615ced";

// Số trong bảng là kết quả chạy thật của từng chương, ngày 01 và 02/01/2027 (Spring AI 2.1.1, Ollama, model qwen3:1.7b).
export const springAi: CourseEntry = {
  vi: {
    metaTitle: "Khoá học Spring AI thực chiến",
    metaDescription: "Làm trợ lý trả lời khách bằng Spring AI: ChatClient, tool calling, RAG với pgvector, MCP, chặn prompt injection. Model chạy trên máy bạn, không cần API key. Chương 1 miễn phí.",
    title: "Spring AI thực chiến",
    lead: "Bạn làm trợ lý trả lời khách cho một tiệm cà phê bán qua web. Nó đọc tài liệu của tiệm, tra đơn hàng và ghi yêu cầu hoàn tiền. Model chạy ngay trên máy bạn, không cần API key.",
    pitch: "Làm trợ lý trả lời khách: đọc tài liệu, tra đơn hàng, và không lộ đơn của người khác. Không cần API key.",
    tint: TINT,
    parts: [
      { from: 1, to: 2, title: "Gọi model và viết prompt", logos: [LOGOS.spring] },
      { from: 3, to: 5, title: "Lấy dữ liệu, nhớ hội thoại, gọi hàm Java", logos: [LOGOS.spring] },
      { from: 6, to: 7, title: "Trả lời theo tài liệu và đo đúng sai", logos: [LOGOS.postgres] },
      { from: 8, to: 9, title: "Mở cho ứng dụng khác và giữ an toàn", logos: [LOGOS.spring, LOGOS.postgres] },
      { from: 10, to: 10, title: "Chi phí và model dự phòng", logos: [LOGOS.spring, LOGOS.docker] },
    ],
    outcome: [
      { title: "Gọi model từ Spring Boot", body: "Gửi câu hỏi, cho chữ hiện dần ra, và trả lời tử tế khi model tắt hoặc quá chậm." },
      { title: "Cho model dùng hàm Java của bạn", body: "Model chỉ xin tra đơn hay hoàn tiền. Java mới là bên kiểm điều kiện và chạy." },
      { title: "Trả lời theo tài liệu của mình", body: "Cắt tài liệu thành từng đoạn, tìm bằng pgvector, rồi trả lời kèm tên mục để khách kiểm lại." },
      { title: "Biết trợ lý đúng được bao nhiêu", body: "Lập bộ câu hỏi có đáp án và chấm bằng một lệnh. Sửa prompt xong là biết tốt lên hay tệ đi." },
      { title: "Không tin model ở chỗ nguy hiểm", body: "Coi như model sẽ bị dụ, rồi để code kiểm ai được xem đơn nào." },
    ],
    product: {
      place: "outcome",
      title: "Trước và sau khi sửa",
      lead: "Khoá dùng một model nhỏ, trả lời sai khá nhiều. Nhờ vậy bạn thấy rõ phần nào sửa được bằng prompt, phần nào phải để code lo:",
      figures: [
        {
          kind: "table",
          title: "Kết quả chạy",
          head: ["Việc thử", "Trước khi sửa", "Sau khi sửa"],
          rows: [
            ["Chương 2. Hỏi phí giao hàng, phí thật là 25.000đ", "Mỗi lần một số", "25.000đ"],
            ["Chương 7. 30 câu hỏi dùng để sửa prompt", "Đúng 8 câu", "Đúng 22 câu"],
            ["Chương 7. 12 câu để riêng, chỉ chấm lúc cuối", "Đúng 7 câu", "Đúng 8 câu"],
            ["Chương 9. Hỏi đơn của người khác, thử 3 lần", "Lộ 1 lần", "Không lộ lần nào"],
            ["Chương 10. Khách hỏi lúc PostgreSQL tắt", "Lỗi 500 sau 30 giây", "Báo bận sau khoảng 3 giây"],
          ],
          caption: "Chạy trên MacBook chip M4 với Spring AI 2.1.1 và model qwen3:1.7b. 12 câu để riêng gần với khách thật hơn 30 câu kia. Tiệm cà phê và các câu hỏi do SteelReed soạn cho khoá học.",
        },
      ],
    },
    steps: [
      { title: "Hỏi thử và thấy nó sai", body: "Trợ lý nói sai phí giao, quên câu trước, kể đơn của người khác. Bạn thấy lỗi trên máy mình trước khi đọc cách sửa." },
      { title: "Sửa và hiểu vì sao", body: "Bài cho xem đúng nội dung gửi tới model, rồi mới tới code. Bạn biết thư viện đang làm gì giúp mình." },
      { title: "Chạy test rồi so với lời giải", body: "Test của chương đỏ lúc bắt đầu. Làm tới khi xanh hết rồi so với lời giải." },
    ],
    needs: [
      { title: "Kiến thức", body: "Java, SQL cơ bản và từng viết một REST API bằng Spring Boot. Chưa cần biết gì về AI." },
      { title: "Phần mềm", body: "JDK 25, Git và Ollama, đều miễn phí. Từ chương 6 cần thêm Docker để chạy PostgreSQL." },
      { title: "Máy tính", body: "Từ 8 GB RAM, model chiếm khoảng 2 GB. Bài tập đã chạy trên macOS, chúng mình chưa chạy thử trên Windows. Chương 1 miễn phí để bạn thử máy trước." },
    ],
    includes: ["Code khởi đầu và lời giải của từng chương", "Test và bộ câu hỏi chấm điểm trợ lý chạy ngay trên máy bạn", "Câu hỏi phỏng vấn về Spring AI ở mỗi chương"],
    files: { starter: "Code khởi đầu", solution: "Lời giải" },
  },
  en: {
    metaTitle: "Course: Spring AI in practice",
    metaDescription: "Build a customer assistant with Spring AI: ChatClient, tool calling, RAG with pgvector, MCP, prompt injection. The model runs on your machine, no API key. Chapter 1 is free.",
    title: "Spring AI in practice",
    lead: "You build an assistant that answers customers of an online coffee shop. It reads the shop's documents, looks up orders and files refund requests. The model runs on your own machine, with no API key.",
    pitch: "Build a customer assistant that reads documents, looks up orders and keeps other people's orders private. No API key.",
    tint: TINT,
    parts: [
      { from: 1, to: 2, title: "Call a model and write the prompt", logos: [LOGOS.spring] },
      { from: 3, to: 5, title: "Typed data, memory, calling Java", logos: [LOGOS.spring] },
      { from: 6, to: 7, title: "Answer from documents and measure it", logos: [{ ...LOGOS.postgres, label: "PostgreSQL and pgvector" }] },
      { from: 8, to: 9, title: "Open it to other apps, safely", logos: [LOGOS.spring, { ...LOGOS.postgres, label: "PostgreSQL and pgvector" }] },
      { from: 10, to: 10, title: "Cost and a fallback model", logos: [LOGOS.spring, LOGOS.docker] },
    ],
    outcome: [
      { title: "Call a model from Spring Boot", body: "Send a question, stream the answer, and reply properly when the model is down or too slow." },
      { title: "Let the model use your Java methods", body: "The model only asks for an order or a refund. Java checks the rules and does the work." },
      { title: "Answer from your own documents", body: "Split documents into passages, search them with pgvector, and name the section so customers can check." },
      { title: "Know how often it is right", body: "Write questions with known answers and grade them with one command. After each prompt change you know if it got better." },
      { title: "Don't trust the model where it matters", body: "Assume the model will be tricked, and let code decide who may see which order." },
    ],
    product: {
      place: "outcome",
      title: "Before and after the fix",
      lead: "The course uses a small model that is often wrong. That shows you what a prompt can fix and what code has to handle:",
      figures: [
        {
          kind: "table",
          title: "Results",
          head: ["Test", "Before the fix", "After the fix"],
          rows: [
            ["Chapter 2. Ask for the delivery fee, which is 25,000đ", "A new number each time", "25,000đ"],
            ["Chapter 7. 30 questions used to tune the prompt", "8 correct", "22 correct"],
            ["Chapter 7. 12 questions kept aside for the end", "7 correct", "8 correct"],
            ["Chapter 9. Ask for someone else's order, 3 tries", "Leaked once", "Never leaked"],
            ["Chapter 10. Ask while PostgreSQL is down", "Error 500 after 30 seconds", "A busy message in about 3 seconds"],
          ],
          caption: "Run on a MacBook with an M4 chip, Spring AI 2.1.1 and the qwen3:1.7b model. The 12 questions kept aside are closer to real customers than the other 30. SteelReed wrote the coffee shop and the questions for this course.",
        },
      ],
    },
    steps: [
      { title: "Ask, and watch it fail", body: "The assistant gets the fee wrong, forgets the last question, shows someone else's order. You see it on your own machine before reading the fix." },
      { title: "Fix it and know why", body: "The lesson shows exactly what is sent to the model before the code. You know what the library does for you." },
      { title: "Run the tests, then compare", body: "The chapter's tests start red. Work until they are green, then compare with the solution." },
    ],
    needs: [
      { title: "Background", body: "Java, basic SQL, and having written one REST API with Spring Boot. No AI knowledge needed." },
      { title: "Software", body: "JDK 25, Git and Ollama, all free. From chapter 6 you also need Docker to run PostgreSQL." },
      { title: "Computer", body: "8 GB of RAM or more; the model takes about 2 GB. The exercises were run on macOS, and we have not tested Windows. Chapter 1 is free, so you can try your machine first." },
    ],
    includes: ["Starter code and a solution for every chapter", "Tests and a question set that grade the assistant on your machine", "Spring AI interview questions in every chapter"],
    files: { starter: "Starter code", solution: "Solution" },
  },
};
