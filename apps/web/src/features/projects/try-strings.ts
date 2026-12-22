import type { Locale } from "@/lib/i18n";

// Chữ của bản thử cho khách (/projects/try/) và nút "Chia sẻ" ảnh stack (07/12/2026).

export const TRY_PATH = "/projects/try/";

// File mẫu "Dùng thử file mẫu": Spring Boot + Kafka + Redis, đủ để thấy câu của ba công nghệ phổ biến.
export const TRY_SAMPLE = {
  name: "order-service",
  files: [
    {
      name: "pom.xml",
      text: `<project>
  <parent>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-parent</artifactId>
    <version>3.5.0</version>
  </parent>
  <artifactId>order-service</artifactId>
  <dependencies>
    <dependency><artifactId>spring-boot-starter-web</artifactId></dependency>
    <dependency><artifactId>spring-boot-starter-data-redis</artifactId></dependency>
    <dependency><groupId>org.springframework.kafka</groupId><artifactId>spring-kafka</artifactId></dependency>
    <dependency><artifactId>spring-boot-starter-test</artifactId><scope>test</scope></dependency>
  </dependencies>
</project>
`,
    },
    {
      name: "docker-compose.yml",
      text: `services:
  redis:
    image: redis:7
  kafka:
    image: apache/kafka:3.9.0
`,
    },
  ],
};

const vi = {
  metaTitle: "Câu hỏi phỏng vấn theo stack dự án của bạn",
  metaDescription: "Dán pom.xml hay docker-compose.yml, xem ngay câu phỏng vấn Java backend theo đúng stack dự án: Spring Boot, Kafka, Redis… Miễn phí, file không rời máy bạn.",
  crumb: "Hồ sơ dự án",
  title: "Câu phỏng vấn theo stack dự án của bạn",
  lead: "Dán pom.xml, build.gradle, docker-compose.yml, package.json hay README. Biết trước người phỏng vấn sẽ hỏi gì về dự án bạn kể.",
  useSample: "Dùng thử file mẫu",
  sampleHint: "Spring Boot + Kafka + Redis",
  privacy: "File được đọc ngay trong trình duyệt, không gửi lên máy chủ.",
  emptyTitle: "Dán file để xem câu sẽ bị hỏi",
  emptyLead: "Kết quả hiện ngay, không cần tài khoản.",
  stackFound: (n: number) => `Nhận ra ${n} công nghệ`,
  noMatch: "Chưa nhận ra công nghệ nào có câu hỏi. Thử dán pom.xml hoặc docker-compose.yml.",
  countLabel: "câu bạn sẽ bị hỏi",
  countLead: (techs: number, free: number) => `Theo ${techs} công nghệ trong stack. Đọc thử ${free} câu đầu, phần còn lại mở khi tạo hồ sơ.`,
  lockedMore: (n: number, name: string) => `Còn ${n} câu về ${name}`,
  storyTitle: "Kể về dự án",
  storyLead: (n: number) => `${n} câu về chính dự án của bạn (bài toán, phần bạn làm, khó khăn lớn nhất…), có trong hồ sơ.`,
  ctaTitle: "Tạo tài khoản miễn phí để lưu hồ sơ và xem tiếp",
  ctaLead: "Stack vừa nhận ra được điền sẵn vào hồ sơ. Thành viên miễn phí xem 3 câu đầu mỗi công nghệ, đánh dấu câu trả lời được và đưa câu chưa vững vào Ôn lại.",
  ctaSignup: "Tạo tài khoản miễn phí",
  ctaMember: "Tạo hồ sơ với stack này",
  ctaLogin: "Đã có tài khoản? Đăng nhập",
  lockedRow: "Câu bị khoá",
  homeTitle: "Người ta sẽ hỏi gì về dự án của bạn?",
  homeLine: "Dán pom.xml hoặc docker-compose.yml, xem ngay câu phỏng vấn theo đúng stack đó. Không cần tài khoản.",
  homeLink: "Dán file của bạn",
  emptyStateLink: "Hoặc xem nhanh câu theo stack, không cần tạo hồ sơ",
};

export type TryStrings = typeof vi;

const en: TryStrings = {
  metaTitle: "Interview questions for your project's stack",
  metaDescription: "Paste pom.xml or docker-compose.yml and see the Java backend interview questions for your stack: Spring Boot, Kafka, Redis… Free; files stay in your browser.",
  crumb: "Project dossier",
  title: "Interview questions for your project's stack",
  lead: "Paste pom.xml, build.gradle, docker-compose.yml, package.json or README. Know what interviewers will ask about the project you talk about.",
  useSample: "Try a sample file",
  sampleHint: "Spring Boot + Kafka + Redis",
  privacy: "Files are read in your browser and never sent to the server.",
  emptyTitle: "Paste a file to see the questions",
  emptyLead: "Results show instantly, no account needed.",
  stackFound: (n) => `${n} technologies found`,
  noMatch: "No technology with questions found yet. Try pasting pom.xml or docker-compose.yml.",
  countLabel: "questions you will get",
  countLead: (techs, free) => `Across ${techs} technologies in your stack. Read the first ${free}; the rest open when you create a dossier.`,
  lockedMore: (n, name) => `${n} more about ${name}`,
  storyTitle: "About your project",
  storyLead: (n) => `${n} questions about the project itself (the problem, your part, the hardest bug…), inside the dossier.`,
  ctaTitle: "Create a free account to save the dossier and see more",
  ctaLead: "The stack you just found is pre-filled in your dossier. Free members see the first 3 questions per technology, mark what they can answer and send weak ones to Review.",
  ctaSignup: "Create a free account",
  ctaMember: "Create a dossier with this stack",
  ctaLogin: "Have an account? Sign in",
  lockedRow: "Locked question",
  homeTitle: "What will they ask about your project?",
  homeLine: "Paste pom.xml or docker-compose.yml and see the interview questions for that stack. No account needed.",
  homeLink: "Paste your file",
  emptyStateLink: "Or preview questions by stack without creating a dossier",
};

export function tryStrings(locale: Locale): TryStrings {
  return locale === "vi" ? vi : en;
}

const shareVi = {
  share: "Chia sẻ",
  title: "Chia sẻ stack của bạn",
  lead: "Ảnh chỉ có stack và số câu, không có tên dự án hay tên bạn.",
  wide: "Ngang 1200×630",
  tall: "Dọc 1080×1350",
  download: "Tải ảnh",
  shareNative: "Chia sẻ ảnh",
  copyLink: "Chép link",
  copied: "Đã chép",
  failed: "Chưa tạo được ảnh, thử lại sau.",
  preview: "Xem trước ảnh chia sẻ",
};

export type ShareStrings = typeof shareVi;

const shareEn: ShareStrings = {
  share: "Share",
  title: "Share your stack",
  lead: "The image shows only the stack and the question count, never your project or your name.",
  wide: "Landscape 1200×630",
  tall: "Portrait 1080×1350",
  download: "Download image",
  shareNative: "Share image",
  copyLink: "Copy link",
  copied: "Copied",
  failed: "Couldn't create the image, try again later.",
  preview: "Share image preview",
};

export function shareStrings(locale: Locale): ShareStrings {
  return locale === "vi" ? shareVi : shareEn;
}
