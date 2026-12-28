import type { Notebook } from "../types";

// Sổ tay Spring: container và bean trước, rồi auto-configuration, @Transactional, MVC và Security. Đúng với Spring Boot 4.2 (12/2026).
// Luật độ dài ở types.ts (test giữ).
export const spring: Notebook = {
  id: "spring",
  title: { vi: "Spring", en: "Spring" },
  summary: {
    vi: "IoC/DI, vòng đời bean, auto-configuration, @Transactional, Spring MVC và Security cơ bản.",
    en: "IoC/DI, the bean lifecycle, auto-configuration, @Transactional, Spring MVC and Security basics.",
  },
  priceVnd: 19_000,
  pages: [
    {
      id: "ioc-di",
      title: { vi: "IoC, DI và Spring bean", en: "IoC, DI and Spring beans" },
      topics: ["spring-boot"],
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
            {
              vi: "Không tự `new` phụ thuộc nên test dễ thay bằng mock.",
              en: "Classes don't `new` their dependencies, so tests can pass in mocks.",
            },
          ],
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
            kind: "table",
            head: [
              { vi: "Kiểu", en: "Kind" },
              { vi: "Khi nào", en: "When" },
            ],
            rows: [
              [
                "Constructor",
                {
                  vi: "nên dùng mặc định, cho phụ thuộc bắt buộc",
                  en: "the default choice, for required dependencies",
                },
              ],
              ["Setter", { vi: "phụ thuộc không bắt buộc", en: "optional dependencies" }],
              [
                "Field (@Autowired)",
                {
                  vi: "nên tránh vì khó thấy phụ thuộc và khó test",
                  en: "avoid: dependencies are hidden and tests are harder",
                },
              ],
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
          points: [
            {
              vi: "@Service, @Repository và @Controller đều là @Component.",
              en: "@Service, @Repository and @Controller are all @Component.",
            },
            {
              vi: "@Repository còn đổi lỗi database thành `DataAccessException` của Spring.",
              en: "@Repository also translates database errors into Spring's `DataAccessException`.",
            },
            {
              vi: "@Bean đặt trên method, thường nằm trong class @Configuration.",
              en: "@Bean goes on a method, usually inside a @Configuration class.",
            },
          ],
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
            kind: "table",
            head: ["Scope", { vi: "Số instance", en: "Instances" }],
            rows: [
              ["singleton", { vi: "một cho mỗi container", en: "one per container" }],
              ["prototype", { vi: "tạo mới mỗi lần lấy từ container", en: "a new one on every lookup" }],
              [
                "request / session",
                {
                  vi: "một cho mỗi HTTP request hoặc session",
                  en: "one per HTTP request or session",
                },
              ],
            ],
          },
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
              vi: "Thiếu cả hai thì Spring chọn bean trùng tên tham số.",
              en: "With neither, Spring picks the bean whose name matches the parameter.",
            },
            {
              vi: "Inject `List<T>` để nhận tất cả bean cùng kiểu.",
              en: "Inject a `List<T>` to receive every bean of that type.",
            },
          ],
          hook: {
            vi: "Lỗi NoUniqueBeanDefinitionException nghĩa là có nhiều bean cùng kiểu mà Spring không biết chọn bean nào.",
            en: "NoUniqueBeanDefinitionException means several beans have the same type and Spring can't tell which one to use.",
          },
        },
        {
          id: "circular",
          title: { vi: "Phụ thuộc vòng (circular dependency)", en: "Circular dependencies" },
          key: {
            vi: "Bean A cần B, B cần A thì Spring Boot mặc định không khởi động.",
            en: "If bean A needs B and B needs A, Spring Boot refuses to start by default.",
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
          hook: {
            vi: "Spring Boot chặn phụ thuộc vòng từ bản 2.6, nên dự án cũ khi nâng cấp hay gặp lỗi này.",
            en: "Spring Boot has blocked cycles since 2.6, so old projects often hit this error when they upgrade.",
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
              ["InitializingBean.afterPropertiesSet()", { vi: "bean implement interface của Spring", en: "the bean implements a Spring interface" }],
              ["@Bean(initMethod = \"init\")", { vi: "trên @Bean, cho class thư viện không sửa được", en: "on @Bean, for library classes you can't edit" }],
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
            kind: "table",
            head: ["", { vi: "Chạy khi nào", en: "Runs" }, { vi: "Ví dụ", en: "Example" }],
            rows: [
              ["BeanFactoryPostProcessor", { vi: "trước khi tạo các bean", en: "before the beans are created" }, { vi: "thay `${...}` bằng giá trị thật", en: "replaces `${...}` with real values" }],
              ["BeanPostProcessor", { vi: "trước và sau bước init của từng bean", en: "before and after each bean's init" }, { vi: "tạo proxy cho @Transactional, @Async", en: "creates proxies for @Transactional, @Async" }],
            ],
          },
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
              vi: "Từ Boot 3.4, graceful shutdown bật sẵn, chờ request đang chạy xong.",
              en: "Since Boot 3.4 graceful shutdown is on by default and waits for running requests.",
            },
          ],
          hook: {
            vi: "`kill -9` dừng tiến trình ngay nên @PreDestroy không chạy, hãy dùng `kill` (gửi SIGTERM).",
            en: "`kill -9` stops the process at once, so @PreDestroy never runs; use plain `kill`, which sends SIGTERM.",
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
            kind: "table",
            head: ["Annotation", { vi: "Tác dụng", en: "What it does" }],
            rows: [
              ["@SpringBootConfiguration", { vi: "đánh dấu class này là @Configuration", en: "marks this class as a @Configuration" }],
              ["@EnableAutoConfiguration", { vi: "bật auto-configuration", en: "turns on auto-configuration" }],
              ["@ComponentScan", { vi: "tìm các class có @Component", en: "finds classes with @Component" }],
            ],
          },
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
              vi: "Từ Boot 3, `spring.factories` không còn dùng để khai auto-configuration.",
              en: "Since Boot 3, `spring.factories` is no longer used to list auto-configurations.",
            },
            {
              vi: "Boot xét auto-configuration sau khi đã đọc bean bạn khai.",
              en: "Boot evaluates auto-configurations after reading the beans you declared.",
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
              vi: "`spring-boot-starter-webmvc` gồm Spring MVC, Jackson và Tomcat nhúng.",
              en: "`spring-boot-starter-webmvc` brings Spring MVC, Jackson and embedded Tomcat.",
            },
            {
              vi: "Từ Boot 4, tên này thay cho `spring-boot-starter-web`.",
              en: "Since Boot 4, that name replaces `spring-boot-starter-web`.",
            },
            {
              vi: "Boot quản lý version, nên không ghi version vào từng dependency.",
              en: "Boot manages versions, so don't write one on each dependency.",
            },
          ],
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
            vi: "Xem báo cáo auto-configuration với --debug",
            en: "Reading the auto-configuration report with --debug",
          },
          key: {
            vi: "Chạy ứng dụng với `--debug` để xem auto-configuration nào bật, tắt và vì sao.",
            en: "Run the application with `--debug` to see which auto-configurations are on or off, and why.",
          },
          hook: {
            vi: "Tìm trong phần Negative matches của báo cáo để biết điều kiện nào không đạt.",
            en: "Look under Negative matches in the report to see which condition failed.",
          },
          points: [
            {
              vi: "Ứng dụng đang chạy thì xem ở Actuator `/actuator/conditions`.",
              en: "For a running application, open Actuator's `/actuator/conditions`.",
            },
            {
              vi: "Endpoint này không mở sẵn qua HTTP, phải khai mới dùng được.",
              en: "That endpoint isn't exposed over HTTP by default; you have to expose it.",
            },
          ],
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
            kind: "flow",
            steps: [
              { vi: "nơi gọi", en: "caller" },
              { vi: "proxy mở transaction", en: "proxy begins transaction" },
              { vi: "method của bean", en: "bean method" },
              { vi: "proxy commit hoặc rollback", en: "proxy commits or rolls back" },
            ],
          },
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
            kind: "code",
            lines: [
              {
                code: "public void a() { b(); }",
                note: {
                  vi: "tức là this.b(), không qua proxy",
                  en: "same as this.b(), skips the proxy",
                },
              },
              {
                code: "@Transactional public void b() { … }",
                note: { vi: "không mở transaction", en: "opens no transaction" },
              },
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
            vi: "UnexpectedRollbackException: hai bean dùng chung một transaction, bean trong đã lỗi nên bean ngoài không commit được nữa.",
            en: "UnexpectedRollbackException: two beans share one transaction, the inner one failed, so the outer one can no longer commit.",
          },
          points: [
            {
              vi: "Checked exception vẫn commit, muốn rollback thì khai `rollbackFor = Exception.class`.",
              en: "Checked exceptions still commit; to roll back, set `rollbackFor = Exception.class`.",
            },
            {
              vi: "Bắt lỗi rồi không ném lại thì transaction vẫn commit.",
              en: "If you catch the exception and don't rethrow it, the transaction still commits.",
            },
            {
              vi: "Lỗi từ bean @Transactional khác thì bắt lại vẫn bị rollback.",
              en: "If it came from another @Transactional bean, catching it still ends in rollback.",
            },
          ],
        },
        {
          id: "propagation",
          title: "Propagation: REQUIRED, REQUIRES_NEW, NESTED",
          key: {
            vi: "REQUIRED dùng chung transaction đang có, REQUIRES_NEW luôn mở một transaction riêng.",
            en: "REQUIRED joins the current transaction; REQUIRES_NEW always opens a separate one.",
          },
          points: [
            {
              vi: "REQUIRES_NEW giữ thêm một connection, dễ làm cạn connection pool.",
              en: "REQUIRES_NEW holds a second connection and can exhaust the connection pool.",
            },
            {
              vi: "NESTED dùng savepoint của JDBC, JpaTransactionManager mặc định không hỗ trợ.",
              en: "NESTED uses JDBC savepoints; JpaTransactionManager doesn't support it by default.",
            },
          ],
          art: {
            kind: "table",
            head: [
              { vi: "Kiểu", en: "Kind" },
              { vi: "Tác dụng", en: "What it does" },
            ],
            rows: [
              [
                "REQUIRED",
                {
                  vi: "mặc định: có transaction thì dùng, chưa có thì tạo",
                  en: "default: joins a transaction or creates one",
                },
              ],
              [
                "REQUIRES_NEW",
                {
                  vi: "tạm dừng transaction ngoài, commit riêng (ví dụ audit log)",
                  en: "suspends the outer one, commits separately (e.g. audit log)",
                },
              ],
              [
                "NESTED",
                {
                  vi: "tạo savepoint trong cùng transaction",
                  en: "creates a savepoint in the same transaction",
                },
              ],
            ],
          },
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
      blocks: [
        {
          id: "request-flow",
          title: {
            vi: "DispatcherServlet và đường đi của request",
            en: "DispatcherServlet and the request flow",
          },
          key: {
            vi: "Request đi qua các filter, tới DispatcherServlet, rồi được chuyển cho đúng controller.",
            en: "A request passes the filters, reaches DispatcherServlet, and is handed to the right controller.",
          },
          points: [
            {
              vi: "HandlerMapping tìm method của controller khớp với URL và HTTP method.",
              en: "HandlerMapping finds the controller method for the URL and HTTP method.",
            },
            {
              vi: "HttpMessageConverter dùng Jackson để đổi object trả về thành JSON.",
              en: "An HttpMessageConverter uses Jackson to turn the returned object into JSON.",
            },
            {
              vi: "Boot 4 dùng Jackson 3, package đổi thành `tools.jackson`.",
              en: "Boot 4 uses Jackson 3, whose package is now `tools.jackson`.",
            },
          ],
          art: {
            kind: "flow",
            steps: ["Filter", "DispatcherServlet", "HandlerMapping", "Interceptor", "Controller", "JSON"],
          },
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
              vi: "@RequestParam mặc định bắt buộc, thiếu tham số thì trả 400.",
              en: "@RequestParam is required by default; a missing parameter gives 400.",
            },
          ],
          art: {
            kind: "table",
            head: ["Annotation", { vi: "Dùng cho", en: "Used for" }],
            rows: [
              ["@PathVariable", "/users/{id}"],
              ["@RequestParam", "?page=2"],
              ["@RequestBody", { vi: "đổi body JSON thành object", en: "turns the JSON body into an object" }],
              ["@Valid", { vi: "kiểm tra DTO, không hợp lệ thì trả 400", en: "validates the DTO, returns 400 if invalid" }],
            ],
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
              vi: "Nó không bắt được exception ném ra từ filter.",
              en: "It can't catch exceptions thrown in a filter.",
            },
            {
              vi: "Handler khai đúng kiểu exception được chọn trước handler của `Exception`.",
              en: "A handler for the exact exception type is chosen before one for `Exception`.",
            },
          ],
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
          id: "filter-vs-interceptor",
          title: { vi: "Filter và HandlerInterceptor", en: "Filter and HandlerInterceptor" },
          key: {
            vi: "Filter thuộc Servlet và chạy trước, HandlerInterceptor thuộc Spring MVC và chạy quanh controller.",
            en: "A Filter belongs to the Servlet API and runs first; a HandlerInterceptor belongs to Spring MVC and runs around the controller.",
          },
          hook: {
            vi: "Cần biết method controller nào sắp chạy thì dùng HandlerInterceptor, cần đọc hoặc bọc cả request thì dùng Filter.",
            en: "Use a HandlerInterceptor when you need to know which controller method will run; use a Filter when you need to read or wrap the whole request.",
          },
          points: [
            {
              vi: "`preHandle` trả về `false` thì controller không được gọi.",
              en: "If `preHandle` returns `false`, the controller isn't called.",
            },
          ],
          art: {
            kind: "table",
            head: ["", "Filter", "HandlerInterceptor"],
            rows: [
              [{ vi: "Xử lý", en: "Handles" }, { vi: "mọi request vào ứng dụng", en: "every request to the application" }, { vi: "request đi qua DispatcherServlet", en: "requests that go through DispatcherServlet" }],
              [{ vi: "Biết method controller nào", en: "Knows the controller method" }, { vi: "không", en: "no" }, { vi: "có", en: "yes" }],
              [{ vi: "Dùng cho", en: "Use for" }, { vi: "security, CORS, ghi log", en: "security, CORS, logging" }, { vi: "kiểm tra theo từng controller", en: "per-controller checks" }],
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
              vi: "Spring kiểm chữ ký và `exp`, khai `issuer-uri` thì kiểm thêm `iss`.",
              en: "Spring checks the signature and `exp`; set `issuer-uri` and it checks `iss` too.",
            },
            {
              vi: "Muốn kiểm `aud` thì phải khai thêm property `audiences`.",
              en: "To check `aud`, you also have to set the `audiences` property.",
            },
            {
              vi: "Chỉ tắt CSRF khi token gửi qua header, không qua cookie.",
              en: "Disable CSRF only when the token travels in a header, not in a cookie.",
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
              vi: "BCrypt chỉ xử lý được mật khẩu dài tối đa 72 byte.",
              en: "BCrypt can only handle passwords of up to 72 bytes.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "PasswordEncoderFactories.createDelegatingPasswordEncoder()",
                note: { vi: "hash lưu có dạng {bcrypt}$2a$...", en: "stored hash looks like {bcrypt}$2a$..." },
              },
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
        { vi: "@RestController gồm @Controller và @ResponseBody.", en: "@RestController is @Controller plus @ResponseBody." },
        { vi: "@RestControllerAdvice xử lý exception của mọi controller.", en: "@RestControllerAdvice handles exceptions from every controller." },
        { vi: "Spring Security chạy ở filter, trước DispatcherServlet.", en: "Spring Security runs in filters, before DispatcherServlet." },
        { vi: "401 là chưa xác thực, 403 là thiếu quyền.", en: "401 is not authenticated, 403 is not allowed." },
        { vi: "Băm mật khẩu bằng BCrypt hoặc Argon2.", en: "Hash passwords with BCrypt or Argon2." },
      ],
    },
  ],
};
