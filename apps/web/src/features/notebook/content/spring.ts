import type { Notebook } from "../types";

// Sổ tay Spring: container và bean trước, rồi auto-configuration, @Transactional, MVC và Security, JPA entity, viết test. Đúng với Spring Boot 4.2 (12/2026).
// Luật độ dài ở types.ts (test giữ).
export const spring: Notebook = {
  id: "spring",
  title: { vi: "Spring", en: "Spring" },
  summary: {
    vi: "IoC/DI, vòng đời bean, auto-configuration, @Transactional, Spring MVC, Security, JPA entity và viết test.",
    en: "IoC/DI, the bean lifecycle, auto-configuration, @Transactional, Spring MVC, Security, JPA entities and testing.",
  },
  priceVnd: 19_000,
  pages: [
    {
      id: "ioc-di",
      title: { vi: "IoC, DI và Spring bean", en: "IoC, DI and Spring beans" },
      topics: ["spring-boot"],
      picture: "spring",
      blocks: [
        {
          id: "ioc-di",
          title: {
            vi: "Inversion of Control và Dependency Injection",
            en: "Inversion of Control and Dependency Injection",
          },
          key: {
            vi: "IoC là giao việc tạo object cho Spring, DI là cách Spring truyền phụ thuộc.",
            en: "IoC means Spring creates your objects; DI is how Spring passes them their dependencies.",
          },
          hook: {
            vi: "Lỗi hay gặp: tự `new` một service rồi gặp NullPointerException, vì Spring không inject vào object đó.",
            en: "Common mistake: you `new` a service yourself and get a NullPointerException, because Spring never injected into that object.",
          },
          points: [
            {
              vi: "Container là `ApplicationContext`, object do nó quản lý gọi là bean.",
              en: "The container is the `ApplicationContext`; the objects it manages are called beans.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: { vi: "Class tự `new` phụ thuộc", en: "The class calls `new` itself" },
                items: [
                  "`repo = new OrderRepository()`",
                  { vi: "Class tự chọn và tự tạo phụ thuộc", en: "The class picks and creates its dependency" },
                  { vi: "Test khó thay bằng mock", en: "Hard to swap for a mock in tests" },
                ],
              },
              {
                name: { vi: "Spring inject phụ thuộc", en: "Spring injects it" },
                items: [
                  "`new OrderService(repo)`",
                  { vi: "Spring tạo repository rồi truyền vào constructor", en: "Spring creates the repository and passes it in" },
                  { vi: "Test chỉ cần truyền mock vào", en: "A test just passes a mock in" },
                ],
              },
            ],
          },
          wide: true,
        },
        {
          id: "injection-types",
          title: {
            vi: "Constructor, setter và field injection",
            en: "Constructor, setter and field injection",
          },
          key: {
            vi: "Nên dùng constructor injection vì field để được final và test không cần Spring.",
            en: "Prefer constructor injection: fields can be final and tests don't need Spring.",
          },
          points: [
            {
              vi: "Class chỉ có một constructor thì không cần ghi `@Autowired`.",
              en: "A class with a single constructor doesn't need `@Autowired`.",
            },
            {
              vi: "Constructor có quá nhiều tham số là dấu hiệu nên tách class.",
              en: "Too many constructor parameters is a sign the class should be split.",
            },
          ],
          art: {
            kind: "layers",
            items: [
              { label: "Constructor", note: { vi: "nên dùng mặc định, cho phụ thuộc bắt buộc", en: "the default choice, for required dependencies" } },
              { label: "Setter", note: { vi: "phụ thuộc không bắt buộc", en: "optional dependencies" } },
              { label: "Field (`@Autowired`)", note: { vi: "nên tránh: khó thấy phụ thuộc, khó test", en: "avoid: hidden dependencies, harder tests" } },
            ],
          },
        },
        {
          id: "component-vs-bean",
          title: {
            vi: "Khai báo bean bằng @Component và @Bean",
            en: "Declaring beans with @Component and @Bean",
          },
          key: {
            vi: "Dùng @Component cho class mình viết, dùng @Bean cho class của thư viện.",
            en: "Use @Component for classes you write and @Bean for classes from a library.",
          },
          points: [],
          art: {
            kind: "tree",
            root: {
              label: "@Component",
              children: [
                { label: "@Service", note: { vi: "lớp nghiệp vụ", en: "business logic" } },
                { label: "@Repository", note: { vi: "đổi lỗi database thành `DataAccessException`", en: "turns database errors into `DataAccessException`" } },
                { label: "@Controller", note: { vi: "nhận HTTP request", en: "handles HTTP requests" } },
                {
                  label: "@Configuration",
                  children: [{ label: "@Bean", note: { vi: "đặt trên method, tạo object của thư viện", en: "on a method that creates a library object" } }],
                },
              ],
            },
          },
        },
        {
          id: "bean-scopes",
          title: {
            vi: "Bean scope: singleton, prototype, request, session",
            en: "Bean scopes: singleton, prototype, request, session",
          },
          key: {
            vi: "Bean mặc định là singleton, mỗi container chỉ tạo một instance dùng chung.",
            en: "Beans are singletons by default: each container creates one shared instance.",
          },
          points: [
            {
              vi: "Nhiều thread dùng chung singleton, nên đừng giữ state thay đổi được.",
              en: "Many threads share a singleton, so keep no mutable state in it.",
            },
            {
              vi: "Prototype inject vào singleton chỉ được tạo một lần.",
              en: "A prototype injected into a singleton is created only once.",
            },
            {
              vi: "Muốn bản mới mỗi lần gọi thì dùng `ObjectProvider<T>.getObject()`.",
              en: "To get a new instance on each call, use `ObjectProvider<T>.getObject()`.",
            },
          ],
          art: {
            kind: "slots",
            rows: [
              { label: "singleton", items: [{ vi: "bean 1, cả ứng dụng dùng chung", en: "bean 1, shared by the whole app" }] },
              { label: "prototype", items: [{ vi: "lần lấy 1: bean 1", en: "lookup 1: bean 1" }, { vi: "lần lấy 2: bean 2", en: "lookup 2: bean 2" }] },
              { label: "request", items: ["request A: bean 1", "request B: bean 2"] },
              { label: "session", items: [{ vi: "session của An: bean 1", en: "An's session: bean 1" }, { vi: "session của Lan: bean 2", en: "Lan's session: bean 2" }] },
            ],
          },
          wide: true,
        },
        {
          id: "qualifier-primary",
          title: {
            vi: "@Primary và @Qualifier khi có nhiều bean cùng kiểu",
            en: "@Primary and @Qualifier with several beans of one type",
          },
          key: {
            vi: "@Primary đánh dấu bean mặc định, @Qualifier chỉ rõ bean cần dùng tại chỗ inject.",
            en: "@Primary marks the default bean; @Qualifier names the bean you want at the injection point.",
          },
          points: [
            {
              vi: "Có cả hai thì @Qualifier được ưu tiên hơn @Primary.",
              en: "When both are present, @Qualifier takes priority over @Primary.",
            },
            {
              vi: "Inject `List<T>` để nhận tất cả bean cùng kiểu.",
              en: "Inject a `List<T>` to receive every bean of that type.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "tìm bean theo kiểu", en: "match by type" },
              { vi: "lọc theo @Qualifier", en: "filter by @Qualifier" },
              { vi: "chọn bean @Primary", en: "pick the @Primary bean" },
              { vi: "chọn bean trùng tên tham số", en: "pick the bean named like the parameter" },
              { vi: "vẫn không chọn được: báo lỗi", en: "still undecided: error" },
            ],
          },
          hook: {
            vi: "Lỗi NoUniqueBeanDefinitionException nghĩa là có nhiều bean cùng kiểu mà Spring không biết chọn bean nào.",
            en: "NoUniqueBeanDefinitionException means several beans have the same type and Spring can't tell which one to use.",
          },
        },
        {
          id: "circular",
          title: { vi: "Phụ thuộc vòng (circular dependency)", en: "Circular dependencies" },
          key: {
            vi: "Từ bản 2.6, hai bean cần lẫn nhau thì Spring Boot mặc định không khởi động.",
            en: "Since 2.6, Spring Boot refuses to start by default when two beans need each other.",
          },
          points: [
            {
              vi: "Vòng qua constructor vẫn lỗi dù bật `spring.main.allow-circular-references`.",
              en: "Constructor cycles still fail with `spring.main.allow-circular-references` on.",
            },
            {
              vi: "Nên tách phần dùng chung ra service thứ ba hoặc dùng event.",
              en: "Move the shared part to a third service, or use an event.",
            },
            {
              vi: "`@Lazy` chỉ là cách tạm, vòng phụ thuộc vẫn còn.",
              en: "`@Lazy` is only a stopgap; the cycle is still there.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: ["OrderService", "UserService"],
            steps: [
              { lane: 0, text: { vi: "cần UserService mới tạo được", en: "needs UserService to be created" }, to: true },
              { lane: 1, text: { vi: "cần OrderService mới tạo được", en: "needs OrderService to be created" }, to: true },
              { lane: 0, text: { vi: "đang tạo dở, Spring báo lỗi", en: "still being created, Spring fails" }, bad: true },
            ],
          },
        },
      ],
      questions: [
        {
          q: { vi: "IoC và DI khác nhau thế nào?", en: "What is the difference between IoC and DI?" },
          a: {
            vi: "IoC là nguyên lý: việc tạo và quản lý object giao cho container thay vì code của mình. DI là cách Spring thực hiện nguyên lý đó, bằng cách truyền phụ thuộc vào qua constructor hoặc setter.",
            en: "IoC is the principle: the container creates and manages objects instead of my code. DI is how Spring applies it, by passing dependencies in through a constructor or a setter.",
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
            vi: "Không. Spring chỉ bảo đảm có một instance, không khoá gì giúp mình. Bean an toàn khi nó không giữ state thay đổi được, ví dụ service chỉ có các field final trỏ tới repository.",
            en: "No. Spring only guarantees a single instance; it adds no locking. The bean is safe when it holds no mutable state, for example a service whose only fields are final references to repositories.",
          },
          question: {
            topic: "spring-boot",
            slug: "spring-bean-scopes-singleton-thread-safety",
          },
        },
        {
          q: {
            vi: "Vì sao nên dùng constructor injection?",
            en: "Why prefer constructor injection?",
          },
          a: {
            vi: "Vì field để được final và object tạo ra là đủ phụ thuộc ngay. Khi unit test em chỉ cần `new` class đó với mock, không phải chạy Spring. Phụ thuộc vòng cũng báo lỗi ngay lúc khởi động.",
            en: "Fields can be final and the object has all its dependencies as soon as it exists. In a unit test I just `new` the class with mocks, without starting Spring. Circular dependencies also fail at startup.",
          },
          question: {
            topic: "spring-boot",
            slug: "spring-constructor-injection-circular-dependency",
          },
        },
      ],
      recall: [
        {
          vi: "IoC là nguyên lý, DI là cách thực hiện.",
          en: "IoC is the principle, DI is how it is done.",
        },
        {
          vi: "Constructor injection cho field final và dễ test.",
          en: "Constructor injection gives final fields and easy tests.",
        },
        {
          vi: "@Component cho class mình, @Bean cho class thư viện.",
          en: "@Component for your classes, @Bean for library classes.",
        },
        {
          vi: "Bean mặc định là singleton, đừng giữ state.",
          en: "Beans are singletons by default; keep no state in them.",
        },
        {
          vi: "@Qualifier được ưu tiên hơn @Primary.",
          en: "@Qualifier takes priority over @Primary.",
        },
        {
          vi: "Boot mặc định chặn phụ thuộc vòng từ 2.6.",
          en: "Boot has blocked circular dependencies by default since 2.6.",
        },
      ],
    },
    {
      id: "bean-lifecycle",
      title: { vi: "Vòng đời của Spring bean", en: "Spring bean lifecycle" },
      topics: ["spring-boot"],
      picture: "java",
      blocks: [
        {
          id: "steps",
          title: { vi: "Các bước trong vòng đời bean", en: "Steps in the bean lifecycle" },
          key: {
            vi: "Spring tạo bean, inject phụ thuộc, chạy hàm init, bọc proxy, rồi huỷ khi đóng context.",
            en: "Spring creates the bean, injects dependencies, runs init methods, wraps it in a proxy, and destroys it when the context closes.",
          },
          points: [
            {
              vi: "Với constructor injection, bước tạo và bước inject là một.",
              en: "With constructor injection, creating and injecting are the same step.",
            },
            {
              vi: "Chỉ bean cần AOP như `@Transactional`, `@Async` mới được bọc proxy.",
              en: "Only beans that need AOP, such as `@Transactional` or `@Async`, get a proxy.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "gọi constructor", en: "call the constructor" },
              { vi: "inject phụ thuộc", en: "inject dependencies" },
              { vi: "chạy @PostConstruct", en: "run @PostConstruct" },
              { vi: "bọc AOP proxy", en: "wrap in an AOP proxy" },
              { vi: "bean sẵn sàng", en: "bean is ready" },
              { vi: "đóng context: @PreDestroy", en: "context closes: @PreDestroy" },
            ],
          },
          wide: true,
        },
        {
          id: "init-hooks",
          title: {
            vi: "@PostConstruct, InitializingBean và initMethod",
            en: "@PostConstruct, InitializingBean and initMethod",
          },
          key: {
            vi: "Spring gọi @PostConstruct trước, rồi afterPropertiesSet, cuối cùng là initMethod.",
            en: "Spring calls @PostConstruct first, then afterPropertiesSet, and initMethod last.",
          },
          points: [
            {
              vi: "Nên dùng @PostConstruct vì code không phụ thuộc vào Spring.",
              en: "Prefer @PostConstruct: it doesn't tie your code to Spring.",
            },
            {
              vi: "Field `@Autowired` còn null trong constructor, tới @PostConstruct mới có.",
              en: "An `@Autowired` field is still null in the constructor; it is set by @PostConstruct.",
            },
            {
              vi: "Từ Boot 3, import từ `jakarta.annotation`, không còn là `javax`.",
              en: "Since Boot 3 you import it from `jakarta.annotation`, no longer `javax`.",
            },
          ],
          art: {
            kind: "table",
            head: [
              { vi: "Cách", en: "Hook" },
              { vi: "Khai báo ở đâu", en: "Where it is declared" },
            ],
            rows: [
              ["@PostConstruct", { vi: "trên một method của bean", en: "on a method of the bean" }],
              ["InitializingBean", { vi: "bean implement interface này của Spring", en: "the bean implements this Spring interface" }],
              ["initMethod", { vi: "trên @Bean, cho class thư viện không sửa được", en: "on @Bean, for library classes you can't edit" }],
            ],
          },
        },
        {
          id: "postconstruct-trap",
          title: {
            vi: "@Transactional không có tác dụng trong @PostConstruct",
            en: "@Transactional has no effect in @PostConstruct",
          },
          key: {
            vi: "@PostConstruct chạy trước khi bean có proxy, nên @Transactional của chính nó không có tác dụng.",
            en: "@PostConstruct runs before the bean has its proxy, so the bean's own @Transactional has no effect.",
          },
          points: [
            {
              vi: "Cần transaction ở đây thì dùng TransactionTemplate.",
              en: "If you need a transaction here, use TransactionTemplate.",
            },
            {
              vi: "Việc nặng lúc khởi động nên để ở ApplicationRunner.",
              en: "Put heavy startup work in an ApplicationRunner.",
            },
            {
              vi: "@PostConstruct ném lỗi thì ứng dụng không khởi động được.",
              en: "If @PostConstruct throws, the application fails to start.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: ["Spring container", "Bean"],
            steps: [
              { lane: 0, text: { vi: "tạo object, inject phụ thuộc", en: "creates the object, injects" }, to: true },
              { lane: 0, text: { vi: "gọi `@PostConstruct`", en: "calls `@PostConstruct`" }, to: true },
              { lane: 1, text: { vi: "`this.load()` chạy không có transaction", en: "`this.load()` runs with no transaction" }, bad: true },
              { lane: 0, text: { vi: "bọc bean trong proxy", en: "wraps the bean in a proxy" }, to: true },
            ],
          },
        },
        {
          id: "post-processors",
          title: {
            vi: "BeanPostProcessor và BeanFactoryPostProcessor",
            en: "BeanPostProcessor and BeanFactoryPostProcessor",
          },
          key: {
            vi: "BeanFactoryPostProcessor sửa định nghĩa bean, BeanPostProcessor xử lý từng object bean đã tạo.",
            en: "A BeanFactoryPostProcessor changes bean definitions; a BeanPostProcessor works on each bean object once created.",
          },
          points: [
            {
              vi: "Method @Bean trả về BeanFactoryPostProcessor phải là `static`.",
              en: "A @Bean method that returns a BeanFactoryPostProcessor should be `static`.",
            },
            {
              vi: "Thiếu `static` thì class @Configuration chứa nó bị tạo quá sớm.",
              en: "Without `static`, its @Configuration class is created too early.",
            },
            {
              vi: "`@Autowired` cũng do một BeanPostProcessor xử lý.",
              en: "`@Autowired` is itself handled by a BeanPostProcessor.",
            },
          ],
          art: {
            kind: "tree",
            root: {
              label: { vi: "Spring khởi động", en: "Spring starts" },
              children: [
                {
                  label: "BeanFactoryPostProcessor",
                  note: { vi: "chạy trước khi tạo các bean", en: "runs before the beans are created" },
                  children: [{ label: { vi: "Ví dụ", en: "Example" }, note: { vi: "thay `${...}` bằng giá trị thật", en: "replaces `${...}` with real values" } }],
                },
                {
                  label: "BeanPostProcessor",
                  note: { vi: "chạy trước và sau init của từng bean", en: "runs before and after each bean's init" },
                  children: [{ label: { vi: "Ví dụ", en: "Example" }, note: { vi: "tạo proxy cho `@Transactional`, `@Async`", en: "creates proxies for `@Transactional`, `@Async`" } }],
                },
              ],
            },
          },
          wide: true,
        },
        {
          id: "eager-lazy",
          title: { vi: "Tạo bean lúc khởi động và @Lazy", en: "Creating beans at startup and @Lazy" },
          key: {
            vi: "Singleton được tạo ngay lúc khởi động, nên cấu hình sai sẽ báo lỗi sớm.",
            en: "Singletons are created at startup, so a wrong configuration fails early.",
          },
          points: [
            {
              vi: "`@Lazy` hoãn việc tạo bean tới lần dùng đầu tiên.",
              en: "`@Lazy` delays creating the bean until it is first used.",
            },
            {
              vi: "Bean `@Lazy` vẫn được tạo sớm nếu singleton khác cần nó.",
              en: "A `@Lazy` bean is still created early if another singleton needs it.",
            },
            {
              vi: "`spring.main.lazy-initialization=true` giúp khởi động nhanh nhưng lỗi lộ muộn.",
              en: "`spring.main.lazy-initialization=true` starts faster, but errors show up later.",
            },
          ],
          art: {
            kind: "slots",
            rows: [
              { label: { vi: "lúc khởi động", en: "at startup" }, items: ["OrderService", "UserService"] },
              { label: { vi: "lần dùng đầu tiên", en: "on first use" }, items: ["@Lazy ReportService"] },
            ],
          },
        },
        {
          id: "destroy",
          title: { vi: "@PreDestroy và graceful shutdown", en: "@PreDestroy and graceful shutdown" },
          key: {
            vi: "Khi context đóng, Spring gọi @PreDestroy của singleton để giải phóng tài nguyên.",
            en: "When the context closes, Spring calls @PreDestroy on singletons so they can release resources.",
          },
          points: [
            {
              vi: "Spring không gọi @PreDestroy cho prototype, bạn phải tự dọn.",
              en: "Spring never calls @PreDestroy on prototypes; clean those up yourself.",
            },
            {
              vi: "Bean khai bằng @Bean được tự gọi `close()` hoặc `shutdown()`.",
              en: "For beans declared with @Bean, Spring calls `close()` or `shutdown()` by itself.",
            },
            {
              vi: "Graceful shutdown bật sẵn từ Boot 3.4, `kill -9` bỏ qua nó.",
              en: "Graceful shutdown is on by default since Boot 3.4; `kill -9` skips all of it.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "`kill` gửi SIGTERM", en: "`kill` sends SIGTERM" },
              { vi: "ngừng nhận request", en: "stop taking requests" },
              { vi: "chờ request đang chạy, tối đa 30 giây", en: "wait up to 30 s for running requests" },
              "@PreDestroy",
              { vi: "tiến trình dừng", en: "process exits" },
            ],
          },
        },
      ],
      questions: [
        {
          q: { vi: "Vòng đời bean gồm những bước nào?", en: "What are the steps of a bean's lifecycle?" },
          a: {
            vi: "Spring tạo object, inject phụ thuộc, rồi gọi @PostConstruct. Sau đó BeanPostProcessor bọc proxy nếu bean cần AOP và bean sẵn sàng để dùng. Khi context đóng, Spring gọi @PreDestroy.",
            en: "Spring creates the object, injects its dependencies, then calls @PostConstruct. A BeanPostProcessor then wraps it in a proxy if it needs AOP, and the bean is ready to use. When the context closes, Spring calls @PreDestroy.",
          },
          question: { topic: "spring-boot", slug: "spring-bean-lifecycle-beanpostprocessor" },
        },
        {
          q: {
            vi: "Trong @PostConstruct gọi method @Transactional của chính bean đó thì có transaction không?",
            en: "If @PostConstruct calls a @Transactional method of the same bean, is there a transaction?",
          },
          a: {
            vi: "Không. Lúc đó bean chưa có proxy, và gọi qua `this` cũng không đi qua proxy. Em sẽ dùng TransactionTemplate, hoặc chuyển việc đó sang một bean khác gọi sau khi ứng dụng đã khởi động xong.",
            en: "No. The bean has no proxy at that point, and a call through `this` wouldn't go through it anyway. I would use TransactionTemplate, or move the work to another bean that runs once the application has started.",
          },
        },
      ],
      recall: [
        { vi: "Bean: tạo → inject → init → proxy → destroy.", en: "Bean: create → inject → init → proxy → destroy." },
        { vi: "Proxy được tạo sau khi @PostConstruct chạy.", en: "The proxy is created after @PostConstruct runs." },
        { vi: "BeanFactoryPostProcessor sửa định nghĩa bean trước khi tạo.", en: "BeanFactoryPostProcessor changes bean definitions before creation." },
        { vi: "BeanPostProcessor xử lý từng bean và tạo proxy.", en: "BeanPostProcessor handles each bean and creates proxies." },
        { vi: "Việc nặng lúc khởi động để ở ApplicationRunner.", en: "Heavy startup work goes in an ApplicationRunner." },
        { vi: "Spring không gọi @PreDestroy cho bean prototype.", en: "Spring never calls @PreDestroy on prototype beans." },
      ],
    },
    {
      id: "auto-configuration",
      title: { vi: "Auto-configuration trong Spring Boot", en: "Auto-configuration in Spring Boot" },
      topics: ["spring-boot"],
      blocks: [
        {
          id: "spring-boot-application",
          title: { vi: "Ba annotation trong @SpringBootApplication", en: "The three annotations in @SpringBootApplication" },
          key: {
            vi: "@SpringBootApplication gộp cấu hình, auto-configuration và quét component vào một annotation.",
            en: "@SpringBootApplication combines configuration, auto-configuration and component scanning in one annotation.",
          },
          points: [
            {
              vi: "Spring chỉ quét package của class main và các package con.",
              en: "Spring only scans the main class's package and its subpackages.",
            },
          ],
          hook: {
            vi: "Lỗi hay gặp: đặt class ngoài package của class main nên Spring không thấy bean, báo NoSuchBeanDefinitionException.",
            en: "Common mistake: a class outside the main class's package is never scanned, and you get NoSuchBeanDefinitionException.",
          },
          art: {
            kind: "tree",
            root: {
              label: "@SpringBootApplication",
              children: [
                { label: "@SpringBootConfiguration", note: { vi: "đánh dấu class này là @Configuration", en: "marks this class as a @Configuration" } },
                { label: "@EnableAutoConfiguration", note: { vi: "bật auto-configuration", en: "turns on auto-configuration" } },
                { label: "@ComponentScan", note: { vi: "tìm các class có @Component", en: "finds classes with @Component" } },
              ],
            },
          },
          wide: true,
        },
        {
          id: "how-it-loads",
          title: {
            vi: "File AutoConfiguration.imports và cách Boot nạp cấu hình",
            en: "AutoConfiguration.imports and how Boot loads configuration",
          },
          key: {
            vi: "Boot đọc danh sách class trong file `AutoConfiguration.imports`, rồi lọc bằng @Conditional.",
            en: "Boot reads a list of classes from `AutoConfiguration.imports`, then filters them with @Conditional.",
          },
          points: [
            {
              vi: "File này nằm trong thư mục `META-INF/spring/` của jar.",
              en: "The file sits in the jar's `META-INF/spring/` folder.",
            },
            {
              vi: "Từ Boot 3, `spring.factories` không còn dùng để khai auto-configuration.",
              en: "Since Boot 3, `spring.factories` is no longer used to list auto-configurations.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "đọc các bean bạn khai", en: "read the beans you declared" },
              { vi: "đọc file imports trong các jar", en: "read the imports files in the jars" },
              { vi: "lọc bằng @Conditional", en: "filter with @Conditional" },
              { vi: "tạo bean", en: "create the beans" },
            ],
          },
        },
        {
          id: "conditions",
          title: {
            vi: "Điều kiện @ConditionalOnClass, @ConditionalOnMissingBean",
            en: "Conditions: @ConditionalOnClass, @ConditionalOnMissingBean",
          },
          key: {
            vi: "Auto-configuration chỉ tạo bean khi mọi điều kiện @Conditional đi kèm đều đúng.",
            en: "An auto-configuration creates its beans only when all of its @Conditional checks pass.",
          },
          points: [
            {
              vi: "Với @ConditionalOnProperty, `matchIfMissing = true` nghĩa là thiếu property vẫn bật.",
              en: "On @ConditionalOnProperty, `matchIfMissing = true` keeps it on when the property is missing.",
            },
          ],
          art: {
            kind: "table",
            head: ["Annotation", { vi: "Đúng khi", en: "True when" }],
            rows: [
              ["@ConditionalOnClass", { vi: "class có trên classpath", en: "the class is on the classpath" }],
              ["@ConditionalOnMissingBean", { vi: "chưa có bean nào thuộc kiểu đó", en: "no bean of that type exists yet" }],
              ["@ConditionalOnProperty", { vi: "property có giá trị và khác false", en: "the property is set and isn't false" }],
            ],
          },
        },
        {
          id: "back-off",
          title: { vi: "Ghi đè bean mặc định của Spring Boot", en: "Overriding Spring Boot's default beans" },
          key: {
            vi: "Khai bean cùng kiểu thì Boot không tạo bean mặc định nữa, nhờ @ConditionalOnMissingBean.",
            en: "Declare a bean of the same type and Boot skips its default one, thanks to @ConditionalOnMissingBean.",
          },
          hook: {
            vi: "Lỗi hay gặp: tự khai `SecurityFilterChain` thì cấu hình bảo mật mặc định của Boot không còn, phải khai đủ luật.",
            en: "Common mistake: once you declare your own `SecurityFilterChain`, Boot's default security rules are gone, so you must write all of them.",
          },
          points: [
            {
              vi: "Tắt hẳn một auto-configuration bằng `@SpringBootApplication(exclude = X.class)`.",
              en: "Turn an auto-configuration off with `@SpringBootApplication(exclude = X.class)`.",
            },
            {
              vi: "Chỉ đổi vài giá trị thì sửa property, không cần khai bean.",
              en: "To change a few values, set properties; you don't need your own bean.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: { vi: "Bạn chưa khai DataSource", en: "You declared no DataSource" },
                items: [
                  { vi: "`@ConditionalOnMissingBean` đúng", en: "`@ConditionalOnMissingBean` passes" },
                  { vi: "Boot tạo HikariDataSource", en: "Boot creates a HikariDataSource" },
                  { vi: "Chỉnh pool bằng `spring.datasource.hikari.*`", en: "Tune the pool with `spring.datasource.hikari.*`" },
                ],
              },
              {
                name: { vi: "Bạn đã khai DataSource", en: "You declared a DataSource" },
                items: [
                  { vi: "`@ConditionalOnMissingBean` sai", en: "`@ConditionalOnMissingBean` fails" },
                  { vi: "Boot dùng bean của bạn", en: "Boot uses your bean" },
                  { vi: "Bạn tự cấu hình pool trong method @Bean", en: "You configure the pool in your @Bean method" },
                ],
              },
            ],
          },
          wide: true,
        },
        {
          id: "starters",
          title: "Spring Boot starter",
          key: {
            vi: "Starter gom sẵn các dependency, và jar có trên classpath sẽ kích hoạt auto-configuration.",
            en: "A starter bundles dependencies, and having those jars on the classpath triggers auto-configuration.",
          },
          points: [
            {
              vi: "Từ Boot 4, `spring-boot-starter-webmvc` thay cho `spring-boot-starter-web`.",
              en: "Since Boot 4, `spring-boot-starter-webmvc` replaces `spring-boot-starter-web`.",
            },
            {
              vi: "Boot quản lý version, nên không ghi version vào từng dependency.",
              en: "Boot manages versions, so don't write one on each dependency.",
            },
          ],
          art: {
            kind: "tree",
            root: {
              label: "spring-boot-starter-webmvc",
              children: [
                { label: "Spring MVC", note: { vi: "xử lý request", en: "handles requests" } },
                { label: "Jackson 3", note: { vi: "đổi object thành JSON", en: "turns objects into JSON" } },
                { label: "Tomcat", note: { vi: "server nhúng, cổng 8080", en: "embedded server, port 8080" } },
              ],
            },
          },
        },
        {
          id: "properties",
          title: { vi: "Thứ tự ưu tiên property trong Spring Boot", en: "Property precedence in Spring Boot" },
          key: {
            vi: "Tham số dòng lệnh ghi đè biến môi trường, biến môi trường ghi đè file yml.",
            en: "Command-line arguments override environment variables, which override yml files.",
          },
          hook: {
            vi: "Sửa application.yml mà giá trị không đổi thì kiểm tra xem có biến môi trường nào đang ghi đè.",
            en: "If you edit application.yml and nothing changes, check whether an environment variable is overriding it.",
          },
          points: [
            {
              vi: "Gom property cùng nhóm vào record có kiểu bằng `@ConfigurationProperties`.",
              en: "Bind related properties to a typed record with `@ConfigurationProperties`.",
            },
            {
              vi: "`SERVER_PORT` và `server.port` là cùng một property.",
              en: "`SERVER_PORT` and `server.port` are the same property.",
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
          title: {
            vi: "Xem báo cáo điều kiện với --debug",
            en: "Reading the conditions report with --debug",
          },
          key: {
            vi: "Chạy ứng dụng với `--debug` để xem auto-configuration nào bật, tắt và vì sao.",
            en: "Run the application with `--debug` to see which auto-configurations are on or off, and why.",
          },
          points: [
            {
              vi: "Phần Negative matches cho biết điều kiện nào không đạt.",
              en: "The Negative matches section shows which condition failed.",
            },
            {
              vi: "Ứng dụng đang chạy thì xem ở Actuator `/actuator/conditions`.",
              en: "For a running application, open Actuator's `/actuator/conditions`.",
            },
            {
              vi: "Endpoint này không mở sẵn qua HTTP, phải khai mới dùng được.",
              en: "That endpoint isn't exposed over HTTP by default; you have to expose it.",
            },
          ],
          art: {
            kind: "slots",
            rows: [
              { label: "Positive matches", items: ["DataSourceAutoConfiguration"] },
              { label: "Negative matches", items: [{ vi: "MongoAutoConfiguration: thiếu class", en: "MongoAutoConfiguration: class missing" }] },
              { label: "Exclusions", items: [] },
            ],
          },
        },
        {
          id: "custom-starter",
          title: { vi: "Tự viết auto-configuration", en: "Writing your own auto-configuration" },
          key: {
            vi: "Viết class @AutoConfiguration rồi ghi tên đầy đủ của nó vào file `AutoConfiguration.imports`.",
            en: "Write an @AutoConfiguration class, then add its full name to the `AutoConfiguration.imports` file.",
          },
          points: [
            {
              vi: "Thêm @ConditionalOnMissingBean để người dùng khai bean thay thế được.",
              en: "Add @ConditionalOnMissingBean so users can supply their own bean.",
            },
            {
              vi: "Đừng để @ComponentScan quét class này, chỉ nạp qua file imports.",
              en: "Keep it out of @ComponentScan; load it only through the imports file.",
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
            vi: "Boot đọc danh sách class trong file `AutoConfiguration.imports`, rồi dùng @Conditional để quyết định class nào được áp dụng, ví dụ có thư viện trên classpath hay không. Nếu em đã khai bean cùng kiểu thì Boot không tạo bean mặc định nữa.",
            en: "Boot reads a list of classes from `AutoConfiguration.imports`, then uses @Conditional to decide which ones apply, for example whether a library is on the classpath. If I have already declared a bean of that type, Boot skips its default one.",
          },
          question: { topic: "spring-boot", slug: "spring-boot-auto-configuration-how-it-works" },
        },
        {
          q: { vi: "@SpringBootApplication gồm những gì?", en: "What is inside @SpringBootApplication?" },
          a: {
            vi: "Nó gồm @SpringBootConfiguration để đánh dấu class cấu hình, @EnableAutoConfiguration để bật auto-configuration và @ComponentScan để quét bean từ package của class main trở xuống.",
            en: "It contains @SpringBootConfiguration, which marks a configuration class, @EnableAutoConfiguration, which turns on auto-configuration, and @ComponentScan, which looks for beans from the main class's package down.",
          },
          question: { topic: "spring-boot", slug: "springbootapplication-and-starters" },
        },
        {
          q: {
            vi: "Một property khai ở nhiều nơi thì Spring Boot lấy giá trị nào?",
            en: "If a property is set in several places, which value does Spring Boot use?",
          },
          a: {
            vi: "Tham số dòng lệnh được ưu tiên nhất, rồi tới biến môi trường, rồi file theo profile như application-prod.yml, cuối cùng là application.yml. Nhờ vậy cùng một file jar chạy được ở nhiều môi trường.",
            en: "Command-line arguments come first, then environment variables, then profile files such as application-prod.yml, and application.yml last. That lets the same jar run in different environments.",
          },
          question: { topic: "spring-boot", slug: "spring-boot-property-precedence-configurationproperties" },
        },
      ],
      recall: [
        { vi: "@SpringBootApplication gồm cấu hình, auto-configuration và quét component.", en: "@SpringBootApplication: configuration, auto-configuration and component scan." },
        { vi: "Boot đọc danh sách từ file AutoConfiguration.imports.", en: "Boot reads its list from AutoConfiguration.imports." },
        { vi: "Mọi @Conditional đều đúng thì mới tạo bean.", en: "Beans are created only when every @Conditional passes." },
        { vi: "Bạn khai bean thì Boot bỏ bean mặc định.", en: "Declare your own bean and Boot skips its default." },
        { vi: "Ưu tiên: dòng lệnh, biến môi trường, file yml.", en: "Priority: command line, environment variables, yml files." },
        { vi: "Chạy --debug để xem báo cáo auto-configuration.", en: "Run with --debug to see the auto-configuration report." },
      ],
    },
    {
      id: "transactional",
      title: { vi: "@Transactional trong Spring", en: "@Transactional in Spring" },
      topics: ["transactions", "spring-boot"],
      picture: "database",
      blocks: [
        {
          id: "aop-proxy",
          title: {
            vi: "@Transactional hoạt động qua AOP proxy",
            en: "@Transactional works through an AOP proxy",
          },
          key: {
            vi: "Spring bọc bean trong proxy, proxy mở transaction rồi commit hoặc rollback khi method kết thúc.",
            en: "Spring wraps the bean in a proxy that opens a transaction, then commits or rolls back when the method ends.",
          },
          points: [
            {
              vi: "Spring Boot mặc định dùng CGLIB, tạo lớp con của bean.",
              en: "Spring Boot uses CGLIB by default, which subclasses the bean.",
            },
            {
              vi: "Transaction gắn với thread, nên method `@Async` không dùng chung transaction.",
              en: "A transaction is bound to its thread, so an `@Async` method doesn't share it.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: ["Proxy", { vi: "Bean thật (OrderService)", en: "Real bean (OrderService)" }],
            steps: [
              { lane: 0, text: { vi: "mở transaction", en: "begins the transaction" } },
              { lane: 0, text: { vi: "gọi `placeOrder()`", en: "calls `placeOrder()`" }, to: true },
              { lane: 1, text: { vi: "chạy SQL, trả kết quả hoặc ném lỗi", en: "runs SQL, returns or throws" }, to: true },
              { lane: 0, text: { vi: "commit hoặc rollback", en: "commits or rolls back" } },
            ],
          },
          wide: true,
        },
        {
          id: "self-invocation",
          title: {
            vi: "Gọi this.method() làm @Transactional mất tác dụng",
            en: "Calling this.method() bypasses @Transactional",
          },
          key: {
            vi: "Gọi method trong cùng class không đi qua proxy, nên @Transactional không có tác dụng.",
            en: "A call within the same class doesn't go through the proxy, so @Transactional has no effect.",
          },
          hook: {
            vi: "`@Async` và `@Cacheable` cũng mất tác dụng khi gọi trong cùng class, vì đều chạy qua proxy.",
            en: "`@Async` and `@Cacheable` stop working on same-class calls too, because they also rely on the proxy.",
          },
          points: [
            {
              vi: "@Transactional trên method private hoặc final cũng không có tác dụng.",
              en: "@Transactional on a private or final method has no effect either.",
            },
            {
              vi: "Nên tách method sang bean khác hoặc dùng TransactionTemplate.",
              en: "Move the method to another bean, or use TransactionTemplate.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "controller gọi `a()`", en: "controller calls `a()`" },
              "proxy",
              { vi: "`a()` của bean thật", en: "`a()` on the real bean" },
              { vi: "`this.b()` có @Transactional: không mở transaction", en: "`this.b()` with @Transactional: no transaction" },
            ],
          },
        },
        {
          id: "rollback",
          title: {
            vi: "@Transactional rollback khi gặp RuntimeException",
            en: "@Transactional rolls back on RuntimeException",
          },
          key: {
            vi: "@Transactional mặc định chỉ rollback khi method ném ra RuntimeException hoặc Error.",
            en: "By default @Transactional rolls back only when the method throws a RuntimeException or an Error.",
          },
          hook: {
            vi: "UnexpectedRollbackException: hai bean dùng chung một transaction, bean trong đã lỗi nên bean ngoài bắt lỗi rồi vẫn không commit được.",
            en: "UnexpectedRollbackException: two beans share one transaction and the inner one failed, so the outer one can't commit even if it caught the error.",
          },
          points: [],
          art: {
            kind: "tree",
            root: {
              label: { vi: "Method gặp lỗi", en: "The method hits an error" },
              children: [
                { label: "RuntimeException, Error", note: "rollback" },
                {
                  label: "Checked exception",
                  note: { vi: "vẫn commit", en: "still commits" },
                  children: [{ label: "rollbackFor = Exception.class", note: "rollback" }],
                },
                { label: { vi: "Bắt lỗi, không ném lại", en: "Caught, not rethrown" }, note: { vi: "vẫn commit", en: "still commits" } },
              ],
            },
          },
        },
        {
          id: "propagation",
          title: "Propagation: REQUIRED, REQUIRES_NEW, NESTED",
          key: {
            vi: "REQUIRED (mặc định) dùng transaction đang có hoặc tạo mới, REQUIRES_NEW luôn mở transaction riêng.",
            en: "REQUIRED (the default) joins the current transaction or creates one; REQUIRES_NEW always opens a separate one.",
          },
          points: [
            {
              vi: "REQUIRES_NEW tạm dừng transaction ngoài và commit độc lập.",
              en: "REQUIRES_NEW suspends the outer transaction and commits on its own.",
            },
            {
              vi: "Nó giữ thêm một connection, dễ làm cạn connection pool.",
              en: "It holds a second connection and can exhaust the connection pool.",
            },
            {
              vi: "NESTED dùng savepoint của JDBC, JpaTransactionManager mặc định không hỗ trợ.",
              en: "NESTED uses JDBC savepoints; JpaTransactionManager doesn't support it by default.",
            },
          ],
          art: {
            kind: "slots",
            rows: [
              { label: "`REQUIRED`", items:[{ vi: "transaction 1: lưu đơn + audit log", en: "transaction 1: order + audit log" }] },
              { label: "`REQUIRES_NEW`", items:[{ vi: "transaction 1: lưu đơn", en: "transaction 1: order" }, "transaction 2: audit log"] },
              { label: "`NESTED`", items:[{ vi: "transaction 1: lưu đơn", en: "transaction 1: order" }, { vi: "savepoint của transaction 1: audit log", en: "savepoint in transaction 1: audit log" }] },
            ],
          },
          wide: true,
        },
        {
          id: "where",
          title: {
            vi: "Đặt @Transactional ở tầng service",
            en: "Put @Transactional on the service layer",
          },
          key: {
            vi: "Đặt @Transactional ở method public của service, mỗi nghiệp vụ là một transaction.",
            en: "Put @Transactional on public service methods, so each use case is one transaction.",
          },
          points: [
            {
              vi: "Method chỉ đọc nên khai `readOnly = true`, Hibernate bỏ dirty checking.",
              en: "Mark read-only methods `readOnly = true`; Hibernate then skips dirty checking.",
            },
            {
              vi: "Đừng gọi API ngoài trong transaction, vì connection bị giữ lâu.",
              en: "Don't call external APIs in a transaction: the connection is held too long.",
            },
            {
              vi: "Thiếu nó, mỗi lần gọi repository là một transaction riêng.",
              en: "Without it, each repository call is its own transaction.",
            },
          ],
          art: {
            kind: "layers",
            items: [
              { label: "Controller", note: { vi: "nhận request, không mở transaction", en: "takes the request, opens no transaction" } },
              { label: "Service", note: { vi: "`@Transactional`: transaction mở và kết thúc ở đây", en: "`@Transactional`: the transaction starts and ends here" } },
              { label: "Repository", note: { vi: "dùng chung transaction của service", en: "joins the service's transaction" } },
              { label: "Database", note: { vi: "nhận một lần commit hoặc rollback", en: "gets one commit or rollback" } },
            ],
          },
        },
      ],
      questions: [
        {
          q: {
            vi: "Vì sao @Transactional không có tác dụng khi gọi method trong cùng class?",
            en: "Why does @Transactional have no effect when called from the same class?",
          },
          a: {
            vi: "Vì transaction do proxy mở, mà gọi qua `this` thì vào thẳng object thật, không đi qua proxy. Em thường tách method đó sang một bean khác, hoặc dùng TransactionTemplate.",
            en: "The proxy is what opens the transaction, and a call through `this` goes straight to the real object without passing the proxy. I usually move the method to another bean or use TransactionTemplate.",
          },
          question: {
            topic: "transactions",
            slug: "transactional-self-invocation-rollback-rules",
          },
        },
        {
          q: {
            vi: "REQUIRES_NEW và NESTED khác nhau thế nào?",
            en: "What is the difference between REQUIRES_NEW and NESTED?",
          },
          a: {
            vi: "REQUIRES_NEW mở transaction riêng và commit độc lập, transaction ngoài rollback cũng không ảnh hưởng. NESTED chỉ là savepoint: phần bên trong rollback riêng được, nhưng transaction ngoài rollback thì mất cả hai.",
            en: "REQUIRES_NEW opens a separate transaction that commits on its own, even if the outer one rolls back. NESTED is only a savepoint: the inner part can roll back alone, but if the outer transaction rolls back, both are lost.",
          },
          question: {
            topic: "transactions",
            slug: "transactional-propagation-requires-new-nested",
          },
        },
        {
          q: {
            vi: "JDK dynamic proxy và CGLIB khác nhau thế nào?",
            en: "What is the difference between a JDK dynamic proxy and CGLIB?",
          },
          a: {
            vi: "JDK dynamic proxy cần bean có interface và chỉ chặn được method trong interface đó. CGLIB tạo lớp con của class nên không cần interface, nhưng không xử lý được class final và method final. Spring Boot mặc định dùng CGLIB.",
            en: "A JDK dynamic proxy needs an interface and only intercepts the methods on it. CGLIB generates a subclass, so it needs no interface, but it can't handle final classes or final methods. Spring Boot uses CGLIB by default.",
          },
          question: {
            topic: "spring-boot",
            slug: "spring-jdk-dynamic-proxy-vs-cglib",
          },
        },
      ],
      recall: [
        {
          vi: "Proxy là nơi mở và commit transaction.",
          en: "The proxy opens and commits the transaction.",
        },
        {
          vi: "Gọi this.method() thì @Transactional không có tác dụng.",
          en: "With this.method(), @Transactional has no effect.",
        },
        {
          vi: "Checked exception mặc định vẫn commit.",
          en: "Checked exceptions still commit by default.",
        },
        {
          vi: "REQUIRES_NEW mở transaction riêng và commit riêng.",
          en: "REQUIRES_NEW opens and commits its own transaction.",
        },
        {
          vi: "Đặt @Transactional ở method public của service.",
          en: "Put @Transactional on public service methods.",
        },
        {
          vi: "Không gọi API ngoài khi transaction đang mở.",
          en: "Don't call external APIs while a transaction is open.",
        },
      ],
    },
    {
      id: "mvc-security",
      title: { vi: "Spring MVC và Spring Security", en: "Spring MVC and Spring Security" },
      topics: ["web-api", "security"],
      picture: "shield",
      blocks: [
        {
          id: "request-flow",
          title: {
            vi: "Đường đi của request: Filter, DispatcherServlet, HandlerInterceptor",
            en: "The request path: Filter, DispatcherServlet, HandlerInterceptor",
          },
          key: {
            vi: "Request qua các Filter, tới DispatcherServlet, qua HandlerInterceptor rồi mới vào controller.",
            en: "A request passes the Filters, DispatcherServlet and any HandlerInterceptor before it reaches the controller.",
          },
          hook: {
            vi: "Cần biết method controller nào sắp chạy thì dùng HandlerInterceptor, cần đọc hoặc bọc cả request thì dùng Filter.",
            en: "Use a HandlerInterceptor when you need to know which controller method will run; use a Filter when you need to read or wrap the whole request.",
          },
          points: [
            {
              vi: "Filter thuộc Servlet, HandlerInterceptor thuộc Spring MVC.",
              en: "Filter belongs to the Servlet API; HandlerInterceptor belongs to Spring MVC.",
            },
            {
              vi: "`preHandle` trả về `false` thì controller không được gọi.",
              en: "If `preHandle` returns `false`, the controller isn't called.",
            },
            {
              vi: "Boot 4 dùng Jackson 3, package đổi thành `tools.jackson`.",
              en: "Boot 4 uses Jackson 3, whose package is now `tools.jackson`.",
            },
          ],
          art: {
            kind: "layers",
            items: [
              { label: "Filter", note: { vi: "mọi request: security, CORS, ghi log", en: "every request: security, CORS, logging" } },
              { label: "DispatcherServlet", note: { vi: "HandlerMapping tìm method theo URL và HTTP method", en: "HandlerMapping finds the method by URL and HTTP method" } },
              { label: "HandlerInterceptor", note: { vi: "đã biết method nào, kiểm tra theo từng controller", en: "knows the method, per-controller checks" } },
              { label: "Controller", note: { vi: "gọi service, trả về object", en: "calls the service, returns an object" } },
              { label: "HttpMessageConverter", note: { vi: "Jackson đổi object thành JSON", en: "Jackson turns the object into JSON" } },
            ],
          },
          wide: true,
        },
        {
          id: "binding",
          title: {
            vi: "@PathVariable, @RequestParam và @RequestBody",
            en: "@PathVariable, @RequestParam and @RequestBody",
          },
          key: {
            vi: "@PathVariable lấy từ đường dẫn, @RequestParam lấy từ query string, @RequestBody lấy từ body.",
            en: "@PathVariable reads the path, @RequestParam reads the query string, @RequestBody reads the body.",
          },
          hook: {
            vi: "Thấy `@Valid` không kiểm tra gì thì xem dự án đã có `spring-boot-starter-validation` chưa.",
            en: "If `@Valid` checks nothing, see whether the project has `spring-boot-starter-validation`.",
          },
          points: [
            {
              vi: "@RestController gồm @Controller và @ResponseBody, nên object trả về thành JSON.",
              en: "@RestController is @Controller plus @ResponseBody, so returned objects become JSON.",
            },
            {
              vi: "Thiếu @RequestParam bắt buộc hoặc DTO sai `@Valid` thì trả 400.",
              en: "A missing required @RequestParam or a DTO that fails `@Valid` gives 400.",
            },
          ],
          art: {
            kind: "tree",
            root: {
              label: "PUT /users/42?notify=true",
              children: [
                { label: "42", note: { vi: "`@PathVariable`, khai `/users/{id}`", en: "`@PathVariable`, declared as `/users/{id}`" } },
                { label: "notify=true", note: "`@RequestParam`" },
                { label: '{"name": "Lan"}', note: { vi: "`@RequestBody`, JSON thành DTO", en: "`@RequestBody`, JSON to DTO" } },
              ],
            },
          },
        },
        {
          id: "errors",
          title: {
            vi: "Xử lý exception với @RestControllerAdvice",
            en: "Handling exceptions with @RestControllerAdvice",
          },
          key: {
            vi: "@RestControllerAdvice gom phần xử lý exception của mọi controller vào một class.",
            en: "@RestControllerAdvice puts exception handling for every controller in one class.",
          },
          points: [
            {
              vi: "Nên trả `ProblemDetail` theo RFC 9457 để lỗi có định dạng chuẩn.",
              en: "Return a `ProblemDetail` (RFC 9457) so errors have a standard format.",
            },
            {
              vi: "Handler khai đúng kiểu exception được chọn trước handler của `Exception`.",
              en: "A handler for the exact exception type is chosen before one for `Exception`.",
            },
          ],
          hook: {
            vi: "Nó không bắt được exception ném ra từ filter. Lỗi 401 và 403 ở filter của Spring Security thì cấu hình bằng `exceptionHandling`.",
            en: "It can't catch exceptions thrown in a filter. For 401 and 403 raised by Spring Security's filters, configure `exceptionHandling`.",
          },
          art: {
            kind: "code",
            lines: [
              { code: "@ExceptionHandler(NotFoundException.class)" },
              {
                code: "ProblemDetail notFound(NotFoundException e) {",
                note: { vi: "trả về 404 dạng JSON", en: "returns 404 as JSON" },
              },
              { code: "  return ProblemDetail.forStatus(404); }" },
            ],
          },
        },
        {
          id: "threads",
          title: { vi: "Tomcat thread pool và virtual thread", en: "Tomcat thread pool and virtual threads" },
          key: {
            vi: "Tomcat dùng một thread cho mỗi request, mặc định tối đa 200 thread.",
            en: "Tomcat uses one thread per request, with at most 200 threads by default.",
          },
          points: [
            {
              vi: "Database hay API chậm giữ thread lâu, request mới phải chờ.",
              en: "A slow database or API holds threads for longer, so new requests wait.",
            },
            {
              vi: "Bật virtual thread bằng `spring.threads.virtual.enabled=true`, cần Java 21 trở lên.",
              en: "Turn on virtual threads with `spring.threads.virtual.enabled=true` on Java 21 or later.",
            },
            {
              vi: "Virtual thread không làm tăng số connection của database pool.",
              en: "Virtual threads don't add connections to the database pool.",
            },
          ],
          art: {
            kind: "bars",
            bars: [
              { label: { vi: "Thread tối đa của Tomcat", en: "Tomcat max threads" }, value: 200, show: "200" },
              { label: { vi: "Connection tối đa của HikariCP", en: "HikariCP max connections" }, value: 10, show: "10" },
            ],
          },
        },
        {
          id: "security-chain",
          title: { vi: "SecurityFilterChain và phân quyền theo URL", en: "SecurityFilterChain and URL authorization" },
          key: {
            vi: "Spring Security kiểm tra request ở tầng filter, trước khi tới DispatcherServlet.",
            en: "Spring Security checks requests in the filter layer, before they reach DispatcherServlet.",
          },
          points: [
            {
              vi: "401 là chưa xác thực, 403 là không đủ quyền.",
              en: "401 means not authenticated; 403 means not allowed.",
            },
            {
              vi: "`hasRole(\"ADMIN\")` tìm quyền có tên `ROLE_ADMIN`.",
              en: "`hasRole(\"ADMIN\")` looks for an authority named `ROLE_ADMIN`.",
            },
            {
              vi: "Luật được xét từ trên xuống, nên `anyRequest()` đứng cuối.",
              en: "Rules are checked from top to bottom, so `anyRequest()` goes last.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "http.authorizeHttpRequests(a -> a" },
              { code: '  .requestMatchers("/admin/**").hasRole("ADMIN")' },
              {
                code: "  .anyRequest().authenticated());",
                note: { vi: "các URL còn lại phải đăng nhập", en: "all other URLs need a login" },
              },
            ],
          },
        },
        {
          id: "oauth2-oidc",
          title: { vi: "OAuth2 và OIDC: authorization code với PKCE", en: "OAuth2 and OIDC: authorization code with PKCE" },
          key: {
            vi: "OAuth2 cấp access token để gọi API, OIDC thêm ID token cho biết ai đăng nhập.",
            en: "OAuth2 issues an access token for calling APIs; OIDC adds an ID token that says who logged in.",
          },
          points: [
            {
              vi: "Lộ `code` trên URL vẫn không đổi được token, vì thiếu `code_verifier`.",
              en: "A leaked `code` can't be exchanged for a token without the `code_verifier`.",
            },
            {
              vi: "`state` chống CSRF ở callback, `nonce` chống dùng lại ID token cũ.",
              en: "`state` prevents CSRF on the callback; `nonce` stops old ID tokens being replayed.",
            },
            {
              vi: "Spring: `oauth2Login` để đăng nhập, `oauth2ResourceServer` cho API nhận token.",
              en: "Spring: `oauth2Login` for login, `oauth2ResourceServer` for APIs that accept tokens.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: [{ vi: "Ứng dụng (client)", en: "Application (client)" }, "Authorization server"],
            steps: [
              { lane: 0, text: { vi: "tạo `code_verifier`, gửi hash của nó là `code_challenge`", en: "creates `code_verifier`, sends its hash as `code_challenge`" }, to: true },
              { lane: 1, text: { vi: "người dùng đăng nhập, redirect về kèm `code`", en: "the user logs in, redirects back with a `code`" }, to: true },
              { lane: 0, text: { vi: "gửi `code` và `code_verifier`", en: "sends `code` and `code_verifier`" }, to: true },
              { lane: 1, text: { vi: "băm `code_verifier`, so với `code_challenge`", en: "hashes `code_verifier`, compares it with `code_challenge`" } },
              { lane: 1, text: { vi: "trả access token và ID token", en: "returns the access token and ID token" }, to: true },
            ],
          },
          wide: true,
        },
        {
          id: "jwt-stateless",
          title: { vi: "Xác thực API bằng JWT", en: "Authenticating an API with JWT" },
          key: {
            vi: "API dùng JWT không giữ session, mỗi request phải gửi kèm token.",
            en: "An API that uses JWT keeps no session; every request has to send its token.",
          },
          hook: {
            vi: "Hay bị hỏi thêm: JWT đã cấp khó thu hồi trước khi hết hạn, nên để hạn ngắn và dùng refresh token.",
            en: "A common follow-up: an issued JWT is hard to revoke before it expires, so keep it short-lived and use a refresh token.",
          },
          points: [
            {
              vi: "Khai `oauth2ResourceServer` và `SessionCreationPolicy.STATELESS`; Spring kiểm chữ ký, `exp`.",
              en: "Set `oauth2ResourceServer` and `SessionCreationPolicy.STATELESS`; Spring checks the signature and `exp`.",
            },
            {
              vi: "Khai `issuer-uri` để kiểm `iss`, khai `audiences` để kiểm `aud`.",
              en: "Set `issuer-uri` to check `iss`, and `audiences` to check `aud`.",
            },
            {
              vi: "Chỉ tắt CSRF khi token gửi qua header, không qua cookie.",
              en: "Disable CSRF only when the token travels in a header, not in a cookie.",
            },
          ],
          art: {
            kind: "slots",
            rows: [
              { label: "header", items: ["alg: RS256"] },
              { label: "payload", items: ["sub: 42", "iss", "aud", "exp"] },
              { label: "signature", items: [{ vi: "ký bằng private key", en: "signed with the private key" }] },
            ],
          },
        },
        {
          id: "passwords",
          title: { vi: "Lưu mật khẩu với BCrypt hoặc Argon2", en: "Storing passwords with BCrypt or Argon2" },
          key: {
            vi: "Mật khẩu phải được băm bằng BCrypt hoặc Argon2, không mã hoá kiểu giải ngược được.",
            en: "Passwords must be hashed with BCrypt or Argon2, never encrypted in a way that can be reversed.",
          },
          hook: {
            vi: "Đừng băm mật khẩu bằng MD5 hay SHA-256: hai hàm này chạy quá nhanh nên dễ bị dò.",
            en: "Don't hash passwords with MD5 or SHA-256: they run so fast that guessing is cheap.",
          },
          points: [
            {
              vi: "Salt riêng khiến hai mật khẩu giống nhau có hash khác nhau.",
              en: "A separate salt gives two identical passwords different hashes.",
            },
            {
              vi: "Khi đăng nhập, dùng `matches()` để so, không so hai chuỗi hash.",
              en: "At login, compare with `matches()`; don't compare two hash strings.",
            },
            {
              vi: "`PasswordEncoderFactories` tạo encoder lưu kèm tên thuật toán, như `{bcrypt}`.",
              en: "`PasswordEncoderFactories` creates an encoder that stores the algorithm name, such as `{bcrypt}`.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "mật khẩu, tối đa 72 byte", en: "password, up to 72 bytes" },
              { vi: "thêm salt ngẫu nhiên", en: "add a random salt" },
              { vi: "BCrypt cost 10: 1.024 vòng", en: "BCrypt cost 10: 1,024 rounds" },
              { vi: "lưu `{bcrypt}$2a$10$...`", en: "store `{bcrypt}$2a$10$...`" },
            ],
          },
        },
      ],
      questions: [
        {
          q: { vi: "Request đi qua Spring MVC thế nào?", en: "How does a request flow through Spring MVC?" },
          a: {
            vi: "Request qua các filter rồi tới DispatcherServlet. DispatcherServlet hỏi HandlerMapping để biết method nào xử lý, chạy các interceptor, rồi gọi controller. Object trả về được HttpMessageConverter đổi thành JSON.",
            en: "The request passes the filters and reaches DispatcherServlet. It asks HandlerMapping which method handles the request, runs the interceptors, then calls the controller. An HttpMessageConverter turns the returned object into JSON.",
          },
          question: { topic: "spring-boot", slug: "spring-mvc-dispatcherservlet-request-flow" },
        },
        {
          q: { vi: "Filter và HandlerInterceptor khác nhau thế nào?", en: "What is the difference between a Filter and a HandlerInterceptor?" },
          a: {
            vi: "Filter thuộc Servlet, chạy trước DispatcherServlet và áp dụng được cho mọi request, nên hợp với security và CORS. HandlerInterceptor thuộc Spring MVC, chạy sau khi đã chọn được controller nên biết method nào sắp xử lý.",
            en: "A Filter belongs to the Servlet API, runs before DispatcherServlet and can apply to every request, so it suits security and CORS. A HandlerInterceptor belongs to Spring MVC and runs after the controller is chosen, so it knows which method will handle the request.",
          },
          question: { topic: "spring-boot", slug: "servlet-filter-vs-handlerinterceptor" },
        },
        {
          q: { vi: "401 và 403 khác nhau thế nào?", en: "What is the difference between 401 and 403?" },
          a: {
            vi: "401 là chưa xác thực: thiếu token, token sai hoặc hết hạn, client cần đăng nhập lại. 403 là đã biết người dùng là ai nhưng họ không có quyền, đăng nhập lại cũng không giải quyết được.",
            en: "401 means not authenticated: the token is missing, invalid or expired, and the client needs to log in again. 403 means the server knows who the user is but they lack permission, so logging in again won't help.",
          },
          question: { topic: "security", slug: "authentication-vs-authorization-401-403" },
        },
      ],
      recall: [
        { vi: "Request: Filter → DispatcherServlet → Interceptor → Controller.", en: "Request: Filter → DispatcherServlet → Interceptor → Controller." },
        { vi: "@RestControllerAdvice xử lý exception của mọi controller.", en: "@RestControllerAdvice handles exceptions from every controller." },
        { vi: "Spring Security chạy ở filter, trước DispatcherServlet.", en: "Spring Security runs in filters, before DispatcherServlet." },
        { vi: "401 là chưa xác thực, 403 là thiếu quyền.", en: "401 is not authenticated, 403 is not allowed." },
        { vi: "PKCE: lộ `code` vẫn không đổi được token.", en: "PKCE: a leaked `code` can't be exchanged for a token." },
        { vi: "Băm mật khẩu bằng BCrypt hoặc Argon2.", en: "Hash passwords with BCrypt or Argon2." },
      ],
    },
    {
      id: "jpa-entities",
      title: { vi: "JPA: entity, quan hệ và cascade", en: "JPA: entities, relationships and cascade" },
      topics: ["jpa-hibernate"],
      picture: "hibernate",
      blocks: [
        {
          id: "entity-states",
          title: { vi: "Bốn trạng thái của entity JPA", en: "The four states of a JPA entity" },
          key: {
            vi: "Hibernate chỉ theo dõi và tự lưu thay đổi của entity ở trạng thái managed.",
            en: "Hibernate only tracks and saves changes to entities in the managed state.",
          },
          points: [
            {
              vi: "Transient là object Java bình thường, Hibernate chưa biết tới nó.",
              en: "A transient entity is a plain Java object Hibernate doesn't know about.",
            },
            {
              vi: "Persistence context đóng thì các entity trong đó thành detached.",
              en: "When the persistence context closes, its entities become detached.",
            },
            {
              vi: "Entity removed bị `DELETE` khỏi database khi flush.",
              en: "A removed entity is deleted from the database at flush.",
            },
          ],
          art: {
            kind: "slots",
            rows: [
              { label: "transient", items: ["`new Order()`"] },
              { label: "managed", items: ["`persist(order)`", "`find(Order.class, 1)`", { vi: "object `merge()` trả về", en: "the object `merge()` returns" }] },
              { label: "detached", items: ["`detach(order)`", "`clear()`", { vi: "persistence context đóng", en: "persistence context closes" }] },
              { label: "removed", items: ["`remove(order)`"] },
            ],
          },
          wide: true,
        },
        {
          id: "persistence-context",
          title: { vi: "Persistence context là cache cấp một", en: "The persistence context as first-level cache" },
          key: {
            vi: "Trong một persistence context, mỗi dòng dữ liệu chỉ ứng với một object entity.",
            en: "Within one persistence context, each row maps to exactly one entity object.",
          },
          points: [
            {
              vi: "Trong Spring, nó thường mở và đóng cùng transaction.",
              en: "In Spring it usually opens and closes with the transaction.",
            },
            {
              vi: "Query JPQL vẫn chạy SQL, rồi trả lại object đang có.",
              en: "A JPQL query still runs SQL, then returns the object already loaded.",
            },
            {
              vi: "Nạp nhiều entity thì tốn bộ nhớ, gọi `clear()` để giải phóng.",
              en: "Loading many entities uses memory; call `clear()` to free it.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "`findById(1)`: chạy SELECT", en: "`findById(1)`: runs a SELECT" },
              { vi: "giữ entity trong persistence context", en: "keep it in the persistence context" },
              { vi: "`findById(1)` lần hai: cùng object, không SELECT", en: "second `findById(1)`: same object, no SELECT" },
            ],
          },
        },
        {
          id: "dirty-checking",
          title: { vi: "Dirty checking tự sinh câu UPDATE", en: "Dirty checking writes the UPDATE for you" },
          key: {
            vi: "Sửa entity managed trong transaction thì Hibernate tự UPDATE khi flush, không cần `save()`.",
            en: "Change a managed entity in a transaction and Hibernate updates it at flush, with no `save()`.",
          },
          points: [
            {
              vi: "Flush chạy trước khi commit và trước query JPQL có liên quan.",
              en: "Flush runs before commit and before a related JPQL query.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: ["Service", "Hibernate"],
            steps: [
              { lane: 0, text: "`findById(1)`", to: true },
              { lane: 1, text: { vi: "SELECT, giữ bản sao giá trị", en: "SELECT, keeps a copy of the values" }, to: true },
              { lane: 0, text: "`order.setStatus(PAID)`" },
              { lane: 0, text: { vi: "method kết thúc, commit", en: "method ends, commit" }, to: true },
              { lane: 1, text: { vi: "khác bản sao nên gửi UPDATE", en: "differs from the copy, sends UPDATE" } },
            ],
          },
        },
        {
          id: "owning-side",
          title: { vi: "Owning side và mappedBy", en: "The owning side and mappedBy" },
          key: {
            vi: "Hibernate ghi foreign key theo owning side, bỏ qua thay đổi ở bên có `mappedBy`.",
            en: "Hibernate writes the foreign key from the owning side and ignores the `mappedBy` side.",
          },
          points: [
            {
              vi: "Nên viết method `addItem()` gán cả hai bên cùng lúc.",
              en: "Write an `addItem()` method that sets both sides at once.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: "OrderItem (owning side)",
                items: [
                  '`@ManyToOne @JoinColumn(name = "order_id")`',
                  { vi: "Bảng có cột `order_id`", en: "Its table has the `order_id` column" },
                  { vi: "`item.setOrder(order)` ghi `order_id`", en: "`item.setOrder(order)` writes `order_id`" },
                ],
              },
              {
                name: "Order (mappedBy)",
                items: [
                  '`@OneToMany(mappedBy = "order")`',
                  { vi: "Bảng không có foreign key", en: "Its table has no foreign key" },
                  { vi: "`getItems().add(item)` không ghi `order_id`", en: "`getItems().add(item)` doesn't write `order_id`" },
                ],
              },
            ],
          },
        },
        {
          id: "cascade-orphan",
          title: { vi: "CascadeType và orphanRemoval", en: "CascadeType and orphanRemoval" },
          key: {
            vi: "Cascade truyền thao tác từ cha sang con, orphanRemoval xoá con bị gỡ khỏi cha.",
            en: "Cascade passes operations from parent to child; orphanRemoval deletes a child removed from its parent.",
          },
          points: [
            {
              vi: "Chỉ dùng `ALL` khi con thuộc riêng một cha.",
              en: "Use `ALL` only when a child belongs to a single parent.",
            },
            {
              vi: "Đừng đặt cascade REMOVE trên `@ManyToMany`.",
              en: "Don't put cascade REMOVE on `@ManyToMany`.",
            },
          ],
          art: {
            kind: "tree",
            root: {
              label: { vi: "Order, items có `CascadeType.ALL`", en: "Order, items with `CascadeType.ALL`" },
              children: [
                { label: "`persist(order)`", note: { vi: "INSERT cả items", en: "INSERTs the items too" } },
                { label: "`remove(order)`", note: { vi: "DELETE cả items", en: "DELETEs the items too" } },
                {
                  label: "`getItems().remove(item)`",
                  children: [
                    { label: { vi: "không có orphanRemoval", en: "without orphanRemoval" }, note: { vi: "dòng vẫn còn", en: "the row stays" } },
                    { label: "orphanRemoval = true", note: { vi: "DELETE dòng đó", en: "DELETEs the row" } },
                  ],
                },
              ],
            },
          },
        },
        {
          id: "persist-merge",
          title: { vi: "Khác nhau giữa persist và merge", en: "persist vs merge" },
          key: {
            vi: "`persist` biến chính object thành managed, `merge` trả về một object managed khác.",
            en: "`persist` makes the object itself managed; `merge` returns a different, managed object.",
          },
          points: [
            {
              vi: "`persist` dành cho entity mới, gọi với entity detached thì báo lỗi.",
              en: "`persist` is for new entities and fails on a detached one.",
            },
            {
              vi: "`save()` gọi `persist` khi entity mới, còn lại gọi `merge`.",
              en: "`save()` calls `persist` for a new entity and `merge` otherwise.",
            },
          ],
          hook: {
            vi: "Tự gán UUID trước khi `save()` thì Spring Data coi là entity cũ và gọi `merge`, tốn thêm một câu SELECT. Thêm field `@Version Long version` để tránh.",
            en: "If you assign a UUID before `save()`, Spring Data takes the entity for an existing one and calls `merge`, which costs an extra SELECT. A `@Version Long version` field avoids that.",
          },
          art: {
            kind: "lanes",
            lanes: ["order (detached)", "saved (managed)"],
            steps: [
              { lane: 0, text: "`saved = em.merge(order)`", to: true },
              { lane: 1, text: { vi: "nạp từ database, nhận giá trị của `order`", en: "loaded from the database, takes the values of `order`" } },
              { lane: 0, text: { vi: "`order.setNote(...)`: không được lưu", en: "`order.setNote(...)`: not saved" }, bad: true },
              { lane: 1, text: { vi: "`saved.setNote(...)`: UPDATE khi flush", en: "`saved.setNote(...)`: UPDATE at flush" } },
            ],
          },
          wide: true,
        },
        {
          id: "lazy-init",
          title: "LazyInitializationException",
          key: {
            vi: "Lỗi xảy ra khi đọc quan hệ LAZY chưa nạp sau khi persistence context đóng.",
            en: "It happens when you read an unloaded LAZY relationship after the persistence context has closed.",
          },
          points: [
            {
              vi: "Nạp bằng `JOIN FETCH` hoặc `@EntityGraph`, rồi trả DTO từ service.",
              en: "Load it with `JOIN FETCH` or `@EntityGraph`, then return a DTO from the service.",
            },
            {
              vi: "`@OneToMany` mặc định LAZY; `@ManyToOne` mặc định EAGER, nên đổi thành LAZY.",
              en: "`@OneToMany` is LAZY by default; `@ManyToOne` is EAGER, so set it to LAZY.",
            },
            {
              vi: "Boot bật sẵn `spring.jpa.open-in-view` nên che lỗi này, nên tắt.",
              en: "Boot turns on `spring.jpa.open-in-view`, which hides this error; turn it off.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "service trả về `order`", en: "service returns `order`" },
              { vi: "persistence context đóng", en: "persistence context closes" },
              "`order.getItems().size()`",
              "LazyInitializationException",
            ],
          },
        },
        {
          id: "version",
          title: { vi: "Optimistic locking với @Version", en: "Optimistic locking with @Version" },
          key: {
            vi: "`@Version` phát hiện hai transaction cùng sửa một dòng, bên lưu sau bị báo lỗi.",
            en: "`@Version` detects two transactions editing the same row; the one that saves second gets an error.",
          },
          points: [
            {
              vi: "Spring ném `ObjectOptimisticLockingFailureException`, muốn thử lại phải mở transaction mới.",
              en: "Spring throws `ObjectOptimisticLockingFailureException`; to retry, start a new transaction.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: ["Transaction A", "Transaction B"],
            steps: [
              { lane: 0, text: { vi: "đọc version = 1", en: "reads version = 1" } },
              { lane: 1, text: { vi: "đọc version = 1", en: "reads version = 1" } },
              { lane: 0, text: { vi: "UPDATE, version thành 2, commit", en: "UPDATE, version is now 2, commit" } },
              { lane: 1, text: { vi: "UPDATE WHERE version = 1: 0 dòng, báo lỗi", en: "UPDATE WHERE version = 1: 0 rows, error" }, bad: true },
            ],
          },
        },
      ],
      questions: [
        {
          q: { vi: "persist và merge khác nhau thế nào?", en: "What is the difference between persist and merge?" },
          a: {
            vi: "persist dành cho entity mới và biến chính object đó thành managed. merge dành cho entity detached: Hibernate chép giá trị sang một object managed khác rồi trả về object đó. Sau khi gọi merge, em phải dùng giá trị trả về, vì sửa tiếp object cũ thì không được lưu.",
            en: "persist is for a new entity and makes that object managed. merge is for a detached entity: Hibernate copies its values into another, managed object and returns that one. After merge I have to use the return value, because further changes to the old object aren't saved.",
          },
          question: { topic: "jpa-hibernate", slug: "jpa-entity-states-persist-merge" },
        },
        {
          q: { vi: "CascadeType.REMOVE và orphanRemoval khác nhau thế nào?", en: "What is the difference between CascadeType.REMOVE and orphanRemoval?" },
          a: {
            vi: "CascadeType.REMOVE xoá con khi chính cha bị xoá. orphanRemoval còn xoá con khi con bị gỡ khỏi collection của cha, dù cha vẫn còn. Em chỉ dùng orphanRemoval khi con không tồn tại được nếu thiếu cha, ví dụ dòng hàng trong một đơn.",
            en: "CascadeType.REMOVE deletes the children when the parent itself is deleted. orphanRemoval also deletes a child that is taken out of the parent's collection while the parent stays. I use orphanRemoval only when a child can't exist without its parent, such as a line in an order.",
          },
          question: { topic: "jpa-hibernate", slug: "jpa-cascade-remove-vs-orphan-removal" },
        },
        {
          q: { vi: "LazyInitializationException xảy ra khi nào và sửa thế nào?", en: "When does LazyInitializationException happen and how do you fix it?" },
          a: {
            vi: "Khi code đọc một quan hệ LAZY chưa nạp mà persistence context đã đóng, thường là lúc controller chuyển entity thành JSON. Em nạp đủ dữ liệu trong service bằng JOIN FETCH hoặc @EntityGraph rồi trả DTO. Em không đổi sang EAGER, vì khi đó mọi chỗ đọc entity đều phải nạp quan hệ này.",
            en: "When code reads an unloaded LAZY relationship after the persistence context has closed, often while the controller turns an entity into JSON. I load what is needed in the service with JOIN FETCH or @EntityGraph and return a DTO. I don't switch to EAGER, because then every read of the entity loads that relationship.",
          },
          question: { topic: "jpa-hibernate", slug: "jpa-lazyinitializationexception-osiv" },
        },
      ],
      recall: [
        { vi: "Entity có bốn trạng thái: transient, managed, detached, removed.", en: "An entity is transient, managed, detached or removed." },
        { vi: "Sửa entity managed thì không cần gọi `save()`.", en: "Changing a managed entity needs no `save()`." },
        { vi: "Bên có foreign key là owning side.", en: "The side with the foreign key is the owning side." },
        { vi: "orphanRemoval xoá con bị gỡ khỏi cha.", en: "orphanRemoval deletes a child taken out of its parent." },
        { vi: "Sau `merge`, dùng object được trả về.", en: "After `merge`, use the returned object." },
        { vi: "`@Version` báo lỗi cho bên lưu sau.", en: "`@Version` rejects the one that saves second." },
      ],
    },
    {
      id: "testing",
      title: { vi: "Viết test trong Spring Boot", en: "Testing in Spring Boot" },
      topics: ["testing"],
      picture: "devops",
      blocks: [
        {
          id: "choose-test",
          title: { vi: "Chọn loại test nào cho việc nào", en: "Which kind of test for which job" },
          key: {
            vi: "Chọn loại test nạp ít thành phần nhất mà vẫn kiểm được điều cần kiểm.",
            en: "Pick the test that loads the least and still checks what you need.",
          },
          points: [
            {
              vi: "Unit test cho tính toán và luật nghiệp vụ, viết nhiều nhất.",
              en: "Unit tests for calculations and business rules; write the most of these.",
            },
            {
              vi: "`@WebMvcTest` cho URL, JSON, validation; `@DataJpaTest` cho query và mapping.",
              en: "`@WebMvcTest` for URLs, JSON and validation; `@DataJpaTest` for queries and mappings.",
            },
            {
              vi: "`@SpringBootTest` cho vài luồng chính đi qua mọi tầng.",
              en: "`@SpringBootTest` for a few main flows through every layer.",
            },
          ],
          art: {
            kind: "layers",
            items: [
              { label: "@SpringBootTest", note: { vi: "nạp mọi bean, từ controller tới database", en: "loads every bean, controller to database" } },
              { label: "@WebMvcTest", note: { vi: "nạp controller, service là mock", en: "loads controllers, services are mocks" } },
              { label: "@DataJpaTest", note: { vi: "nạp entity, repository, database", en: "loads entities, repositories, database" } },
              { label: "Unit test", note: { vi: "một class và các mock, không có Spring", en: "one class and mocks, no Spring" } },
            ],
          },
          wide: true,
        },
        {
          id: "unit-test",
          title: { vi: "Unit test với JUnit 6 và Mockito", en: "Unit tests with JUnit 6 and Mockito" },
          key: {
            vi: "Unit test tạo class với các mock, không khởi động Spring nên chạy nhanh.",
            en: "A unit test creates the class with mocks and never starts Spring, so it runs fast.",
          },
          points: [
            {
              vi: "`when(...).thenReturn(...)` đặt kết quả, `verify(...)` kiểm tra lời gọi.",
              en: "`when(...).thenReturn(...)` sets a result; `verify(...)` checks a call.",
            },
            {
              vi: "JUnit 6 cần Java 17, package vẫn là `org.junit.jupiter`.",
              en: "JUnit 6 needs Java 17; the package is still `org.junit.jupiter`.",
            },
            {
              vi: "Mock repository và API ngoài, đừng mock entity hay DTO.",
              en: "Mock repositories and external APIs, not entities or DTOs.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "@ExtendWith(MockitoExtension.class) class OrderServiceTest {" },
              { code: "  @Mock OrderRepository orders;" },
              { code: "  @InjectMocks OrderService service; }", note: { vi: "nhận mock qua constructor", en: "gets the mock via its constructor" } },
            ],
          },
        },
        {
          id: "mock-vs-mockitobean",
          title: { vi: "Khác nhau giữa @Mock và @MockitoBean", en: "@Mock vs @MockitoBean" },
          key: {
            vi: "`@Mock` chỉ có trong class test, `@MockitoBean` thay bean thật trong Spring context.",
            en: "`@Mock` lives only in the test class; `@MockitoBean` replaces the real bean in the Spring context.",
          },
          points: [
            {
              vi: "Spring Boot 4 đã bỏ `@MockBean`, dùng `@MockitoBean` thay thế.",
              en: "Spring Boot 4 removed `@MockBean`; use `@MockitoBean` instead.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: "@Mock",
                items: [
                  { vi: "Của Mockito, không cần Spring", en: "From Mockito, needs no Spring" },
                  { vi: "`@InjectMocks` truyền vào class", en: "`@InjectMocks` passes it to the class" },
                  { vi: "Dùng trong unit test", en: "For unit tests" },
                ],
              },
              {
                name: "@MockitoBean",
                items: [
                  { vi: "Của Spring, nằm trong context", en: "From Spring, sits in the context" },
                  { vi: "Spring inject vào bean khác", en: "Spring injects it into other beans" },
                  { vi: "Dùng với `@WebMvcTest`, `@SpringBootTest`", en: "For `@WebMvcTest`, `@SpringBootTest`" },
                ],
              },
            ],
          },
        },
        {
          id: "webmvc-test",
          title: { vi: "Test controller với @WebMvcTest", en: "Testing controllers with @WebMvcTest" },
          key: {
            vi: "`@WebMvcTest` chỉ nạp tầng web và gọi controller qua MockMvc, không mở cổng.",
            en: "`@WebMvcTest` loads only the web layer and calls the controller through MockMvc, with no open port.",
          },
          points: [
            {
              vi: "Nó không nạp `@Service`, nên khai service bằng `@MockitoBean`.",
              en: "It doesn't load `@Service` classes, so declare them with `@MockitoBean`.",
            },
            {
              vi: "Nên test cả trường hợp lỗi: 400, 401, 404.",
              en: "Test the error cases too: 400, 401, 404.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: ["Test", "Controller"],
            steps: [
              { lane: 0, text: { vi: "đặt kết quả cho service mock", en: "sets the mocked service's result" } },
              { lane: 0, text: "`GET /orders/1`", to: true },
              { lane: 1, text: { vi: "gọi service mock, trả JSON", en: "calls the mocked service, returns JSON" }, to: true },
              { lane: 0, text: { vi: "kiểm tra status và JSON", en: "checks the status and the JSON" } },
            ],
          },
        },
        {
          id: "data-jpa-test",
          title: { vi: "Test repository với @DataJpaTest", en: "Testing repositories with @DataJpaTest" },
          key: {
            vi: "`@DataJpaTest` chỉ nạp phần JPA, mỗi test chạy trong transaction rồi rollback.",
            en: "`@DataJpaTest` loads only the JPA part, and each test runs in a transaction that is rolled back.",
          },
          points: [
            {
              vi: "Thiếu `clear()` thì `findById` trả object trong bộ nhớ, không chạy SELECT.",
              en: "Without `clear()`, `findById` returns the object in memory and runs no SELECT.",
            },
            {
              vi: "Mặc định dùng database nhúng; có `@ServiceConnection` thì dùng container đó.",
              en: "It uses an embedded database by default, or your container with `@ServiceConnection`.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "mở transaction", en: "begin transaction" },
              { vi: "`persist()` dữ liệu mẫu", en: "`persist()` test data" },
              "`flush()`, `clear()`",
              { vi: "gọi repository, kiểm tra kết quả", en: "call the repository, check the result" },
              "rollback",
            ],
          },
        },
        {
          id: "spring-boot-test",
          title: { vi: "@SpringBootTest: MOCK và RANDOM_PORT", en: "@SpringBootTest: MOCK and RANDOM_PORT" },
          key: {
            vi: "`@SpringBootTest` nạp toàn bộ ứng dụng, dùng để kiểm tra các tầng chạy cùng nhau.",
            en: "`@SpringBootTest` loads the whole application to check that the layers work together.",
          },
          points: [
            {
              vi: "Nó chậm nhất, nên chỉ viết cho vài luồng quan trọng.",
              en: "It is the slowest kind, so keep it for a few important flows.",
            },
            {
              vi: "Test rollback thì không commit, nên listener sau commit không chạy.",
              en: "A test that rolls back never commits, so after-commit listeners don't run.",
            },
          ],
          hook: {
            vi: "Với RANDOM_PORT, hãy xoá dữ liệu trước mỗi test hoặc dùng id ngẫu nhiên.",
            en: "With RANDOM_PORT, clear the data before each test or use random ids.",
          },
          art: {
            kind: "compare",
            sides: [
              {
                name: { vi: "MOCK (mặc định)", en: "MOCK (default)" },
                items: [
                  { vi: "Không chạy server, không mở cổng", en: "No server, no open port" },
                  { vi: "Gọi bằng MockMvc, thêm `@AutoConfigureMockMvc`", en: "Call it with MockMvc, add `@AutoConfigureMockMvc`" },
                  { vi: "Request chạy cùng thread với test", en: "Requests run on the test's thread" },
                  { vi: "`@Transactional` trên test rollback được", en: "`@Transactional` on the test rolls back" },
                ],
              },
              {
                name: "RANDOM_PORT",
                items: [
                  { vi: "Chạy Tomcat thật ở một cổng trống", en: "Runs real Tomcat on a free port" },
                  { vi: "Gọi HTTP thật, ví dụ bằng RestTestClient", en: "Real HTTP calls, for example with RestTestClient" },
                  { vi: "Request chạy ở thread của Tomcat", en: "Requests run on Tomcat's threads" },
                  { vi: "Server tự commit, test không rollback được", en: "The server commits; the test can't roll back" },
                ],
              },
            ],
          },
          wide: true,
        },
        {
          id: "testcontainers",
          title: { vi: "Testcontainers và @ServiceConnection", en: "Testcontainers and @ServiceConnection" },
          key: {
            vi: "Testcontainers chạy PostgreSQL thật trong Docker, `@ServiceConnection` tự nối DataSource vào đó.",
            en: "Testcontainers runs real PostgreSQL in Docker, and `@ServiceConnection` points the DataSource at it.",
          },
          points: [
            {
              vi: "Dùng cùng phiên bản PostgreSQL với production.",
              en: "Use the same PostgreSQL version as production.",
            },
            {
              vi: "H2 là database khác, thiếu toán tử `jsonb` của PostgreSQL.",
              en: "H2 is a different database and lacks PostgreSQL's `jsonb` operators.",
            },
            {
              vi: "Đặt trong `@TestConfiguration` rồi `@Import` để các test dùng chung.",
              en: "Put it in a `@TestConfiguration` and `@Import` it so tests share it.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "@Bean @ServiceConnection" },
              { code: "PostgreSQLContainer postgres() {" },
              { code: '  return new PostgreSQLContainer("postgres:18"); }' },
            ],
          },
        },
        {
          id: "context-cache",
          title: { vi: "Spring dùng lại context giữa các class test", en: "Spring reuses the context between test classes" },
          key: {
            vi: "Các class test cùng cấu hình dùng chung một context, chỉ khởi động một lần.",
            en: "Test classes with the same configuration share one context, which starts only once.",
          },
          points: [
            {
              vi: "Khác `@MockitoBean`, property hay profile thì Spring tạo context mới.",
              en: "A different `@MockitoBean`, property or profile makes Spring build a new context.",
            },
            {
              vi: "`@DirtiesContext` bỏ context đang có, class sau phải khởi động lại.",
              en: "`@DirtiesContext` discards the context, so the next class starts again.",
            },
            {
              vi: "Gom cấu hình chung vào một annotation để bộ test chạy nhanh.",
              en: "Put the shared setup in one annotation to keep the suite fast.",
            },
          ],
          art: {
            kind: "slots",
            rows: [
              { label: "context 1", items: ["OrderFlowTest", "UserFlowTest"] },
              { label: "context 2", items: [{ vi: "PaymentFlowTest, có `@MockitoBean` riêng", en: "PaymentFlowTest, with its own `@MockitoBean`" }] },
            ],
          },
        },
      ],
      questions: [
        {
          q: { vi: "@WebMvcTest, @DataJpaTest và @SpringBootTest khác nhau thế nào?", en: "How do @WebMvcTest, @DataJpaTest and @SpringBootTest differ?" },
          a: {
            vi: "@WebMvcTest chỉ nạp tầng web nên em dùng để kiểm URL, JSON và mã lỗi, còn service là mock. @DataJpaTest chỉ nạp JPA để kiểm query và mapping. @SpringBootTest nạp cả ứng dụng nên chậm hơn, em chỉ dùng cho vài luồng chính.",
            en: "@WebMvcTest loads only the web layer, so I use it for URLs, JSON and error codes, with the service mocked. @DataJpaTest loads only JPA, for queries and mappings. @SpringBootTest loads the whole application and is slower, so I keep it for a few main flows.",
          },
          question: { topic: "testing", slug: "spring-boot-slice-tests" },
        },
        {
          q: { vi: "Vì sao nên dùng Testcontainers thay cho H2?", en: "Why use Testcontainers instead of H2?" },
          a: {
            vi: "Vì H2 là database khác: cú pháp SQL, kiểu dữ liệu và cách khoá dòng không giống PostgreSQL, nên test chạy qua mà production vẫn có thể lỗi. Testcontainers chạy đúng PostgreSQL cùng phiên bản production. Đổi lại, máy chạy test phải có Docker và khởi động lâu hơn.",
            en: "H2 is a different database: its SQL syntax, data types and row locking don't match PostgreSQL, so a test can pass while production fails. Testcontainers runs PostgreSQL in the same version as production. The cost is that the machine needs Docker and startup takes longer.",
          },
          question: { topic: "testing", slug: "testcontainers-vs-h2-integration-tests" },
        },
        {
          q: { vi: "Bộ test Spring Boot chạy chậm thì xử lý thế nào?", en: "What do you do about a slow Spring Boot test suite?" },
          a: {
            vi: "Em đếm xem Spring khởi động bao nhiêu context, vì mỗi tổ hợp @MockitoBean, property hay profile khác nhau là một context mới. Sau đó em gom cấu hình về một annotation chung, dùng chung container và chuyển phần kiểm logic sang unit test.",
            en: "I count how many contexts Spring starts, because every different mix of @MockitoBean, properties or profiles is a new one. Then I move the setup into one shared annotation, share the container, and turn logic checks into unit tests.",
          },
          question: { topic: "testing", slug: "slow-spring-boot-test-suite" },
        },
      ],
      recall: [
        { vi: "Unit test không khởi động Spring.", en: "Unit tests don't start Spring." },
        { vi: "`@WebMvcTest` cần `@MockitoBean` cho service.", en: "`@WebMvcTest` needs `@MockitoBean` for the service." },
        { vi: "`@DataJpaTest` tự rollback sau mỗi test.", en: "`@DataJpaTest` rolls back after each test." },
        { vi: "RANDOM_PORT chạy server thật, test không rollback được.", en: "RANDOM_PORT runs a real server; the test can't roll back." },
        { vi: "`@ServiceConnection` nối DataSource vào container.", en: "`@ServiceConnection` connects the DataSource to the container." },
        { vi: "Cấu hình test khác nhau thì tạo context mới.", en: "Different test configuration means a new context." },
      ],
    },
  ],
};
