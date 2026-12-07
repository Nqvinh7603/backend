// Năm câu behavioral mà tab Kể dự án trả lời (src/content/interview/<vi|en>/behavioral), chép tên ra đây để tab không phải
// tải cả ánh xạ câu hỏi (~100 KB). questions.test.ts kiểm tên và thứ tự khớp với questions.generated.json.
export const STORY_QUESTION_KEYS = [
  { key: "behavioral/introduce-your-recent-project", vi: "Bạn giới thiệu dự án gần nhất của mình thế nào?", en: "Can you walk me through your most recent project?" },
  { key: "behavioral/your-role-in-the-project", vi: "Vai trò của bạn trong dự án là gì, phần nào bạn tự làm?", en: "What was your role in the project, and which parts did you build yourself?" },
  { key: "behavioral/biggest-technical-challenge-star", vi: "Khó khăn kỹ thuật lớn nhất trong dự án là gì và bạn giải quyết thế nào?", en: "What was the biggest technical challenge in your project, and how did you solve it?" },
  { key: "behavioral/system-scale-users-rps-data", vi: "Hệ thống của bạn lớn cỡ nào (users, RPS, dữ liệu) và bạn đo bằng gì?", en: "How big is your system (users, RPS, data), and how do you measure it?" },
  { key: "behavioral/what-would-you-change-in-hindsight", vi: "Nếu làm lại dự án đó, bạn sẽ thay đổi gì?", en: "If you built that project again, what would you change?" },
] as const;
