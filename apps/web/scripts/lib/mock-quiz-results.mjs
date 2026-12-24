// Đấu nhanh và Kiểm tra trình độ giả cho e2e (mock-session-api.mjs): một trận đã xong, một trận đang lộ đáp án, một bài test
// đã nộp. Câu hỏi, đáp án đúng là câu thật trong src/content/interview; API thật cũng chỉ trả chỉ số, chữ do route của web thêm.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import matter from "gray-matter";

const CONTENT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../../../src/content/interview/vi");
export const FINISHED_DUEL = "duefnd";
export const REVEALED_DUEL = "duerev";
export const LEVEL_REPORT = "reporta1";
// Sai, đúng, sai, hết giờ, đúng: đủ mọi kiểu dòng ở trang kết quả.
const QUESTIONS = [
  { topic: "collections-dsa", slug: "hashmap-internals", area: "java", level: "mid", order: [3, 2, 0, 1], mine: "wrong" },
  { topic: "java-core", slug: "equals-hashcode-contract", area: "java", level: "junior", order: [1, 0, 3, 2], mine: "right" },
  { topic: "java-core", slug: "bigdecimal-money-floating-point", area: "java", level: "junior", order: [2, 3, 1, 0], mine: "wrong" },
  { topic: "sql-queries", slug: "sql-null-pitfalls-not-in-avg", area: "database", level: "mid", order: [0, 2, 3, 1], mine: "none" },
  { topic: "java-core", slug: "java-checked-vs-unchecked-exceptions", area: "java", level: "junior", order: [0, 1, 2, 3], mine: "right" },
];

const answerOf = ({ topic, slug }) => matter(fs.readFileSync(path.join(CONTENT, topic, `${slug}.md`), "utf8")).data.quiz.answer;
const pickOf = (question, correct) => (question.mine === "none" ? null : question.mine === "right" ? correct : (correct + 1) % 4);

function rounds() {
  return QUESTIONS.map((question, index) => {
    const correct = question.order.indexOf(answerOf(question));
    const mine = pickOf(question, correct);
    return {
      index,
      slug: question.slug,
      topic: question.topic,
      order: question.order,
      correct,
      picks: [
        { seat: 0, shown: mine, correct: mine === correct, points: mine === correct ? 160 : 0, millis: 6_000 },
        { seat: 1, shown: correct, correct: true, points: 140, millis: 9_000 },
      ],
    };
  });
}

function duel(code) {
  const all = rounds();
  const isOver = code === FINISHED_DUEL;
  const now = Date.now();
  return {
    code, topic: null, level: null, total: QUESTIONS.length, phase: isOver ? "FINISHED" : "REVEAL", index: isOver ? QUESTIONS.length - 1 : 0,
    phaseEndsAt: now + 60_000, serverNow: now, expiresAt: now + 600_000, you: 0,
    players: [
      { seat: 0, name: "Member", alias: "AAAAAA", score: 320, correct: 2, answered: true, connected: true },
      { seat: 1, name: "Phạm Đấu", alias: "BBBBBB", score: 700, correct: 5, answered: true, connected: true },
    ],
    question: null, rounds: isOver ? all : all.slice(0, 1), winner: isOver ? 1 : null, reason: isOver ? "COMPLETED" : null, nextCode: null, rematchSeat: null, reserved: false,
  };
}

function report() {
  const missed = QUESTIONS.flatMap((question, position) => {
    if (question.mine === "right") return [];
    const answer = answerOf(question);
    const pick = pickOf(question, question.order.indexOf(answer));
    return [{ position, slug: question.slug, topic: question.topic, area: question.area, level: question.level, answer, pick: pick === null ? null : question.order[pick], timedOut: pick === null, options: question.order }];
  });
  const areas = [{ area: "java", correct: 2, total: 4, percent: 50 }, { area: "database", correct: 0, total: 1, percent: 0 }];
  const result = { score: 48, level: "middle", mcqCorrect: 2, mcqScore: 48, codeScore: null, codePassed: null, codeTotal: null, verified: true, weakArea: areas[1], seconds: 410, weekStart: null };
  return {
    attempt: { id: LEVEL_REPORT, lang: "vi", tier: "PRO", status: "done", total: QUESTIONS.length, answered: QUESTIONS.length, startedAt: "2026-12-24T03:00:00Z", serverNow: "2026-12-24T03:10:00Z", secondsPerQuestion: 60, current: null, code: null, result, shared: false },
    full: true, areas, missed, next: [], weeklyRank: null,
  };
}

// Trả thân JSON cho đường dẫn đã đăng nhập, null nếu không phải của file này.
export function mockQuizResults(pathname) {
  const duelCode = /^\/api\/duels\/([a-z0-9]{6})$/.exec(pathname)?.[1];
  if (duelCode === FINISHED_DUEL || duelCode === REVEALED_DUEL) return duel(duelCode);
  if (pathname === `/api/level-test/attempts/${LEVEL_REPORT}/report`) return report();
  return null;
}
