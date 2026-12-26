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
    metaTitle: "Khoá học Git và GitHub miễn phí, khi làm cùng AI agent",
    metaDescription: "Khoá Git và GitHub miễn phí cho lập trình viên làm cùng AI agent: đọc diff trước khi nhận, gỡ conflict, cứu code, worktree cho nhiều agent, CI. Có bài tập tự chấm trên máy, cho Linux, macOS và Windows.",
    title: "Git và GitHub khi làm cùng AI agent",
    lead: "Agent viết code nhanh hơn bạn đọc. Khoá này tập phần còn lại: đọc diff, gỡ conflict, cứu lại khi hỏng, và chặn thứ không được phép vào main.",
    pitch: "Đọc diff trước khi nhận, gỡ conflict, cứu code khi agent làm hỏng. Mỗi chương một bài tập tự chấm.",
    parts: [
      { from: 1, to: 3, title: "Commit gọn và đọc diff của agent", logos: [LOGOS.git] },
      { from: 4, to: 6, title: "Conflict, cứu code, rebase", logos: [LOGOS.agent] },
      { from: 7, to: 10, title: "Nhiều agent, bí mật, CI và luật", logos: [LOGOS.actions] },
    ],
    outcome: {
      items: [
        { title: "Biết lúc nào phải chặn", body: "Đọc diff của agent theo thứ tự cố định, thấy chỗ sai mà test vẫn xanh." },
        { title: "Không sợ hỏng repo", body: "Gỡ conflict giữ ý cả hai bên, quay lại đúng chỗ trước khi agent phá." },
        { title: "Chạy hai agent cùng lúc", body: "Mỗi agent một thư mục, một nhánh, gộp về không đè nhau." },
        { title: "Repo tự giữ luật", body: "CI kiểm thật, hook chặn mật khẩu, và file luật mà agent nào cũng đọc." },
      ],
    },
    product: {
      title: "Một bài tập trông như thế nào",
      lead: "Bạn nhờ agent miễn phí ship. Nó báo xong, test xanh hết. Máy chấm nói khác:",
      figures: [{ kind: "terminal", title: "Bài 03: đọc diff của agent", text: CHECK, caption: "Mỗi mục chưa đạt có một gợi ý. Sửa rồi chấm lại, bao nhiêu lần cũng được." }],
    },
    steps: [
      { title: "Đọc bài", body: "Ngắn, đi từ một tình huống agent để lại." },
      { title: "Dựng đúng tình huống đó trên máy", body: "Một lệnh tạo ra repo đang hỏng để bạn gỡ, không đụng repo thật của bạn." },
      { title: "Tự chấm", body: "Một lệnh nữa nói đúng hay còn thiếu gì." },
    ],
    needs: ["Git 2.28 trở lên và một tài khoản GitHub.", "Không cần biết Java, không cần trả tiền cho công cụ AI nào.", "Bài tập đã chạy trên macOS và Linux. Windows dùng Git Bash hoặc WSL, chúng mình chưa chạy thử."],
    includes: ["Bộ bài tập tự chấm trên máy", "Câu phỏng vấn của mỗi chương", "Bài đọc diff do AI viết, có lỗi thật"],
    files: { starter: "Bộ bài tập", solution: "Lời giải" },
  },
  en: {
    metaTitle: "Free Git and GitHub course for working with AI agents",
    metaDescription: "A free Git and GitHub course for developers who work with AI agents: read the diff before you accept it, resolve conflicts, recover code, worktrees for several agents, CI. Exercises grade themselves on Linux, macOS and Windows.",
    title: "Git and GitHub with AI agents",
    lead: "An agent writes code faster than you can read it. This course trains the rest: reading the diff, resolving conflicts, recovering, and keeping the wrong things out of main.",
    pitch: "Read the diff before you accept it, resolve conflicts, recover what an agent broke. One self-graded exercise per chapter.",
    parts: [
      { from: 1, to: 3, title: "Clean commits and reading an agent's diff", logos: [LOGOS.git] },
      { from: 4, to: 6, title: "Conflicts, recovery, rebase", logos: [LOGOS.agent] },
      { from: 7, to: 10, title: "Several agents, secrets, CI and rules", logos: [LOGOS.actions] },
    ],
    outcome: {
      items: [
        { title: "You know when to block", body: "Read an agent's diff in a fixed order and spot the mistake while the tests are green." },
        { title: "A broken repo does not scare you", body: "Resolve conflicts keeping both intents, and go back to just before the agent broke it." },
        { title: "Two agents at once", body: "One folder and one branch each, merged without overwriting each other." },
        { title: "A repo that keeps its own rules", body: "CI that really checks, a hook that stops passwords, and a rules file every agent reads." },
      ],
    },
    product: {
      title: "What an exercise looks like",
      lead: "You asked an agent for free shipping. It says done, every test is green. The grader disagrees (its messages are in Vietnamese):",
      figures: [{ kind: "terminal", title: "Exercise 03: reading the agent's diff", text: CHECK, caption: "Every missing item comes with a hint. Fix it and grade again, as often as you like." }],
    },
    steps: [
      { title: "Read the lesson", body: "Short, starting from something an agent left behind." },
      { title: "Rebuild that situation on your machine", body: "One command creates the broken repo for you to fix. Your own repos are not touched." },
      { title: "Grade yourself", body: "One more command says whether it is right or what is missing." },
    ],
    needs: ["Git 2.28 or newer and a GitHub account.", "No Java needed, and no paid AI tool.", "The exercises were run on macOS and Linux. Windows needs Git Bash or WSL and is untested."],
    includes: ["Exercises that grade on your machine", "Interview questions in every chapter", "Diffs written by an AI, with real mistakes in them"],
    files: { starter: "Exercises", solution: "Solution" },
  },
};
