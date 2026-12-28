import type { TargetLevel } from "@/features/plan/plan";
import type { Locale } from "@/lib/i18n";
import type { LevelSource } from "./read-jd";

// Chữ của trang "Dán JD, ra lịch ôn" (/jd/). Luôn nói "câu nên ôn": không ai biết trước đề của công ty.

// Ba đoạn: mở đầu, phần yêu cầu (trang chủ chỉ cho xem đoạn này) và phần quyền lợi, để thấy trang bỏ qua đúng chỗ.
const SAMPLE = {
  vi: {
    head: `Java Backend Developer (Middle)

Mô tả công việc
- Phát triển và vận hành các service thanh toán bằng Java 17, Spring Boot 3
- Thiết kế REST API cho web và ứng dụng di động
- Cùng team vận hành xử lý sự cố trên production`,
    needs: `Yêu cầu
- Từ 2 năm kinh nghiệm Java, nắm chắc OOP và collections framework
- Thành thạo Spring Boot, Spring Security, JPA/Hibernate
- Viết SQL tốt trên PostgreSQL hoặc Oracle, biết tối ưu truy vấn
- Hiểu đa luồng, biết khi nào cần khoá
- Đã dùng Redis và Kafka trong dự án thật
- Viết unit test với JUnit, Mockito
- Dùng Git hằng ngày

Ưu tiên
- Biết Docker, Kubernetes, CI/CD
- Đã làm microservices
- Đọc tài liệu tiếng Anh tốt`,
    rest: `Quyền lợi
- Lương tháng 13, thưởng theo dự án
- Công ty trả phí khoá học AWS
- Làm việc từ thứ 2 tới thứ 6`,
  },
  en: {
    head: `Java Backend Developer (Middle)

About the role
- Build and run payment services with Java 17 and Spring Boot 3
- Design REST APIs for web and mobile clients
- Handle production incidents together with the operations team`,
    needs: `Requirements
- 2+ years of experience with Java, solid OOP and the collections framework
- Strong Spring Boot, Spring Security, JPA/Hibernate
- Good SQL on PostgreSQL or Oracle, query optimization
- Multithreading: you know when a lock is needed
- Redis and Kafka used in real projects
- Unit tests with JUnit and Mockito
- Git every day

Nice to have
- Docker, Kubernetes, CI/CD
- Microservices
- Good written English`,
    rest: `Benefits
- 13th month salary, project bonus
- AWS courses paid by the company
- Monday to Friday`,
  },
};
const sampleText = ({ head, needs, rest }: { head: string; needs: string; rest: string }) => [head, needs, rest].join("\n\n");

const strings = {
  vi: {
    metaTitle: "Dán JD, ra lịch ôn phỏng vấn Java",
    metaDescription: "Dán tin tuyển dụng Java backend, nhận ngay các câu hỏi nên ôn theo đúng kỹ năng trong JD, chia theo từng ngày tới buổi phỏng vấn. Miễn phí, không cần tài khoản.",
    title: "Dán JD, ra lịch ôn",
    imageTitle: ["Dán JD,", "ra lịch ôn"],
    imageLead: "Những câu nên ôn cho từng ngày tới buổi phỏng vấn Java backend",
    lead: "Dán tin tuyển dụng Java bạn định nộp. Bạn nhận ngay những câu nên ôn, chia theo từng ngày tới buổi phỏng vấn.",
    privacy: "JD chỉ được đọc trong trình duyệt của bạn, không gửi đi đâu.",
    sampleFrom: "Với JD mẫu bên cạnh, bạn có",
    sample: "Xem lịch của JD mẫu",
    sampleText: sampleText(SAMPLE.vi),
    sampleNeeds: SAMPLE.vi.needs,
    paper: "Tin tuyển dụng",
    paste: "Dán tin tuyển dụng vào đây",
    pasteOwn: "Có JD của bạn thì dán vào đây",
    placeholder: "Chép cả trang cũng được: phần quyền lợi và giới thiệu công ty tự được bỏ qua.",
    chosen: "Kỹ năng trong lịch này",
    read: "Ra lịch ôn",
    edit: "Sửa JD",
    clear: "JD khác",
    nothing: "Không thấy kỹ năng backend nào trong đoạn này. Xem lại JD, hoặc chọn kỹ năng ở dưới.",
    onlyOthers: (names: string) => `Tin này cần ${names}. SteelReed chỉ có câu hỏi Java backend nên chưa xếp lịch được.`,
    unit: (days: number) => (days === 1 ? "câu nên ôn hôm nay" : `câu nên ôn trong ${days} ngày`),
    summary: (must: number, plus: number) => [must > 0 && `${must} kỹ năng bắt buộc`, plus > 0 && `${plus} ưu tiên`].filter(Boolean).join(", "),
    free: (count: number) => `${count} câu đọc miễn phí`,
    editSkills: "Sửa kỹ năng",
    level: "Cấp độ",
    levels: { junior: "Junior", middle: "Middle", senior: "Senior" } satisfies Record<TargetLevel, string>,
    levelFrom: (from: LevelSource, years: number | null) => (years !== null ? `JD cần ${String(years).replace(".", ",")} năm` : from === "title" ? "theo tên tin" : from === "text" ? "theo nội dung JD" : "JD không ghi"),
    when: "Phỏng vấn khi nào?",
    chips: { 1: "Ngày mai", 3: "3 ngày", 7: "1 tuần", 14: "2 tuần" } as Record<number, string>,
    date: "Ngày phỏng vấn",
    save: "Lưu lịch này",
    saving: "Đang lưu",
    saveNote: "Miễn phí. Đăng ký xong lịch có sẵn trong tài khoản, không phải dán lại.",
    saveError: "Chưa lưu được. Thử lại sau ít phút.",
    copy: "Chép link",
    copied: "Đã chép",
    replaceTitle: "Thay lịch ôn đang có?",
    replaceBody: (date: string, done: number, total: number) => `Bạn đang có lịch tới ngày ${date}, đã xong ${done}/${total}. Câu có ở cả hai lịch vẫn giữ dấu đã xong.`,
    replace: "Thay bằng lịch này",
    keep: "Giữ lịch cũ",
    must: "Bắt buộc",
    plus: "Ưu tiên",
    skills: "Kỹ năng sẽ ôn",
    skillsHint: "Bỏ kỹ năng bạn đã chắc, hoặc đổi giữa bắt buộc và ưu tiên. Bắt buộc được nhiều câu hơn.",
    said: (words: string) => `JD ghi: ${words}`,
    questions: (count: number) => `${count} câu`,
    toPlus: (name: string) => `Đổi ${name} sang ưu tiên`,
    toMust: (name: string) => `Đổi ${name} sang bắt buộc`,
    remove: (name: string) => `Bỏ ${name}`,
    add: "Thêm kỹ năng khác",
    openTitle: (total: number) => `Chưa có JD? Đây là ${total} tin Java đang mở`,
    openLead: (total: number, day: string) => `Đọc từng tin backend Java trên VietnamWorks và CareerViet ngày ${day}. Số đầu dòng là số tin ghi kỹ năng đó, trên ${total} tin.`,
    openCta: (total: number) => `Ra lịch ôn theo ${total} tin này`,
    openOf: (total: number) => `trên ${total} tin`,
    openNote: "Buổi phỏng vấn vẫn có thể hỏi kỹ năng không ghi trong tin.",
    pick: "Hoặc tự chọn kỹ năng",
    others: (names: string) => `JD còn nhắc ${names}. SteelReed chưa có câu hỏi phần này, bạn tự ôn thêm nhé.`,
    english: "JD cần tiếng Anh:",
    englishLink: "ôn từ vựng và câu mẫu khi phỏng vấn",
    schedule: "Lịch từng ngày",
    day: (day: number) => `Ngày ${day}`,
    today: "Hôm nay",
    minutes: (minutes: number) => `~${minutes} phút`,
    rest: "Không có câu mới. Ôn lại các ngày trước.",
    allDays: (days: number) => `Xem cả ${days} ngày`,
    allQuestions: (total: number) => `Xem hết ${total} câu`,
    needsPro: "Cần Pro",
    guestTitle: "Lưu lịch để xem câu của từng ngày",
    guestBody: "Mỗi ngày bạn mở lịch để xem câu cần ôn và đánh dấu câu đã xong. Tài khoản miễn phí.",
    guestPro: (free: number, locked: number, price: string | null, until: string | null) => `${free} câu đọc được ngay, ${locked} câu cần Pro${price ? ` (3 tháng đang ${price}${until ? ` tới hết ${until}` : ""})` : ""}.`,
    guestCta: "Lưu lịch, tạo tài khoản",
    proTitle: (locked: number) => `${locked} câu trong lịch này cần Pro`,
    proBody: (price: string, until: string | null) => `Pro 3 tháng đang ${price}${until ? ` tới hết ${until}` : ""}, đủ cho cả đợt phỏng vấn này. Pro mở đáp án, các câu hỏi nối tiếp khó và Phỏng vấn thử.`,
    proBodyPlain: "Pro 3 tháng đủ cho cả đợt phỏng vấn này. Pro mở đáp án, các câu hỏi nối tiếp khó và Phỏng vấn thử.",
    proCta: (total: number) => `Mở hết ${total} câu`,
    faqTitle: "Câu hỏi thường gặp",
    faq: (total: number): [string, string][] => [
      ["JD của tôi có bị gửi đi đâu không?", "Không. Việc đọc JD chạy ngay trong trình duyệt, SteelReed không nhận và không lưu nội dung. Link chia sẻ chỉ có tên kỹ năng, cấp độ và số ngày."],
      ["Câu hỏi được chọn thế nào?", `Mỗi kỹ năng trong JD ứng với một nhóm câu trong kho ${total} câu. Kỹ năng bắt buộc có nhiều câu hơn kỹ năng ưu tiên. Kiến thức nền xếp trước, câu dễ xếp trước câu khó. Đây là những câu nên ôn, không phải đề của công ty đó.`],
      ["JD có công nghệ không thấy trong lịch?", "Trang ghi rõ tên công nghệ nào chưa có câu hỏi để bạn tự ôn thêm. Hiện SteelReed chỉ làm về Java backend."],
    ],
  },
  en: {
    metaTitle: "Paste a job ad, get a Java interview study plan",
    metaDescription: "Paste a Java backend job ad and get the questions worth reviewing for the skills it asks for, split by day up to your interview. Free, no account needed.",
    title: "Paste a job ad, get a study plan",
    imageTitle: ["Paste a job ad,", "get a plan"],
    imageLead: "The questions worth reviewing each day before your Java backend interview",
    lead: "Paste the Java job ad you want to apply for. You get the questions worth reviewing, split by day up to your interview.",
    privacy: "The ad is read in your browser only. It is never sent anywhere.",
    sampleFrom: "For the sample ad next to this, you get",
    sample: "See the sample plan",
    sampleText: sampleText(SAMPLE.en),
    sampleNeeds: SAMPLE.en.needs,
    paper: "Job ad",
    paste: "Paste the job ad here",
    pasteOwn: "Paste your own job ad here",
    placeholder: "Copying the whole page is fine: benefits and the company blurb are skipped.",
    chosen: "Skills in this plan",
    read: "Build the plan",
    edit: "Edit the ad",
    clear: "Another ad",
    nothing: "No backend skill found in this text. Check the ad, or pick the skills below.",
    onlyOthers: (names: string) => `This ad asks for ${names}. SteelReed only covers Java backend, so there is no plan for it yet.`,
    unit: (days: number) => (days === 1 ? "questions to review today" : `questions to review in ${days} days`),
    summary: (must: number, plus: number) => [must > 0 && `${must} required ${must === 1 ? "skill" : "skills"}`, plus > 0 && `${plus} preferred`].filter(Boolean).join(", "),
    free: (count: number) => `${count} free to read`,
    editSkills: "Edit skills",
    level: "Level",
    levels: { junior: "Junior", middle: "Middle", senior: "Senior" } satisfies Record<TargetLevel, string>,
    levelFrom: (from: LevelSource, years: number | null) => (years !== null ? `the ad asks for ${years} ${years === 1 ? "year" : "years"}` : from === "title" ? "from the job title" : from === "text" ? "from the text" : "not stated in the ad"),
    when: "When is the interview?",
    chips: { 1: "Tomorrow", 3: "3 days", 7: "1 week", 14: "2 weeks" } as Record<number, string>,
    date: "Interview date",
    save: "Save this plan",
    saving: "Saving",
    saveNote: "Free. After you sign up the plan is already in your account, no need to paste again.",
    saveError: "Could not save. Try again in a few minutes.",
    copy: "Copy link",
    copied: "Copied",
    replaceTitle: "Replace your current plan?",
    replaceBody: (date: string, done: number, total: number) => `You have a plan up to ${date} with ${done} of ${total} done. Questions in both plans keep their tick.`,
    replace: "Use this plan",
    keep: "Keep the old one",
    must: "Required",
    plus: "Preferred",
    skills: "Skills in this plan",
    skillsHint: "Drop what you already know, or switch between required and preferred. Required skills get more questions.",
    said: (words: string) => `The ad says: ${words}`,
    questions: (count: number) => `${count} ${count === 1 ? "question" : "questions"}`,
    toPlus: (name: string) => `Make ${name} preferred`,
    toMust: (name: string) => `Make ${name} required`,
    remove: (name: string) => `Remove ${name}`,
    add: "Add another skill",
    openTitle: (total: number) => `No job ad yet? Here are ${total} open Java jobs`,
    openLead: (total: number, day: string) => `We read each backend Java ad on VietnamWorks and CareerViet on ${day}. The number on each line is how many of the ${total} ads name that skill.`,
    openCta: (total: number) => `Get a plan for these ${total} ads`,
    openOf: (total: number) => `of ${total} ads`,
    openNote: "An interview can still cover skills the ad does not list.",
    pick: "Or pick the skills yourself",
    others: (names: string) => `The ad also mentions ${names}. SteelReed has no questions on that yet, so review it on your own.`,
    english: "The ad asks for English:",
    englishLink: "review interview vocabulary and phrases",
    schedule: "Day by day",
    day: (day: number) => `Day ${day}`,
    today: "Today",
    minutes: (minutes: number) => `~${minutes} min`,
    rest: "Nothing new. Review the earlier days.",
    allDays: (days: number) => `Show all ${days} days`,
    allQuestions: (total: number) => `Show all ${total} questions`,
    needsPro: "Needs Pro",
    guestTitle: "Save the plan to see each day's questions",
    guestBody: "Open it each day, review what is due and tick it off. The account is free.",
    guestPro: (free: number, locked: number, price: string | null, until: string | null) => `${free} are open right away, ${locked} need Pro${price ? ` (3 months for ${price}${until ? ` until the end of ${until}` : ""})` : ""}.`,
    guestCta: "Save and create an account",
    proTitle: (locked: number) => `${locked} questions in this plan need Pro`,
    proBody: (price: string, until: string | null) => `Pro for 3 months is ${price}${until ? ` until the end of ${until}` : ""}, more than enough for this round of interviews. It opens the answers, the tricky follow-ups and Mock interview.`,
    proBodyPlain: "Pro for 3 months is more than enough for this round of interviews. It opens the answers, the tricky follow-ups and Mock interview.",
    proCta: (total: number) => `Open all ${total} questions`,
    faqTitle: "Common questions",
    faq: (total: number): [string, string][] => [
      ["Is my job ad sent anywhere?", "No. The ad is read in your browser; SteelReed never receives or stores it. A shared link only holds skill names, the level and the number of days."],
      ["How are the questions picked?", `Each skill in the ad maps to a set of questions in a bank of ${total}. Required skills get more than preferred ones, basics come first, easy before hard. They are questions worth reviewing, not that company's actual interview.`],
      ["A technology in the ad is missing from the plan?", "The page names the technologies it has no questions for, so you can review them on your own. SteelReed covers Java backend only."],
    ],
  },
};

export type JdStrings = typeof strings.vi;
export function jdStrings(locale: Locale): JdStrings {
  return strings[locale];
}
