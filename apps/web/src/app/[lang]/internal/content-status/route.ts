import { handleRevalidate } from "@/features/content/server/revalidate";

export function POST(request: Request) {
  return handleRevalidate(request);
}
