// Dữ liệu tối thiểu trang Lộ trình gửi xuống trình duyệt, và phép tính "đang ở đâu, học gì tiếp" (thuần, test được).
// `locked`: bài pro / pro_only (ổ khoá nhỏ trong danh sách, không thêm khối mời mua).
export type PathPost = { slug: string; title: string; minutes: number; locked?: boolean };
// Link sẵn có của một chủ đề: câu hỏi phỏng vấn ghi bài của chủ đề làm nguồn, bài tập MiniWallet nằm trong bài, mô phỏng gắn bài.
// Không có thì bỏ trống, trang không hiện gì.
export type NodeLink = { count: number; href: string };
export type PathGroup = { title: string; posts: PathPost[]; questions?: NodeLink; exercises?: NodeLink; simulations?: NodeLink };
export type PathTopic = { title: string; href: string };
export type PathStage = { id: string; title: string; goal: string; level: "junior" | "mid" | "senior"; levelLabel: string; color: string; groups: PathGroup[]; topics: PathTopic[] };

export type StageStatus = "todo" | "doing" | "done";
export type StageProgress = { id: string; read: number; total: number; status: StageStatus };
export type PathProgress = { stages: StageProgress[]; read: number; total: number; next?: { slug: string; title: string; minutes: number; stageId: string }; currentId?: string };
export type GroupProgress = { read: number; total: number; minutes: number; next?: PathPost };

// Chủ đề của một chặng, mỗi bài chỉ ở chủ đề đầu tiên chứa nó (một bài có thể nằm ở hai chủ đề); chủ đề rỗng thì bỏ.
export function stageGroups(stage: PathStage): PathGroup[] {
  const seen = new Set<string>();
  return stage.groups.map((group) => ({ ...group, posts: group.posts.filter((post) => !seen.has(post.slug) && Boolean(seen.add(post.slug))) })).filter((group) => group.posts.length > 0);
}

// Bài của một chặng, theo thứ tự học, mỗi bài một lần.
export function stagePosts(stage: PathStage): PathPost[] {
  return stageGroups(stage).flatMap((group) => group.posts);
}

// Tiến độ một chủ đề: đã đọc bao nhiêu, tổng phút đọc, và bài chưa đọc đầu tiên (hết thì không có).
export function groupProgress(group: PathGroup, isRead: (slug: string) => boolean): GroupProgress {
  const read = group.posts.filter((post) => isRead(post.slug)).length;
  return { read, total: group.posts.length, minutes: group.posts.reduce((sum, post) => sum + post.minutes, 0), next: group.posts.find((post) => !isRead(post.slug)) };
}

// Bài tiếp theo là bài chưa đọc đầu tiên theo thứ tự chặng → chủ đề → bài; chặng hiện tại là chặng chứa bài đó.
// Đọc hết thì không còn bài tiếp, không còn chặng hiện tại.
export function pathProgress(stages: PathStage[], isRead: (slug: string) => boolean): PathProgress {
  const all = new Set<string>();
  let readAll = 0;
  let next: PathProgress["next"];
  const progress = stages.map((stage): StageProgress => {
    const posts = stagePosts(stage);
    const read = posts.filter((post) => isRead(post.slug)).length;
    for (const post of posts) {
      if (all.has(post.slug)) continue;
      all.add(post.slug);
      if (isRead(post.slug)) readAll += 1;
      else next ??= { slug: post.slug, title: post.title, minutes: post.minutes, stageId: stage.id };
    }
    const status: StageStatus = posts.length > 0 && read === posts.length ? "done" : read > 0 ? "doing" : "todo";
    return { id: stage.id, read, total: posts.length, status };
  });
  return { stages: progress, read: readAll, total: all.size, next, currentId: next?.stageId };
}
