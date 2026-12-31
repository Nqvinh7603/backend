import type { CourseEntry, CourseLogo } from "./types";

const LOGOS = {
  git: { file: "git-icon", label: "Git", color: "#de4c36" },
  agent: { file: "claude-icon", label: "Claude", color: "#d97757" },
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
    metaTitle: "Khoá học Git và GitHub thực chiến, miễn phí",
    metaDescription: "Khoá Git và GitHub miễn phí cho lập trình viên: đọc diff, xử lý conflict, khôi phục code, dùng worktree và cấu hình CI. Bài tập chấm tự động trên máy bạn, đã chạy trên macOS và Linux.",
    title: "Git và GitHub thực chiến",
    lead: "Bạn học commit, đọc diff, xử lý conflict, khôi phục code và cấu hình CI. Bài tập làm ngay trên máy, với những lỗi do công cụ AI gây ra.",
    pitch: "Đọc diff, xử lý conflict, khôi phục code và cấu hình CI với GitHub Actions. Không cần biết Java.",
    tint: LOGOS.git.color,
    parts: [
      { from: 1, to: 3, title: "Commit và đọc diff", logos: [LOGOS.git] },
      { from: 4, to: 6, title: "Xử lý conflict, khôi phục code, rebase", logos: [LOGOS.agent] },
      { from: 7, to: 10, title: "Worktree, bảo vệ secret, CI với GitHub Actions", logos: [LOGOS.actions] },
    ],
    outcome: [
      { title: "Đọc và review diff", body: "Đọc diff theo một thứ tự cố định và tìm ra lỗi ngay cả khi mọi test đều qua." },
      { title: "Xử lý conflict và khôi phục code", body: "Giữ được thay đổi cần thiết của cả hai bên, và đưa repo về trạng thái trước khi bị hỏng." },
      { title: "Làm nhiều việc cùng lúc với git worktree", body: "Mỗi việc có một thư mục và một nhánh riêng, nên chạy hai agent cùng lúc cũng không ghi đè code của nhau." },
      { title: "Cấu hình CI với GitHub Actions và Git hook", body: "CI kiểm tra code, hook chặn commit có mật khẩu, và quy tắc của dự án nằm trong một file dùng chung." },
    ],
    product: {
      place: "how",
      title: "Ví dụ một bài tập",
      lead: "Tính năng miễn phí ship đã viết xong và mọi test đều qua. Khi chấm thì vẫn còn lỗi:",
      figures: [{ kind: "terminal", title: "Bài 03: đọc diff", text: CHECK, caption: "Mỗi mục chưa đạt có một gợi ý. Bạn sửa rồi chấm lại, không giới hạn số lần. Kết quả trên đã lược bớt 3 mục cho ngắn." }],
    },
    steps: [
      { title: "Đọc bài", body: "Mỗi bài ngắn và bắt đầu từ một tình huống cụ thể." },
      { title: "Tạo repo bài tập trên máy", body: "Một lệnh tạo ra repo có sẵn lỗi của tình huống đó để bạn sửa. Các repo khác của bạn không bị ảnh hưởng." },
      { title: "Chấm bài", body: "Một lệnh khác kiểm tra bài làm và cho biết mục nào đã đạt, mục nào còn thiếu." },
    ],
    needs: [
      { title: "Kiến thức", body: "Không cần biết Java và không cần trả tiền cho công cụ AI nào." },
      { title: "Phần mềm", body: "Git 2.28 trở lên và một tài khoản GitHub." },
      { title: "Máy tính", body: "Bài tập đã được chạy trên macOS và Linux. Trên Windows, bạn dùng Git Bash hoặc WSL, nhưng chúng mình chưa chạy thử." },
    ],
    includes: ["Bộ bài tập chấm tự động trên máy bạn", "Câu phỏng vấn của mỗi chương", "Bài tập đọc diff có lỗi thật"],
    files: { starter: "Bộ bài tập", solution: "Lời giải" },
  },
  en: {
    metaTitle: "Free course: Git and GitHub in practice",
    metaDescription: "A free Git and GitHub course for developers: read diffs, resolve conflicts, recover code, use worktrees and set up CI. Exercises are graded on your machine and were run on macOS and Linux.",
    title: "Git and GitHub in practice",
    lead: "You learn to commit, read diffs, resolve conflicts, recover code and set up CI. The exercises run on your machine and use mistakes made by AI tools.",
    pitch: "Read diffs, resolve conflicts, recover code and set up CI with GitHub Actions. No Java needed.",
    tint: LOGOS.git.color,
    parts: [
      { from: 1, to: 3, title: "Commits and reading diffs", logos: [LOGOS.git] },
      { from: 4, to: 6, title: "Resolving conflicts, recovering code, rebase", logos: [LOGOS.agent] },
      { from: 7, to: 10, title: "Worktrees, protecting secrets, GitHub Actions CI", logos: [LOGOS.actions] },
    ],
    outcome: [
      { title: "Read and review a diff", body: "You read a diff in a fixed order and find mistakes even when every test passes." },
      { title: "Resolve conflicts and recover code", body: "You resolve conflicts while keeping the changes both sides need, and return the repo to its state before it broke." },
      { title: "Work on several things at once with git worktree", body: "Each task has its own folder and branch, so even two agents running at once do not overwrite each other's code." },
      { title: "GitHub Actions CI and Git hooks", body: "You set up CI to check the code, a hook that blocks commits containing passwords, and one shared file with the project rules." },
    ],
    product: {
      place: "how",
      title: "An example exercise",
      lead: "The free shipping feature is written and every test passes. The grader still finds mistakes (its messages are in Vietnamese):",
      figures: [{ kind: "terminal", title: "Exercise 03: reading a diff", text: CHECK, caption: "Every item that does not pass comes with a hint. Fix it and grade again, with no limit on attempts. Three items are left out above to keep it short." }],
    },
    steps: [
      { title: "Read the lesson", body: "Each lesson is short and starts from one concrete situation." },
      { title: "Create the exercise repo on your machine", body: "One command creates a repo that already contains the problem for you to fix. Your other repos are not affected." },
      { title: "Grade your work", body: "Another command checks your work and shows which items pass and which are still missing." },
    ],
    needs: [
      { title: "Background", body: "You do not need to know Java or pay for any AI tool." },
      { title: "Software", body: "Git 2.28 or newer and a GitHub account." },
      { title: "Computer", body: "The exercises were run on macOS and Linux. On Windows you need Git Bash or WSL, and we have not tested it." },
    ],
    includes: ["Exercises graded automatically on your machine", "Interview questions in every chapter", "Exercises on reading diffs with real mistakes in them"],
    files: { starter: "Exercises", solution: "Solution" },
  },
};
