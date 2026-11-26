// Dữ liệu tối thiểu trang Lộ trình gửi xuống trình duyệt, và phép tính "đang ở đâu, học gì tiếp" (thuần, test được).
export type PathPost = { slug: string; title: string; minutes: number };
export type PathGroup = { title: string; posts: PathPost[] };
export type PathTopic = { title: string; href: string };
export type PathExercise = { title: string; href: string; number: number };
export type PathStage = { id: string; title: string; goal: string; level: "junior" | "mid" | "senior"; levelLabel: string; color: string; groups: PathGroup[]; topics: PathTopic[]; exercises: PathExercise[] };

export type StageStatus = "todo" | "doing" | "done";
export type StageProgress = { id: string; read: number; total: number; status: StageStatus };
export type PathProgress = { stages: StageProgress[]; read: number; total: number; next?: { slug: string; title: string; stageId: string }; currentId?: string };

// Bài của một chặng, theo thứ tự học, mỗi bài một lần (một bài có thể nằm ở hai chủ đề).
export function stagePosts(stage: PathStage): PathPost[] {
  const seen = new Set<string>();
  return stage.groups.flatMap((group) => group.posts).filter((post) => !seen.has(post.slug) && Boolean(seen.add(post.slug)));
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
      else next ??= { slug: post.slug, title: post.title, stageId: stage.id };
    }
    const status: StageStatus = posts.length > 0 && read === posts.length ? "done" : read > 0 ? "doing" : "todo";
    return { id: stage.id, read, total: posts.length, status };
  });
  return { stages: progress, read: readAll, total: all.size, next, currentId: next?.stageId };
}
