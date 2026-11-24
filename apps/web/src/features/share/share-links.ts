// Link chia sẻ thuần (không script bên thứ ba, không pixel theo dõi): mở trang chia sẻ của từng mạng trong tab mới.
export type ShareTarget = { key: "facebook" | "linkedin" | "x" | "email"; href: string };

export function shareTargets(url: string, title: string, description?: string): ShareTarget[] {
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(title);
  const body = encodeURIComponent(description ? `${description}\n\n${url}` : url);
  return [
    { key: "facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${u}` },
    { key: "linkedin", href: `https://www.linkedin.com/sharing/share-offsite/?url=${u}` },
    { key: "x", href: `https://twitter.com/intent/tweet?url=${u}&text=${t}` },
    { key: "email", href: `mailto:?subject=${t}&body=${body}` },
  ];
}
