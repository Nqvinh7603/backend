// "AWS lab" (13/12/2026, cờ aws_labs, mặc định chỉ chủ site). Danh sách nằm trong tab AWS lab của Bài tập
// (/project/?tab=aws-labs, chỉ hiện khi /api/me có cờ awsLabs); trang một bài là /aws-labs/<slug>/. API tự 404 mọi
// /api/aws-labs/** với người không có cờ, nên trang một bài chỉ cần hiện "không tìm thấy" khi API trả 404.
export const AWS_LABS_TAB = "aws-labs";
export const AWS_LABS_PATH = "/aws-labs";

export function awsLabHref(locale: "vi" | "en", slug: string) {
  return `${locale === "en" ? "/en" : ""}${AWS_LABS_PATH}/${encodeURIComponent(slug)}/`;
}

export function awsLabsListHref(locale: "vi" | "en") {
  return `${locale === "en" ? "/en" : ""}/project/?tab=${AWS_LABS_TAB}`;
}
