import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { cacheLife } from "next/cache";
import { visibilitySets } from "@/features/content/server/visibility";
import { parseContributor } from "@/features/contribute/program";
import { getPosts } from "@/features/posts/server/content";
import { renderMarkdown } from "@/features/posts/server/markdown";
import { questionCardId } from "@/features/progress/question-ids";
import { localePath, type Locale } from "@/lib/i18n";
import { questionTotal, type QuestionCard } from "../deck";
import { INTERVIEW_GROUPS, topicRank } from "../groups";
import { topPosts } from "../study-path";
import { compareQuestions, isLevel, parseQuiz, plainTitle, splitSections, type QuestionLevel, type Quiz } from "./parse";

// Bộ câu hỏi phỏng vấn riêng, không rút từ bài viết: src/content/interview/<vi|en>/<chủ đề>/<slug>.md,
// mỗi chủ đề có _index.md (tên, mô tả, thứ tự). Hai tầng: Chủ đề → Câu hỏi, mỗi câu một URL /interview/<chủ đề>/<slug>/.
// Trong image Docker, INTERVIEW_DIR trỏ tới bản chép kèm theo.
const INTERVIEW_DIR = process.env.INTERVIEW_DIR ?? path.join(/*turbopackIgnore: true*/ process.cwd(), "../../src/content/interview");

export type LevelCounts = Record<QuestionLevel, number>;
// access: free (mọi thành viên đọc đủ) | pro (bí kíp, chỉ Pro); đã tính cả ghi đè ở trang quản trị.
// subtopic: id bộ câu (chủ đề con) trong _index.md của chủ đề; "" nếu câu chưa xếp bộ.
// Truy cập trong danh sách / trang câu hỏi: "pro" gồm cả pro_only và max (đều cần trả phí; chỉ proxy.ts phân biệt lượt thử).
// max: câu chỉ có ở Pro Max (21/12/2026): nhãn và bảng mời Max thay cho Pro; proxy.ts mới là nơi quyết định ai đọc được.
export type Access = "free" | "pro";
export type QuestionBrief = { id: string; slug: string; title: string; level: QuestionLevel; tags: string[]; access: Access; subtopic: string; max?: true; extended?: true };
// extended (25/12/2026): bộ câu hoặc câu "mở rộng" (ít gặp ở vòng Java backend: DevOps sâu, Oracle, MyBatis, AI…). Trang chủ đề mặc định
// chỉ hiện phần hay hỏi; phần mở rộng bấm mới hiện. Bộ ghi `tier: extended` trong _index.md; câu ghi `tier: extended | core` để đi ngược bộ của nó.
export type Subtopic = { id: string; title: string; description: string; extended?: true };
// coreCount: số câu hay hỏi (không tính mở rộng); 0 khi cả chủ đề là mở rộng.
export type TopicSummary = { id: string; title: string; description: string; questionCount: number; coreCount: number; levels: LevelCounts };
export type CatalogTopic = TopicSummary & { subtopics: Subtopic[]; questions: QuestionBrief[] };
type FullQuestion = Omit<QuestionBrief, "access"> & { topic: string; order: number; posts: string[]; related: string[]; markdown: string; quiz: Quiz | null; contributor?: string };
type FullTopic = Omit<TopicSummary, "questionCount" | "coreCount" | "levels"> & { order: number; subtopics: Subtopic[]; questions: FullQuestion[] };

// Đọc cả thư mục một lần mỗi tiến trình (giống bài viết): giá trị lớn (kèm Markdown) không đi qua "use cache",
// vì mục cache bị chép vào dữ liệu prerender của từng trang gọi tới. Các hàm cache bên dưới chỉ trả phần nhỏ.
const parsed = new Map<Locale, Promise<FullTopic[]>>();
const parsedAt = new Map<Locale, number>();

function readLocale(locale: Locale): Promise<FullTopic[]> {
  const isStale = process.env.NODE_ENV !== "production" && Date.now() - (parsedAt.get(locale) ?? 0) > 2000;
  let pending = parsed.get(locale);
  if (!pending || isStale) {
    pending = parseLocale(locale);
    parsed.set(locale, pending);
    parsedAt.set(locale, Date.now());
    pending.catch(() => parsed.delete(locale));
  }
  return pending;
}

async function parseLocale(locale: Locale): Promise<FullTopic[]> {
  const root = path.join(/*turbopackIgnore: true*/ INTERVIEW_DIR, locale);
  const dirs = (await fs.readdir(root, { withFileTypes: true })).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  const topics = await Promise.all(
    dirs.map(async (id): Promise<FullTopic> => {
      const dir = path.join(/*turbopackIgnore: true*/ root, id);
      const files = await fs.readdir(dir);
      const index = files.includes("_index.md") ? matter(await fs.readFile(path.join(/*turbopackIgnore: true*/ dir, "_index.md"), "utf8")).data : {};
      const questions = await Promise.all(
        files
          .filter((file) => /^[^_].*\.md$/.test(file))
          .map(async (file): Promise<FullQuestion & { tier?: string }> => {
            const slug = file.replace(/\.md$/, "");
            const { data, content } = matter(await fs.readFile(path.join(/*turbopackIgnore: true*/ dir, file), "utf8"));
            return {
              id: questionCardId(slug),
              slug,
              topic: id,
              title: plainTitle(data.title ?? slug),
              level: isLevel(data.level) ? data.level : "mid",
              subtopic: typeof data.subtopic === "string" ? data.subtopic : "",
              tier: typeof data.tier === "string" ? data.tier : undefined,
              order: Number.isFinite(data.order) ? Number(data.order) : 9999,
              tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
              posts: Array.isArray(data.posts) ? data.posts.map(String) : [],
              related: Array.isArray(data.related) ? data.related.map(String) : [],
              markdown: content,
              quiz: parseQuiz(data.quiz),
              contributor: parseContributor(data.contributor),
            };
          }),
      );
      const subtopics: Subtopic[] = (Array.isArray(index.subtopics) ? index.subtopics : []).map((sub: Record<string, unknown>) => ({ id: String(sub.id), title: String(sub.title ?? sub.id), description: String(sub.description ?? ""), ...(sub.tier === "extended" ? { extended: true as const } : {}) }));
      const extendedSets = new Set(subtopics.filter((sub) => sub.extended).map((sub) => sub.id));
      const tiered = questions.map(({ tier, ...question }) => ({ ...question, ...(tier === "extended" || (tier !== "core" && extendedSets.has(question.subtopic)) ? { extended: true as const } : {}) }));
      return { id, title: String(index.title ?? id), description: String(index.description ?? ""), order: Number(index.order ?? 999), subtopics, questions: tiered.sort(compareQuestions) };
    }),
  );
  // Thứ tự nhóm (groups.ts) trước, `order` trong _index.md sau: câu sau / chủ đề tiếp theo đi hết nhóm này rồi sang nhóm kế.
  return topics.filter((topic) => topic.questions.length > 0).sort((a, b) => topicRank(a.id) - topicRank(b.id) || a.order - b.order || a.id.localeCompare(b.id));
}

// Bộ câu hỏi đã bỏ câu ẩn (trạng thái ở features/content); chủ đề không còn câu nào thì bỏ luôn.
// Câu "chỉ thành viên" giữ nguyên: cả mục Phỏng vấn đã cần đăng nhập.
type AccessedQuestion = FullQuestion & { access: Access; max?: true };
type AccessedTopic = Omit<FullTopic, "questions"> & { questions: AccessedQuestion[] };

async function visibleTopics(locale: Locale): Promise<AccessedTopic[]> {
  const [topics, vis] = await Promise.all([readLocale(locale), visibilitySets("question", locale)]);
  return topics
    .map((topic) => ({ ...topic, questions: topic.questions.filter((question) => !vis.hidden.has(question.slug)).map((question) => withAccess(question, vis)) }))
    .filter((topic) => topic.questions.length > 0);
}

function withAccess(question: FullQuestion, vis: { pro: Set<string>; max: Set<string> }): AccessedQuestion {
  return { ...question, access: vis.pro.has(question.slug) ? "pro" : "free", ...(vis.max.has(question.slug) ? { max: true as const } : {}) };
}

const brief = ({ id, slug, title, level, tags, access, subtopic, max, extended }: AccessedQuestion): QuestionBrief => ({ id, slug, title, level, tags, access, subtopic, ...(max ? { max } : {}), ...(extended ? { extended } : {}) });
const coreOf = <T extends { extended?: true }>(questions: T[]) => questions.filter((question) => !question.extended);

function countLevels(questions: { level: QuestionLevel }[]): LevelCounts {
  const counts: LevelCounts = { junior: 0, mid: 0, senior: 0 };
  for (const question of questions) counts[question.level]++;
  return counts;
}

function summary(topic: AccessedTopic): TopicSummary {
  return { id: topic.id, title: topic.title, description: topic.description, questionCount: topic.questions.length, coreCount: coreOf(topic.questions).length, levels: countLevels(topic.questions) };
}

export function questionHref(locale: Locale, topic: string, question?: string) {
  return localePath(locale, `/interview/${topic}/${question ? `${question}/` : ""}`);
}

// Slug câu theo chủ đề, để trang Phỏng vấn tô tiến độ từng chủ đề (id = "kb-" + slug, ghép ở trình duyệt cho gọn).
export async function getTopicSlugs(locale: Locale): Promise<Record<string, string[]>> {
  "use cache";
  cacheLife("max");
  return Object.fromEntries((await visibleTopics(locale)).map((topic) => [topic.id, topic.questions.map((question) => question.slug)]));
}

// Câu khách đọc được bản xem trước (free, không ẩn, không "chỉ thành viên"), theo chủ đề: cho sitemap.
export async function getPublicQuestionSlugs(locale: Locale): Promise<Record<string, string[]>> {
  "use cache";
  cacheLife("max");
  const vis = await visibilitySets("question", locale);
  return Object.fromEntries((await visibleTopics(locale)).map((topic) => [topic.id, topic.questions.filter((question) => question.access === "free" && !vis.members.has(question.slug)).map((question) => question.slug)]));
}

// Một chủ đề kèm danh sách câu (không đáp án).
export async function getTopic(locale: Locale, topicId: string): Promise<CatalogTopic | undefined> {
  "use cache";
  cacheLife("max");
  const topic = (await visibleTopics(locale)).find((item) => item.id === topicId);
  return topic && { ...summary(topic), subtopics: topic.subtopics, questions: topic.questions.map(brief) };
}

export type GroupTopic = { id: string; title: string; questionCount: number; coreCount: number; subtopics: Subtopic[] };
export type GroupSummary = { id: string; title: string; description: string; questionCount: number; coreCount: number; levels: LevelCounts; topics: GroupTopic[]; slugs: string[] };
export type CatalogGroup = Omit<GroupSummary, "slugs"> & { questions: (QuestionBrief & { topic: string })[] };

function groupsOf(locale: Locale, topics: AccessedTopic[]) {
  const byId = new Map(topics.map((topic) => [topic.id, topic]));
  return INTERVIEW_GROUPS.map((group) => ({ group, topics: group.topics.flatMap((id) => byId.get(id) ?? []) }))
    .filter((entry) => entry.topics.length > 0)
    .map(({ group, topics: members }) => {
      const questions = members.flatMap((topic) => topic.questions);
      return {
        id: group.id,
        title: group.title[locale],
        description: group.description[locale],
        questionCount: questions.length,
        coreCount: coreOf(questions).length,
        levels: countLevels(questions),
        topics: members.map((topic) => ({ id: topic.id, title: topic.title, questionCount: topic.questions.length, coreCount: coreOf(topic.questions).length, subtopics: topic.subtopics })),
        members,
      };
    });
}

// Bảy nhóm cho trang Phỏng vấn (thẻ nhóm), Ôn lại và Phỏng vấn thử (ô lọc); slug câu để tô tiến độ "đã học" của nhóm.
export async function getGroupSummaries(locale: Locale): Promise<GroupSummary[]> {
  "use cache";
  cacheLife("max");
  return groupsOf(locale, await visibleTopics(locale)).map(({ members, ...group }) => ({ ...group, slugs: members.flatMap((topic) => (group.coreCount > 0 ? coreOf(topic.questions) : topic.questions).map((question) => question.slug)) }));
}

// Một nhóm kèm câu của mọi chủ đề con (không đáp án), theo thứ tự chủ đề: trang nhóm và trang chủ đề (nhóm lọc sẵn).
export async function getGroup(locale: Locale, groupId: string): Promise<CatalogGroup | undefined> {
  "use cache";
  cacheLife("max");
  const entry = groupsOf(locale, await visibleTopics(locale)).find((group) => group.id === groupId);
  if (!entry) return undefined;
  const { members, ...group } = entry;
  return { ...group, questions: members.flatMap((topic) => topic.questions.map((question) => ({ ...brief(question), topic: topic.id }))) };
}

// Chỉ tên các chủ đề (cho ô tìm kiếm ở layout: layout chạy trên mọi trang nên chỉ được đọc thứ thật nhỏ).
export async function getInterviewTopics(locale: Locale): Promise<{ id: string; title: string }[]> {
  "use cache";
  cacheLife("max");
  return (await visibleTopics(locale)).map((topic) => ({ id: topic.id, title: topic.title }));
}

// Lộ trình (/roadmap/): mỗi bộ câu (chủ đề con) của mọi chủ đề, kèm slug câu (để tô "đã học"), số câu theo cấp
// và tối đa 3 bài nền: các bài câu hỏi trong bộ ghi ở `posts` nhiều nhất (hoà thì bài gặp trước). Bộ không có câu nào thì bỏ.
export type StudySubtopic = Subtopic & { slugs: string[]; levels: LevelCounts; posts: string[] };
export type StudyTopic = { id: string; title: string; subtopics: StudySubtopic[] };

export async function getStudyTopics(locale: Locale): Promise<StudyTopic[]> {
  "use cache";
  cacheLife("max");
  return (await visibleTopics(locale)).map((topic) => ({
    id: topic.id,
    title: topic.title,
    subtopics: topic.subtopics.flatMap((sub) => {
      // Lộ trình chỉ đi qua phần hay hỏi; chủ đề toàn câu mở rộng (Tester, AI) thì giữ cả.
      const inSet = topic.questions.filter((question) => question.subtopic === sub.id);
      const questions = coreOf(topic.questions).length > 0 ? coreOf(inSet) : inSet;
      return questions.length ? [{ ...sub, slugs: questions.map((question) => question.slug), levels: countLevels(questions), posts: topPosts(questions.map((question) => question.posts), 3) }] : [];
    }),
  }));
}


// Bản nhẹ của mọi câu (không đáp án) cho Ôn lại, Phỏng vấn thử, chỉ mục tìm kiếm và trang Đã lưu.
export async function getQuestionDeck(locale: Locale): Promise<QuestionCard[]> {
  "use cache";
  cacheLife("max");
  return (await visibleTopics(locale)).flatMap((topic) => topic.questions.map((question) => ({ id: question.id, title: question.title, level: question.level, access: question.access, ...(question.max ? { max: true as const } : {}), topic: topic.id, ...(question.subtopic ? { set: question.subtopic } : {}), ...(question.extended ? { extended: true as const } : {}), href: questionHref(locale, topic.id, question.slug) })));
}

// Số câu miễn phí đang đăng: trang Phỏng vấn và trang giá cùng lấy ở đây. Tính cả trạng thái trong Postgres (câu ẩn trong tệp có thể
// đang đăng trên prod), nên máy không có API đếm ít hơn prod.
export function freeQuestionCount(deck: readonly Pick<QuestionCard, "id" | "access">[]) {
  return new Set(deck.filter((card) => card.access === "free").map((card) => card.id)).size;
}

// Số câu Pro mở được: mọi câu đang đăng trừ câu chỉ có ở Pro Max (bảng mời Pro ở khung app).
export async function proQuestionTotal(locale: Locale): Promise<number> {
  const deck = await getQuestionDeck(locale);
  return questionTotal(deck) - maxQuestionCount(deck);
}

// Số câu chỉ có ở Pro Max (bảng giá, bảng mời Pro): câu Pro mở được = tổng - số này.
export function maxQuestionCount(deck: readonly Pick<QuestionCard, "id" | "max">[]) {
  return new Set(deck.filter((card) => card.max).map((card) => card.id)).size;
}

// Đếm trên chính bộ câu của trang Phỏng vấn (cùng mục cache), không mục cache riêng: đầu trang Phỏng vấn và mọi chỗ khác luôn ra một số.
export async function interviewTotal(locale: Locale): Promise<number> {
  return questionTotal(await getQuestionDeck(locale));
}

// quiz: câu trắc nghiệm (tab Trắc nghiệm) đi cùng đáp án, nên câu pro vẫn chỉ tới được tay Pro qua cùng cổng.
export type RenderedAnswer = { short: string; details: string; tips: string; quiz?: Quiz };

export async function renderAnswer(markdown: string): Promise<RenderedAnswer> {
  const sections = splitSections(markdown);
  const html = async (text: string) => (text ? (await renderMarkdown(text)).html : "");
  const [short, details, tips] = await Promise.all([html(sections.short), html(sections.details), html(sections.tips)]);
  return { short, details: withHeadingAnchors(details), tips };
}

// Dạng "ôn nhanh": mỗi mục đánh số trong phần giải thích là H2 có neo "#" bên phải (hiện khi rê chuột, luôn hiện trên điện thoại),
// bấm để lấy link tới đúng mục. Neo chỉ để trang trí cho người nhìn: trình đọc màn hình đã có tiêu đề.
export function withHeadingAnchors(html: string) {
  return html.replace(/<h2 id="([^"]+)">([\s\S]*?)<\/h2>/g, (_, id: string, inner: string) => `<h2 id="${id}">${inner}<a class="heading-anchor" href="#${id}" aria-hidden="true" tabindex="-1">#</a></h2>`);
}

type Link = { title: string; href: string };
export type QuestionPageData = {
  topic: { id: string; title: string; subtopics: Subtopic[] };
  items: QuestionBrief[];
  index: number;
  question: QuestionBrief;
  answer: RenderedAnswer;
  // Phút đọc của đáp án (220 chữ / phút như bài viết), cho dòng meta trên tên câu.
  minutes: number;
  related: Link[];
  posts: Link[];
  postSlugs: string[];
  nextTopic?: { id: string; title: string };
  // Frontmatter `contributor:` (chương trình đóng góp): tên ghi công, không có thì không hiện dòng ghi công.
  contributor?: string;
};

// Dữ liệu một trang câu hỏi, gói nhỏ: danh sách câu của chủ đề (không đáp án) và đáp án của đúng câu này.
// Trang câu hỏi render theo yêu cầu (không prerender hàng trăm trang lúc build), kết quả cache theo từng câu.
export async function getQuestionPage(locale: Locale, topicId: string, questionSlug: string): Promise<QuestionPageData | undefined> {
  "use cache";
  cacheLife("max");
  // Câu ẩn vẫn dựng được (proxy chỉ cho quản trị xem trước); danh sách câu bên cạnh và câu liên quan bỏ câu ẩn khác.
  const [all, vis] = await Promise.all([readLocale(locale), visibilitySets("question", locale)]);
  const topics = all
    .map((item) => ({ ...item, questions: item.questions.filter((entry) => entry.slug === questionSlug || !vis.hidden.has(entry.slug)).map((entry) => withAccess(entry, vis)) }))
    .filter((item) => item.questions.length > 0);
  const topicIndex = topics.findIndex((item) => item.id === topicId);
  const topic = topics[topicIndex];
  const index = topic?.questions.findIndex((item) => item.slug === questionSlug) ?? -1;
  if (!topic || index === -1) return undefined;
  const question = topic.questions[index];
  const bySlug = new Map(topics.flatMap((item) => item.questions.map((entry) => [entry.slug, entry] as const)));
  const postTitles = new Map((await getPosts(locale)).map((post) => [post.slug, post.title]));
  const next = topics[topicIndex + 1];
  return {
    topic: { id: topic.id, title: topic.title, subtopics: topic.subtopics },
    items: topic.questions.map(brief),
    index,
    question: brief(question),
    answer: await renderAnswer(question.markdown),
    minutes: Math.max(1, Math.round(question.markdown.split(/\s+/).filter(Boolean).length / 220)),
    related: question.related.flatMap((slug) => {
      const entry = bySlug.get(slug);
      return entry ? [{ title: entry.title, href: questionHref(locale, entry.topic, entry.slug) }] : [];
    }),
    posts: question.posts.flatMap((slug) => {
      const title = postTitles.get(slug);
      return title ? [{ title, href: localePath(locale, `/posts/${slug}/`) }] : [];
    }),
    postSlugs: question.posts,
    nextTopic: next && { id: next.id, title: next.title },
    contributor: question.contributor,
  };
}

// Đáp án (HTML) các câu FREE của một chủ đề, theo id: Ôn lại tải khi mở câu của chủ đề đó. Câu pro không bao giờ
// nằm trong JSON này (thành viên thường tải được nó); đáp án câu pro đi qua getQuestionAnswer, từng câu một,
// sau cổng Pro + hạn mức ngày ở proxy.ts.
export async function getTopicAnswers(locale: Locale, topicId: string): Promise<Record<string, RenderedAnswer>> {
  "use cache";
  cacheLife("max");
  const topic = (await visibleTopics(locale)).find((item) => item.id === topicId);
  if (!topic) return {};
  const free = topic.questions.filter((question) => question.access === "free");
  return Object.fromEntries(await Promise.all(free.map(async (question) => [question.id, withQuiz(await renderAnswer(question.markdown), question.quiz)] as const)));
}

// Câu trắc nghiệm (không có đáp án đầy đủ) của các câu FREE trong một chủ đề, theo id: tab Trắc nghiệm cho cả khách
// (01/12/2026, chủ dự án mở Trắc nghiệm cho khách). JSON công khai /search/quizzes/<chủ đề>/: chỉ câu hỏi, 4 lựa chọn,
// vị trí đúng và lời giải thích ngắn; giải thích sâu vẫn chỉ ở JSON đáp án sau cổng thành viên. Câu pro không bao giờ có ở đây.
export async function getTopicQuizzes(locale: Locale, topicId: string): Promise<Record<string, Quiz>> {
  "use cache";
  cacheLife("max");
  const topic = (await visibleTopics(locale)).find((item) => item.id === topicId);
  if (!topic) return {};
  return Object.fromEntries(topic.questions.flatMap((question) => (question.access === "free" && question.quiz ? [[question.id, question.quiz] as const] : [])));
}

// Đáp án đầy đủ của một câu: route /interview/answers/<chủ đề>/<slug>/, proxy chỉ cho Pro với câu pro.
export async function getQuestionAnswer(locale: Locale, topicId: string, questionSlug: string): Promise<RenderedAnswer | undefined> {
  "use cache";
  cacheLife("max");
  const question = (await visibleTopics(locale)).find((item) => item.id === topicId)?.questions.find((item) => item.slug === questionSlug);
  return question && withQuiz(await renderAnswer(question.markdown), question.quiz);
}

function withQuiz(answer: RenderedAnswer, quiz: Quiz | null): RenderedAnswer {
  return quiz ? { ...answer, quiz } : answer;
}

export type QuestionLockedData = Omit<QuestionPageData, "answer" | "minutes" | "related" | "posts" | "postSlugs">;

// Trang khoá của câu pro cho người chưa có Pro: tên câu, chủ đề, cấp và danh sách câu của chủ đề (chỉ tên).
// Không đọc tới phần đáp án nào: không có chữ nào của Markdown câu hỏi trong dữ liệu trả về.
export async function getQuestionLocked(locale: Locale, topicId: string, questionSlug: string): Promise<QuestionLockedData | undefined> {
  "use cache";
  cacheLife("max");
  const topics = await visibleTopics(locale);
  const topicIndex = topics.findIndex((item) => item.id === topicId);
  const topic = topics[topicIndex];
  const index = topic?.questions.findIndex((item) => item.slug === questionSlug) ?? -1;
  if (!topic || index === -1) return undefined;
  const next = topics[topicIndex + 1];
  return { topic: { id: topic.id, title: topic.title, subtopics: topic.subtopics }, items: topic.questions.map(brief), index, question: brief(topic.questions[index]), nextTopic: next && { id: next.id, title: next.title } };
}

export type PostInterviewLinks = { topics: { id: string; title: string; href: string }[]; questions: (Link & { level: QuestionLevel })[] };

// Khối "Ôn câu hỏi phỏng vấn về chủ đề này" cuối bài: câu hỏi ghi bài này trong `posts`, chủ đề của chúng.
export async function getPostInterviewLinks(locale: Locale, postSlug: string, limit = 6): Promise<PostInterviewLinks> {
  "use cache";
  cacheLife("max");
  const topics = await visibleTopics(locale);
  const matches = topics.flatMap((topic) => topic.questions.filter((question) => question.posts.includes(postSlug)).map((question) => ({ topic, question })));
  // Câu ghi bài này đầu tiên trong `posts` (bài chính) lên trước.
  matches.sort((a, b) => a.question.posts.indexOf(postSlug) - b.question.posts.indexOf(postSlug));
  const topicIds = [...new Set(matches.map((match) => match.topic.id))];
  return {
    topics: topicIds.map((id) => {
      const topic = topics.find((item) => item.id === id)!;
      return { id, title: topic.title, href: questionHref(locale, id) };
    }),
    questions: matches.slice(0, limit).map(({ topic, question }) => ({ title: question.title, href: questionHref(locale, topic.id, question.slug), level: question.level })),
  };
}

export type QuizDetails = { slug: string; topic: string; level: QuestionLevel; title: string; quiz: Quiz; posts: string[] };

// Bài Kiểm tra trình độ (09/12/2026): câu trắc nghiệm đầy đủ của các câu API đã rút. Chỉ route phía server đọc hàm này:
// route câu đang làm chỉ lấy câu hỏi + lựa chọn; route báo cáo (Pro, bài đã nộp) mới lấy thêm lời giải thích và bài viết.
// API chỉ rút câu đang hiện (không ẩn), nên đọc thẳng nội dung, không lọc lại theo bản đồ trạng thái.
export async function getQuizDetails(locale: Locale, items: { slug: string; topic: string }[]): Promise<QuizDetails[]> {
  const topics = await readLocale(locale);
  return items.flatMap(({ slug, topic }) => {
    const question = topics.find((item) => item.id === topic)?.questions.find((item) => item.slug === slug);
    return question?.quiz ? [{ slug, topic, level: question.level, title: question.title, quiz: question.quiz, posts: question.posts }] : [];
  });
}
