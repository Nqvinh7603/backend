import { describe, expect, it } from "vitest";
import { MAX_JD_LENGTH, readJd } from "./read-jd";
import { SKILLS } from "./skills";

const ids = (text: string, strength?: "must" | "plus") =>
  readJd(text)
    .skills.filter((skill) => !strength || skill.strength === strength)
    .map((skill) => skill.id);

// Ba tin viết theo đúng dạng hay gặp: tiếng Việt có đầu mục, tiếng Anh có đầu mục, và một khối chữ chép từ mạng xã hội.
const VIETNAMESE = `Java Backend Developer (Middle)
Về công ty
Chúng tôi có hơn 10 năm kinh nghiệm làm sản phẩm Kotlin và React cho khách hàng Nhật.

Mô tả công việc:
- Phát triển các service cho hệ thống thanh toán bằng Java 17, Spring Boot
- Thiết kế API RESTful, tối ưu truy vấn SQL trên PostgreSQL

Yêu cầu:
• Tối thiểu 3 năm kinh nghiệm lập trình Java
• Nắm vững OOP, đa luồng, JPA/Hibernate
• Có kinh nghiệm với Redis, Kafka
• Biết viết unit test (JUnit, Mockito)

Ưu tiên:
• Đã làm việc với Docker, Kubernetes
• Có kiến thức AWS
• Giao tiếp tiếng Anh tốt

Quyền lợi:
• Lương tháng 13, thưởng dự án
• MacBook, Docker training`;

const ENGLISH = `Senior Backend Engineer
About us
We are a fintech with 200 engineers using Python.

Responsibilities
- Design and build microservices with Java and Spring Boot
- Own the CI/CD pipeline (Jenkins, GitLab CI)

Requirements
- 5+ years of experience in backend development
- Strong knowledge of Oracle, MySQL
- Experience with message brokers such as RabbitMQ
- Solid understanding of system design and high traffic systems

Nice to have
- Kubernetes, Terraform
- Experience with Elasticsearch is a plus

Benefits
- 13th month salary
- Free AWS certification`;

const ONE_BLOCK =
  "TUYỂN DỤNG Java dev lương 20-35tr Yêu cầu: • 2 năm kinh nghiệm Java, Spring • Biết MySQL, Redis là lợi thế • Có tư duy tốt Quyền lợi: • Du lịch • Học Kubernetes miễn phí";

describe("readJd: kỹ năng", () => {
  it("Given a Vietnamese JD, Then required and preferred skills are told apart and benefits do not count", () => {
    expect(ids(VIETNAMESE, "must")).toEqual(["java", "oop", "concurrency", "rest", "spring-boot", "jpa", "testing", "sql", "redis", "messaging"]);
    expect(ids(VIETNAMESE, "plus")).toEqual(["docker", "kubernetes", "cloud", "soft-skills"]);
  });

  it("Given an English JD, Then the same rules hold", () => {
    expect(ids(ENGLISH, "must")).toEqual(["java", "spring-boot", "sql", "messaging", "microservices", "system-design", "cicd"]);
    expect(ids(ENGLISH, "plus")).toEqual(["elasticsearch", "kubernetes", "terraform"]);
  });

  it("Given a JD pasted as one block, Then headings and bullets inside the line still count", () => {
    expect(ids(ONE_BLOCK, "must")).toEqual(["java", "spring-boot"]);
    expect(ids(ONE_BLOCK, "plus")).toEqual(["sql", "redis"]);
  });

  it("Given a skill both required and preferred, Then required wins", () => {
    expect(ids("Yêu cầu:\n- Kafka\nƯu tiên:\n- Kafka Streams", "must")).toEqual(["messaging"]);
  });

  it.each([
    ["Spring Security, JWT", ["security"]],
    ["GitHub Actions", ["cicd"]],
    ["GitLab CI/CD", ["cicd"]],
    ["SQL Server", ["sql"]],
    ["Core Java, Java 8+", ["java"]],
    ["JavaScript, TypeScript", []],
    ["RESTful API", ["rest"]],
    ["the rest of the team", []],
    ["REST, gRPC", ["rest", "grpc"]],
    ["high scalability", ["system-design"]],
    ["thiết kế cơ sở dữ liệu", ["data-modeling"]],
    ["hệ thống phân tán, chịu tải cao", ["microservices", "system-design"]],
    ["unit test với JUnit 5", ["testing"]],
    ["Selenium WebDriver", ["automation-testing"]],
    ["triển khai theo mô hình CICD, EventSourcing", ["cicd"]],
    ["Sping Framework", ["spring-boot"]],
    ["unit/integration/contract test và quality gate", ["testing"]],
    ["Ưu tiên ứng viên có kỹ năng áp dụng AI", ["ai"]],
    ["quy trình phát triển phần mềm AI DLC", ["ai"]],
    ["Ai Yêu Miền Bắc hơn chúng tôi?", []],
    ["đáp ứng tiêu chuẩn về hiệu năng, bảo mật", ["security"]],
    ["Tốt nghiệp ngành An toàn thông tin, Bảo mật thông tin", []],
  ])("reads %j", (line, expected) => {
    expect(ids(line)).toEqual(expected);
  });

  it("keeps the product names the JD used", () => {
    const skills = new Map(readJd(ENGLISH).skills.map((skill) => [skill.id, skill]));
    expect(skills.get("sql")?.faces).toEqual(["MySQL", "Oracle"]);
    expect(skills.get("messaging")?.faces).toEqual(["RabbitMQ"]);
    expect(skills.get("cicd")?.faces).toEqual(["Jenkins", "GitLab CI"]);
  });

  it("names technologies the question bank does not cover, except the ones of the company blurb", () => {
    expect(readJd("Requirements\n- Java\n- ReactJS, Node.js").others).toEqual(["React", "Node.js"]);
    // Chỉ nhắc đúng tên có trong tin, không kéo theo cả nhóm.
    expect(readJd("Requirements\n- Java, JSP, html\n- Apache Flink").others).toEqual(["JSP", "HTML", "Flink"]);
    expect(readJd(VIETNAMESE).others).toEqual([]);
  });

  it("Given text without any known skill, Then nothing is found", () => {
    const reading = readJd("Tuyển nhân viên bán hàng, có xe máy, ca tối.");
    expect(reading.skills).toEqual([]);
    expect(reading.hits).toEqual([]);
  });

  it("Given a JD whose skills all sit under an ignored heading, Then they are used rather than nothing", () => {
    expect(ids("Về công ty\nChúng tôi làm Java, Spring Boot, Kafka")).toEqual(["java", "spring-boot", "messaging"]);
  });
});

describe("readJd: chỗ tô", () => {
  it("returns ordered, non-overlapping positions of the exact words", () => {
    const { hits } = readJd(VIETNAMESE);
    for (let index = 1; index < hits.length; index++) expect(hits[index].start).toBeGreaterThanOrEqual(hits[index - 1].end);
    const words = hits.map((hit) => VIETNAMESE.slice(hit.start, hit.end));
    expect(words).toContain("Spring Boot");
    expect(words).toContain("đa luồng");
    expect(words).not.toContain("Kotlin");
  });

  it("colours every mention of a skill the same way", () => {
    const { hits } = readJd("Yêu cầu:\n- Java\nƯu tiên:\n- Java 21");
    expect(new Set(hits.map((hit) => hit.strength))).toEqual(new Set(["must"]));
  });

  it("stops at the length limit and stays fast on hostile input", () => {
    const started = performance.now();
    readJd("a ".repeat(MAX_JD_LENGTH) + "Kafka");
    readJd(`${"-".repeat(8000)} ${"(".repeat(8000)}`);
    readJd("continuous integration ".repeat(900));
    expect(performance.now() - started).toBeLessThan(1500);
  });
});

describe("readJd: cấp độ và tiếng Anh", () => {
  it.each([
    ["Java Backend Developer (Middle)", "middle", "title"],
    ["Tuyển Fresher Java", "junior", "title"],
    ["Junior/Middle Java Developer", "middle", "title"],
    ["Java Developer\nYêu cầu:\n- Từ 1 năm kinh nghiệm", "junior", "years"],
    ["Java Developer\nRequirements\n- 3-5 years of experience", "middle", "years"],
    ["Java Developer\nRequirements\n- At least 6+ years experience", "senior", "years"],
    ["Java Developer\nYêu cầu:\n- Biết Spring", "middle", "default"],
    ["[All level] BackEnd Engineer (Java)\nYêu cầu:\n- Riêng Junior, Fresher (kinh nghiệm dưới 1,5 năm): GPA cao", "middle", "title"],
  ] as const)("%j is %s (%s)", (text, level, from) => {
    const reading = readJd(text);
    expect([reading.level, reading.levelFrom]).toEqual([level, from]);
  });

  it("does not take the age of the company for the years asked", () => {
    const reading = readJd("Java Developer\nVề công ty\nHơn 10 năm kinh nghiệm outsource\nYêu cầu:\n- Java");
    expect(reading.years).toBeNull();
  });

  it("notices when English is asked", () => {
    expect(readJd(VIETNAMESE).needsEnglish).toBe(true);
    expect(readJd("Yêu cầu:\n- Java").needsEnglish).toBe(false);
  });
});

describe("skills.ts", () => {
  it("has unique ids that are safe in a link", () => {
    const all = SKILLS.map((skill) => skill.id);
    expect(new Set(all).size).toBe(all.length);
    for (const id of all) expect(id).toMatch(/^[a-z][a-z-]{1,23}$/);
  });

  // Câu và đầu mục lấy từ tin Java thật trên VietnamWorks và CareerViet (23–24/12/2026).
  it.each([
    ["Từ 3-5 năm Java backend", 3],
    ["Từ 6 năm Java backend", 6],
    ["At least 3 years in software development", 3],
    ["Có kinh nghiệm thực tế tối thiểu 1,5 năm", 1.5],
    ["Tối thiểu 06 năm kinh nghiệm", 6],
    ["5+ years of experience with Java backend", 5],
    ["Kinh nghiệm\n2 năm", 2],
  ])("reads the years in %j", (line, years) => {
    expect(readJd(`Java Developer\nYêu cầu công việc\n${line}\n- Java`).years).toBe(years);
  });

  it("does not take a limit for freshers for the years asked", () => {
    expect(readJd("Java Developer\nYêu cầu\n- Riêng với ứng viên Fresher (kinh nghiệm dưới 1,5 năm): GPA cao").years).toBeNull();
    expect(readJd("Java Developer\nRequirements\n- Freshers with under 2 years of experience are welcome").years).toBeNull();
  });

  it("does not take a commitment or the age of the company for the years asked", () => {
    expect(readJd("Java Developer\nYêu cầu\n- Java\n- Cam kết làm việc tối thiểu 2 năm").years).toBeNull();
    expect(readJd("Về công ty\nHơn 10 năm kinh nghiệm làm phần mềm\nYêu cầu\n- Java").years).toBeNull();
  });

  it("skips the part that sells the company, sub-headings included", () => {
    const { skills } = readJd("Yêu cầu công việc\n- Java\nTại sao bạn sẽ yêu thích làm việc ở đây\n- Được học Kafka\nPhúc lợi\n1. Chính sách thưởng cạnh tranh\n- Thưởng quý\n3. Đào tạo\n- Khoá học Docker, Kubernetes");
    expect(skills.map((skill) => skill.id)).toEqual(["java"]);
  });
});
