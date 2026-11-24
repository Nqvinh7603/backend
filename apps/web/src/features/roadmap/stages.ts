import { nextPostOnRoadmap, stages, type RoadmapStage } from "@shared/data/roadmap";

export { nextPostOnRoadmap, stages, type RoadmapStage };

// Chặng đầu tiên chứa bài; bài ngoài lộ trình thì không có chặng.
const stageByPost = new Map<string, RoadmapStage>();
for (const stage of stages) {
  for (const node of stage.nodes) {
    for (const slug of node.posts) if (!stageByPost.has(slug)) stageByPost.set(slug, stage);
  }
}

export function stageOfPost(slug: string): RoadmapStage | undefined {
  return stageByPost.get(slug);
}

export function postCount(stage: RoadmapStage) {
  return new Set(stage.nodes.flatMap((node) => node.posts)).size;
}
