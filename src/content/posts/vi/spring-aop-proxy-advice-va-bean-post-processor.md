---
title: "Spring AOP và BeanPostProcessor: proxy, pointcut và thứ tự advice"
description: "Spring AOP chạy bằng proxy do một BeanPostProcessor tạo ra: aspect, pointcut, năm loại advice và thứ tự chạy đo trên Spring 7, nhiều aspect với @Order, AspectJ khác gì, BeanPostProcessor và BeanFactoryPostProcessor, vì sao bean bị inject vào BPP mất proxy."
date: 2026-11-19
area: spring
level: mid
access: pro_only
kind: concept
series: backend-fundamentals
tags: [spring-aop, proxy, bean-post-processor, aspectj, pointcut]
---

`@Transactional`, `@Async`, `@Cacheable` hay aspect log tự viết đều chạy qua proxy: bài này nói ai tạo proxy, lúc nào, advice nào chạy trước, và vì sao aspect "không chạy". Nên đọc trước phần proxy và bean lifecycle trong [IoC và Dependency Injection](/posts/ioc-va-dependency-injection).

:::summary
```mermaid
flowchart LR
  C["Bean khác gọi"] --> P["Proxy: chạy advice"]
  P --> T["Object thật"]
  T -- "this.audit()" --> T
  BPP["BPP after-init"] -. "tạo" .-> P
```

- **AOP** gom việc lặp (log, transaction, phân quyền) vào **aspect**; Spring cài bằng **proxy** bọc bean.
- Chỉ chặn **lời gọi qua proxy**: không chặn `this.method()`, method `private`/`final`/`static`.
- Một aspect: `@Around` → `@Before` → method → `@AfterReturning` → `@After` → `@Around` (sau).
- Nhiều aspect: `@Order` nhỏ hơn bọc ngoài cùng; retry phải ở ngoài `@Transactional`.
- **BeanPostProcessor** (BPP) tạo proxy; bean inject vào BPP bị tạo sớm nên **mất** mọi aspect.

**Đọc tiếp nếu:** `@Transactional` hay aspect của bạn "không chạy" mà không có lỗi nào.
:::

::::sheet
### AOP và từ vựng
**Aspect** gom việc lặp ở nhiều method (log, transaction, phân quyền) vào một chỗ. **Pointcut** chọn chạy ở đâu, **advice** là chạy gì.

```java
@Aspect @Component
class TimingAspect {
  @Around("@annotation(com.shop.Timed)")
  Object time(ProceedingJoinPoint pjp)
      throws Throwable {
    long t0 = System.nanoTime();
    try { return pjp.proceed(); }
    finally { log(System.nanoTime() - t0); }
  }
}
```

### Proxy được tạo thế nào
Một **BeanPostProcessor** (auto-proxy creator) bọc bean bằng **proxy** ở bước `postProcessAfterInitialization`. Chỉ lời gọi đi qua proxy mới chạy advice.

```mermaid
flowchart TD
  A["BFPP sửa BeanDefinition"] --> B["Tạo instance + inject"]
  B --> C["BPP before, @PostConstruct"]
  C --> D["BPP after: tạo proxy"]
  D --> E["Caller gọi proxy"]
  E --> F["Chuỗi advice"]
  F --> G["Object thật"]
```

### Thứ tự advice
Trong một aspect, `@After` giống `finally`: luôn chạy. Giữa các aspect, **`@Order` nhỏ hơn** bọc ngoài cùng: vào trước, ra sau.

- `@Around` trước → `@Before` → method
- → `@AfterReturning` hoặc `@AfterThrowing`
- → `@After` → `@Around` sau
- Chọn advice yếu nhất đủ dùng, `@Around` dễ quên `proceed()`

### Proxy không chặn được gì
Boot mặc định dùng **CGLIB** (lớp con lúc chạy); JDK proxy chỉ có kiểu interface. Gọi `this.method()` không qua proxy: đó là **self-invocation**.

| Không chặn | Vì sao |
| --- | --- |
| `this.audit()` | Không đi qua proxy |
| `private`, `final`, `static` | CGLIB không override được |
| Constructor, field | Spring AOP chỉ có join point method |

### BFPP, BPP và AspectJ
**BFPP** sửa định nghĩa bean trước khi tạo; **BPP** sửa hoặc thay instance sau khi tạo. AspectJ gắn vào bytecode nên chặn cả lời gọi nội bộ.

| | Làm việc với | Ví dụ |
| --- | --- | --- |
| BFPP | `BeanDefinition` | thay `${...}` |
| BPP | Instance | `@Autowired`, tạo proxy AOP |
| AspectJ | Bytecode | method private, constructor |

### Ghi nhớ
- Không có BPP thì không có AOP.
- `@Order` nhỏ là búp bê ngoài cùng.
- Retry phải bọc ngoài `@Transactional`: mỗi lần thử một transaction.
- `@Around` luôn `return pjp.proceed()`.
### Điểm phỏng vấn
- Aspect "không chạy", kiểm gì? → Self-invocation, method private/final, bean không phải proxy.
- JDK proxy và CGLIB? → Interface so với lớp con; Boot mặc định CGLIB.
- BPP và BFPP? → BPP sửa instance, BFPP sửa định nghĩa bean.
### Lỗi thường gặp
- Inject service vào BPP: service tạo quá sớm, mất mọi aspect, chỉ có WARN.
- Retry nằm trong transaction: lần thử lại chạy trên transaction đã hỏng.
- Pointcut `execution(* *(..))` khớp cả bean framework, khởi động chậm.
::::

## 1. Vấn đề

`OrderService.placeOrder()` gọi `this.audit()`, cả hai có `@Timed`. Dashboard chỉ có số đo của `placeOrder`, còn `audit` thì **0 lần**, không một dòng lỗi.

## 2. Ý chính

Spring không sửa class của bạn. Nó đặt một **proxy** trước bean: bean khác gọi vào proxy, proxy chạy **advice** rồi mới gọi object thật. Lời gọi bên trong object thật (`this.x()`) không đi qua proxy.

| Thuật ngữ | Nghĩa |
| --- | --- |
| **Aspect** | class `@Aspect` gom pointcut và advice |
| **Pointcut** | chọn method nào: `execution(* com.shop..*Service.*(..))`, `@annotation(Timed)` |
| **Advice** | chạy gì: `@Before`, `@AfterReturning`, `@AfterThrowing`, `@After` (như `finally`), `@Around` |
| **Proxy** | Boot mặc định dùng **CGLIB** (lớp con lúc chạy) cho mọi bean |

### 2.1 Nhiều aspect thì ai bọc ai?

`@Order` **nhỏ hơn** vào trước, ra sau, tức bọc ngoài cùng. Không đặt thì thứ tự không xác định.

- **Kiểm quyền**: ngoài cùng, request bị từ chối không mở transaction.
- **Retry**: ngoài `@Transactional`, để mỗi lần thử là transaction mới.
- `@Transactional`, `@Cacheable`: mặc định thứ tự thấp nhất, nằm trong cùng.

### 2.2 Aspect hay BeanPostProcessor?

**BPP** chạy cho từng bean lúc khởi tạo và có thể trả về object khác. Bộ tạo proxy AOP chính là một BPP.

| Nhu cầu | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Aspect `@Around`/`@AfterReturning` | log, đo giờ, audit, retry quanh method | cần chặn lời gọi nội bộ hoặc method private |
| BPP tự viết | đăng ký mọi bean có annotation riêng vào registry | khởi tạo cho một bean: dùng `@PostConstruct` |
| AspectJ weaving | nhiều ca self-invocation thật | ứng dụng nghiệp vụ thường: Spring AOP đủ |

## 3. Trong Java

```java
@Aspect @Component @Order(2)
public class TimingAspect {
    @Around("@annotation(com.shop.Timed)")
    public Object time(ProceedingJoinPoint pjp) throws Throwable {
        long t0 = System.nanoTime();
        try {
            return pjp.proceed();               // quên return: người gọi nhận null
        } finally {
            log.info("{} {}µs", pjp.getSignature().getName(), (System.nanoTime() - t0) / 1000);
        }
    }
}
// order.placeOrder() -> "placeOrder 812µs"
// this.audit() bên trong -> không có dòng nào
```

Sửa self-invocation: tách `audit` sang bean khác. Tự inject `@Lazy self` chạy được nhưng che thiết kế. Ngôn ngữ khác: NestJS interceptor, Python decorator làm cùng việc nhưng không có bẫy proxy.

::::deep[Bean inject vào BPP mất aspect]
Spring tạo BPP **trước** bean thường. BPP (nhất là `PriorityOrdered`) nhận một service qua constructor thì service bị tạo trước bộ tạo proxy, không bao giờ được bọc. `@Transactional`, `@Async`, aspect đều im lặng không chạy.

Dấu hiệu duy nhất là một dòng WARN: `Bean 'auditService' ... is not eligible for getting processed by all BeanPostProcessors (for example: not eligible for auto-proxying)`.

Sửa: khai báo BPP bằng `@Bean static`, không inject bean nghiệp vụ; cần thì dùng `ObjectProvider<T>` và gọi lúc xử lý bean.
::::

## 4. Làm việc với AI

**Giao cho AI:** viết aspect và test chứng minh aspect chạy (đếm số lần gọi, kiểm `AopUtils.isAopProxy(bean)`).

**Tự kiểm trong code AI viết:**

- [ ] `@Around` khai báo trả `Object` và `return pjp.proceed()`.
- [ ] Không có method `@Transactional`/`@Timed` được gọi qua `this`.
- [ ] Aspect retry có `@Order` nhỏ hơn transaction, có test lỗi giả ở lần gọi đầu.
- [ ] Pointcut hẹp; không có `execution(* *(..))`.
- [ ] Log khởi động không có "not eligible for auto-proxying".

## 5. Bài tập

### Bài 1: Đoán thứ tự

`SecurityAspect` `@Order(1)` chỉ có `@Around`. `TimingAspect` `@Order(2)` có `@Around`, `@Before`, `@AfterReturning`, `@After`. Gọi `orderService.placeOrder()` từ bean khác, method này gọi `this.audit()`. Viết thứ tự các dòng in. Đổi `@Order` cho nhau thì sao?

::::deep[Lời giải Bài 1]
```text
[1] security around: before
[2] timing around: before
[2] timing before
[2] timing afterReturning
[2] timing after (finally)
[2] timing around: after
[1] security around: after
```

`audit()` không có dòng nào vì gọi qua `this`. Đổi `@Order`: khối `[2]` nằm ngoài, khối `[1]` nằm sát method; thứ tự bên trong mỗi aspect giữ nguyên.
::::

### Bài 2: Retry "đã thêm" mà vẫn lỗi

AI thêm aspect `@Retryable` tự viết, không có `@Order`, cho method `@Transactional` hay gặp deadlock. Log vẫn đầy `UnexpectedRollbackException`. Giải thích và sửa.

::::deep[Lời giải Bài 2]
Không có `@Order` thì retry cùng thứ tự thấp nhất với `@Transactional`, ai bọc ai là ngẫu nhiên. Ở đây retry nằm **trong** transaction: lần thử hai chạy trên transaction đã bị đánh dấu rollback-only, commit ném `UnexpectedRollbackException`.

Sửa: `@Order(Ordered.HIGHEST_PRECEDENCE)` cho aspect retry, để mỗi lần thử mở transaction mới. Kiểm bằng test cho repository ném deadlock ở lần gọi đầu rồi thành công ở lần hai.
::::

## Tóm tắt

- Spring AOP chạy bằng proxy; `this.method()` không qua aspect.
- Một aspect: `@Around` → `@Before` → method → `@AfterReturning` → `@After`.
- `@Order` nhỏ bọc ngoài cùng; retry ngoài `@Transactional`.
- Bộ tạo proxy là một BPP; đừng inject bean nghiệp vụ vào BPP.

Đọc thêm: [IoC và Dependency Injection](/posts/ioc-va-dependency-injection).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| cross-cutting concern | /krɔːs ˈkʌt.ɪŋ kənˈsɝːn/ | việc cắt ngang nhiều module | "Logging and transactions are cross-cutting concerns, so they live in aspects." |
| aspect | /ˈæs.pekt/ | module AOP | "The timing aspect wraps every method annotated with @Timed." |
| pointcut | /ˈpɔɪnt.kʌt/ | biểu thức chọn điểm áp | "The pointcut matches public methods in the service package." |
| advice | /ədˈvaɪs/ | code chạy tại điểm áp | "Around advice decides whether the method runs at all." |
| join point | /dʒɔɪn pɔɪnt/ | điểm có thể chen vào | "In Spring AOP the only join point is method execution." |
| weaving | /ˈwiː.vɪŋ/ | gắn aspect vào code | "AspectJ weaves at compile time or load time; Spring AOP uses runtime proxies." |
| precedence | /ˈpres.ə.dəns/ | độ ưu tiên | "The aspect with higher precedence runs first on the way in." |
| self-invocation | /self ˌɪn.vəˈkeɪ.ʃən/ | tự gọi method trong cùng object | "Self-invocation bypasses the proxy, so the advice never runs." |
| post-processor | /poʊst ˈprɑː.ses.ɚ/ | bộ xử lý sau | "The auto-proxy creator is a bean post-processor." |
| eagerly | /ˈiː.ɡɚ.li/ | sớm, ngay lập tức | "That service was created eagerly for a post-processor and lost its proxy." |

---

Ghi chép tự tổng hợp từ tài liệu chính thức và kinh nghiệm thực tế.
