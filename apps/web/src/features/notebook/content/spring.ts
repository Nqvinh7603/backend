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
      blocks: [
        {
          id: "steps",
          title: { vi: "Các bước", en: "The steps" },
          key: {
            vi: "Bean đi: tạo → inject → init → bọc proxy → dùng → destroy.",
            en: "A bean goes: create → inject → init → proxy → use → destroy.",
          },
          hook: {
            vi: "Như đóng xe: khung → lắp đồ → kiểm tra → sơn logo → giao.",
            en: "Like building a car: chassis → parts → inspection → badge → delivery.",
          },
          points: [],
          art: {
            kind: "flow",
            steps: [
              "constructor",
              "inject",
              "@PostConstruct",
              { vi: "AOP proxy", en: "AOP proxy" },
              { vi: "sẵn sàng", en: "ready" },
              "@PreDestroy",
            ],
          },
        },
        {
          id: "init-hooks",
          title: { vi: "Ba cách init", en: "Three init hooks" },
          key: {
            vi: "Thứ tự: @PostConstruct → afterPropertiesSet → initMethod.",
            en: "Order: @PostConstruct → afterPropertiesSet → initMethod.",
          },
          points: [
            {
              vi: "Nên dùng @PostConstruct (`jakarta.annotation`), không buộc vào Spring.",
              en: "Prefer @PostConstruct (`jakarta.annotation`): no Spring coupling.",
            },
          ],
          art: {
            kind: "table",
            head: [
              { vi: "Cách", en: "Hook" },
              { vi: "Khai ở", en: "Declared on" },
            ],
            rows: [
              ["@PostConstruct", { vi: "method của bean", en: "a bean method" }],
              ["InitializingBean.afterPropertiesSet()", { vi: "implement interface Spring", en: "a Spring interface" }],
              ["@Bean(initMethod = \"init\")", { vi: "class thư viện, không sửa được", en: "library classes you can't edit" }],
            ],
          },
        },
        {
          id: "postconstruct-trap",
          title: { vi: "Bẫy @PostConstruct", en: "The @PostConstruct trap" },
          key: {
            vi: "@PostConstruct chạy trên object gốc, trước khi có proxy.",
            en: "@PostConstruct runs on the raw object, before the proxy exists.",
          },
          points: [
            {
              vi: "Gọi method @Transactional ở đây: không có transaction.",
              en: "Call a @Transactional method here: no transaction.",
            },
            {
              vi: "Việc nặng lúc khởi động: ApplicationRunner hoặc ApplicationReadyEvent.",
              en: "Heavy startup work: ApplicationRunner or ApplicationReadyEvent.",
            },
          ],
        },
        {
          id: "post-processors",
          title: "BeanPostProcessor vs BeanFactoryPostProcessor",
          key: {
            vi: "BFPP sửa định nghĩa bean; BPP sửa từng object bean.",
            en: "A BFPP edits bean definitions; a BPP edits each bean object.",
          },
          hook: {
            vi: "BFPP sửa bản vẽ, BPP sửa sản phẩm.",
            en: "BFPP edits the blueprint, BPP edits the product.",
          },
          points: [
            {
              vi: "Khai báo BFPP bằng @Bean: method phải `static`.",
              en: "Declare a BFPP with @Bean: make the method `static`.",
            },
          ],
          art: {
            kind: "table",
            head: ["", { vi: "Chạy khi", en: "Runs" }, { vi: "Ví dụ", en: "Example" }],
            rows: [
              ["BFPP", { vi: "trước khi tạo bean", en: "before beans exist" }, { vi: "thay `${...}` bằng giá trị", en: "resolves `${...}`" }],
              ["BPP", { vi: "quanh init từng bean", en: "around each bean's init" }, { vi: "tạo proxy @Transactional, @Async", en: "creates @Transactional, @Async proxies" }],
            ],
          },
        },
        {
          id: "eager-lazy",
          title: { vi: "Tạo sớm hay lười", en: "Eager or lazy" },
          key: {
            vi: "Singleton tạo sẵn lúc khởi động: cấu hình sai lộ ngay.",
            en: "Singletons are created at startup: bad config fails fast.",
          },
          points: [
            {
              vi: "`@Lazy`: chỉ tạo khi được dùng lần đầu.",
              en: "`@Lazy`: created on first use only.",
            },
            {
              vi: "`spring.main.lazy-initialization=true`: khởi động nhanh, lỗi lộ muộn.",
              en: "`spring.main.lazy-initialization=true`: faster startup, errors surface later.",
            },
          ],
        },
        {
          id: "destroy",
          title: { vi: "Dọn dẹp khi tắt", en: "Cleanup on shutdown" },
          key: {
            vi: "@PreDestroy chạy khi context đóng, với singleton.",
            en: "@PreDestroy runs when the context closes, for singletons.",
          },
          points: [
            {
              vi: "Prototype: Spring không gọi destroy, bạn tự dọn.",
              en: "Prototype: Spring never calls destroy; clean up yourself.",
            },
            {
              vi: "@Bean tự gọi `close()` hoặc `shutdown()` nếu class có.",
              en: "@Bean calls `close()` or `shutdown()` automatically if present.",
            },
            {
              vi: "Boot 3.4+: mặc định graceful shutdown, chờ request đang chạy.",
              en: "Boot 3.4+: graceful shutdown by default, waits for in-flight requests.",
            },
          ],
        },
      ],
      questions: [
        {
          q: { vi: "Vòng đời bean gồm những bước nào?", en: "What are the steps of a bean's lifecycle?" },
          a: {
            vi: "Tạo, inject, @PostConstruct, BPP bọc proxy, dùng, @PreDestroy khi đóng.",
            en: "Create, inject, @PostConstruct, BPP wraps a proxy, use, @PreDestroy on close.",
          },
          question: { topic: "spring-boot", slug: "spring-bean-lifecycle-beanpostprocessor" },
        },
        {
          q: {
            vi: "Gọi method @Transactional trong @PostConstruct có transaction không?",
            en: "Does a @Transactional call in @PostConstruct get a transaction?",
          },
          a: {
            vi: "Không: proxy chưa có, và gọi qua `this` cũng bỏ qua proxy.",
            en: "No: the proxy doesn't exist yet, and a `this` call skips it anyway.",
          },
        },
      ],
      recall: [
        { vi: "Tạo → inject → init → proxy → destroy.", en: "Create → inject → init → proxy → destroy." },
        { vi: "Proxy sinh sau @PostConstruct.", en: "The proxy comes after @PostConstruct." },
        { vi: "BFPP sửa bản vẽ, BPP sửa sản phẩm.", en: "BFPP edits blueprints, BPP edits products." },
        { vi: "Việc nặng lúc khởi động: ApplicationRunner.", en: "Heavy startup work: ApplicationRunner." },
        { vi: "Prototype không được gọi @PreDestroy.", en: "Prototypes never get @PreDestroy." },
      ],
    },
    {
      id: "auto-configuration",
      title: { vi: "Auto-configuration", en: "Auto-configuration" },
      topics: ["spring-boot"],
      blocks: [
        {
          id: "spring-boot-application",
          title: "@SpringBootApplication",
          key: {
            vi: "@SpringBootApplication gộp ba annotation làm một.",
            en: "@SpringBootApplication bundles three annotations into one.",
          },
          points: [
            {
              vi: "Quét từ package của class main trở xuống.",
              en: "Scans from the main class's package downwards.",
            },
          ],
          art: {
            kind: "table",
            head: ["Annotation", { vi: "Làm gì", en: "Does" }],
            rows: [
              ["@SpringBootConfiguration", { vi: "class này là @Configuration", en: "this class is a @Configuration" }],
              ["@EnableAutoConfiguration", { vi: "bật auto-config", en: "turns on auto-config" }],
              ["@ComponentScan", { vi: "tìm @Component trong package", en: "finds @Component classes" }],
            ],
          },
        },
        {
          id: "how-it-loads",
          title: { vi: "Boot tìm auto-config ở đâu", en: "Where Boot finds auto-configs" },
          key: {
            vi: "Boot đọc danh sách class trong file `AutoConfiguration.imports`, rồi lọc bằng @Conditional.",
            en: "Boot reads class names from `AutoConfiguration.imports`, then filters them by @Conditional.",
          },
          points: [
            {
              vi: "Từ Boot 3, `spring.factories` không còn khai auto-config.",
              en: "Since Boot 3, `spring.factories` no longer lists auto-configs.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              "@EnableAutoConfiguration",
              "META-INF/spring/…AutoConfiguration.imports",
              "@Conditional",
              { vi: "tạo bean", en: "beans" },
            ],
          },
        },
        {
          id: "conditions",
          title: { vi: "Các điều kiện hay gặp", en: "Common conditions" },
          key: {
            vi: "Auto-config chỉ chạy khi mọi điều kiện @Conditional đúng.",
            en: "An auto-config applies only when all its @Conditional checks pass.",
          },
          points: [],
          art: {
            kind: "table",
            head: ["Annotation", { vi: "Đúng khi", en: "True when" }],
            rows: [
              ["@ConditionalOnClass", { vi: "class có trên classpath", en: "the class is on the classpath" }],
              ["@ConditionalOnMissingBean", { vi: "bạn chưa khai bean đó", en: "you haven't defined that bean" }],
              ["@ConditionalOnProperty", { vi: "property có và khác false", en: "the property is set (not false)" }],
            ],
          },
        },
        {
          id: "back-off",
          title: { vi: "Bạn ghi đè, Boot lùi", en: "You override, Boot backs off" },
          key: {
            vi: "Bạn khai bean cùng kiểu: auto-config lùi nhờ @ConditionalOnMissingBean.",
            en: "Define a bean of that type: the auto-config backs off via @ConditionalOnMissingBean.",
          },
          hook: {
            vi: "Boot dọn bàn sẵn, bạn bày lại món nào thì món đó của bạn.",
            en: "Boot sets the table; any dish you bring replaces its own.",
          },
          points: [
            {
              vi: "Tắt hẳn: `@SpringBootApplication(exclude = X.class)`.",
              en: "Turn one off: `@SpringBootApplication(exclude = X.class)`.",
            },
          ],
        },
        {
          id: "starters",
          title: "Starter",
          key: {
            vi: "Starter là gói dependency; jar có trên classpath thì điều kiện đúng.",
            en: "A starter is a dependency bundle; its jars on the classpath make conditions pass.",
          },
          points: [
            {
              vi: "Starter web kéo Spring MVC, Jackson, Tomcat nhúng.",
              en: "The web starter pulls in Spring MVC, Jackson, embedded Tomcat.",
            },
            {
              vi: "Version do Boot quản lý, không ghi tay.",
              en: "Boot manages the versions; don't pin them by hand.",
            },
          ],
        },
        {
          id: "properties",
          title: { vi: "Thứ tự property", en: "Property precedence" },
          key: {
            vi: "Nguồn ở trên thắng: dòng lệnh > biến môi trường > file yml.",
            en: "Higher sources win: command line > environment variables > yml files.",
          },
          points: [
            {
              vi: "Gom property vào record có kiểu: `@ConfigurationProperties`.",
              en: "Bind properties to a typed record: `@ConfigurationProperties`.",
            },
          ],
          art: {
            kind: "layers",
            items: [
              { label: "--server.port=9090", note: { vi: "tham số dòng lệnh", en: "command-line argument" } },
              { label: "SERVER_PORT=9090", note: { vi: "biến môi trường", en: "environment variable" } },
              { label: "application-prod.yml", note: { vi: "file theo profile", en: "profile file" } },
              { label: "application.yml", note: { vi: "file mặc định", en: "default file" } },
            ],
          },
        },
        {
          id: "debug",
          title: { vi: "Vì sao bean bật / tắt", en: "Why a bean is on or off" },
          key: {
            vi: "Chạy với `--debug` để xem báo cáo điều kiện.",
            en: "Run with `--debug` to see the conditions report.",
          },
          points: [
            {
              vi: "App đang chạy: Actuator `/actuator/conditions`.",
              en: "A running app: Actuator `/actuator/conditions`.",
            },
          ],
        },
        {
          id: "custom-starter",
          title: { vi: "Tự viết auto-config", en: "Writing your own auto-config" },
          key: {
            vi: "Class @AutoConfiguration + một dòng trong file imports.",
            en: "An @AutoConfiguration class + one line in the imports file.",
          },
          points: [
            {
              vi: "Luôn để @ConditionalOnMissingBean cho người dùng ghi đè.",
              en: "Always add @ConditionalOnMissingBean so users can override.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "@AutoConfiguration @ConditionalOnClass(Foo.class)" },
              { code: "class FooAutoConfiguration {" },
              { code: "  @Bean @ConditionalOnMissingBean Foo foo() { return new Foo(); } }" },
            ],
          },
        },
      ],
      questions: [
        {
          q: { vi: "Auto-configuration hoạt động thế nào?", en: "How does auto-configuration work?" },
          a: {
            vi: "Đọc danh sách trong file imports, lọc bằng @Conditional, bean của bạn thắng.",
            en: "Read the imports list, filter by @Conditional; your own beans win.",
          },
          question: { topic: "spring-boot", slug: "spring-boot-auto-configuration-how-it-works" },
        },
        {
          q: { vi: "@SpringBootApplication gồm những gì?", en: "What is inside @SpringBootApplication?" },
          a: {
            vi: "@SpringBootConfiguration, @EnableAutoConfiguration, @ComponentScan.",
            en: "@SpringBootConfiguration, @EnableAutoConfiguration, @ComponentScan.",
          },
          question: { topic: "spring-boot", slug: "springbootapplication-and-starters" },
        },
        {
          q: { vi: "Cùng property ở nhiều nơi thì nơi nào thắng?", en: "Same property in many places: which wins?" },
          a: {
            vi: "Dòng lệnh, rồi biến môi trường, rồi file profile, cuối là file mặc định.",
            en: "Command line, then environment variables, then profile files, then the default file.",
          },
          question: { topic: "spring-boot", slug: "spring-boot-property-precedence-configurationproperties" },
        },
      ],
      recall: [
        { vi: "@SpringBootApplication gộp ba annotation.", en: "@SpringBootApplication bundles three annotations." },
        { vi: "Danh sách auto-config: file AutoConfiguration.imports.", en: "Auto-config list: AutoConfiguration.imports." },
        { vi: "@Conditional đúng thì mới tạo bean.", en: "Beans only when @Conditional passes." },
        { vi: "Bean của bạn thắng bean của Boot.", en: "Your bean beats Boot's bean." },
        { vi: "Dòng lệnh > env > yml.", en: "Command line > env > yml." },
        { vi: "Gỡ rối: --debug xem báo cáo điều kiện.", en: "Debug: --debug shows the conditions report." },
      ],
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
      blocks: [
        {
          id: "request-flow",
          title: { vi: "Đường đi của request", en: "How a request flows" },
          key: {
            vi: "Mọi request qua filter, rồi DispatcherServlet chia tới controller.",
            en: "Every request passes the filters, then DispatcherServlet routes it to a controller.",
          },
          points: [
            {
              vi: "Object trả về thành JSON nhờ HttpMessageConverter (Jackson).",
              en: "The returned object becomes JSON via an HttpMessageConverter (Jackson).",
            },
          ],
          art: {
            kind: "flow",
            steps: ["Filter", "DispatcherServlet", "HandlerMapping", "Interceptor", "Controller", "JSON"],
          },
        },
        {
          id: "binding",
          title: { vi: "Lấy dữ liệu từ request", en: "Reading the request" },
          key: {
            vi: "@RestController = @Controller + @ResponseBody: trả thẳng JSON.",
            en: "@RestController = @Controller + @ResponseBody: returns JSON directly.",
          },
          points: [],
          art: {
            kind: "table",
            head: ["Annotation", { vi: "Lấy từ", en: "Reads" }],
            rows: [
              ["@PathVariable", "/users/{id}"],
              ["@RequestParam", "?page=2"],
              ["@RequestBody", { vi: "body JSON → object", en: "JSON body → object" }],
              ["@Valid", { vi: "kiểm DTO; sai thì 400", en: "validates the DTO; 400 if invalid" }],
            ],
          },
        },
        {
          id: "errors",
          title: { vi: "Xử lý lỗi một chỗ", en: "Errors in one place" },
          key: {
            vi: "@RestControllerAdvice gom xử lý lỗi của mọi controller.",
            en: "@RestControllerAdvice handles errors for every controller in one place.",
          },
          points: [
            {
              vi: "Trả `ProblemDetail` (RFC 9457) cho format lỗi chuẩn.",
              en: "Return `ProblemDetail` (RFC 9457) for a standard error format.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "@ExceptionHandler(NotFoundException.class)" },
              {
                code: "ProblemDetail notFound(NotFoundException e) {",
                note: { vi: "→ 404 JSON", en: "→ 404 JSON" },
              },
              { code: "  return ProblemDetail.forStatus(404); }" },
            ],
          },
        },
        {
          id: "filter-vs-interceptor",
          title: "Filter vs Interceptor",
          key: {
            vi: "Filter thuộc Servlet, chạy trước; Interceptor thuộc Spring MVC, quanh controller.",
            en: "A Filter belongs to Servlet and runs first; an Interceptor belongs to Spring MVC, around the controller.",
          },
          hook: {
            vi: "Filter là bảo vệ cổng toà nhà, Interceptor là lễ tân từng tầng.",
            en: "A Filter is the building's guard; an Interceptor is the floor receptionist.",
          },
          points: [],
          art: {
            kind: "table",
            head: ["", "Filter", "Interceptor"],
            rows: [
              [{ vi: "Thấy", en: "Sees" }, { vi: "mọi request vào app", en: "every request to the app" }, { vi: "request qua DispatcherServlet", en: "requests via DispatcherServlet" }],
              [{ vi: "Biết handler", en: "Knows the handler" }, { vi: "không", en: "no" }, { vi: "có", en: "yes" }],
              [{ vi: "Dùng cho", en: "Use for" }, { vi: "security, CORS, log", en: "security, CORS, logging" }, { vi: "kiểm theo controller", en: "per-controller checks" }],
            ],
          },
        },
        {
          id: "threads",
          title: { vi: "Mỗi request một thread", en: "One thread per request" },
          key: {
            vi: "Tomcat cấp mỗi request một thread, mặc định tối đa 200.",
            en: "Tomcat gives each request a thread, 200 at most by default.",
          },
          points: [
            {
              vi: "Gọi chậm (DB, HTTP) giữ thread: hết thread thì request xếp hàng.",
              en: "Slow calls (DB, HTTP) hold the thread; when none are left, requests queue.",
            },
            {
              vi: "Java 21+: `spring.threads.virtual.enabled=true` dùng virtual thread.",
              en: "Java 21+: `spring.threads.virtual.enabled=true` uses virtual threads.",
            },
          ],
        },
        {
          id: "security-chain",
          title: { vi: "Spring Security là chuỗi filter", en: "Spring Security is a filter chain" },
          key: {
            vi: "Security chặn request ở tầng filter, trước khi tới DispatcherServlet.",
            en: "Security stops requests at the filter layer, before DispatcherServlet.",
          },
          points: [
            {
              vi: "401: chưa xác thực. 403: đã xác thực, thiếu quyền.",
              en: "401: not authenticated. 403: authenticated, not allowed.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "http.authorizeHttpRequests(a -> a" },
              { code: '  .requestMatchers("/admin/**").hasRole("ADMIN")' },
              {
                code: "  .anyRequest().authenticated());",
                note: { vi: "luật trên cùng khớp trước", en: "first matching rule wins" },
              },
            ],
          },
        },
        {
          id: "jwt-stateless",
          title: { vi: "API dùng JWT", en: "APIs with JWT" },
          key: {
            vi: "API JWT là stateless: không session, mỗi request tự mang token.",
            en: "A JWT API is stateless: no session, every request carries its token.",
          },
          points: [
            {
              vi: "Mặc định kiểm chữ ký, `exp`; tự cấu hình thêm `iss`, `aud`.",
              en: "Checks signature and `exp` by default; configure `iss`, `aud` yourself.",
            },
            {
              vi: "Tắt CSRF chỉ an toàn khi token không nằm trong cookie.",
              en: "Disabling CSRF is safe only when the token is not in a cookie.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "http.oauth2ResourceServer(o -> o.jwt(Customizer.withDefaults()))" },
              { code: "    .sessionManagement(s -> s.sessionCreationPolicy(STATELESS));" },
            ],
          },
        },
        {
          id: "passwords",
          title: { vi: "Lưu mật khẩu", en: "Storing passwords" },
          key: {
            vi: "Băm mật khẩu bằng BCrypt hoặc Argon2, không bao giờ mã hoá hai chiều.",
            en: "Hash passwords with BCrypt or Argon2; never encrypt them reversibly.",
          },
          points: [
            {
              vi: "Hàm băm chậm có muối: dò từ điển rất tốn.",
              en: "A slow, salted hash makes dictionary attacks expensive.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "PasswordEncoderFactories.createDelegatingPasswordEncoder()",
                note: { vi: "lưu dạng {bcrypt}$2a$...", en: "stores {bcrypt}$2a$..." },
              },
            ],
          },
        },
      ],
      questions: [
        {
          q: { vi: "Request đi qua Spring MVC thế nào?", en: "How does a request flow through Spring MVC?" },
          a: {
            vi: "Filter → DispatcherServlet → HandlerMapping → Interceptor → Controller → converter ra JSON.",
            en: "Filter → DispatcherServlet → HandlerMapping → Interceptor → Controller → converter to JSON.",
          },
          question: { topic: "spring-boot", slug: "spring-mvc-dispatcherservlet-request-flow" },
        },
        {
          q: { vi: "Filter và HandlerInterceptor khác nhau thế nào?", en: "Filter vs HandlerInterceptor?" },
          a: {
            vi: "Filter của Servlet, chạy trước, thấy mọi request; Interceptor biết controller nào.",
            en: "A Filter is Servlet-level, runs first, sees everything; an Interceptor knows the controller.",
          },
          question: { topic: "spring-boot", slug: "servlet-filter-vs-handlerinterceptor" },
        },
        {
          q: { vi: "401 và 403 khác nhau thế nào?", en: "401 vs 403?" },
          a: {
            vi: "401: chưa biết bạn là ai. 403: biết rồi nhưng không cho.",
            en: "401: we don't know who you are. 403: we know, and the answer is no.",
          },
          question: { topic: "security", slug: "authentication-vs-authorization-401-403" },
        },
      ],
      recall: [
        { vi: "Filter → DispatcherServlet → Controller → JSON.", en: "Filter → DispatcherServlet → Controller → JSON." },
        { vi: "@RestController = @Controller + @ResponseBody.", en: "@RestController = @Controller + @ResponseBody." },
        { vi: "Lỗi gom ở @RestControllerAdvice.", en: "Errors go to @RestControllerAdvice." },
        { vi: "Security chạy ở tầng filter.", en: "Security runs at the filter layer." },
        { vi: "401 chưa xác thực, 403 thiếu quyền.", en: "401 unauthenticated, 403 forbidden." },
        { vi: "Mật khẩu: BCrypt hoặc Argon2.", en: "Passwords: BCrypt or Argon2." },
      ],
    },
  ],
};
