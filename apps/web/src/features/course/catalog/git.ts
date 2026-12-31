import type { CourseEntry, CourseLogo } from "./types";

const LOGOS = {
  git: { file: "git-icon", label: "Git", color: "#de4c36" },
  agent: { file: "claude-icon", label: "AI agent", color: "#d97757" },
  actions: { file: "github-actions", label: "GitHub Actions", color: "#2088ff" },
} satisfies Record<string, CourseLogo>;

// Chép từ lần chạy máy chấm ngày 26/12/2026, bớt ba dòng cho ngắn.
const CHECK = `$ bash lab.sh check 03
  ok    main vẫn như cũ
  chưa  đơn đúng 300.000đ được miễn phí ship
        'từ 300.000' là gồm cả 300.000: -gt hay -ge
  ok    đơn 299.999đ vẫn trả 25.000đ
  chưa  giảm 101% vẫn bị từ chối
        một commit của agent đã bỏ phần kiểm tra trong giam_gia
  chưa  README.md không bị đổi
        git restore --source=main README.md
  ok    test xanh

CHƯA ĐẠT bài 03: còn 5 trên 9 mục`;

export const git: CourseEntry = {
  vi: {
    metaTitle: "Khoá học miễn phí: Git và GitHub thực chiến khi làm việc cùng AI agent",
    metaDescription: "Khoá Git và GitHub miễn phí cho lập trình viên làm cùng AI agent: đọc diff, xử lý conflict, khôi phục code, dùng worktree và cấu hình CI. Bài tập chấm tự động trên máy bạn, đã chạy trên macOS và Linux.",
    title: "Git và GitHub thực chiến khi làm việc cùng AI agent",
    lead: "Khoá học về cách kiểm tra code do AI agent viết: đọc diff, xử lý conflict, khôi phục code bị hỏng và dùng CI để chặn lỗi trước khi merge vào main.",
    pitch: "Đọc diff trước khi nhận code của agent, xử lý conflict và khôi phục code bị hỏng. Không cần biết Java.",
    parts: [
      { from: 1, to: 3, title: "Commit và đọc diff của agent", logos: [LOGOS.git] },
      { from: 4, to: 6, title: "Xử lý conflict, khôi phục code, rebase", logos: [LOGOS.agent] },
      { from: 7, to: 10, title: "Worktree, bảo vệ secret, CI với GitHub Actions", logos: [LOGOS.actions] },
    ],
    outcome: {
      items: [
        { title: "Đọc và review diff của agent", body: "Đọc diff theo một thứ tự cố định và tìm ra lỗi ngay cả khi mọi test đều qua." },
        { title: "Xử lý conflict và khôi phục code", body: "Giữ được thay đổi cần thiết của cả hai bên, và đưa repo về trạng thái trước khi agent làm hỏng." },
        { title: "Chạy hai agent cùng lúc với git worktree", body: "Mỗi agent làm việc trong một thư mục và một nhánh riêng, khi merge không ghi đè code của nhau." },
        { title: "Cấu hình CI với GitHub Actions và Git hook", body: "CI kiểm tra code, hook chặn commit có mật khẩu, và mọi agent dùng chung một file quy tắc." },
      ],
    },
    product: {
      place: "how",
      title: "Ví dụ một bài tập",
      lead: "Bạn nhờ agent viết tính năng miễn phí ship. Agent báo đã xong và mọi test đều qua, nhưng khi chấm thì vẫn còn lỗi:",
      figures: [{ kind: "terminal", title: "Bài 03: đọc diff của agent", text: CHECK, caption: "Mỗi mục chưa đạt có một gợi ý. Bạn sửa rồi chấm lại, không giới hạn số lần. Kết quả trên đã lược bớt 3 mục cho ngắn." }],
    },
    steps: [
      { title: "Đọc bài", body: "Mỗi bài ngắn và bắt đầu từ một tình huống do agent gây ra." },
      { title: "Tạo repo bài tập trên máy", body: "Một lệnh tạo ra repo có sẵn lỗi của tình huống đó để bạn sửa. Các repo khác của bạn không bị ảnh hưởng." },
      { title: "Chấm bài", body: "Một lệnh khác kiểm tra bài làm và cho biết mục nào đã đạt, mục nào còn thiếu." },
    ],
    needs: ["Bạn cần Git 2.28 trở lên và một tài khoản GitHub.", "Bạn không cần biết Java và không cần trả tiền cho công cụ AI nào.", "Bài tập đã được chạy trên macOS và Linux. Trên Windows, bạn dùng Git Bash hoặc WSL, nhưng chúng mình chưa chạy thử."],
    includes: ["Bộ bài tập chấm tự động trên máy bạn", "Câu phỏng vấn của mỗi chương", "Bài tập đọc diff do AI viết, có lỗi thật"],
    files: { starter: "Bộ bài tập", solution: "Lời giải" },
  },
  en: {
    metaTitle: "Free course: hands-on Git and GitHub for working with AI agents",
    metaDescription: "A free Git and GitHub course for developers who work with AI agents: read the diff before you accept it, resolve conflicts, recover code, worktrees for several agents, CI. Exercises are graded on your machine and were run on macOS and Linux.",
    title: "Hands-on Git and GitHub for working with AI agents",
    lead: "A course on checking code written by AI agents: read diffs, resolve conflicts, recover broken code, and use CI to stop mistakes before they are merged into main.",
    pitch: "Read the diff before you accept an agent's code, resolve conflicts and recover broken code. No Java needed.",
    parts: [
      { from: 1, to: 3, title: "Commits and reading an agent's diff", logos: [LOGOS.git] },
      { from: 4, to: 6, title: "Resolving conflicts, recovering code, rebase", logos: [LOGOS.agent] },
      { from: 7, to: 10, title: "Worktrees, protecting secrets, GitHub Actions CI", logos: [LOGOS.actions] },
    ],
    outcome: {
      items: [
        { title: "Read and review an agent's diff", body: "You read a diff in a fixed order and find mistakes even when every test passes." },
        { title: "Resolve conflicts and recover code", body: "You resolve conflicts while keeping the changes both sides need, and return the repo to its state before the agent broke it." },
        { title: "Run two agents at once with git worktree", body: "Each agent works in its own folder and branch, and merging does not overwrite the other's code." },
        { title: "GitHub Actions CI and Git hooks", body: "You set up CI to check the code, a hook that blocks commits containing passwords, and one rules file shared by every agent." },
      ],
    },
    product: {
      place: "how",
      title: "An example exercise",
      lead: "You asked an agent to add free shipping. It reports that the work is done and every test passes, but the grader still finds mistakes (its messages are in Vietnamese):",
      figures: [{ kind: "terminal", title: "Exercise 03: reading the agent's diff", text: CHECK, caption: "Every item that does not pass comes with a hint. Fix it and grade again, with no limit on attempts. Three items are left out above to keep it short." }],
    },
    steps: [
      { title: "Read the lesson", body: "Each lesson is short and starts from a problem an agent caused." },
      { title: "Create the exercise repo on your machine", body: "One command creates a repo that already contains the problem for you to fix. Your other repos are not affected." },
      { title: "Grade your work", body: "Another command checks your work and shows which items pass and which are still missing." },
    ],
    needs: ["You need Git 2.28 or newer and a GitHub account.", "You do not need to know Java or pay for any AI tool.", "The exercises were run on macOS and Linux. On Windows you need Git Bash or WSL, and we have not tested it."],
    includes: ["Exercises graded automatically on your machine", "Interview questions in every chapter", "Exercises on reading diffs written by an AI, with real mistakes in them"],
    files: { starter: "Exercises", solution: "Solution" },
  },
};
