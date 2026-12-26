import type { Locale } from "@/lib/i18n";
import type { ItemId, YearTitle } from "./year";

// question đọc liền sau `ask` ("Năm nay bạn có" + "deploy vào chiều thứ sáu không?"). commit: lời commit nếu
// nói thật, đủ ngắn để nằm trọn một dòng ở 390px (year.test.ts).
type ItemText = { question: string; detail: string; commit: string };
type TitleText = { name: string; line: string };

const strings = {
  vi: {
    metaTitle: "Năm 2026 của bạn trong git log",
    metaDescription: "12 câu Có hoặc Không cho dân backend. Làm xong có một tờ git log của năm 2026 và một danh hiệu để khoe.",
    open: "Năm 2026 của bạn, kể lại bằng git log.",
    start: "Bắt đầu, 12 câu",
    ask: "Năm nay bạn có",
    yes: "Có",
    no: "Không",
    progress: (index: number, total: number) => `Câu ${index} trên ${total}`,
    skip: "Xem luôn",
    reveal: "Xem danh hiệu",
    logLabel: "Git log năm 2026 của bạn",
    sheetLabel: "Các commit trong năm",
    empty: "fatal: your current branch 'main' does not have any commits yet",
    image: "Tải ảnh",
    again: "Làm lại",
    shareText: (name: string) => `Git log năm 2026 của mình: ${name}. Của bạn thì sao?`,
    jd: "2027 định đổi việc thì dán JD vào đây, ra lịch ôn từng ngày",
    sharedTitle: (name: string) => `Git log năm 2026: ${name}`,
    sharedLead: "Đây là năm 2026 của một người bạn. Còn bạn thì sao?",
    sharedStart: "Làm của bạn",
    items: {
      friday: { question: "deploy vào chiều thứ sáu không?", detail: "Có mỗi một dòng config, chắc không sao đâu.", commit: "chore: đổi một dòng config rồi về" },
      restart: { question: "bấm restart rồi tự nhiên hết lỗi không?", detail: "Không ai biết vì sao. Cũng không ai muốn hỏi.", commit: "fix: restart là hết, chả hiểu sao" },
      todo: { question: "cái TODO nào viết từ tháng 1 mà giờ vẫn còn không?", detail: "Lúc viết là định qua Tết sửa thật.", commit: "chore: thêm TODO, qua Tết sửa" },
      meeting: { question: "họp một tiếng để sửa một dòng không?", detail: "Tám người trong phòng. Timeout từ 30 giây lên 60 giây.", commit: "fix: timeout 30s lên 60s, đã họp" },
      midnight: { question: "ngồi sửa bug production lúc nửa đêm không?", detail: "Cả nhà ngủ hết rồi, còn bạn với cái log.", commit: "hotfix: tạm vậy đã, mai sửa lại" },
      lgtm: { question: "merge PR mà chưa đọc hết không?", detail: "38 file. Ba file đầu bạn đọc rất kỹ.", commit: "merge: LGTM, đọc ba file đầu rồi" },
      works: { question: "nói câu “máy em chạy được mà” không?", detail: "Mà máy bạn chạy được thật.", commit: "fix: thêm env mà chỉ máy em có" },
      linkedin: { question: "mở LinkedIn lúc 11 giờ đêm không?", detail: "Sau một ngày tệ. Xem thôi, chưa có ý gì.", commit: "docs: cập nhật CV, tiện tay thôi" },
      where: { question: "chạy UPDATE mà quên WHERE không?", detail: "Bấm Enter xong mới thấy: 48.213 rows affected.", commit: "fix: trả lại tên thật cho khách" },
      ai: { question: "đoạn code AI viết nào chạy đúng mà bảo giải thích thì chịu không?", detail: "Sếp hỏi sao lại viết thế. Bạn bảo để em xem lại.", commit: "feat: chạy đúng rồi, đừng hỏi" },
      interview: { question: "đi phỏng vấn mà quên đúng câu vừa ôn không?", detail: "Ra tới bãi gửi xe thì nhớ lại hết.", commit: "fix: nhớ ra đáp án ở bãi gửi xe" },
      delete: { question: "xoá được một đống code cũ không?", detail: "Đống mà từ 2019 tới giờ không ai dám đụng. Sướng thật.", commit: "refactor: xoá 4.812 dòng, êm ru" },
    } satisfies Record<ItemId, ItemText>,
    titles: {
      none: { name: "Lịch sử trống trơn", line: "Hoặc năm nay bạn sống rất đẹp, hoặc bạn vừa force push." },
      all: { name: "Git blame ra toàn tên bạn", line: "Mười hai trên mười hai. Năm nay chuyện gì cũng có mặt bạn, kể cả chuyện vui." },
      calm: { name: "Một năm khá êm", line: "Log ngắn thế này, kể hết trong một ly cà phê là vừa." },
      fire: { name: "Trực đêm không lương", line: "Không ai xếp lịch trực cho bạn. Prod có chuyện thì vẫn là bạn." },
      luck: { name: "Merge trước, tính sau", line: "Bạn tin vào test xanh, tin đồng đội, và tin là chưa tới lượt mình." },
      later: { name: "Để em xem lại", line: "Câu cửa miệng của năm. Cái nào chưa xem lại thì đang nằm trong backlog." },
      door: { name: "Một chân ngoài cửa", line: "Việc ở đây vẫn làm tử tế. Chỉ là tab tuyển dụng chưa đóng." },
      clean: { name: "Người dọn nhà", line: "Repo nhẹ hẳn đi, và tới giờ chưa ai hỏi đống kia đâu rồi." },
    } satisfies Record<YearTitle, TitleText>,
  },
  en: {
    metaTitle: "Your 2026 as a git log",
    metaDescription: "12 yes or no questions for backend developers. You get your year as a git log, plus a title to show off.",
    open: "Your 2026, told as a git log.",
    start: "Start, 12 questions",
    ask: "This year, did you",
    yes: "Yes",
    no: "No",
    progress: (index: number, total: number) => `Question ${index} of ${total}`,
    skip: "Skip ahead",
    reveal: "See my title",
    logLabel: "Your 2026 git log",
    sheetLabel: "Commits this year",
    empty: "fatal: your current branch 'main' does not have any commits yet",
    image: "Save image",
    again: "Start over",
    shareText: (name: string) => `My 2026 git log says: ${name}. What does yours say?`,
    jd: "Changing jobs in 2027? Paste the job ad here and get a day-by-day study plan",
    sharedTitle: (name: string) => `2026 git log: ${name}`,
    sharedLead: "This is your friend's 2026. What did yours look like?",
    sharedStart: "Make yours",
    items: {
      friday: { question: "deploy on a Friday afternoon?", detail: "One line of config. What could it do.", commit: "chore: one line, then home" },
      restart: { question: "fix something by turning it off and on again?", detail: "Nobody knows why it worked. Nobody asked.", commit: "fix: restarted it, no idea why" },
      todo: { question: "leave January's TODO exactly where it was?", detail: "It says “next sprint”. There have been a few of those.", commit: "chore: add TODO for next sprint" },
      meeting: { question: "spend an hour in a meeting about one line?", detail: "Eight people. The timeout went from 30 to 60 seconds.", commit: "fix: timeout 60s, as discussed" },
      midnight: { question: "fix production in the middle of the night?", detail: "Everyone else asleep. Just you and the logs.", commit: "hotfix: will do until morning" },
      lgtm: { question: "merge a PR you hadn't finished reading?", detail: "38 files. You read the first three very carefully.", commit: "merge: LGTM, read 3 of 38 files" },
      works: { question: "say “it works on my machine”?", detail: "To be fair, it did.", commit: "fix: add the env var only I had" },
      linkedin: { question: "open LinkedIn at 11 pm?", detail: "It had been a bad day. You were just looking.", commit: "docs: update CV, just in case" },
      where: { question: "run an UPDATE without the WHERE?", detail: "You noticed right after Enter: 48,213 rows affected.", commit: "fix: restore everyone's names" },
      ai: { question: "ship AI code you couldn't explain?", detail: "Every test passed. Then someone asked why it's written that way.", commit: "feat: works, please don't ask" },
      interview: { question: "blank in an interview on the thing you'd just revised?", detail: "It all came back to you in the car park.", commit: "fix: remember answer in car park" },
      delete: { question: "delete a big pile of old code?", detail: "Nobody had dared touch it since 2019. It felt great.", commit: "refactor: drop 4,812 dead lines" },
    } satisfies Record<ItemId, ItemText>,
    titles: {
      none: { name: "No commits yet", line: "Either you had a very clean year, or you just force-pushed." },
      all: { name: "Git blame says it's you", line: "Twelve out of twelve. If it happened this year, you were there, good parts included." },
      calm: { name: "A quiet year", line: "A log this short fits into one coffee." },
      fire: { name: "On call, unofficially", line: "Nobody put you on the rota. Production called you anyway." },
      luck: { name: "Merge now, think later", line: "You trust green tests, your teammates, and your luck lasting one more week." },
      later: { name: "Let me get back to you", line: "And you meant it, every time. The rest is in the backlog." },
      door: { name: "One foot out the door", line: "Still doing good work here. The jobs tab just happens to be open." },
      clean: { name: "Deletes more than they add", line: "The repo is lighter, and nobody has asked where it all went." },
    } satisfies Record<YearTitle, TitleText>,
  },
};

export type YearStrings = (typeof strings)["vi"];

export function yearStrings(locale: Locale): YearStrings {
  return strings[locale];
}
