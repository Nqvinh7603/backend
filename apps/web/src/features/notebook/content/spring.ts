import type { Notebook } from "../types";

// Sổ tay Spring: container và bean trước, rồi auto-configuration, @Transactional, MVC và Security. Đúng với Spring Boot 3.x/4.x.
// Luật độ dài ở types.ts (test giữ).
export const spring: Notebook = {
  id: "spring",
  title: { vi: "Spring", en: "Spring" },
  summary: {
    vi: "IoC/DI, vòng đời bean, auto-configuration, @Transactional, Spring MVC và Security cơ bản.",
    en: "IoC/DI, the bean lifecycle, auto-configuration, @Transactional, Spring MVC and Security basics.",
  },
  priceVnd: 59_000,
  pages: [
    {
      id: "ioc-di",
      title: { vi: "IoC và DI", en: "IoC and DI" },
      topics: ["spring-boot"],
      blocks: [
        {
          id: "ioc-di",
          title: { vi: "IoC và DI", en: "IoC vs DI" },
          key: {
            vi: "IoC: Spring tạo và nối object; DI là cách nối.",
            en: "IoC: Spring creates and wires objects; DI is how it wires them.",
          },
          hook: {
            vi: "Như gọi món: bạn không tự nấu, bếp mang tới.",
            en: "Like ordering food: you don't cook, the kitchen delivers.",
          },
          points: [
            {
              vi: "Container là `ApplicationContext`, object nó quản lý là bean.",
              en: "The container is the `ApplicationContext`; its objects are beans.",
            },
          ],
        },
        {
          id: "injection-types",
          title: { vi: "Ba kiểu inject", en: "Three ways to inject" },
          key: {
            vi: "Dùng constructor injection: field final, dễ test.",
            en: "Use constructor injection: final fields, easy to test.",
          },
          points: [
            {
              vi: "Một constructor thì không cần `@Autowired`.",
              en: "A single constructor needs no `@Autowired`.",
            },
          ],
          art: {
            kind: "table",
            head: [
              { vi: "Kiểu", en: "Kind" },
              { vi: "Khi nào", en: "When" },
            ],
            rows: [
              [
                "Constructor",
                {
                  vi: "mặc định, phụ thuộc bắt buộc",
                  en: "default, required deps",
                },
              ],
              ["Setter", { vi: "phụ thuộc tuỳ chọn", en: "optional deps" }],
              [
                "Field (@Autowired)",
                {
                  vi: "tránh: giấu phụ thuộc, khó test",
                  en: "avoid: hides deps, hard to test",
                },
              ],
            ],
          },
        },
        {
          id: "component-vs-bean",
          title: "@Component vs @Bean",
          key: {
            vi: "@Component cho class của bạn, @Bean cho class thư viện.",
            en: "@Component for your classes, @Bean for library classes.",
          },
          points: [
            {
              vi: "@Service, @Repository, @Controller đều là @Component.",
              en: "@Service, @Repository, @Controller are all @Component.",
            },
            {
              vi: "@Bean là method, thường đặt trong class @Configuration.",
              en: "@Bean is a method, usually in a @Configuration class.",
            },
          ],
        },
        {
          id: "bean-scopes",
          title: { vi: "Bean scope", en: "Bean scopes" },
          key: {
            vi: "Mặc định singleton: một instance cho mỗi container.",
            en: "Default is singleton: one instance per container.",
          },
          points: [
            {
              vi: "Singleton dùng chung mọi thread: đừng giữ state đổi được.",
              en: "Singletons are shared by threads: keep no mutable state.",
            },
            {
              vi: "Prototype tiêm vào singleton chỉ tạo một lần.",
              en: "A prototype injected into a singleton is created once.",
            },
            {
              vi: "Cần bản mới mỗi lần: `ObjectProvider<T>.getObject()`.",
              en: "Need a fresh one each time: `ObjectProvider<T>.getObject()`.",
            },
          ],
          art: {
            kind: "table",
            head: ["Scope", { vi: "Số bản", en: "Instances" }],
            rows: [
              ["singleton", { vi: "1 / container", en: "1 per container" }],
              ["prototype", { vi: "mỗi lần lấy một bản", en: "new on every lookup" }],
              [
                "request / session",
                {
                  vi: "1 / request, 1 / session",
                  en: "1 per request / session",
                },
              ],
            ],
          },
        },
        {
          id: "qualifier-primary",
          title: {
            vi: "Nhiều bean cùng kiểu",
            en: "Several beans of one type",
          },
          key: {
            vi: "@Primary là mặc định, @Qualifier chọn đích danh.",
            en: "@Primary is the default, @Qualifier picks by name.",
          },
          points: [
            {
              vi: "Thiếu cả hai, tên biến không khớp bean: NoUniqueBeanDefinitionException.",
              en: "Neither, and no bean matches the parameter name: NoUniqueBeanDefinitionException.",
            },
          ],
          hook: {
            vi: "@Qualifier thắng @Primary.",
            en: "@Qualifier beats @Primary.",
          },
        },
        {
          id: "circular",
          title: { vi: "Phụ thuộc vòng", en: "Circular dependencies" },
          key: {
            vi: "A cần B, B cần A: Spring Boot từ chối khởi động.",
            en: "A needs B, B needs A: Spring Boot refuses to start.",
          },
          points: [
            {
              vi: "Cấm mặc định từ Boot 2.6; vòng qua constructor thì luôn lỗi.",
              en: "Banned by default since Boot 2.6; constructor cycles always fail.",
            },
            {
              vi: "Sửa: tách service thứ ba, dùng event; tạm thời `@Lazy`.",
              en: "Fix: extract a third service or use an event; `@Lazy` as a stopgap.",
            },
          ],
        },
      ],
      questions: [
        {
          q: { vi: "IoC và DI khác nhau thế nào?", en: "IoC vs DI?" },
          a: {
            vi: "IoC là nguyên lý giao việc tạo object; DI là cách hiện thực nó.",
            en: "IoC is the principle of handing over creation; DI is how it is done.",
          },
          question: {
            topic: "spring-boot",
            slug: "ioc-vs-dependency-injection-spring",
          },
        },
        {
          q: {
            vi: "Bean singleton có thread-safe không?",
            en: "Is a singleton bean thread-safe?",
          },
          a: {
            vi: "Không tự động; an toàn khi bean không giữ state đổi được.",
            en: "Not by itself; safe only when it holds no mutable state.",
          },
          question: {
            topic: "spring-boot",
            slug: "spring-bean-scopes-singleton-thread-safety",
          },
        },
        {
          q: {
            vi: "Vì sao nên constructor injection?",
            en: "Why prefer constructor injection?",
          },
          a: {
            vi: "Field final, test không cần Spring, lộ phụ thuộc vòng lúc khởi động.",
            en: "Final fields, tests without Spring, cycles fail fast at startup.",
          },
          question: {
            topic: "spring-boot",
            slug: "spring-constructor-injection-circular-dependency",
          },
        },
      ],
      recall: [
        {
          vi: "IoC là nguyên lý, DI là cách làm.",
          en: "IoC is the principle, DI the method.",
        },
        {
          vi: "Ưu tiên constructor injection.",
          en: "Prefer constructor injection.",
        },
        {
          vi: "@Component: class mình. @Bean: class thư viện.",
          en: "@Component: your class. @Bean: library class.",
        },
        {
          vi: "Mặc định singleton, không giữ state.",
          en: "Singleton by default, keep no state.",
        },
        { vi: "@Qualifier thắng @Primary.", en: "@Qualifier beats @Primary." },
        {
          vi: "Phụ thuộc vòng bị cấm từ Boot 2.6.",
          en: "Circular deps banned since Boot 2.6.",
        },
      ],
    },
    {
      id: "bean-lifecycle",
      title: { vi: "Vòng đời bean", en: "Bean lifecycle" },
      topics: ["spring-boot"],
      soon: true,
    },
    {
      id: "auto-configuration",
      title: { vi: "Auto-configuration", en: "Auto-configuration" },
      topics: ["spring-boot"],
      soon: true,
    },
    {
      id: "transactional",
      title: { vi: "@Transactional", en: "@Transactional" },
      topics: ["transactions", "spring-boot"],
      blocks: [
        {
          id: "aop-proxy",
          title: {
            vi: "Proxy: phép màu của Spring",
            en: "Proxies: Spring's magic",
          },
          key: {
            vi: "@Transactional chạy nhờ proxy bọc quanh bean.",
            en: "@Transactional works through a proxy around the bean.",
          },
          points: [
            {
              vi: "Spring Boot mặc định proxy CGLIB (lớp con).",
              en: "Spring Boot defaults to CGLIB (subclass) proxies.",
            },
          ],
          art: {
            kind: "flow",
            steps: ["caller", { vi: "proxy: mở tx", en: "proxy: begin tx" }, { vi: "bean thật", en: "real bean" }, { vi: "proxy: commit", en: "proxy: commit" }],
          },
        },
        {
          id: "self-invocation",
          title: { vi: "Bẫy gọi nội bộ", en: "The self-invocation trap" },
          key: {
            vi: "Gọi `this.method()` bỏ qua proxy: không có transaction.",
            en: "Calling `this.method()` skips the proxy: no transaction.",
          },
          points: [
            {
              vi: "Method private hay final cũng không qua proxy.",
              en: "Private or final methods skip the proxy too.",
            },
            {
              vi: "Sửa: tách sang bean khác hoặc dùng TransactionTemplate.",
              en: "Fix: move it to another bean or use TransactionTemplate.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "public void a() { b(); }",
                note: {
                  vi: "this.b(): không qua proxy",
                  en: "this.b(): no proxy",
                },
              },
              {
                code: "@Transactional public void b() { … }",
                note: { vi: "không có tx!", en: "no tx!" },
              },
            ],
          },
        },
        {
          id: "rollback",
          title: { vi: "Khi nào rollback", en: "When it rolls back" },
          key: {
            vi: "Mặc định chỉ rollback khi RuntimeException hoặc Error.",
            en: "By default it rolls back only on RuntimeException or Error.",
          },
          points: [
            {
              vi: "Checked exception vẫn commit; cần thì `rollbackFor = Exception.class`.",
              en: "A checked exception still commits; use `rollbackFor = Exception.class`.",
            },
            {
              vi: "Tự catch lỗi trong cùng method: tx vẫn commit.",
              en: "Catch it inside the same method: the tx still commits.",
            },
            {
              vi: "Bean @Transactional bên trong ném lỗi, ngoài catch: UnexpectedRollbackException.",
              en: "Inner @Transactional bean throws, outer catches: UnexpectedRollbackException.",
            },
          ],
        },
        {
          id: "propagation",
          title: "Propagation",
          key: {
            vi: "REQUIRED dùng chung tx; REQUIRES_NEW mở tx riêng.",
            en: "REQUIRED joins the tx; REQUIRES_NEW opens its own.",
          },
          points: [],
          art: {
            kind: "table",
            head: [
              { vi: "Kiểu", en: "Kind" },
              { vi: "Làm gì", en: "Does" },
            ],
            rows: [
              [
                "REQUIRED",
                {
                  vi: "mặc định: có thì dùng, chưa có thì tạo",
                  en: "default: join or create",
                },
              ],
              [
                "REQUIRES_NEW",
                {
                  vi: "treo tx ngoài, commit riêng (log audit)",
                  en: "suspend outer, commit alone (audit log)",
                },
              ],
              [
                "NESTED",
                {
                  vi: "savepoint trong cùng tx",
                  en: "savepoint in the same tx",
                },
              ],
            ],
          },
        },
        {
          id: "where",
          title: {
            vi: "Đặt @Transactional ở đâu",
            en: "Where to put @Transactional",
          },
          key: {
            vi: "Đặt ở method public của tầng service.",
            en: "Put it on public methods of the service layer.",
          },
          hook: {
            vi: "Một use case = một transaction.",
            en: "One use case = one transaction.",
          },
          points: [
            {
              vi: "Chỉ đọc: `readOnly = true`, Hibernate bỏ flush và dirty checking.",
              en: "Read-only: `readOnly = true`; Hibernate skips flush and dirty checking.",
            },
            {
              vi: "Đừng gọi HTTP chậm bên trong transaction.",
              en: "Don't make slow HTTP calls inside a transaction.",
            },
          ],
        },
      ],
      questions: [
        {
          q: {
            vi: "Sao @Transactional không chạy khi gọi nội bộ?",
            en: "Why does @Transactional fail on self-calls?",
          },
          a: {
            vi: "Gọi qua `this` không đi qua proxy nên không ai mở transaction.",
            en: "A call through `this` bypasses the proxy, so nobody opens a transaction.",
          },
          question: {
            topic: "transactions",
            slug: "transactional-self-invocation-rollback-rules",
          },
        },
        {
          q: {
            vi: "REQUIRES_NEW và NESTED khác nhau thế nào?",
            en: "REQUIRES_NEW vs NESTED?",
          },
          a: {
            vi: "REQUIRES_NEW là tx riêng commit độc lập; NESTED là savepoint trong tx ngoài.",
            en: "REQUIRES_NEW is a separate tx; NESTED is a savepoint inside the outer one.",
          },
          question: {
            topic: "transactions",
            slug: "transactional-propagation-requires-new-nested",
          },
        },
        {
          q: {
            vi: "JDK dynamic proxy và CGLIB khác nhau thế nào?",
            en: "JDK dynamic proxy vs CGLIB?",
          },
          a: {
            vi: "JDK proxy theo interface; CGLIB tạo lớp con, không bọc được final.",
            en: "JDK proxies need an interface; CGLIB subclasses and cannot wrap final.",
          },
          question: {
            topic: "spring-boot",
            slug: "spring-jdk-dynamic-proxy-vs-cglib",
          },
        },
      ],
      recall: [
        {
          vi: "@Transactional chạy qua proxy.",
          en: "@Transactional runs through a proxy.",
        },
        {
          vi: "Gọi this.method() bỏ qua proxy.",
          en: "this.method() skips the proxy.",
        },
        {
          vi: "Checked exception mặc định vẫn commit.",
          en: "Checked exceptions commit by default.",
        },
        {
          vi: "REQUIRES_NEW: transaction riêng, commit riêng.",
          en: "REQUIRES_NEW: its own transaction and commit.",
        },
        {
          vi: "Đặt ở method public tầng service.",
          en: "Put it on public service methods.",
        },
      ],
    },
    {
      id: "mvc-security",
      title: { vi: "Spring MVC và Security", en: "Spring MVC and Security" },
      topics: ["web-api", "security"],
      soon: true,
    },
  ],
};
