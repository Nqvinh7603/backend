// Hồ sơ tác giả, lấy từ portfolio.vinhnq.com (24/11/2026). Sửa ở đây khi portfolio đổi.
type Text = { vi: string; en: string };

export const profile = {
  name: { vi: "Nguyễn Quang Vinh", en: "Nguyen Quang Vinh" } as Text,
  title: { vi: "Kỹ sư Backend Java", en: "Java Backend Engineer" } as Text,
  location: { vi: "Việt Nam", en: "Vietnam" } as Text,
  bio: {
    vi: "3 năm làm backend Java cho thanh toán liên ngân hàng, chữ ký số và SaaS đa tenant. Mình xây service rồi tự đưa lên production, và từng trực sự cố ở nơi một giao dịch trùng hay một callback bị mất là mất tiền thật. Sổ ôn Backend là những gì mình ước có khi mới bắt đầu.",
    en: "Three years of Java backend work on interbank payments, digital signatures and multi-tenant SaaS. I build services, ship them to production myself, and have been on call where a duplicate transaction or a lost callback costs real money. Backend Notebook is what I wish I had when I started.",
  } as Text,
  avatar: "/about/avatar.webp",
  links: {
    portfolio: { vi: "https://portfolio.vinhnq.com/vi/", en: "https://portfolio.vinhnq.com/" } as Text,
    cv: { vi: "https://portfolio.vinhnq.com/NguyenQuangVinh_CV_VI.pdf", en: "https://portfolio.vinhnq.com/NguyenQuangVinh_CV_EN.pdf" } as Text,
    github: "https://github.com/Nqvinh7603",
    linkedin: "https://linkedin.com/in/nqvinh76",
    email: "contact@vinhnq.com",
  },
  stats: [
    { value: "3", label: { vi: "năm làm backend", en: "years in backend" } },
    { value: "10", label: { vi: "dự án ngân hàng, fintech, SaaS", en: "banking, fintech and SaaS projects" } },
    { value: "2", label: { vi: "nền tảng đã lên production", en: "platforms shipped to production" } },
    { value: "2025", label: { vi: "Nhân viên tiềm năng nhất", en: "Highest Potential Employee" } },
  ],
  experience: [
    { period: "04/2026 –", company: "Wala-ICT", role: { vi: "Backend Software Engineer", en: "Backend Software Engineer" }, note: { vi: "Kỹ sư backend chính của một SaaS đa tenant: BitBuild, S-Space, Miribom, Thinkware.", en: "Main backend engineer of a multi-tenant SaaS: BitBuild, S-Space, Miribom, Thinkware." } },
    { period: "08/2025 –", company: "Straffico", role: { vi: "Freelance Backend Engineer", en: "Freelance Backend Engineer" }, note: { vi: "Tính năng backend và pipeline release blue-green cho nền tảng quản lý dự án và chi phí xây dựng.", en: "Backend features and a blue-green release pipeline for a construction project and cost platform." } },
    { period: "11/2024 – 03/2026", company: "Unit Technology Corporation", role: { vi: "Backend Software Engineer, R&D", en: "Backend Software Engineer, R&D" }, note: { vi: "Signature Hub, Paperless, Easy Doc, ACH Gateway, JCanary Core. Nhân viên tiềm năng nhất và đội làm việc hiệu quả nhất 2025.", en: "Signature Hub, Paperless, Easy Doc, ACH Gateway, JCanary Core. Highest Potential Employee and Most Productive Team 2025." } },
    { period: "09/2023 – 10/2024", company: "Laptrinhjavaweb", role: { vi: "Backend Developer", en: "Backend Developer" }, note: { vi: "Java, Spring Boot.", en: "Java, Spring Boot." } },
  ],
  // Dự án thật và các bài trên site rút ra từ chính dự án đó.
  projects: [
    { name: "ACH Gateway", logos: ["springboot", "redis"], team: 12, summary: { vi: "Cổng thanh toán liên ngân hàng NAPAS: xử lý lệnh nhận tiền ISO 20022 pacs.008 và đối soát.", en: "NAPAS interbank payment gateway: ISO 20022 pacs.008 inward deposits and reconciliation." }, posts: ["idempotency-kafka-va-ipn-thanh-toan", "thanh-toan-ipn-muon-va-doi-soat", "idempotency-trong-he-thong-phan-tan"] },
    { name: "Signature Hub", logos: ["kafka", "postgresql", "spring"], team: 4, summary: { vi: "Nền tảng ký số tập trung: ký qua HSM, ký từ xa, VNeID; ký và xác thực PDF (PAdES, PKCS#7).", en: "Centralised digital signing: HSM, remote signing and VNeID; PDF signing and validation (PAdES, PKCS#7)." }, posts: ["ma-hoa-hash-va-chu-ky-so", "kafka-dual-write-exactly-once-va-thu-tu", "distributed-transaction-saga-2pc-outbox"] },
    { name: "BitBuild", logos: ["postgresql", "redis", "docker"], team: 4, summary: { vi: "SaaS mua sắm xây dựng đa tenant: kiến trúc hexagonal, idempotency key, advisory lock, GitLab CI.", en: "Multi-tenant construction procurement SaaS: hexagonal architecture, idempotency keys, advisory locks, GitLab CI." }, posts: ["kien-truc-layered-hexagonal-clean", "rest-api-async-job-va-idempotency-key", "redis-distributed-lock-review"] },
    { name: "S-Space", logos: ["mysql", "docker"], team: 5, summary: { vi: "SaaS cho studio pilates, fitness (s-space.co.kr): đối soát callback thanh toán bị mất, migration chạy lại được.", en: "Pilates and fitness studio SaaS (s-space.co.kr): reconciling lost payment callbacks, re-runnable migrations." }, posts: ["tich-hop-api-ben-thu-ba", "thanh-toan-ipn-muon-va-doi-soat", "chien-luoc-deploy-rolling-blue-green-canary"] },
  ],
  skills: [
    { group: { vi: "Xây dựng", en: "Build" }, items: ["Java 17 & 21", "Spring Boot", "Spring Security", "Spring Cloud", "JPA", "MyBatis", "REST"] },
    { group: { vi: "Kết nối", en: "Connect" }, items: ["Kafka", "ISO 20022", "HSM (PKCS#11)", "Toss Payments", "Kakao AlimTalk"] },
    { group: { vi: "Lưu trữ", en: "Store" }, items: ["PostgreSQL", "MySQL", "Oracle", "SQL Server", "Redis"] },
    { group: { vi: "Vận hành", en: "Operate" }, items: ["Docker", "Kubernetes", "Helm", "AWS ECS, EKS, RDS", "GitLab CI", "GitHub Actions", "Prometheus", "Grafana"] },
  ],
} as const;
