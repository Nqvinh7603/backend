import rss from "@astrojs/rss";
import { getStrings, localePath, type Locale } from "./i18n";
import { getPosts, slugOf } from "./posts";

export async function getFeed(locale: Locale, site: URL) {
  const strings = getStrings(locale);
  const posts = await getPosts(locale);
  return rss({
    title: strings.siteTitle,
    description: strings.siteDescription,
    site,
    items: posts.map((post) => ({
      title: post.data.title,
      description: post.data.description,
      pubDate: post.data.date,
      link: localePath(locale, `/posts/${slugOf(post)}/`),
    })),
  });
}
