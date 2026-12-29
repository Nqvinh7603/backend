import type { Locale } from "@/lib/i18n";
import type { TaskSource, TodayTask } from "./today-task";

type Copy = { title: string; note: string; action: string };

const strings = {
  vi: {
    heading: "Việc hôm nay",
    sources: { post: "bài viết", code: "bài Java", sql: "bài SQL", simulation: "mô phỏng", lab: "bài MiniWallet" } satisfies Record<TaskSource, string>,
    review: (count: number): Copy => ({ title: `Ôn ${count} câu đến hạn`, note: `Khoảng ${Math.max(1, Math.ceil(count / 2))} phút. Ôn đúng hạn thì nhớ lâu.`, action: "Bắt đầu ôn" }),
    continueNote: (source: string, percent?: number, step?: number, total?: number) =>
      percent !== undefined ? `Bạn đã đọc ${percent}% ${source} này.` : step !== undefined ? `Bạn đã xong ${step}/${total} bước của ${source} này.` : `Bạn đang làm dở ${source} này.`,
    continueAction: (source: TaskSource): string => (source === "post" ? "Đọc tiếp" : "Làm tiếp"),
    firstQuestion: "Câu đầu tiên của bạn. Khoảng 2 phút.",
    planQuestion: (day: number) => `Ngày ${day} trong lộ trình ôn của bạn. Khoảng 5 phút.`,
    question: "Câu hỏi hợp với cấp độ của bạn. Khoảng 5 phút.",
    questionAction: "Mở câu hỏi",
    startNote: { post: "Bài tiếp theo trong lộ trình.", code: "Thử viết một đoạn code Java.", sql: "Thử viết một câu SQL.", simulation: "Xem hệ thống chạy từng bước.", lab: "Bài tiếp theo của MiniWallet." } satisfies Record<TaskSource, string>,
    minutes: (minutes: number) => `Khoảng ${minutes} phút.`,
    startAction: { post: "Đọc bài", code: "Làm bài", sql: "Làm bài", simulation: "Mở mô phỏng", lab: "Làm bài" } satisfies Record<TaskSource, string>,
    roadmap: { title: "Chọn chủ đề tiếp theo", note: "Bạn đã làm hết phần gợi ý cho cấp độ này.", action: "Mở lộ trình" } satisfies Copy,
    done: "Xong việc hôm nay",
    tomorrow: (count: number) => (count ? `Ngày mai có ${count} câu đến hạn ôn.` : "Ngày mai bạn quay lại học tiếp nhé."),
    more: "Nếu còn thời gian, làm thêm:",
    progressLabel: "Tiến độ của bạn",
    streak: (days: number) => `Chuỗi ${days} ngày`,
    learned: (count: number) => `${count} câu đã học`,
    today: (count: number) => `Hôm nay ${count} câu`,
    seeProgress: "Xem tiến độ",
    also: "Việc khác",
    planNew: "Dán JD, ra lịch ôn theo ngày",
    planOpen: "Mở lộ trình ôn",
    challenge: "Thử thách hôm nay",
    practice: "Luyện tập",
    areas: "Tiến độ theo chủ đề",
    areasAll: "Mở kho câu hỏi",
    learnedOf: (learned: number, total: number) => `${learned}/${total} câu`,
    deck: {
      dueUnit: "câu đến hạn",
      todayUnit: (count: number, goal: number) => (count > goal ? "câu hôm nay" : `/ ${goal} câu hôm nay`),
      doneWord: "Xong",
      todo: "Lật thẻ, nói thử 3 ý rồi tự chấm.",
      todoLink: "Bắt đầu từ việc ghi trên thẻ này.",
      week: "Bảy ngày qua",
      days: ["CN", "T2", "T3", "T4", "T5", "T6", "T7"],
      dayCount: (day: string, count: number) => `${day}: ${count} việc`,
      stack: "Chồng thẻ hôm nay",
      reason: { due: "Đến hạn ôn", first: "Câu đầu tiên của bạn", plan: "Trong lộ trình ôn", next: "Câu tiếp theo" },
      flip: "Lật thẻ",
      points: "3 ý phải nói",
      forgot: "Chưa nhớ",
      known: "Nhớ",
      full: "Đọc cả câu",
      swap: "Đổi thẻ khác",
      loading: "Đang tải đáp án",
      failed: "Chưa tải được đáp án. Mở trang câu hỏi để đọc.",
      limit: "Bạn đã mở hết số câu chuyên sâu của hôm nay.",
    },
    system: {
      title: "Câu hỏi phỏng vấn theo chủ đề",
      total: (learned: number, total: number) => `Đã học ${learned}/${total} câu`,
      empty: "Chọn một chủ đề để xem các câu hỏi của chủ đề đó.",
      unit: (total: number) => `/ ${total} câu`,
      next: "Câu tiếp theo",
      part: (title: string, learned: number, total: number) => `${title}: đã học ${learned} trên ${total} câu`,
    },
    levels: { junior: "Junior", mid: "Middle", senior: "Senior" },
    notebook: { title: "Sổ tay", line: "Lý thuyết cốt lõi của từng chủ đề, đọc trong 5 phút.", from: (price: string) => `Mỗi cuốn từ ${price}`, open: "Mở sổ tay" },
  },
  en: {
    heading: "Today",
    sources: { post: "post", code: "Java exercise", sql: "SQL exercise", simulation: "simulation", lab: "MiniWallet exercise" } satisfies Record<TaskSource, string>,
    review: (count: number): Copy => ({ title: `Review ${count} due ${count === 1 ? "question" : "questions"}`, note: `About ${Math.max(1, Math.ceil(count / 2))} min. Reviewing on time helps you remember longer.`, action: "Start review" }),
    continueNote: (source: string, percent?: number, step?: number, total?: number) =>
      percent !== undefined ? `You have read ${percent}% of this ${source}.` : step !== undefined ? `You finished ${step} of ${total} steps in this ${source}.` : `You started this ${source}.`,
    continueAction: (source: TaskSource): string => (source === "post" ? "Keep reading" : "Continue"),
    firstQuestion: "Your first question. About 2 min.",
    planQuestion: (day: number) => `Day ${day} of your study plan. About 5 min.`,
    question: "Picked for your level. About 5 min.",
    questionAction: "Open question",
    startNote: { post: "The next post on the roadmap.", code: "Try writing some code.", sql: "Try writing a SQL query.", simulation: "Watch a system run step by step.", lab: "The next MiniWallet exercise." } satisfies Record<TaskSource, string>,
    minutes: (minutes: number) => `About ${minutes} min.`,
    startAction: { post: "Read post", code: "Start exercise", sql: "Start exercise", simulation: "Open simulation", lab: "Start exercise" } satisfies Record<TaskSource, string>,
    roadmap: { title: "Pick your next topic", note: "You have finished what we suggest for this level.", action: "Open the roadmap" } satisfies Copy,
    done: "Done for today",
    tomorrow: (count: number) => (count ? `${count} ${count === 1 ? "question comes" : "questions come"} back for review tomorrow.` : "Come back tomorrow for the next one."),
    more: "If you have more time:",
    progressLabel: "Your progress",
    streak: (days: number) => `${days}-day streak`,
    learned: (count: number) => `${count} studied`,
    today: (count: number) => `${count} today`,
    seeProgress: "See progress",
    also: "More to do",
    planNew: "Paste a job ad, get a daily plan",
    planOpen: "Open your study plan",
    challenge: "Today's challenge",
    practice: "Practice",
    areas: "Your progress by topic",
    areasAll: "Open the question bank",
    learnedOf: (learned: number, total: number) => `${learned} of ${total}`,
    deck: {
      dueUnit: "questions due",
      todayUnit: (count: number, goal: number) => (count > goal ? "questions today" : `/ ${goal} questions today`),
      doneWord: "Done",
      todo: "Flip the card, say the 3 points, then grade yourself.",
      todoLink: "Start with the task on this card.",
      week: "Last seven days",
      days: ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"],
      dayCount: (day: string, count: number) => `${day}: ${count} done`,
      stack: "Today's cards",
      reason: { due: "Due for review", first: "Your first question", plan: "From your study plan", next: "Next question" },
      flip: "Flip card",
      points: "3 points to say",
      forgot: "Not yet",
      known: "Got it",
      full: "Read the full answer",
      swap: "Another card",
      loading: "Loading the answer",
      failed: "The answer did not load. Open the question page to read it.",
      limit: "You have opened all of today's in-depth questions.",
    },
    system: {
      title: "Interview questions by topic",
      total: (learned: number, total: number) => `${learned} of ${total} questions studied`,
      empty: "Pick a topic to see its questions.",
      unit: (total: number) => `/ ${total}`,
      next: "Next question",
      part: (title: string, learned: number, total: number) => `${title}: ${learned} of ${total} questions studied`,
    },
    levels: { junior: "Junior", mid: "Middle", senior: "Senior" },
    notebook: { title: "Notebook", line: "The core theory of each topic, a 5-minute read.", from: (price: string) => `From ${price} each`, open: "Open the notebooks" },
  },
};

export type TodayCardStrings = (typeof strings)["vi"];

export function todayCardStrings(locale: Locale): TodayCardStrings {
  return strings[locale];
}

// Tên việc, một dòng nói vì sao là việc này và mất bao lâu, chữ trên nút.
export function taskCopy(locale: Locale, task: TodayTask): Copy {
  const text = strings[locale];
  switch (task.kind) {
    case "review":
      return text.review(task.count);
    case "continue":
      return { title: task.title, note: text.continueNote(text.sources[task.source], task.percent, task.step, task.total), action: text.continueAction(task.source) };
    case "question":
      return { title: task.title, note: task.day ? text.planQuestion(task.day) : task.isFirst ? text.firstQuestion : text.question, action: text.questionAction };
    case "start":
      return { title: task.title, note: `${text.startNote[task.source]} ${text.minutes(task.minutes)}`, action: text.startAction[task.source] };
    case "roadmap":
      return text.roadmap;
  }
}
