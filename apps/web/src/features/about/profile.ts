// Thông tin liên hệ chung của SteelReed. Site không công khai tác giả (chủ dự án 05/12/2026): không tên, ảnh, CV, mạng xã hội.
type Text = { vi: string; en: string };

export const profile = {
  links: {
    email: "contact@steelreed.com",
  },
  references: {
    vi: "Nội dung được tổng hợp và viết lại từ ghi chép học tập, tham khảo các khoá Fundamentals of Backend và Advanced Backend (Ronin Engineer), tài liệu Java Core (Hỏi Dân IT), tài liệu chính thức của Java, Spring, PostgreSQL, Kafka và kinh nghiệm làm việc thực tế.",
    en: "The content is compiled and rewritten from study notes, drawing on the Fundamentals of Backend and Advanced Backend courses (Ronin Engineer), the Java Core material (Hỏi Dân IT), the official documentation of Java, Spring, PostgreSQL and Kafka, and hands-on work experience.",
  } as Text,
} as const;
