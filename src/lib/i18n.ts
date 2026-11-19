export const locales = ["vi", "en"] as const;
export type Locale = (typeof locales)[number];

// Tiếng Việt nằm ở gốc, tiếng Anh nằm dưới /en.
export function localePath(locale: Locale, path: string) {
  return locale === "vi" ? path : `/en${path}`;
}

export function otherLocale(locale: Locale): Locale {
  return locale === "vi" ? "en" : "vi";
}

export function formatDate(date: Date, locale: Locale) {
  // Ngày trong frontmatter là nửa đêm UTC, đọc theo múi giờ khác sẽ lệch một ngày.
  const options: Intl.DateTimeFormatOptions = locale === "vi" ? { day: "2-digit", month: "2-digit", year: "numeric" } : { dateStyle: "medium" };
  return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { ...options, timeZone: "UTC" }).format(date);
}

export function formatMonth(date: Date, locale: Locale) {
  return new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(date);
}

export const languageNames: Record<Locale, string> = { vi: "Tiếng Việt", en: "English" };

const strings = {
  vi: {
    siteTitle: "Ghi chép của Vinh",
    siteDescription: "Ghi chép mỗi ngày về system design, Java và các công nghệ backend của Nguyễn Quang Vinh.",
    nav: { home: "Trang chủ", roadmap: "Roadmap", cheatsheet: "Tóm tắt", review: "Ôn tập", posts: "Bài viết", topics: "Chủ đề", main: "Điều hướng chính", mobile: "Điều hướng di động", skip: "Đến nội dung chính", language: "Read in English", theme: "Đổi giao diện", menu: "Mở menu", search: "Tìm kiếm", closeSearch: "Đóng" },
    kinds: { tradeoff: "Trade-off", pitfall: "Edge case", interview: "Phỏng vấn", til: "Kiến thức mới" },
    levels: { junior: "Junior", mid: "Mid", senior: "Senior" },
    status: { todo: "Chưa học", doing: "Đang học", done: "Đã nắm" },
    home: {
      today: "Ôn hôm nay",
      cards: (count: number) => `${count} thẻ`,
      todayEmpty: "Chưa có gì để ôn. Đánh dấu một chủ đề trên roadmap là \"Đang học\", thẻ của nó sẽ hiện ở đây.",
      openRoadmap: "Mở roadmap",
      startReview: "Bắt đầu ôn",
      continue: "Đọc tiếp",
      continueEmpty: "Chưa đọc bài nào.",
      continueLeft: (percent: number, minutes: number) => `${percent}% · còn khoảng ${minutes} phút`,
      roadmap: "Roadmap",
      seeRoadmap: "Xem roadmap",
      posts: "Bài viết",
      all: "Tất cả",
      showAll: (count: number) => `Xem tất cả ${count} bài`,
      noPosts: "Khu vực này chưa có bài. Xem roadmap để biết chủ đề cần viết tiếp.",
    },
    cheatsheet: {
      title: "Tóm tắt",
      body: "Khung Nhớ nhanh của mọi bài, xếp theo roadmap. Học chắc phần lõi trước; bấm tiêu đề để đọc bài.",
      core: "Lõi phỏng vấn",
      all: "Tất cả",
      filter: "Phạm vi",
      coreBadge: "Lõi",
    },
    roadmap: {
      title: "Lộ trình lên Senior Java backend",
      zoomIn: "Phóng to",
      zoomOut: "Thu nhỏ",
      fit: "Vừa màn",
      canvasHint: "Kéo để di chuyển, cuộn để đi lên xuống, Ctrl + cuộn hoặc nút +/− để zoom. Bấm vòng tròn để đánh dấu đã học.",
      body: "Đi lần lượt từ chặng 1 tới chặng 8. Nhãn Lõi là phần nên học trước để phỏng vấn.",
      done: "Đã nắm",
      noPost: "Chưa có bài",
      postCount: (count: number) => `${count} bài`,
      storage: "Tiến độ lưu trong trình duyệt này. Xuất ra file để mang sang máy khác.",
      export: "Xuất tiến độ",
      import: "Nhập tiến độ",
      importFailed: "File không đúng định dạng tiến độ.",
      changeStatus: "Đổi trạng thái",
    },
    review: {
      title: "Ôn tập",
      body: "Gom từ mọi bài: trade-off, edge case, câu hỏi phỏng vấn và kiến thức mới.",
      allLevels: "Mọi cấp",
      allAreas: "Mọi khu vực",
      shuffle: "Xáo",
      count: (count: number, kind: string) => `${count} ${kind.toLowerCase()}`,
      empty: "Không có thẻ nào khớp bộ lọc",
      emptyBody: "Bỏ bớt bộ lọc hoặc xem roadmap để biết chủ đề nào chưa có bài.",
      clear: "Bỏ lọc",
      fromPost: "Chỉ thẻ của bài",
      readInPost: "Đọc trong bài",
      quick: "Ôn nhanh",
      quickBody: (filters: string) => `Thẻ đến lượt ôn trước, rồi tới thẻ chưa ôn · ${filters}`,
      prompt: "Tự trả lời trong đầu (hoặc nói to bằng tiếng Anh), rồi lật thẻ.",
      reveal: "Hiện đáp án",
      again: "Chưa nhớ",
      remembered: "Đã nhớ",
      exit: "Thoát",
      finished: (count: number) => `Xong ${count} thẻ. Thẻ đã nhớ sẽ quay lại sau 1, 2, 4, 8 rồi 16 ngày.`,
      noneDue: "Không còn thẻ nào đến lượt với bộ lọc này. Quay lại vào ngày mai, hoặc đổi bộ lọc.",
    },
    post: { review: (count: number) => `Ôn ${count} thẻ`, next: "Tiếp theo trên roadmap", area: "Khu vực", mode: "Cách đọc", quick: "Ôn nhanh", full: "Đọc đầy đủ", quickHint: "Đang xem bản ôn nhanh: chỉ ý chính, sơ đồ và bảng.", cards: "Thẻ học", cardsHint: "Nhớ lại trước, rồi mới xem đáp án.", card: "Thẻ", recall: "Nhớ lại trước khi xem", overview: "Toàn cảnh bài · nhìn sơ đồ trước", nextCard: "Tiếp", practicePrompt: "Thực hành · tự làm trước rồi xem lời giải", interviewPrompt: "Phỏng vấn · tự trả lời thành tiếng trước", reveal: "Xem đáp án", prev: "Trước", again: "Chưa nhớ", got: "Nhớ rồi", readSection: "Đọc đầy đủ mục này", recap: "Tổng kết", result: "Bạn nhớ {got}/{total} thẻ.", restart: "Học lại từ đầu", retry: "Học lại thẻ chưa nhớ" },
    topicsPage: { areas: "Khu vực", tags: "Từ khoá" },
    topics: "Chủ đề",
    allTopics: "Tất cả chủ đề",
    empty: "Chưa có bài viết nào.",
    postsCount: (count: number) => `${count} bài viết`,
    minutes: (count: number) => `${count} phút đọc`,
    updated: "Cập nhật",
    outline: "Trong bài này",
    back: "Tất cả bài viết",
    copy: "Sao chép",
    copied: "Đã chép",
    run: "Chạy thử",
    closeRun: "Đóng trình chạy",
    notFound: "Không tìm thấy trang này.",
  },
  en: {
    siteTitle: "Vinh's Notes",
    siteDescription: "Daily notes on system design, Java and backend technology by Nguyen Quang Vinh.",
    nav: { home: "Home", roadmap: "Roadmap", cheatsheet: "Cheat sheet", review: "Review", posts: "Posts", topics: "Topics", main: "Main", mobile: "Mobile", skip: "Skip to content", language: "Đọc bằng tiếng Việt", theme: "Toggle theme", menu: "Open menu", search: "Search", closeSearch: "Close" },
    kinds: { tradeoff: "Trade-off", pitfall: "Edge case", interview: "Interview", til: "TIL" },
    levels: { junior: "Junior", mid: "Mid", senior: "Senior" },
    status: { todo: "Not started", doing: "Learning", done: "Know it" },
    home: {
      today: "Review today",
      cards: (count: number) => `${count} ${count === 1 ? "card" : "cards"}`,
      todayEmpty: "Nothing to review yet. Mark a roadmap topic as \"Learning\" and its cards show up here.",
      openRoadmap: "Open roadmap",
      startReview: "Start reviewing",
      continue: "Continue reading",
      continueEmpty: "You haven't read anything yet.",
      continueLeft: (percent: number, minutes: number) => `${percent}% · about ${minutes} min left`,
      roadmap: "Roadmap",
      seeRoadmap: "See roadmap",
      posts: "Posts",
      all: "All",
      showAll: (count: number) => `Show all ${count} posts`,
      noPosts: "No posts in this area yet. The roadmap shows what's coming next.",
    },
    cheatsheet: {
      title: "Cheat sheet",
      body: "The key takeaways of every post, in roadmap order. Nail the core first; open a title to read the post.",
      core: "Interview core",
      all: "Everything",
      filter: "Scope",
      coreBadge: "Core",
    },
    roadmap: {
      title: "Roadmap to senior Java backend",
      zoomIn: "Zoom in",
      zoomOut: "Zoom out",
      fit: "Fit",
      canvasHint: "Drag to move, scroll to pan, Ctrl + scroll or +/− to zoom. Click a circle to mark a topic.",
      body: "Work through stages 1 to 8. Topics tagged Core are what to learn first for interviews.",
      done: "Know it",
      noPost: "No post yet",
      postCount: (count: number) => `${count} ${count === 1 ? "post" : "posts"}`,
      storage: "Progress is saved in this browser. Export it to take it to another device.",
      export: "Export progress",
      import: "Import progress",
      importFailed: "That file isn't a progress export.",
      changeStatus: "Change status",
    },
    review: {
      title: "Review",
      body: "Collected from every post: trade-offs, edge cases, interview questions and things worth remembering.",
      allLevels: "All levels",
      allAreas: "All areas",
      shuffle: "Shuffle",
      count: (count: number, kind: string) => `${count} ${kind.toLowerCase()}${count === 1 ? "" : "s"}`,
      empty: "No cards match these filters",
      emptyBody: "Remove a filter, or check the roadmap for topics that don't have a post yet.",
      clear: "Clear filters",
      fromPost: "Only cards from",
      readInPost: "Read in post",
      quick: "Quick review",
      quickBody: (filters: string) => `Due cards first, then cards you haven't seen · ${filters}`,
      prompt: "Answer it in your head (or out loud, in English), then flip the card.",
      reveal: "Show answer",
      again: "Didn't know",
      remembered: "Knew it",
      exit: "Exit",
      finished: (count: number) => `Done with ${count} cards. Cards you knew come back after 1, 2, 4, 8, then 16 days.`,
      noneDue: "No cards are due with these filters. Come back tomorrow, or change the filters.",
    },
    post: { review: (count: number) => `Review ${count} cards`, next: "Next on the roadmap", area: "Area", mode: "Reading mode", quick: "Quick review", full: "Full read", quickHint: "Quick review: key ideas, diagrams and tables only.", cards: "Flashcards", cardsHint: "Recall first, then check the answer.", card: "Card", recall: "Recall before you look", overview: "The big picture · look at the map first", nextCard: "Next", practicePrompt: "Practice · try it yourself first", interviewPrompt: "Interview · answer out loud first", reveal: "Show answer", prev: "Back", again: "Not yet", got: "Got it", readSection: "Read this section in full", recap: "Recap", result: "You remembered {got} of {total} cards.", restart: "Start over", retry: "Retry the ones I missed" },
    topicsPage: { areas: "Areas", tags: "Keywords" },
    topics: "Topics",
    allTopics: "All topics",
    empty: "No posts yet.",
    postsCount: (count: number) => `${count} ${count === 1 ? "post" : "posts"}`,
    minutes: (count: number) => `${count} min read`,
    updated: "Updated",
    outline: "On this page",
    back: "All posts",
    copy: "Copy",
    copied: "Copied",
    run: "Run it",
    closeRun: "Close runner",
    notFound: "This page could not be found.",
  },
};

export function getStrings(locale: Locale) {
  return strings[locale];
}
