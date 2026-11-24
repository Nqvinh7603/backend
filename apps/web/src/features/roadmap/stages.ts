import { nextPostOnRoadmap, stages, type RoadmapStage } from "@shared/data/roadmap";

export { nextPostOnRoadmap, stages, type RoadmapStage };

// Mỗi chặng một màu (c1…c8) và một nhãn ngắn in trên ảnh bìa.
export const stageTone: Record<string, { tone: number; badge: string }> = {
  "java-basics": { tone: 1, badge: "Java" },
  dsa: { tone: 6, badge: "DSA" },
  "advanced-java": { tone: 3, badge: "JVM" },
  database: { tone: 4, badge: "SQL" },
  spring: { tone: 2, badge: "Spring" },
  production: { tone: 5, badge: "DevOps" },
  "system-design": { tone: 7, badge: "System" },
  "senior-skills": { tone: 8, badge: "Senior" },
};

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
