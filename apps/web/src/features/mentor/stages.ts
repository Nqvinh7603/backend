import type { TechArtId } from "@/features/interview/tech-logo";
import type { Locale } from "@/lib/i18n";

// Sáu chặng của 12 tuần Mentor 1:1 (23/12/2026). Chỉ nêu chủ đề SteelReed có bài thật; mỗi chặng trỏ tới một trang mở cho khách
// (stages.test.ts kiểm cổng và logo).
// sheet: đoạn hai người cùng xem trên sân khấu. Dòng dài nhất 40 ký tự (vừa điện thoại 390px); hai con trỏ đứng cuối dòng
// mentorAt và youAt (đếm từ 0), nên hai dòng đó tối đa 31 ký tự. Từ dòng outAt trở xuống là kết quả chạy, chữ nhạt hơn.
export type MentorStage = {
  weeks: string;
  // File ở public/icons/logos. Rỗng: chặng không gắn công nghệ nào, vẽ hình hai người nói chuyện.
  logos: readonly string[];
  // Nền nhạt của ô lấy màu hãng theo tên này (techStyle, interview/tech-logo.tsx).
  art: TechArtId | "talk";
  title: string;
  points: readonly string[];
  end: string;
  free: { label: string; path: string };
  sheet: { code: readonly string[]; mark: string; mentorAt: number; youAt: number; outAt?: number; ask: string; answer: string };
};

type Shape = Pick<MentorStage, "weeks" | "logos" | "art"> & Pick<MentorStage["sheet"], "mentorAt" | "youAt" | "outAt"> & { path: string; code?: string; mark?: string };
type Words = { title: string; points: string[]; end: string; free: string; ask: string; answer: string; code?: string; mark?: string };

const SHAPES: readonly Shape[] = [
  {
    weeks: "1–2",
    logos: ["java"],
    art: "java",
    path: "/interview/java-core/",
    code: `class HitCounter {
  private int count;

  void hit() {
    count++;
  }

  int value() {
    return count;
  }
}`,
    mark: "count++",
    mentorAt: 4,
    youAt: 1,
  },
  {
    weeks: "3–4",
    logos: ["postgresql", "hibernate"],
    art: "database",
    path: "/practice/sql/",
    code: `select id, total, created_at
from orders
where user_id = 42
order by created_at desc
limit 20;

Limit
  ->  Sort
        Sort Key: created_at DESC
        ->  Seq Scan on orders
              Filter: (user_id = 42)`,
    mark: "Seq Scan on orders",
    mentorAt: 9,
    youAt: 2,
    outAt: 6,
  },
  {
    weeks: "5–6",
    logos: ["spring-icon", "oauth"],
    art: "spring",
    path: "/practice/sample/review-pr/",
    code: `@GetMapping("/orders/{id}")
OrderDto get(@PathVariable long id) {
  return orders.findById(id)
      .map(OrderDto::of)
      .orElseThrow();
}

GET /orders/123   200
GET /orders/124   200`,
    mark: "findById(id)",
    mentorAt: 2,
    youAt: 8,
    outAt: 7,
  },
  {
    weeks: "7–8",
    logos: ["redis", "kafka-icon"],
    art: "memory",
    path: "/architecture/",
    code: `@KafkaListener(topics = "topup")
void on(TopUp event) {
  wallet.add(event.userId(),
             event.amount());
}

offset 41   topup A17   +50000
offset 42   topup A17   +50000`,
    mark: "wallet.add",
    mentorAt: 2,
    youAt: 7,
    outAt: 6,
  },
  {
    weeks: "9–10",
    logos: ["docker-icon", "aws", "github-actions"],
    art: "devops",
    path: "/practice/sample/aws-labs/",
    code: `FROM maven:3.9-eclipse-temurin-21
WORKDIR /app
COPY . .
RUN mvn -q package
CMD java -jar target/app.jar

=> [3/4] COPY . .             0.4s
=> [4/4] RUN mvn -q package  98.2s`,
    mark: "COPY . .",
    mentorAt: 2,
    youAt: 3,
    outAt: 6,
  },
  { weeks: "11–12", logos: [], art: "talk", path: "/jd/", mentorAt: 4, youAt: 1, outAt: 8 },
];

const WORDS: Record<Locale, readonly Words[]> = {
  vi: [
    {
      title: "Java core, collections, đa luồng",
      points: ["String, equals, hashCode, generics", "List, Map, Set: chọn cái nào, vì sao", "Bên trong HashMap, ConcurrentHashMap", "Race condition, deadlock, thread pool"],
      end: "Đọc một đoạn Java và chỉ ra chỗ sai khi nhiều thread cùng chạy",
      free: "Câu hỏi Java core",
      ask: "Hai thread cùng gọi hit() thì count có đúng không?",
      answer: "Không. count++ là đọc, cộng rồi ghi, nên có lần đếm bị mất. Mình đổi sang AtomicInteger.",
    },
    {
      title: "SQL, transaction, JPA",
      points: ["JOIN, GROUP BY, window function", "Index và cách đọc EXPLAIN", "Isolation level, lock, deadlock", "Lỗi N+1 và lazy loading trong JPA"],
      end: "Tự tìm ra câu SQL chậm và nói được cách sửa",
      free: "Bài SQL chạy ngay trên web",
      ask: "Chỉ lấy 20 đơn, sao phải đọc cả bảng?",
      answer: "Chưa có index. Thêm (user_id, created_at) để lọc và sắp xếp cùng một lần.",
    },
    {
      title: "Spring Boot, REST API, bảo mật",
      points: ["Bean, dependency injection", "Thiết kế REST API, validate, mã lỗi", "@Transactional: khi nào không chạy", "JWT, OAuth2, phân quyền"],
      end: "Có một API đăng nhập được, phân quyền đúng và trả lỗi rõ ràng",
      free: "Tìm lỗi trong một PR",
      ask: "Đơn 124 là của người khác. Sao vẫn trả 200?",
      answer: "Vì chỉ tìm theo id. Phải tìm theo cả người đang đăng nhập, không thấy thì trả 404.",
    },
    {
      title: "Redis, Kafka",
      points: ["Cache-aside, TTL, cache stampede", "Rate limit và khoá phân tán", "Partition, consumer group, offset", "Consumer idempotent, retry, outbox"],
      end: "Vẽ được đường đi của một đơn hàng qua cache, database và Kafka",
      free: "Mô phỏng cache và Kafka",
      ask: "A17 tới hai lần. Ví được cộng mấy lần?",
      answer: "Hai lần. Mình lưu id đã xử lý, gặp lại thì bỏ qua.",
    },
    {
      title: "Test, Docker, CI/CD, AWS",
      points: ["Unit test, Testcontainers", "Dockerfile gọn, Docker Compose", "GitHub Actions: test, build, deploy", "IAM, S3, EC2, load balancer"],
      end: "Có API chạy trên AWS, tự test và deploy mỗi lần push",
      free: "Một bài AWS lab",
      ask: "Sửa một dòng code, sao build lại mất 98 giây?",
      answer: "COPY . . đổi là tải lại mọi thư viện. Mình copy pom.xml và tải thư viện trước.",
    },
    {
      title: "Phỏng vấn thử, CV, JD",
      points: ["Phỏng vấn thử, sửa từng câu trả lời", "CV ghi đúng việc bạn đã làm", "Kể một dự án trong hai phút", "Đọc JD, tìm phần còn thiếu"],
      end: "Có CV đã sửa và danh sách câu cần ôn theo JD bạn định nộp",
      free: "Dán JD, ra lịch ôn",
      ask: "Người phỏng vấn sẽ hỏi đúng dòng này. Redis giữ gì?",
      answer: "Số dư ví, xoá mỗi khi có giao dịch. Mình ghi thẳng điều đó vào CV.",
      code: `Dự án
MiniWallet, ví điện tử cá nhân

- Java 21, Spring Boot, PostgreSQL
- Dùng Redis để tăng hiệu năng
- Dùng Kafka để xử lý bất đồng bộ
- Chạy bằng Docker trên AWS

JD: Redis, Kafka, hệ thống chịu tải`,
      mark: "tăng hiệu năng",
    },
  ],
  en: [
    {
      title: "Java core, collections, threads",
      points: ["String, equals, hashCode, generics", "List, Map, Set: which one and why", "Inside HashMap, ConcurrentHashMap", "Race conditions, deadlocks, pools"],
      end: "Read a piece of Java and point at what breaks when many threads run it",
      free: "Java core questions",
      ask: "Two threads call hit() at once. Is count still right?",
      answer: "No. count++ reads, adds, then writes, so some hits get lost. I'd switch to AtomicInteger.",
    },
    {
      title: "SQL, transactions, JPA",
      points: ["JOIN, GROUP BY, window functions", "Indexes and reading EXPLAIN", "Isolation levels, locks, deadlocks", "N+1 queries, lazy loading in JPA"],
      end: "Find the slow query yourself and say how to fix it",
      free: "SQL exercises that run in the browser",
      ask: "You only want 20 orders. Why read the whole table?",
      answer: "There's no index. (user_id, created_at) filters and sorts in one go.",
    },
    {
      title: "Spring Boot, REST APIs, security",
      points: ["Beans, dependency injection", "REST design, validation, errors", "@Transactional: when it doesn't run", "JWT, OAuth2, permissions"],
      end: "Have an API with sign-in, correct permissions and clear errors",
      free: "Find the bugs in a PR",
      ask: "Order 124 belongs to someone else. Why is it still 200?",
      answer: "It only looks up by id. It has to match the signed-in user too, or return 404.",
    },
    {
      title: "Redis, Kafka",
      points: ["Cache-aside, TTL, cache stampede", "Rate limits and distributed locks", "Partitions, consumer groups, offsets", "Idempotent consumers, retries, outbox"],
      end: "Draw the path of an order through the cache, the database and Kafka",
      free: "Cache and Kafka simulations",
      ask: "A17 arrives twice. How many times is the wallet topped up?",
      answer: "Twice. I'd store the ids already handled and skip repeats.",
    },
    {
      title: "Tests, Docker, CI/CD, AWS",
      points: ["Unit tests, Testcontainers", "A small Dockerfile, Docker Compose", "GitHub Actions: test, build, deploy", "IAM, S3, EC2, load balancers"],
      end: "Have an API on AWS that is tested and deployed on every push",
      free: "One AWS lab",
      ask: "One changed line, and the build takes 98 seconds. Why?",
      answer: "COPY . . changed, so every library downloads again. I'd copy pom.xml and fetch them first.",
    },
    {
      title: "Mock interviews, CV, job ads",
      points: ["Mock interviews, fixing each answer", "A CV that says what you really did", "One project told in two minutes", "Reading a job ad, finding the gaps"],
      end: "Have a reworked CV and a list of questions for the job ad you want",
      free: "Paste a job ad, get a study plan",
      ask: "They'll ask about this exact line. What does Redis hold?",
      answer: "Wallet balances, cleared on every transaction. I'll write that in the CV.",
      code: `Projects
MiniWallet, a personal e-wallet

- Java 21, Spring Boot, PostgreSQL
- Redis for better performance
- Kafka for async processing
- Runs in Docker on AWS

Job ad: Redis, Kafka, high traffic`,
      mark: "better performance",
    },
  ],
};

export function mentorStages(locale: Locale): MentorStage[] {
  return SHAPES.map(({ path, code = "", mark = "", mentorAt, youAt, outAt, ...shape }, index) => {
    const { title, points, end, free, ask, answer, ...own } = WORDS[locale][index];
    return { ...shape, title, points, end, free: { label: free, path }, sheet: { code: (own.code ?? code).split("\n"), mark: own.mark ?? mark, mentorAt, youAt, outAt, ask, answer } };
  });
}
