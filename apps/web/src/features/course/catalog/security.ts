import type { CourseEntry, CourseLogo } from "./types";

// Màu của JWT lấy từ sắc xanh ngọc trong logo, làm đậm lại để đọc được trên nền trắng.
const LOGOS = {
  spring: { file: "spring-icon", label: "Spring Security", color: "#5fa62f" },
  jwt: { file: "jwt-icon", label: "JWT", color: "#0f9f95" },
  postgres: { file: "postgresql", label: "PostgreSQL", color: "#336791" },
  docker: { file: "docker-icon", label: "Docker", color: "#2396ed" },
} satisfies Record<string, CourseLogo>;

// Số trong bảng là kết quả chạy thật của từng chương, ngày 01/01/2027 (Spring Boot 4.2.1, Spring Security 7.2.1).
export const security: CourseEntry = {
  vi: {
    metaTitle: "Khoá học Spring Security thực chiến",
    metaDescription: "Khoá một API đặt lịch khám bằng Spring Security 7: session, CSRF, JWT, refresh token, phân quyền, đăng nhập Google. Tự tấn công rồi tự sửa, chương 1 miễn phí.",
    title: "Spring Security thực chiến",
    lead: "Bạn nhận một API đặt lịch khám mà ai cũng đọc được hồ sơ bệnh nhân. Mỗi chương bạn tự tấn công nó một cách, rồi sửa tới khi cách đó không còn vào được.",
    pitch: "Khoá một API đặt lịch khám: đăng nhập, JWT, refresh token, phân quyền, nút Google. Tự tấn công trước rồi mới sửa.",
    tint: LOGOS.jwt.color,
    parts: [
      { from: 1, to: 3, title: "Filter chain, mật khẩu, session", logos: [LOGOS.spring] },
      { from: 4, to: 5, title: "JWT và refresh token", logos: [LOGOS.jwt] },
      { from: 6, to: 7, title: "Phân quyền theo vai trò và theo bản ghi", logos: [LOGOS.postgres] },
      { from: 8, to: 8, title: "Đăng nhập Google", logos: [LOGOS.docker] },
      { from: 9, to: 10, title: "Chặn dò mật khẩu, kiểm trước khi deploy", logos: [LOGOS.spring] },
    ],
    outcome: [
      { title: "Biết request bị chặn ở đâu", body: "In danh sách filter, đọc log và chỉ ra filter nào đã trả 401 hay 403." },
      { title: "Chọn được session hay JWT", body: "Làm cả hai trên cùng một ứng dụng, thấy giá phải trả của từng cách khi người dùng đăng xuất hoặc mất máy." },
      { title: "Giữ đăng nhập 30 ngày mà vẫn cắt được", body: "Đổi refresh token sau mỗi lần dùng, phát hiện token bị chép, kể cả khi hai lần đổi tới cùng lúc." },
      { title: "Không để người này đọc dữ liệu người kia", body: "Viết bảng quyền trước, kiểm chủ của từng bản ghi ở một chỗ, và viết test bằng sai người." },
      { title: "Thêm đăng nhập Google mà không mở cửa sau", body: "Đi theo từng lần chuyển hướng, nhận người quen bằng mã của Google thay cho email." },
    ],
    product: {
      place: "outcome",
      title: "Trước và sau khi sửa",
      lead: "Chương nào bạn cũng tấn công được vào chính ứng dụng của mình trước khi sửa. Đây là kết quả chạy thật:",
      figures: [
        {
          kind: "table",
          title: "Kết quả chạy",
          head: ["Thử tấn công", "Trước khi sửa", "Sau khi sửa"],
          rows: [
            ["Chương 3. Trang lạ gửi lệnh huỷ lịch của Lan", "Lịch bị huỷ", "403"],
            ["Chương 5. Đổi tiếp refresh token chép được của Lan", "200", "401"],
            ["Chương 7. Lan mở lịch khám của Minh", "200", "404"],
            ["Chương 9. Gửi 20 mật khẩu cùng lúc", "Thử được 20", "Thử được 5"],
            ["Chương 10. Bệnh nhân tải bản chụp bộ nhớ", "200, có khoá ký", "403"],
          ],
          caption: "Chạy với Spring Boot 4.2.1, Spring Security 7.2.1 và PostgreSQL 19. Phòng khám, bệnh nhân và dữ liệu do SteelReed soạn cho khoá học.",
        },
      ],
    },
    steps: [
      { title: "Tấn công trước", body: "Mỗi chương có một cảnh cụ thể, ví dụ sửa số 1 thành số 2 trên đường dẫn. Bạn chạy từng lệnh và thấy dữ liệu lộ ra." },
      { title: "Sửa bằng phần có sẵn của Spring Security", body: "Bài giải thích cách nó chạy rồi mới tới code, nên bạn biết mỗi dòng cấu hình chặn chuyện gì." },
      { title: "Chạy test rồi so với lời giải", body: "Test của chương đỏ lúc bắt đầu. Làm tới khi xanh hết rồi so với lời giải." },
    ],
    needs: [
      { title: "Kiến thức", body: "Java, SQL cơ bản và từng viết một REST API bằng Spring Boot. Chưa cần biết gì về bảo mật." },
      { title: "Phần mềm", body: "JDK 25, Git và Docker. Chương 8 không cần tài khoản Google, một máy chủ đăng nhập chạy trong Docker đóng vai Google." },
      { title: "Máy tính", body: "Bài tập đã chạy trên macOS. Trên Windows bạn dùng Git Bash, nhưng chúng mình chưa chạy thử. Chương 1 miễn phí để bạn thử máy trước." },
    ],
    includes: ["Code khởi đầu và lời giải của từng chương", "Test chạy ngay trên máy bạn", "Câu hỏi phỏng vấn về bảo mật ở mỗi chương"],
    files: { starter: "Code khởi đầu", solution: "Lời giải" },
  },
  en: {
    metaTitle: "Course: Spring Security in practice",
    metaDescription: "Lock down a clinic booking API with Spring Security 7: sessions, CSRF, JWT, refresh tokens, permissions, Google login. Attack it, then fix it. Chapter 1 is free.",
    title: "Spring Security in practice",
    lead: "You take over a clinic booking API where anyone can read patient records. In each chapter you attack it one way, then fix it until that way no longer works.",
    pitch: "Lock down a clinic booking API: login, JWT, refresh tokens, permissions, a Google button. Attack it first, then fix it.",
    tint: LOGOS.jwt.color,
    parts: [
      { from: 1, to: 3, title: "Filter chain, passwords, sessions", logos: [LOGOS.spring] },
      { from: 4, to: 5, title: "JWT and refresh tokens", logos: [LOGOS.jwt] },
      { from: 6, to: 7, title: "Permissions by role and by record", logos: [LOGOS.postgres] },
      { from: 8, to: 8, title: "Google login", logos: [LOGOS.docker] },
      { from: 9, to: 10, title: "Password guessing, checks before deploy", logos: [LOGOS.spring] },
    ],
    outcome: [
      { title: "Know where a request was stopped", body: "Print the filter list, read the log and point at the filter that returned 401 or 403." },
      { title: "Choose between sessions and JWT", body: "Build both in one application and see what each costs when a user logs out or loses a phone." },
      { title: "Keep a 30-day login you can still cut off", body: "Replace the refresh token on every use and detect a copied one, even when two requests arrive together." },
      { title: "Keep one user out of another's data", body: "Write the permission table first, check each record's owner in one place, and test with the wrong person." },
      { title: "Add Google login without a back door", body: "Follow every redirect, and recognise people by Google's own id instead of their email." },
    ],
    product: {
      place: "outcome",
      title: "Before and after the fix",
      lead: "In every chapter you break into your own application before fixing it. These are real results:",
      figures: [
        {
          kind: "table",
          title: "Results",
          head: ["Attack", "Before the fix", "After the fix"],
          rows: [
            ["Chapter 3. Another site cancels Lan's booking", "Cancelled", "403"],
            ["Chapter 5. Keep using Lan's copied refresh token", "200", "401"],
            ["Chapter 7. Lan opens Minh's booking", "200", "404"],
            ["Chapter 9. Send 20 passwords at once", "20 tried", "5 tried"],
            ["Chapter 10. A patient downloads the memory dump", "200, signing key inside", "403"],
          ],
          caption: "Run with Spring Boot 4.2.1, Spring Security 7.2.1 and PostgreSQL 19. SteelReed wrote the clinic, its patients and its data for this course.",
        },
      ],
    },
    steps: [
      { title: "Attack first", body: "Each chapter has one concrete scene, such as changing 1 to 2 in the URL. You run the commands and watch the data leak." },
      { title: "Fix it with what Spring Security already has", body: "The lesson explains how it works before the code, so you know what each line of configuration stops." },
      { title: "Run the tests, then compare", body: "The chapter's tests start red. Work until they are green, then compare with the solution." },
    ],
    needs: [
      { title: "Background", body: "Java, basic SQL, and having written one REST API with Spring Boot. No security knowledge needed." },
      { title: "Software", body: "JDK 25, Git and Docker. Chapter 8 needs no Google account: a login server running in Docker plays Google's part." },
      { title: "Computer", body: "The exercises were run on macOS. On Windows you use Git Bash, which we have not tested. Chapter 1 is free, so you can try your machine first." },
    ],
    includes: ["Starter code and a solution for every chapter", "Tests that run on your machine", "Security interview questions in every chapter"],
    files: { starter: "Starter code", solution: "Solution" },
  },
};
