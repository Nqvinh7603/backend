import type { APIContext } from "astro";
import { getFeed } from "../../lib/feed";

export const GET = ({ site }: APIContext) => getFeed("en", site!);
