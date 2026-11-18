---
title: "ORM và JPA: JPQL, native query, @Transactional và locking"
description: "Giới hạn của derived query, JPQL và native query với @Query và @Modifying, truy vấn động, các cạm bẫy của @Transactional, optimistic và pessimistic locking, open-session-in-view."
date: 2026-11-17
area: database
level: senior
kind: concept
series: backend-fundamentals
tags: [jpa, jpql, native-query, transactional, optimistic-locking, open-session-in-view]
---

> Cụm bài **ORM và JPA**: [1. Entity và repository](/posts/orm-va-jpa) · [2. Quan hệ entity](/posts/jpa-quan-he-va-persistence-context) · [3. Schema E-Learning, DTO, JSON](/posts/jpa-anh-xa-e-learning-va-json) · [4. Persistence context và N+1](/posts/jpa-persistence-context-va-n-plus-1) · **5. JPQL, @Transactional, locking**

[Bài 1](/posts/orm-va-jpa) đã nói về entity và repository, [bài 2](/posts/jpa-quan-he-va-persistence-context) và [bài 3](/posts/jpa-anh-xa-e-learning-va-json) về quan hệ entity và schema E-Learning, [bài 4](/posts/jpa-persistence-context-va-n-plus-1) về persistence context và N+1. Bài này giải quyết hai vấn đề slide buổi ORM 3 đặt ra: **truy vấn phức tạp** khi derived query không đủ, và **cập nhật hiệu quả** khi không muốn select rồi mới update. Sau đó là các chủ đề senior: `@Transactional` hoạt động thế nào và hỏng ở đâu, khoá lạc quan và bi quan, và vì sao nên tắt open-session-in-view.

## 1. Đặt vấn đề

### 1.1. Truy vấn: derived query không đủ

Derived query sinh câu truy vấn từ tên method. Tiện cho truy vấn đơn giản, nhưng khi phức tạp:

```java
List<Course> findByStatusAndPriceBetweenAndTeacherNameContainingIgnoreCaseOrderByCreatedAtDesc(
        CourseStatus status, BigDecimal min, BigDecimal max, String teacherName);
```

- **Tên method dài, khó đọc**, khó review.
- **Không hỗ trợ** các truy vấn như GROUP BY, HAVING, subquery, hàm tổng hợp phức tạp (join đơn giản qua property path thì có, như `TeacherName` ở trên).
- **Không hỗ trợ điều kiện động**: mỗi tổ hợp bộ lọc cần một method khác.

Giải pháp: `@Query` với **JPQL** hoặc **native SQL**, và với điều kiện động thì dùng **Specification/Criteria** (mục 4).

### 1.2. Lưu dữ liệu: phải select trước khi update

:::tradeoff[Load rồi sửa entity hay bulk update `@Modifying`]{level=mid}
Cách "chuẩn" với JPA để sửa dữ liệu là load entity, sửa field, để dirty checking sinh UPDATE. Nghĩa là mỗi lần update tốn một SELECT, và cập nhật 10.000 dòng thì load 10.000 entity.

Giải pháp: **bulk update/delete** bằng `@Modifying` + `@Query` (JPQL hoặc native), một câu SQL tác động trực tiếp lên nhiều dòng.

Nhưng cũng nói thêm: không phải lúc nào "select trước" cũng là vấn đề. Load rồi sửa cho bạn validation nghiệp vụ, `@Version` (optimistic lock), callback `@PreUpdate`, cascade và audit. Bulk update bỏ qua tất cả những thứ đó. Và nếu chỉ cần gán khoá ngoại, `getReferenceById(id)` trả về proxy mà không SELECT.
:::

## 2. JPQL

### 2.1. JPQL là gì

**JPQL** (Jakarta Persistence Query Language) là ngôn ngữ truy vấn **hướng đối tượng**: bạn viết trên **tên entity và tên field Java**, không phải tên bảng và tên cột. Hibernate dịch nó sang SQL của dialect đang dùng (MySQL, PostgreSQL...), nên cùng một câu JPQL chạy được trên nhiều DB.

```java
public interface UserRepository extends JpaRepository<User, Long> {

    @Query("select u from User u where u.username = :username and u.status = :status")
    Optional<User> findActive(@Param("username") String username,
                              @Param("status") UserStatus status);

    @Query("""
           select c.teacher.name as teacherName, count(c) as total
           from Course c
           where c.status = :status
           group by c.teacher.name
           having count(c) >= :min
           """)
    List<TeacherCourseCount> countByTeacher(@Param("status") CourseStatus status,
                                            @Param("min") long min);
}

public interface TeacherCourseCount {   // interface projection
    String getTeacherName();
    long getTotal();
}
```

:::pitfall[Sau `FROM` trong JPQL là tên entity, không phải tên bảng]{level=mid}
**Một lỗi trong ví dụ của slide**: slide viết `SELECT u FROM user u` với chữ `user` viết thường. Trong JPQL, sau `FROM` là **tên entity**, mặc định là tên class (`User`), và có phân biệt hoa thường. `from user` chỉ chạy được nếu khai báo `@Entity(name = "user")`. Thêm nữa, `user` là từ khoá dành riêng trong PostgreSQL, nên đặt tên bảng `users`.
:::

:::til[Từ Spring 6.1, bỏ `@Param` cần cờ biên dịch `-parameters`]{level=mid}
Lưu ý `@Param`: slide có ví dụ bỏ `@Param` ở method update. Cách đó chỉ chạy khi code được biên dịch với cờ `-parameters` (Spring Boot parent POM bật sẵn). Từ Spring 6.1, Spring không còn đọc tên tham số từ debug info nữa, nên thiếu cờ này thì app lỗi lúc chạy. Ghi `@Param` tường minh là an toàn nhất.
:::

### 2.2. Bulk update và delete với @Modifying

```java
@Modifying(clearAutomatically = true, flushAutomatically = true)
@Transactional
@Query("update User u set u.status = :status where u.id = :id")
int updateStatus(@Param("id") Long id, @Param("status") UserStatus status);

@Modifying
@Transactional
@Query("delete from User u where u.status = :status and u.lastLoginAt < :before")
int deleteInactive(@Param("status") UserStatus status, @Param("before") Instant before);
```

- `@Modifying` báo cho Spring Data rằng đây không phải SELECT, nên gọi `executeUpdate()`; kiểu trả về `int` là số dòng bị ảnh hưởng.
- **Bắt buộc chạy trong transaction**, nếu không sẽ gặp `TransactionRequiredException`. Repository mặc định là read-only transaction, nên đặt `@Transactional` trên method hoặc gọi từ service có transaction.

Những điều slide không nói nhưng hay gây bug:

:::pitfall[Bulk `@Modifying` bỏ qua persistence context, `@Version` và callback]{level=senior}
- **Bulk query đi thẳng xuống DB, bỏ qua persistence context.** Entity đang được load trong context vẫn giữ giá trị cũ. `clearAutomatically = true` xoá context sau khi chạy để lần đọc sau lấy dữ liệu mới; `flushAutomatically = true` flush thay đổi đang chờ trước khi chạy để không bị mất.
- **Bỏ qua `@Version`**: bulk update không tăng version (trừ khi bạn tự `set u.version = u.version + 1`), nên optimistic locking không bảo vệ được.
- **Bỏ qua cascade và lifecycle callback** (`@PreUpdate`, `@PreRemove`, Envers audit). Bulk delete cha không tự xoá con; FK constraint sẽ báo lỗi.
- **Bỏ qua cache cấp 2** cho từng entity (Hibernate sẽ invalidate cả vùng cache của entity đó).
:::

### 2.3. Hạn chế của JPQL

- Không hỗ trợ mọi tính năng SQL: window function, CTE đệ quy, `ON CONFLICT`/`ON DUPLICATE KEY`, hint của từng DB, kiểu dữ liệu đặc thù như JSON, full-text search. (Hibernate 6 đã bổ sung khá nhiều qua HQL: CTE, window function, set operation, nhưng đó là HQL, không còn là JPQL chuẩn.)
- **Phụ thuộc vào cách định nghĩa entity**: query đi theo quan hệ đã map; quan hệ không map thì phải join tường minh theo điều kiện.
- **Khó tối ưu**: bạn không trực tiếp kiểm soát câu SQL sinh ra, nên phải bật log để xem rồi mới tối ưu.

:::til[JPQL không chậm vì bước dịch: query plan được cache]{level=mid}
Slide nói JPQL "hiệu suất thấp hơn native query vì phải dịch sang SQL". Ý này **không chính xác lắm**: bước dịch chỉ chạy lần đầu, sau đó Hibernate cache trong *query plan cache*, chi phí không đáng kể. Khác biệt hiệu năng thực tế đến từ **câu SQL được sinh ra** (join thừa, select thừa cột, không tận dụng tính năng riêng của DB) và từ việc **kết quả JPQL là entity được quản lý** (snapshot, dirty checking), chứ không phải từ việc dịch.
:::

## 3. Native query

### 3.1. Native query là gì

Native query là **câu SQL viết trực tiếp** cho DB đang dùng, chạy nguyên văn. Dùng được mọi thứ DB hỗ trợ: SELECT, INSERT, UPDATE, DELETE, upsert, CTE, window function, hint.

```java
@Query(value = """
        select * from users
        where username = :username and status = :status
        """, nativeQuery = true)
Optional<User> findActiveNative(@Param("username") String username,
                                @Param("status") String status);

@Modifying
@Transactional
@Query(value = "update users set status = :status where username = :username", nativeQuery = true)
int updateStatusNative(@Param("username") String username, @Param("status") String status);

@Modifying
@Transactional
@Query(value = """
        insert into course_views (course_id, view_date, views)
        values (:courseId, current_date, 1)
        on duplicate key update views = views + 1
        """, nativeQuery = true)
void incrementViews(@Param("courseId") Long courseId); // upsert đặc thù MySQL

@Modifying
@Transactional
@Query(value = "delete from users where status = :status and updated_date < :before", nativeQuery = true)
int deleteInactiveBefore(@Param("status") String status, @Param("before") LocalDateTime before);
```

(Ví dụ native delete trong slide chỉ có câu SQL mà thiếu khai báo method, và dùng lẫn tên bảng `user`/`users`. `deleteInactiveBefore` ở trên là bản đầy đủ: `@Modifying` + `@Transactional`, tham số có `@Param`, trả về số dòng bị xoá; tất cả thống nhất dùng `users`.)

Truy vấn báo cáo với window function, thứ JPQL chuẩn không làm được:

```java
public interface TopCourseRow {
    Long getCourseId();
    String getTitle();
    Long getEnrollments();
    Integer getRankInCategory();
}

@Query(value = """
        select c.id as courseId, c.title as title, count(e.id) as enrollments,
               rank() over (partition by c.category_id order by count(e.id) desc) as rankInCategory
        from courses c
        left join enrollments e on e.course_id = c.id
        group by c.id, c.title, c.category_id
        """, nativeQuery = true)
List<TopCourseRow> topCoursesPerCategory();
```

### 3.2. Hạn chế của native query

- **Phụ thuộc DB**: chuyển từ MySQL sang PostgreSQL là phải sửa (`on duplicate key` thành `on conflict`).
- **Mất tính trừu tượng**: phải tự biết tên bảng, tên cột; đổi tên field entity không làm query báo lỗi lúc biên dịch.
- **Khó bảo trì**: chuỗi SQL không được kiểm tra khi build, sai chỉ lộ ra lúc chạy, nên cần integration test (Testcontainers với đúng DB production).
- Phân trang với native query cần thêm `countQuery`.
- Native query trả entity vẫn đưa entity vào persistence context; trả projection thì không.

### 3.3. Không bao giờ nối chuỗi SQL

Cả JPQL và native query đều phải dùng **tham số bind** (`:name`, `?1`). Nối chuỗi input người dùng vào câu query là **SQL injection**:

```java
// SAI: username = "x' or '1'='1" sẽ trả về mọi user
em.createNativeQuery("select * from users where username = '" + username + "'");

// ĐÚNG
em.createNativeQuery("select * from users where username = :u", User.class)
  .setParameter("u", username);
```

Tham số bind không dùng được cho tên cột hay hướng sắp xếp. Nếu cần sắp xếp động, map từ một **whitelist** các giá trị cho phép, hoặc dùng `Sort` của Spring Data (nó kiểm tra property có tồn tại).

### 3.4. Chọn cái nào

:::tradeoff[Derived query, JPQL, native query hay Specification]{level=mid}
| | Derived query | JPQL `@Query` | Native `@Query` | Specification / Criteria |
| --- | --- | --- | --- | --- |
| Truy vấn đơn giản | Tốt nhất | Được | Thừa | Thừa |
| Join, group by | Rất hạn chế | Tốt | Tốt | Được nhưng dài |
| Điều kiện động | Không | Kém | Kém | Tốt nhất |
| Tính năng riêng của DB | Không | Hạn chế | Đầy đủ | Không |
| Kiểm tra khi khởi động | Có | Có (Hibernate parse lúc boot) | Không | Có (type-safe với metamodel) |
| Phụ thuộc DB | Không | Không | Có | Không |

Quy tắc của mình: derived query cho tìm kiếm 1-2 điều kiện; JPQL cho truy vấn cố định có join/aggregate; Specification cho màn hình lọc nhiều tiêu chí; native cho báo cáo, upsert và tối ưu đặc thù; còn truy vấn báo cáo rất phức tạp có thể cân nhắc jOOQ hoặc `JdbcClient` (Spring 6.1+).
:::

## 4. Truy vấn động với Specification

Đây là câu trả lời cho "derived query không hỗ trợ điều kiện động". Repository kế thừa thêm `JpaSpecificationExecutor`:

```java
public interface CourseRepository extends JpaRepository<Course, Long>,
                                          JpaSpecificationExecutor<Course> {}

public final class CourseSpecs {
    private CourseSpecs() {}

    public static Specification<Course> hasStatus(CourseStatus status) {
        return (root, q, cb) -> status == null ? null : cb.equal(root.get("status"), status);
    }

    public static Specification<Course> titleContains(String keyword) {
        return (root, q, cb) -> keyword == null || keyword.isBlank() ? null
                : cb.like(cb.lower(root.get("title")), "%" + keyword.toLowerCase() + "%");
    }

    public static Specification<Course> priceBetween(BigDecimal min, BigDecimal max) {
        return (root, q, cb) -> {
            if (min == null && max == null) return null;
            if (min == null) return cb.le(root.get("price"), max);
            if (max == null) return cb.ge(root.get("price"), min);
            return cb.between(root.get("price"), min, max);
        };
    }
}

// Service
Page<Course> page = courseRepository.findAll(
        Specification.allOf(
                CourseSpecs.hasStatus(filter.status()),
                CourseSpecs.titleContains(filter.keyword()),
                CourseSpecs.priceBetween(filter.minPrice(), filter.maxPrice())),
        PageRequest.of(filter.page(), Math.min(filter.size(), 100), Sort.by("createdAt").descending()));
```

:::pitfall[`(:p is null or col = :p)` làm DB khó chọn index]{level=mid}
Predicate trả `null` được bỏ qua, nên chỉ những bộ lọc có giá trị mới vào câu WHERE. Mẹo hay gặp nhưng nên tránh là JPQL kiểu `where (:status is null or c.status = :status)`: viết nhanh nhưng DB khó chọn index tốt cho mọi tổ hợp. (`Specification.allOf` có từ Spring Data JPA 3.0; bản cũ hơn dùng `Specification.where(a).and(b)`.) Lưu ý thêm `like '%keyword%'` không dùng được index B-tree; tìm kiếm thật sự nên dùng full-text index hoặc Elasticsearch.
:::

## 5. @Transactional: hoạt động thế nào và hỏng ở đâu

### 5.1. Cơ chế

`@Transactional` hoạt động qua **AOP proxy**. Spring tạo một proxy bọc bean của bạn; khi code bên ngoài gọi method, proxy mở transaction (lấy connection từ pool, `setAutoCommit(false)`, gắn vào thread qua `ThreadLocal`), gọi method thật, rồi commit hoặc rollback.

```mermaid
sequenceDiagram
  participant C as Controller
  participant P as Proxy của CourseService
  participant S as CourseService thật
  participant DB as Database
  C->>P: enroll()
  P->>DB: begin (lấy connection, autocommit=false)
  P->>S: enroll()
  S->>DB: SELECT / INSERT ...
  S-->>P: return (hoặc throw)
  P->>DB: commit (hoặc rollback nếu RuntimeException)
  P-->>C: kết quả
```

### 5.2. Các cạm bẫy

:::pitfall[`@Transactional` bị bỏ qua khi tự gọi trong cùng class]{level=mid}
**Self-invocation (tự gọi trong cùng class).** Gọi `this.method()` không đi qua proxy, nên `@Transactional` trên method được gọi **bị bỏ qua hoàn toàn**.

```java
@Service
public class ReportService {
    public void generateAll() {
        for (long id : ids) {
            generateOne(id);     // gọi qua "this": KHÔNG có transaction mới
        }
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void generateOne(long id) { ... }
}
```

Cách sửa: tách `generateOne` sang một bean khác (sạch nhất), hoặc dùng `TransactionTemplate` để mở transaction bằng code.
:::

**2. Method không phải public / final.** Proxy không chặn được method `private`. Từ Spring 6, method `protected` và package-private được hỗ trợ khi dùng proxy class (CGLIB), nhưng method `final` hoặc `static` thì không bao giờ.

:::pitfall[Checked exception mặc định không làm rollback]{level=mid}
**Checked exception không rollback.** Mặc định Spring chỉ rollback với `RuntimeException` và `Error`. Ném `IOException` hay một checked exception tuỳ chỉnh thì transaction **vẫn commit**. Dùng `@Transactional(rollbackFor = Exception.class)` hoặc dùng unchecked exception.
:::

:::pitfall[Nuốt exception của transaction con gây `UnexpectedRollbackException`]{level=senior}
**Nuốt exception và `UnexpectedRollbackException`.**

```java
@Transactional
public void placeOrder(...) {
    orderRepository.save(order);
    try {
        loyaltyService.addPoints(customerId); // cũng @Transactional (REQUIRED), ném RuntimeException
    } catch (RuntimeException e) {
        log.warn("Could not add points", e);  // tưởng là "bỏ qua lỗi"
    }
}   // commit → UnexpectedRollbackException: transaction đã bị đánh dấu rollback-only
```

Method bên trong tham gia cùng transaction; khi nó ném exception qua proxy, Spring đánh dấu cả transaction là *rollback-only*. Bắt exception ở ngoài không gỡ được dấu đó. Nếu thật sự muốn phần cộng điểm độc lập, cho nó `REQUIRES_NEW`, hoặc tốt hơn là làm bất đồng bộ qua event/outbox.
:::

:::til[`readOnly = true` đổi flush mode của Hibernate, không chỉ là gợi ý]{level=senior}
**`readOnly = true` không chỉ là gợi ý.** Với Hibernate, Spring đặt flush mode là `MANUAL` và đánh dấu session read-only: không giữ snapshot, không dirty checking, tiết kiệm bộ nhớ và CPU. Với MySQL driver, nó còn gửi `SET SESSION TRANSACTION READ ONLY`. Có thể dùng làm tín hiệu để routing datasource chuyển query sang replica. Nhưng nó **không** chặn bạn gọi `@Modifying` bên trong (tuỳ DB mới báo lỗi), nên đừng coi là cơ chế bảo mật.
:::

**6. Propagation.**

| Propagation | Hành vi |
| --- | --- |
| `REQUIRED` (mặc định) | Có transaction thì tham gia, chưa có thì tạo mới |
| `REQUIRES_NEW` | Luôn tạo transaction mới, tạm dừng transaction ngoài |
| `NESTED` | Savepoint trong transaction hiện tại (chỉ với JDBC DataSourceTransactionManager) |
| `SUPPORTS` | Có thì tham gia, không thì chạy không transaction |
| `MANDATORY` | Bắt buộc phải có sẵn, không có thì ném exception |
| `NOT_SUPPORTED` | Tạm dừng transaction hiện tại, chạy không transaction |
| `NEVER` | Có transaction là ném exception |

:::pitfall[`REQUIRES_NEW` có thể gây deadlock connection pool]{level=senior}
Cạm bẫy của `REQUIRES_NEW`: transaction ngoài vẫn **giữ connection của nó** trong lúc transaction mới lấy thêm một connection. Dưới tải cao, mọi thread đều giữ một connection và chờ connection thứ hai, pool cạn và hệ thống treo (connection pool deadlock). Dùng tiết kiệm và đặt pool đủ lớn.
:::

:::pitfall[Gọi dịch vụ chậm trong `@Transactional` giữ connection và khoá]{level=senior}
**Transaction quá dài.** Gọi HTTP sang dịch vụ khác, gửi email hay upload file *bên trong* `@Transactional` nghĩa là giữ connection DB (và có thể giữ khoá dòng) suốt thời gian đó. Hãy đặt thao tác chậm bên ngoài transaction, hoặc dùng `@TransactionalEventListener(phase = AFTER_COMMIT)` để chạy sau khi commit.
:::

**8. `@Transactional` ở controller hoặc ở repository.** Đặt ở tầng service, nơi định nghĩa một đơn vị nghiệp vụ. Repository của Spring Data đã có transaction riêng cho từng method; nhiều lời gọi repository mà không có transaction ở service nghĩa là mỗi cái commit riêng, không còn tính nguyên tử.

## 6. Locking: optimistic và pessimistic

Bài toán: khoá học còn 1 chỗ, hai học viên bấm đăng ký cùng lúc. Cả hai đọc `seats_left = 1`, cả hai ghi `seats_left = 0`, và khoá học nhận 101 học viên. Đây là **lost update**.

### 6.1. Optimistic locking

Giả định xung đột hiếm. Không khoá gì khi đọc; khi ghi thì kiểm tra xem có ai sửa trước mình không.

```java
@Entity
public class Course {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private int seatsLeft;

    @Version
    private long version;

    public void takeSeat() {
        if (seatsLeft <= 0) throw new CourseFullException(id);
        seatsLeft--;
    }
}
```

Hibernate sinh:

```sql
UPDATE courses SET seats_left = 0, version = 8 WHERE id = 42 AND version = 7;
-- 0 dòng bị ảnh hưởng → ai đó đã sửa trước → OptimisticLockException
```

Spring bọc thành `ObjectOptimisticLockingFailureException`. Xử lý: trả `409 Conflict` cho client, hoặc **retry** cả transaction (đọc lại dữ liệu mới):

```java
@Retryable(retryFor = ObjectOptimisticLockingFailureException.class, maxAttempts = 3,
           backoff = @Backoff(delay = 50, multiplier = 2))
@Transactional
public void enroll(long courseId, long studentId) { ... }
```

(Thứ tự proxy quan trọng: retry phải bọc **bên ngoài** transaction, mỗi lần thử là một transaction mới. Spring Retry mặc định có order cao hơn transaction nên đúng như vậy; tách ra hai bean là cách chắc chắn nhất.)

`@Version` cũng là cách đúng để làm optimistic concurrency qua HTTP: trả version dưới dạng `ETag`, client gửi lại bằng `If-Match`, version lệch thì trả `412` (xem bài [thiết kế REST API](/posts/thiet-ke-rest-api-spring-boot)).

### 6.2. Pessimistic locking

Giả định xung đột thường xuyên. Khoá dòng ngay khi đọc, transaction khác phải chờ.

```java
public interface CourseRepository extends JpaRepository<Course, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "3000"))
    @Query("select c from Course c where c.id = :id")
    Optional<Course> findForUpdate(@Param("id") Long id);
}
```

Sinh `SELECT ... FOR UPDATE`. Chỉ có tác dụng **trong transaction**; khoá được giữ đến khi commit hoặc rollback.

- `PESSIMISTIC_READ` → khoá chia sẻ (`FOR SHARE`): nhiều người cùng đọc, không ai sửa được.
- `PESSIMISTIC_WRITE` → khoá độc quyền (`FOR UPDATE`).
- Luôn đặt **lock timeout** để không chờ vô hạn.
- Khoá nhiều dòng thì khoá **theo thứ tự cố định** (ví dụ theo id tăng dần) để tránh **deadlock**.
- Với hàng đợi job, `FOR UPDATE SKIP LOCKED` cho nhiều worker lấy job khác nhau mà không chờ nhau (Hibernate: lock timeout `-2`).

### 6.3. Cách thứ ba: để DB tự làm nguyên tử

Nhiều trường hợp không cần đọc rồi ghi, chỉ cần một câu UPDATE có điều kiện:

```java
@Modifying
@Transactional
@Query("update Course c set c.seatsLeft = c.seatsLeft - 1 where c.id = :id and c.seatsLeft > 0")
int takeSeat(@Param("id") Long id); // trả 0 nghĩa là hết chỗ
```

Một câu, khoá dòng trong thời gian rất ngắn, không lost update. Đổi lại là bỏ qua `@Version` và persistence context như đã nói ở mục 2.2.

### 6.4. So sánh

:::tradeoff[Optimistic, pessimistic hay conditional UPDATE]{level=senior}
| | Optimistic (`@Version`) | Pessimistic (`FOR UPDATE`) | Conditional UPDATE |
| --- | --- | --- | --- |
| Khi nào hợp | Xung đột hiếm, đọc nhiều | Xung đột thường xuyên, tài nguyên "nóng" | Thao tác đơn giản trên một dòng |
| Chi phí khi không xung đột | Gần như 0 | Giữ khoá, transaction khác chờ | Thấp |
| Khi xung đột | Exception, phải retry | Chờ (có thể timeout, deadlock) | Trả 0 dòng |
| Dùng qua nhiều request (user sửa form 5 phút) | Được (version đi cùng DTO/ETag) | Không (không thể giữ khoá qua nhiều request) | Không áp dụng |
| Rủi ro | Retry storm khi tải cao | Deadlock, cạn connection | Bỏ qua logic entity |
:::

Locking ở ứng dụng còn phải phối hợp với **isolation level** của DB (InnoDB mặc định `REPEATABLE READ`, PostgreSQL mặc định `READ COMMITTED`). Chi tiết ở bài [Database](/posts/database).

## 7. Open Session in View (OSIV)

Spring Boot mặc định `spring.jpa.open-in-view=true` và in cảnh báo lúc khởi động. Khi bật, một interceptor mở `EntityManager` từ đầu request đến khi response được ghi xong, nên lazy loading "chạy được" cả trong controller và lúc Jackson serialize.

```mermaid
sequenceDiagram
  participant F as OSIV interceptor
  participant C as Controller
  participant S as Service (@Transactional)
  participant J as Jackson
  F->>F: mở EntityManager (giữ suốt request)
  F->>C: xử lý request
  C->>S: getCourses()
  S-->>C: List<Course> (transaction đã commit)
  C->>J: serialize entity
  J->>J: course.getTeacher().getName() → lazy query ngoài transaction
  F->>F: đóng EntityManager sau khi ghi response
```

:::tradeoff[Có nên bật open-session-in-view]{level=senior}
Vì sao nên **tắt** open-session-in-view (Spring Boot mặc định `spring.jpa.open-in-view=true`):

- **Giữ connection DB lâu hơn cần thiết**: từ lần truy cập DB đầu tiên đến hết request, kể cả lúc render và gọi dịch vụ khác. Dưới tải, pool cạn nhanh.
- **Che giấu N+1**: lazy loading ở tầng view chạy ngầm, mỗi lần một query, và mỗi query chạy ở chế độ auto-commit ngoài transaction.
- **Xoá nhoà ranh giới tầng**: controller và serializer âm thầm truy cập DB.

Tắt bằng `spring.jpa.open-in-view=false`. Sau đó những chỗ từng dựa vào nó sẽ ném `LazyInitializationException`, và đó là điều tốt: chúng chỉ ra đúng chỗ cần fetch join, entity graph hoặc DTO projection trong service.
:::

## Bài tập

### Hoàn thiện pet project

**Yêu cầu (diễn đạt lại):** hoàn thành pet project E-Learning: mọi API đã thiết kế phải chạy với dữ liệu thật, áp dụng JPQL/native query ở những chỗ derived query không đủ. Đề tổng thể và các chức năng ở bài [Pet project thực hành](/posts/pet-project-thuc-hanh).

Mình chia thành bốn việc cụ thể, mỗi việc dùng một kỹ thuật trong bài.

**1. Màn hình tìm kiếm khoá học nhiều bộ lọc** → Specification + phân trang (mục 4), cộng `@EntityGraph` để lấy teacher trong cùng query:

```java
public interface CourseRepository extends JpaRepository<Course, Long>, JpaSpecificationExecutor<Course> {
    @Override
    @EntityGraph(attributePaths = "teacher")
    Page<Course> findAll(Specification<Course> spec, Pageable pageable);
}
```

**2. Thống kê số học viên theo khoá học của một giảng viên** → JPQL với group by và DTO projection:

```java
public record CourseStats(Long courseId, String title, long students) {}

@Query("""
       select new com.vinhnq.elearning.dto.CourseStats(c.id, c.title, count(e))
       from Course c left join Enrollment e on e.course = c
       where c.teacher.id = :teacherId
       group by c.id, c.title
       order by count(e) desc
       """)
List<CourseStats> statsForTeacher(@Param("teacherId") Long teacherId);
```

**3. Đăng ký khoá học có giới hạn chỗ, an toàn khi đồng thời** → conditional UPDATE + unique constraint:

```java
@Transactional
public void enroll(long courseId, long studentId) {
    if (courseRepository.takeSeat(courseId) == 0) {
        throw new CourseFullException(courseId);               // → 409
    }
    try {
        enrollmentRepository.saveAndFlush(new Enrollment(
                studentRepository.getReferenceById(studentId),
                courseRepository.getReferenceById(courseId),
                Instant.now()));
    } catch (DataIntegrityViolationException e) {
        throw new AlreadyEnrolledException(studentId, courseId); // unchecked → rollback cả takeSeat
    }
}
```

`saveAndFlush` để vi phạm unique constraint lộ ra ngay trong method (nếu không, lỗi chỉ xuất hiện lúc commit, ngoài khối `try`). Exception unchecked làm rollback luôn câu trừ chỗ.

**4. Vô hiệu hoá hàng loạt khoá học quá hạn** → bulk update với `@Modifying`, chạy từ một cron job (xem bài [Cron job](/posts/cron-job)):

```java
@Modifying(clearAutomatically = true)
@Transactional
@Query("update Course c set c.status = :archived where c.status = :published and c.endDate < :today")
int archiveExpired(@Param("archived") CourseStatus archived,
                   @Param("published") CourseStatus published,
                   @Param("today") LocalDate today);
```

Kiểm tra: integration test với Testcontainers MySQL, có một test bắn 20 request đăng ký song song vào khoá học còn 5 chỗ và khẳng định đúng 5 enrollment được tạo.

## Câu hỏi phỏng vấn

### Junior

:::interview[JPQL khác SQL thế nào?]{level=junior}
JPQL viết trên entity và field Java, Hibernate dịch sang SQL của DB đang dùng nên không phụ thuộc DB. SQL (native query) viết trên bảng và cột, chạy nguyên văn, dùng được mọi tính năng của DB nhưng gắn chặt với DB đó.
:::

:::interview[@Modifying dùng để làm gì?]{level=junior}
Đánh dấu `@Query` là câu UPDATE/DELETE (hoặc INSERT với native) để Spring Data gọi `executeUpdate()` thay vì lấy kết quả. Phải chạy trong transaction; trả về số dòng bị ảnh hưởng.
:::

:::interview[Khi nào derived query không còn phù hợp?]{level=junior}
Khi tên method quá dài, khi cần group by/having/subquery/hàm tổng hợp, hoặc khi điều kiện lọc là động. Lúc đó chuyển sang `@Query` (JPQL hoặc native) hoặc Specification.
:::

### Mid

:::interview[Bulk update bằng @Modifying có những tác dụng phụ gì?]{level=mid}
Nó đi thẳng xuống DB nên persistence context không biết: entity đã load vẫn giữ giá trị cũ (dùng `clearAutomatically`), thay đổi chưa flush có thể bị ghi đè (dùng `flushAutomatically`). Nó cũng bỏ qua `@Version`, cascade, lifecycle callback và audit.
:::

:::interview[Vì sao @Transactional không hoạt động khi gọi method trong cùng class?]{level=mid}
Transaction được áp dụng bởi proxy bọc bean. Gọi `this.method()` là gọi thẳng object thật, không qua proxy, nên annotation bị bỏ qua. Sửa bằng cách tách sang bean khác hoặc dùng `TransactionTemplate`.
:::

:::interview[Transaction có rollback khi ném checked exception không?]{level=mid}
Mặc định không: Spring chỉ rollback với `RuntimeException` và `Error`. Muốn rollback với checked exception thì khai báo `rollbackFor`. Cũng lưu ý nếu exception bị bắt và nuốt bên trong method thì proxy không thấy, transaction vẫn commit.
:::

:::interview[Optimistic và pessimistic locking khác nhau thế nào?]{level=mid}
Optimistic không khoá khi đọc, dùng cột `@Version` để phát hiện xung đột lúc ghi (`WHERE version = ?`), xung đột thì exception và retry. Pessimistic khoá dòng ngay khi đọc bằng `SELECT ... FOR UPDATE`, transaction khác phải chờ. Optimistic hợp với xung đột hiếm và luồng kéo dài qua nhiều request; pessimistic hợp với tài nguyên tranh chấp cao trong transaction ngắn.
:::

### Senior

:::interview[Open-session-in-view là gì và vì sao nên tắt?]{level=senior}
OSIV giữ EntityManager mở suốt request để lazy loading chạy được ở controller và lúc serialize. Nó giữ connection DB lâu hơn cần thiết (cạn pool khi tải cao), che giấu N+1 và để tầng view truy cập DB ngoài transaction. Tắt bằng `spring.jpa.open-in-view=false`, rồi fetch đủ dữ liệu trong service và trả DTO.
:::

:::interview[Giải thích UnexpectedRollbackException.]{level=senior}
Một method bên trong có propagation REQUIRED tham gia cùng transaction và ném RuntimeException qua proxy, nên Spring đánh dấu transaction là rollback-only. Method ngoài bắt exception và tiếp tục, đến lúc commit thì Spring phát hiện dấu rollback-only, rollback và ném `UnexpectedRollbackException`. Muốn phần bên trong thất bại độc lập thì dùng `REQUIRES_NEW` (chấp nhận thêm connection) hoặc tách thành xử lý bất đồng bộ.
:::

:::interview[REQUIRES_NEW có rủi ro gì dưới tải cao?]{level=senior}
Transaction ngoài bị tạm dừng nhưng vẫn giữ connection, transaction mới cần connection thứ hai. Nếu mọi thread trong pool đều đang ở trạng thái đó, không ai lấy được connection thứ hai và hệ thống treo đến khi timeout. Giảm thiểu: hạn chế REQUIRES_NEW, đảm bảo pool lớn hơn số thread đồng thời có thể lồng transaction, hoặc thiết kế lại để không cần lồng.
:::

:::interview[Thiết kế chức năng "đặt chỗ có giới hạn" sao cho đúng khi đồng thời?]{level=senior}
Lựa chọn tuỳ mức tranh chấp. Đơn giản và nhanh nhất là conditional UPDATE `set seats = seats - 1 where id = ? and seats > 0` kiểm tra số dòng bị ảnh hưởng. Cần logic nghiệp vụ phức tạp trên entity thì `@Version` + retry khi tranh chấp thấp, hoặc `SELECT ... FOR UPDATE` với lock timeout khi tranh chấp cao. Luôn có unique constraint ở DB để chặn đăng ký trùng. Với flash sale cực lớn, chuyển bộ đếm sang Redis (`DECR`) hoặc hàng đợi rồi ghi DB bất đồng bộ.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng trong phỏng vấn |
| --- | --- | --- | --- |
| derived query | /dɪˈraɪvd ˈkwɪr.i/ | truy vấn sinh từ tên method | "Derived queries are great until the method name becomes a sentence." |
| native query | /ˈneɪ.tɪv ˈkwɪr.i/ | câu SQL thuần | "I used a native query for the upsert because JPQL can't express it." |
| bulk update | /bʌlk ˈʌp.deɪt/ | cập nhật hàng loạt | "A bulk update bypasses the persistence context." |
| bind parameter | /baɪnd pəˈræm.ɪ.tər/ | tham số ràng buộc | "Bind parameters prevent SQL injection." |
| propagation | /ˌprɑː.pəˈɡeɪ.ʃən/ | cách lan truyền transaction | "The default propagation is REQUIRED." |
| self-invocation | /self ˌɪn.vəˈkeɪ.ʃən/ | tự gọi trong cùng class | "Self-invocation skips the proxy, so the annotation is ignored." |
| rollback-only | /ˈroʊl.bæk ˈoʊn.li/ | bị đánh dấu chỉ được rollback | "The inner call marked the transaction as rollback-only." |
| optimistic locking | /ˌɑːp.təˈmɪs.tɪk ˈlɑː.kɪŋ/ | khoá lạc quan | "Optimistic locking detects conflicts with a version column." |
| pessimistic locking | /ˌpes.əˈmɪs.tɪk ˈlɑː.kɪŋ/ | khoá bi quan | "Pessimistic locking issues SELECT FOR UPDATE." |
| lost update | /lɔːst ˈʌp.deɪt/ | mất cập nhật do ghi đè | "Without a version check, two writers cause a lost update." |
| deadlock | /ˈded.lɑːk/ | khoá chết | "We lock rows in id order to avoid deadlocks." |
| contention | /kənˈten.ʃən/ | tranh chấp tài nguyên | "Under high contention, optimistic retries become expensive." |
| connection pool exhaustion | /kəˈnek.ʃən puːl ɪɡˈzɔːs.tʃən/ | cạn connection pool | "Open session in view led to connection pool exhaustion under load." |
| idempotent retry | /ˌaɪ.dəmˈpoʊ.tənt ˌriːˈtraɪ/ | thử lại an toàn | "The retry wraps the whole transaction, so each attempt rereads fresh data." |
| specification | /ˌspes.ɪ.fɪˈkeɪ.ʃən/ | điều kiện truy vấn ghép được | "I compose specifications for the search screen's optional filters." |

## Tổng kết

- Derived query cho truy vấn đơn giản; `@Query` JPQL cho truy vấn cố định có join/aggregate; native cho tính năng riêng của DB; Specification cho điều kiện động.
- `@Modifying` cho bulk update/delete: cần transaction, bỏ qua persistence context, `@Version`, cascade và callback.
- `@Transactional` là proxy: cẩn thận self-invocation, checked exception, rollback-only, `REQUIRES_NEW` và transaction dài.
- Chống lost update bằng `@Version`, `FOR UPDATE`, hoặc conditional UPDATE, tuỳ mức tranh chấp.
- Tắt open-session-in-view và fetch dữ liệu có chủ đích trong service.

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
