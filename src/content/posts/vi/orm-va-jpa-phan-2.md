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

Bài này giải quyết hai vấn đề slide buổi ORM 3 đặt ra: **truy vấn phức tạp** khi derived query không đủ, và **cập nhật hiệu quả** khi không muốn select rồi mới update. Sau đó là ba chủ đề senior: `@Transactional` hỏng ở đâu, khoá lạc quan và bi quan, và vì sao nên tắt open-session-in-view. Nên đọc trước [bài 4 về persistence context và N+1](/posts/jpa-persistence-context-va-n-plus-1).

:::summary
- Derived query cho 1–2 điều kiện; JPQL cho truy vấn cố định có join/aggregate; native cho tính năng riêng của DB; Specification cho bộ lọc động.
- `@Modifying` (bulk update/delete) cần transaction, và bỏ qua persistence context, `@Version`, cascade, callback.
- `@Transactional` chạy qua proxy: `this.method()`, method `private`/`final` thì không có transaction.
- Mặc định chỉ rollback với `RuntimeException`/`Error`; nuốt exception của method con `REQUIRED` gây `UnexpectedRollbackException`.
- Chống lost update: `@Version` khi xung đột hiếm, `FOR UPDATE` khi xung đột nhiều, conditional UPDATE khi thao tác đơn giản.
- Tắt open-session-in-view: nó giữ connection suốt request và che N+1.
- Bẫy số 1: tưởng có transaction mà không có (self-invocation), hoặc tưởng rollback mà vẫn commit (checked exception).

**Hình dung:** proxy của `@Transactional` như lễ tân: khách đi qua cửa chính thì được mở sổ (transaction). Người trong nhà gọi nhau qua `this` thì lễ tân không hề biết.
:::

::::sheet
### Chọn kiểu truy vấn
Derived query sinh câu truy vấn từ **tên method**, hết sức khi cần group by hay lọc động. Lúc đó chuyển sang **JPQL**, **native** hoặc **Specification**.

| Kiểu | Dùng khi |
| --- | --- |
| Derived query | 1–2 điều kiện đơn giản |
| JPQL `@Query` | Join, group by, truy vấn cố định |
| Native | Tính năng riêng của DB: window, upsert |
| Specification | Bộ lọc động, bỏ trống thì `null` |

### Bulk update với @Modifying
Một câu SQL sửa nhiều dòng, không cần load entity. **Bắt buộc có transaction**, và nó đi thẳng xuống DB, bỏ qua persistence context.

```java
@Modifying(clearAutomatically = true,
           flushAutomatically = true)
@Transactional
@Query("update User u set u.status = :s"
     + " where u.id = :id")
int updateStatus(@Param("id") Long id,
                 @Param("s") UserStatus s);
```

### @Transactional chạy qua proxy
Spring bọc bean bằng **AOP proxy**: lời gọi từ bên ngoài đi qua proxy mới được mở transaction. Gọi `this.method()` thì proxy không biết.

```mermaid
sequenceDiagram
  participant C as Controller
  participant P as Proxy
  participant S as Service thật
  C->>P: enroll()
  P->>P: begin, autocommit=false
  P->>S: enroll()
  S-->>P: xong hoặc exception
  P->>P: commit hoặc rollback
```

### Ba cách chống lost update
Hai người cùng đọc `seats_left = 1` rồi cùng ghi 0: khoá học nhận quá chỗ. Chọn cách chặn theo **mức tranh chấp**.

- `@Version`: xung đột hiếm, xung đột thì exception, retry.
- `FOR UPDATE`: xung đột nhiều, đặt lock timeout.
- Conditional UPDATE `where seatsLeft > 0`: thao tác đơn giản.
- Luôn kèm unique constraint chặn đăng ký trùng.

### Tắt open-session-in-view
OSIV giữ `EntityManager` mở suốt request để lazy loading chạy ở controller. Cái giá: **giữ connection lâu** và **che N+1**.

- Tắt: `spring.jpa.open-in-view=false`.
- Lỗi `LazyInitializationException` chỉ đúng chỗ cần fetch join.
- Fetch đủ trong service, trả DTO.

### Ghi nhớ
- Bulk `@Modifying` bỏ qua `@Version`, cascade, callback, cache.
- Mặc định chỉ rollback với `RuntimeException` và `Error`.
- Đặt `@Transactional` ở tầng service, không ở controller.
- Luôn dùng tham số bind, không nối chuỗi SQL.
### Điểm phỏng vấn
- Vì sao self-invocation mất transaction? → `this.method()` gọi thẳng object, không qua proxy.
- `UnexpectedRollbackException` từ đâu? → Method con `REQUIRED` ném lỗi, đánh dấu rollback-only.
- `REQUIRES_NEW` rủi ro gì? → Giữ hai connection, cạn pool khi tải cao.
### Lỗi thường gặp
- Ném checked exception và tưởng đã rollback, thực ra vẫn commit.
- Gọi HTTP, gửi email bên trong `@Transactional`, giữ connection suốt thời gian đó.
- Viết `from user` trong JPQL: sau `FROM` là tên entity `User`.
::::

::::lab
**Nhiệm vụ:** Dựng ba bẫy `@Transactional` trong luồng chuyển tiền MiniWallet (Phase 1, `wallet-service`), xem số dư thật trong DB sau mỗi lần.

**Tự viết:** `TransferService`, `AuditLog`, test in trạng thái DB · **Được nhờ agent:** migration `audit_log`, `AuditLogRepository`, SQL in số dư.

1. Viết `move`: đọc người gửi, trừ tiền, `save`; đọc người nhận (thiếu thì `AccountNotFoundException`), cộng tiền, lưu transfer và hai ledger.
2. Cuối `move`, tiền gửi trong ngày vượt 500 thì ném checked `DailyLimitExceededException`; An, Bình mỗi người 1000.
3. Bẫy 1: method public không annotation gọi `this.inTransaction(...)` có `@Transactional`; chuyển 100 sang account 99.
4. Bẫy 2: `@Transactional` trơn, chuyển 600; sửa bằng `rollbackFor` trên method được gọi từ bean khác.
5. Bẫy 3: ghi `audit_log` qua bean `AuditLog` riêng với `REQUIRES_NEW`, so với bản `REQUIRED`; in số dư, transfer, audit.

### Kết quả phải thấy
```text
self-invocation  to=99  -> AccountNotFoundException | An=900.00 Binh=1000.00 transfer=0 audit=0
fixed            to=99  -> AccountNotFoundException | An=1000.00 Binh=1000.00 transfer=0 audit=1
checked, no rollbackFor -> DailyLimitExceededException | An=400.00 Binh=1600.00 transfer=1 audit=0
rollbackFor + REQUIRES_NEW -> DailyLimitExceededException | An=1000.00 Binh=1000.00 transfer=0 audit=1
audit REQUIRED    -> DailyLimitExceededException | An=1000.00 Binh=1000.00 transfer=0 audit=0
```

### Thử phá
Chuyển method `REQUIRES_NEW` vào chính class chuyển tiền, gọi `this.recordHere(...)`: mình thấy `audit=0`, lại là self-invocation nên propagation bị bỏ qua. Ở bẫy 1, An mất 100 vì mỗi `save` tự commit trong transaction riêng của repository.

### Agent hỏi lại bạn
- Vì sao Spring mặc định không rollback với checked exception?
- `REQUIRES_NEW` giữ mấy connection, hỏng gì khi tải cao?
- Không tách bean, còn cách nào để self-invocation có transaction?
::::

## 1. Đặt vấn đề

**Ý chính:** derived query hết sức khi truy vấn phức tạp hoặc lọc động, còn cách "load rồi sửa" tốn một SELECT cho mỗi lần update. Bài dùng `@Query`, Specification và bulk update để giải hai việc đó.

### 1.1. Truy vấn: derived query không đủ

Derived query sinh câu truy vấn từ tên method. Tiện cho truy vấn đơn giản, nhưng khi phức tạp:

```java
List<Course> findByStatusAndPriceBetweenAndTeacherNameContainingIgnoreCaseOrderByCreatedAtDesc(
        CourseStatus status, BigDecimal min, BigDecimal max, String teacherName);
```

- **Tên method dài, khó đọc**, khó review.
- **Không hỗ trợ** GROUP BY, HAVING, subquery, hàm tổng hợp phức tạp. Join đơn giản qua property path thì có, như `TeacherName` ở trên.
- **Không có điều kiện động**: mỗi tổ hợp bộ lọc cần một method khác.

Giải pháp: `@Query` với **JPQL** hoặc **native SQL**; điều kiện động thì dùng **Specification/Criteria** (mục 4).

### 1.2. Lưu dữ liệu: phải select trước khi update

:::tradeoff[Load rồi sửa entity hay bulk update `@Modifying`]{level=mid}
Cách "chuẩn" của JPA: load entity, sửa field, để dirty checking (Hibernate so entity với bản chụp lúc load) sinh UPDATE. Mỗi update tốn một SELECT; cập nhật 10.000 dòng là load 10.000 entity.

Giải pháp: **bulk update/delete** bằng `@Modifying` + `@Query` (JPQL hoặc native), một câu SQL tác động thẳng lên nhiều dòng.

Nhưng "select trước" không phải lúc nào cũng xấu. Load rồi sửa cho bạn validation nghiệp vụ, `@Version`, callback `@PreUpdate`, cascade và audit; bulk update bỏ qua hết. Nếu chỉ cần gán khoá ngoại, `getReferenceById(id)` trả proxy mà không SELECT.
:::

## 2. JPQL

**Ý chính:** JPQL viết trên tên entity và field Java, Hibernate dịch sang SQL của DB đang dùng. Muốn UPDATE/DELETE thì thêm `@Modifying` và chạy trong transaction.

### 2.1. JPQL là gì

**JPQL** (Jakarta Persistence Query Language) là ngôn ngữ truy vấn **hướng đối tượng**: viết trên **tên entity và tên field**, không phải tên bảng và cột. Cùng một câu JPQL chạy được trên MySQL, PostgreSQL... vì Hibernate dịch theo dialect.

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
**Lỗi trong ví dụ của slide**: `SELECT u FROM user u` với `user` viết thường. Sau `FROM` là **tên entity**, mặc định là tên class (`User`), có phân biệt hoa thường. `from user` chỉ chạy nếu khai báo `@Entity(name = "user")`. Thêm nữa, `user` là từ khoá dành riêng của PostgreSQL, nên đặt tên bảng `users`.
:::

::::deep[`@Param` và cờ `-parameters` từ Spring 6.1]
:::til[Từ Spring 6.1, bỏ `@Param` cần cờ biên dịch `-parameters`]{level=mid}
Slide có ví dụ bỏ `@Param` ở method update. Cách đó chỉ chạy khi biên dịch với cờ `-parameters` (Spring Boot parent POM bật sẵn). Từ Spring 6.1, Spring không còn đọc tên tham số từ debug info, nên thiếu cờ này thì app lỗi lúc chạy. Ghi `@Param` tường minh là an toàn nhất.
:::
::::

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

- `@Modifying` báo Spring Data đây không phải SELECT, nên gọi `executeUpdate()`; trả `int` là số dòng bị ảnh hưởng.
- **Bắt buộc có transaction**, nếu không sẽ gặp `TransactionRequiredException`. Repository mặc định là transaction read-only, nên đặt `@Transactional` trên method hoặc gọi từ service có transaction.

:::pitfall[Bulk `@Modifying` bỏ qua persistence context, `@Version` và callback]{level=senior}
Những điều slide không nói nhưng hay gây bug:

- **Đi thẳng xuống DB, bỏ qua persistence context** (bộ nhớ đệm entity của EntityManager). Entity đã load vẫn giữ giá trị cũ. `clearAutomatically = true` xoá context sau khi chạy; `flushAutomatically = true` flush thay đổi đang chờ trước khi chạy để không bị mất.
- **Bỏ qua `@Version`**: không tăng version (trừ khi tự `set u.version = u.version + 1`), nên optimistic locking không bảo vệ được.
- **Bỏ qua cascade và callback** (`@PreUpdate`, `@PreRemove`, Envers audit). Bulk delete cha không xoá con; FK constraint sẽ báo lỗi.
- **Bỏ qua cache cấp 2** theo từng entity: Hibernate invalidate cả vùng cache của entity đó.
- **`clearAutomatically` cũng có giá**: nó detach mọi entity đã load, nên thay đổi trên chúng sau câu bulk âm thầm mất. [Bài giỏ hàng và đặt hàng](/posts/gio-hang-va-dat-hang-spring) gặp đúng lỗi này với giỏ hàng: chỉ giữ `flushAutomatically`, rồi `refresh` entity nào cần giá trị mới.
:::

### 2.3. Hạn chế của JPQL

- **Không phủ hết SQL**: window function, CTE đệ quy, `ON CONFLICT`/`ON DUPLICATE KEY`, hint, kiểu JSON, full-text search.
- **Phụ thuộc cách map entity**: query đi theo quan hệ đã map; quan hệ không map phải join tường minh theo điều kiện.
- **Khó tối ưu**: không trực tiếp kiểm soát SQL sinh ra, phải bật log để xem.

:::til[JPQL không chậm vì bước dịch: query plan được cache]{level=mid}
Slide nói JPQL "hiệu suất thấp hơn native vì phải dịch sang SQL". **Không chính xác lắm**: bước dịch chỉ chạy lần đầu rồi được giữ trong *query plan cache*. Chậm thật đến từ **câu SQL sinh ra** (join thừa, cột thừa, không dùng tính năng riêng của DB) và từ việc **kết quả là entity được quản lý** (snapshot, dirty checking).
:::

::::deep[HQL của Hibernate 6 vượt ra ngoài JPQL chuẩn]
Hibernate 6 đã bổ sung khá nhiều qua HQL: CTE, window function, set operation. Nhưng đó là HQL, không còn là JPQL chuẩn, nên gắn code với Hibernate.
::::

## 3. Native query

**Ý chính:** native query là SQL chạy nguyên văn, dùng được mọi tính năng của DB nhưng gắn chặt với DB đó và không được kiểm tra lúc build. Dù JPQL hay native, luôn dùng tham số bind.

### 3.1. Native query là gì

Native query là **câu SQL viết trực tiếp** cho DB đang dùng: SELECT, INSERT, UPDATE, DELETE, upsert, CTE, window function, hint.

```java
@Query(value = """
        select * from users
        where username = :username and status = :status
        """, nativeQuery = true)
Optional<User> findActiveNative(@Param("username") String username,
                                @Param("status") String status);

@Modifying
@Transactional
@Query(value = """
        insert into course_views (course_id, view_date, views)
        values (:courseId, current_date, 1)
        on duplicate key update views = views + 1
        """, nativeQuery = true)
void incrementViews(@Param("courseId") Long courseId); // upsert đặc thù MySQL
```

::::deep[Native update, delete và báo cáo với window function]
```java
@Modifying
@Transactional
@Query(value = "update users set status = :status where username = :username", nativeQuery = true)
int updateStatusNative(@Param("username") String username, @Param("status") String status);

@Modifying
@Transactional
@Query(value = "delete from users where status = :status and updated_date < :before", nativeQuery = true)
int deleteInactiveBefore(@Param("status") String status, @Param("before") LocalDateTime before);
```

Ví dụ native delete trong slide chỉ có câu SQL, thiếu khai báo method, và dùng lẫn tên bảng `user`/`users`. `deleteInactiveBefore` là bản đầy đủ: `@Modifying` + `@Transactional`, tham số có `@Param`, trả số dòng bị xoá, thống nhất dùng `users`.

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
::::

### 3.2. Hạn chế của native query

- **Phụ thuộc DB**: sang PostgreSQL là phải sửa (`on duplicate key` thành `on conflict`).
- **Mất trừu tượng**: phải biết tên bảng, cột; đổi tên field entity thì query không báo lỗi lúc biên dịch.
- **Khó bảo trì**: sai chỉ lộ lúc chạy, nên cần integration test (Testcontainers với đúng DB production).
- Phân trang cần thêm `countQuery`.
- Trả entity thì entity vào persistence context; trả projection thì không.

### 3.3. Không bao giờ nối chuỗi SQL

Cả JPQL và native đều phải dùng **tham số bind** (`:name`, `?1`). Nối input người dùng vào câu query là **SQL injection**:

```java
// SAI: username = "x' or '1'='1" sẽ trả về mọi user
em.createNativeQuery("select * from users where username = '" + username + "'");

// ĐÚNG
em.createNativeQuery("select * from users where username = :u", User.class)
  .setParameter("u", username);
```

Tham số bind không thay được tên cột hay hướng sắp xếp. Sắp xếp động thì map từ một **whitelist**, hoặc dùng `Sort` của Spring Data (nó kiểm tra property có tồn tại).

### 3.4. Chọn cái nào

:::tradeoff[Derived query, JPQL, native query hay Specification]{level=mid}
| | Derived query | JPQL `@Query` | Native `@Query` | Specification / Criteria |
| --- | --- | --- | --- | --- |
| Truy vấn đơn giản | Tốt nhất | Được | Thừa | Thừa |
| Join, group by | Rất hạn chế | Tốt | Tốt | Được nhưng dài |
| Điều kiện động | Không | Kém | Kém | Tốt nhất |
| Tính năng riêng của DB | Không | Hạn chế | Đầy đủ | Không |
| Kiểm tra khi khởi động | Có | Có (parse lúc boot) | Không | Có (type-safe với metamodel) |
| Phụ thuộc DB | Không | Không | Có | Không |

Truy vấn báo cáo rất phức tạp có thể cân nhắc jOOQ hoặc `JdbcClient` (Spring 6.1+).
:::

## 4. Truy vấn động với Specification

**Ý chính:** mỗi bộ lọc là một `Specification` nhỏ, trả `null` khi không có giá trị. Ghép chúng lại thì chỉ bộ lọc có giá trị mới vào WHERE.

Repository kế thừa thêm `JpaSpecificationExecutor`:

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

`Specification.allOf` có từ Spring Data JPA 3.0; bản cũ dùng `Specification.where(a).and(b)`. Phân trang kèm bộ lọc động (`Pageable`, `Page` hay `Slice`, gộp OR các khoảng giá, chặn cột sort lạ) có ở [bài phân trang và lọc động](/posts/phan-trang-va-loc-dong-jpa-specification).

:::pitfall[`(:p is null or col = :p)` làm DB khó chọn index]{level=mid}
Mẹo hay gặp nhưng nên tránh: JPQL kiểu `where (:status is null or c.status = :status)`. Viết nhanh, nhưng DB khó chọn index tốt cho mọi tổ hợp. Thêm nữa, `like '%keyword%'` không dùng được index B-tree; tìm kiếm thật nên dùng full-text index hoặc Elasticsearch.
:::

## 5. @Transactional: hoạt động thế nào và hỏng ở đâu

**Ý chính:** `@Transactional` chỉ chạy khi lời gọi đi qua proxy Spring bọc bean. Phần lớn bug đến từ việc lời gọi không qua proxy, exception không làm rollback, hoặc transaction giữ connection quá lâu.

### 5.1. Cơ chế

Spring bọc bean bằng một **AOP proxy** (đối tượng đứng trước bean, chặn lời gọi để thêm hành vi). Khi code bên ngoài gọi method, proxy mở transaction: lấy connection từ pool, `setAutoCommit(false)`, gắn vào thread qua `ThreadLocal`. Rồi nó gọi method thật, và commit hoặc rollback.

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
**Self-invocation.** Gọi `this.method()` không qua proxy, nên `@Transactional` trên method được gọi **bị bỏ qua hoàn toàn**.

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

Sửa: tách `generateOne` sang bean khác (sạch nhất), hoặc mở transaction bằng code với `TransactionTemplate`.
:::

:::pitfall[Checked exception mặc định không làm rollback]{level=mid}
Mặc định Spring chỉ rollback với `RuntimeException` và `Error`. Ném `IOException` hay checked exception tuỳ chỉnh thì transaction **vẫn commit**. Dùng `@Transactional(rollbackFor = Exception.class)` hoặc unchecked exception.
:::

:::pitfall[Nuốt exception của transaction con gây `UnexpectedRollbackException`]{level=senior}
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

Method bên trong tham gia cùng transaction. Khi nó ném exception qua proxy, Spring đánh dấu cả transaction là *rollback-only*, và bắt exception ở ngoài không gỡ được dấu đó. Muốn phần cộng điểm độc lập thì cho nó `REQUIRES_NEW`, hoặc tốt hơn là làm bất đồng bộ qua event/outbox.
:::

**Propagation** (cách method tham gia transaction đang có), ba loại hay dùng:

| Propagation | Hành vi |
| --- | --- |
| `REQUIRED` (mặc định) | Có transaction thì tham gia, chưa có thì tạo mới |
| `REQUIRES_NEW` | Luôn tạo transaction mới, tạm dừng transaction ngoài |
| `NESTED` | Savepoint trong transaction hiện tại (chỉ với JDBC DataSourceTransactionManager) |

:::pitfall[`REQUIRES_NEW` có thể gây deadlock connection pool]{level=senior}
Transaction ngoài vẫn **giữ connection** trong lúc transaction mới lấy thêm một cái. Dưới tải cao, mọi thread giữ một connection và chờ cái thứ hai, pool cạn và hệ thống treo. Dùng tiết kiệm và đặt pool đủ lớn.
:::

:::pitfall[Gọi dịch vụ chậm trong `@Transactional` giữ connection và khoá]{level=senior}
Gọi HTTP, gửi email hay upload file *bên trong* `@Transactional` là giữ connection DB (và có thể cả khoá dòng) suốt thời gian đó. Đặt thao tác chậm ra ngoài transaction, hoặc dùng `@TransactionalEventListener(phase = AFTER_COMMIT)` để chạy sau commit.
:::

**Đặt `@Transactional` ở tầng service**, nơi định nghĩa một đơn vị nghiệp vụ, không phải controller hay repository. Repository của Spring Data đã có transaction riêng cho từng method. Nhiều lời gọi repository mà service không có transaction thì mỗi cái commit riêng, mất tính nguyên tử.

::::deep[Thêm: method không public, `readOnly = true` và đủ bảng propagation]
**Method không public / final.** Proxy không chặn được method `private`. Từ Spring 6, method `protected` và package-private được hỗ trợ khi dùng proxy class (CGLIB), nhưng method `final` hoặc `static` thì không bao giờ.

:::til[`readOnly = true` đổi flush mode của Hibernate, không chỉ là gợi ý]{level=senior}
Với Hibernate, Spring đặt flush mode `MANUAL` và đánh dấu session read-only: không giữ snapshot, không dirty checking, tiết kiệm bộ nhớ và CPU. Với MySQL driver, nó còn gửi `SET SESSION TRANSACTION READ ONLY`. Routing datasource có thể dựa vào đó để chuyển query sang replica. Nhưng nó **không** chặn bạn gọi `@Modifying` bên trong (tuỳ DB mới báo lỗi), nên đừng coi là cơ chế bảo mật.
:::

Bốn loại propagation còn lại:

| Propagation | Hành vi |
| --- | --- |
| `SUPPORTS` | Có thì tham gia, không thì chạy không transaction |
| `MANDATORY` | Bắt buộc phải có sẵn, không có thì ném exception |
| `NOT_SUPPORTED` | Tạm dừng transaction hiện tại, chạy không transaction |
| `NEVER` | Có transaction là ném exception |
::::

## 6. Locking: optimistic và pessimistic

**Ý chính:** hai người cùng đọc rồi cùng ghi thì người sau đè mất người trước (lost update). Có ba cách chặn: kiểm tra version lúc ghi, khoá dòng lúc đọc, hoặc để một câu UPDATE có điều kiện tự làm nguyên tử.

Bài toán: khoá học còn 1 chỗ, hai học viên bấm đăng ký cùng lúc. Cả hai đọc `seats_left = 1`, cả hai ghi `seats_left = 0`, và khoá học nhận 101 học viên.

### 6.1. Optimistic locking

Giả định xung đột hiếm. Không khoá khi đọc; khi ghi thì kiểm tra có ai sửa trước mình không. Giống sửa tài liệu chung: lúc lưu mới phát hiện người khác đã lưu bản mới hơn.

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

Spring bọc thành `ObjectOptimisticLockingFailureException`. Xử lý: trả `409 Conflict`, hoặc **retry** cả transaction để đọc lại dữ liệu mới.

::::deep[Retry với `@Retryable` và `@Version` qua HTTP (ETag)]
```java
@Retryable(retryFor = ObjectOptimisticLockingFailureException.class, maxAttempts = 3,
           backoff = @Backoff(delay = 50, multiplier = 2))
@Transactional
public void enroll(long courseId, long studentId) { ... }
```

Thứ tự proxy quan trọng: retry phải bọc **bên ngoài** transaction, mỗi lần thử là một transaction mới. Spring Retry mặc định có order cao hơn transaction nên đúng như vậy; tách ra hai bean là cách chắc chắn nhất.

`@Version` cũng là cách đúng để làm optimistic concurrency qua HTTP: trả version dưới dạng `ETag`, client gửi lại bằng `If-Match`, version lệch thì trả `412` (xem bài [thiết kế REST API](/posts/thiet-ke-rest-api-spring-boot)).
::::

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

Sinh `SELECT ... FOR UPDATE`. Chỉ có tác dụng **trong transaction**; khoá giữ đến khi commit hoặc rollback.

- `PESSIMISTIC_READ` → khoá chia sẻ (`FOR SHARE`): nhiều người cùng đọc, không ai sửa được.
- `PESSIMISTIC_WRITE` → khoá độc quyền (`FOR UPDATE`).
- Luôn đặt **lock timeout** để không chờ vô hạn.
- Khoá nhiều dòng thì khoá **theo thứ tự cố định** (ví dụ id tăng dần) để tránh **deadlock**.
- Hàng đợi job: `FOR UPDATE SKIP LOCKED` cho nhiều worker lấy job khác nhau mà không chờ nhau (Hibernate: lock timeout `-2`).

### 6.3. Cách thứ ba: để DB tự làm nguyên tử

Nhiều khi không cần đọc rồi ghi, chỉ cần một câu UPDATE có điều kiện:

```java
@Modifying
@Transactional
@Query("update Course c set c.seatsLeft = c.seatsLeft - 1 where c.id = :id and c.seatsLeft > 0")
int takeSeat(@Param("id") Long id); // trả 0 nghĩa là hết chỗ
```

Một câu, khoá dòng rất ngắn, không lost update. Đổi lại, nó bỏ qua `@Version` và persistence context (mục 2.2).

### 6.4. So sánh

:::tradeoff[Optimistic, pessimistic hay conditional UPDATE]{level=senior}
| | Optimistic (`@Version`) | Pessimistic (`FOR UPDATE`) | Conditional UPDATE |
| --- | --- | --- | --- |
| Khi nào hợp | Xung đột hiếm, đọc nhiều | Xung đột thường xuyên, tài nguyên "nóng" | Thao tác đơn giản trên một dòng |
| Chi phí khi không xung đột | Gần như 0 | Giữ khoá, người khác chờ | Thấp |
| Khi xung đột | Exception, phải retry | Chờ (có thể timeout, deadlock) | Trả 0 dòng |
| Qua nhiều request (sửa form 5 phút) | Được (version đi cùng DTO/ETag) | Không | Không áp dụng |
| Rủi ro | Retry storm khi tải cao | Deadlock, cạn connection | Bỏ qua logic entity |
:::

Locking ở ứng dụng còn phối hợp với **isolation level** của DB (InnoDB mặc định `REPEATABLE READ`, PostgreSQL mặc định `READ COMMITTED`). Chi tiết ở bài [Database](/posts/database).

## 7. Open Session in View (OSIV)

**Ý chính:** OSIV giữ `EntityManager` mở suốt request để lazy loading "chạy được" ở controller và lúc serialize. Cái giá là giữ connection lâu và che N+1, nên tắt nó đi.

Spring Boot mặc định `spring.jpa.open-in-view=true` và in cảnh báo lúc khởi động. Khi bật, một interceptor mở `EntityManager` từ đầu request đến khi ghi xong response.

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
Vì sao nên **tắt**:

- **Giữ connection lâu hơn cần**: từ lần truy cập DB đầu tiên đến hết request, kể cả lúc render và gọi dịch vụ khác. Dưới tải, pool cạn nhanh.
- **Che giấu N+1**: lazy loading ở tầng view chạy ngầm, mỗi lần một query, ở chế độ auto-commit ngoài transaction.
- **Xoá nhoà ranh giới tầng**: controller và serializer âm thầm truy cập DB.

Tắt bằng `spring.jpa.open-in-view=false`. Chỗ nào từng dựa vào nó sẽ ném `LazyInitializationException`, và đó là điều tốt: nó chỉ đúng chỗ cần fetch join, entity graph hoặc DTO projection trong service.
:::

Cùng gốc vấn đề: entity cất vào HTTP session cũng mất persistence context ở request sau, chạm field lazy là lỗi; vì vậy session chỉ nên giữ id hoặc DTO.

## Bài tập

### Hoàn thiện pet project

**Yêu cầu (diễn đạt lại):** hoàn thành pet project E-Learning: mọi API đã thiết kế phải chạy với dữ liệu thật, dùng JPQL/native query ở chỗ derived query không đủ. Đề tổng thể ở bài [Pet project thực hành](/posts/pet-project-thuc-hanh).

Mình chia thành bốn việc, mỗi việc dùng một kỹ thuật trong bài:

1. Màn hình tìm kiếm khoá học nhiều bộ lọc → Specification + phân trang + `@EntityGraph`.
2. Thống kê số học viên theo khoá học của một giảng viên → JPQL group by + DTO projection.
3. Đăng ký khoá học giới hạn chỗ, an toàn khi đồng thời → conditional UPDATE + unique constraint.
4. Vô hiệu hoá hàng loạt khoá học quá hạn → bulk update `@Modifying` chạy từ cron job.

::::deep[Lời giải bốn việc của pet project]
**1. Tìm kiếm nhiều bộ lọc** → Specification + phân trang (mục 4), cộng `@EntityGraph` để lấy teacher trong cùng query:

```java
public interface CourseRepository extends JpaRepository<Course, Long>, JpaSpecificationExecutor<Course> {
    @Override
    @EntityGraph(attributePaths = "teacher")
    Page<Course> findAll(Specification<Course> spec, Pageable pageable);
}
```

**2. Thống kê theo giảng viên** → JPQL với group by và DTO projection:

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

**3. Đăng ký có giới hạn chỗ** → conditional UPDATE + unique constraint:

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

**4. Vô hiệu hoá khoá học quá hạn** → bulk update với `@Modifying`, chạy từ một cron job (xem bài [Cron job](/posts/cron-job)):

```java
@Modifying(clearAutomatically = true)
@Transactional
@Query("update Course c set c.status = :archived where c.status = :published and c.endDate < :today")
int archiveExpired(@Param("archived") CourseStatus archived,
                   @Param("published") CourseStatus published,
                   @Param("today") LocalDate today);
```

Kiểm tra: integration test với Testcontainers MySQL, có một test bắn 20 request đăng ký song song vào khoá học còn 5 chỗ và khẳng định đúng 5 enrollment được tạo.
::::

## Ghi nhớ

- Chọn được giữa derived query, JPQL, native và Specification cho một truy vấn cụ thể, và nói được vì sao.
- Kể được bốn thứ bulk `@Modifying` bỏ qua, và `clearAutomatically`/`flushAutomatically` sửa được gì.
- Giải thích được vì sao self-invocation, checked exception và nuốt exception làm `@Transactional` không như mong đợi.
- Biết khi nào dùng `@Version`, `FOR UPDATE` hay conditional UPDATE cho bài "đặt chỗ có giới hạn".
- Giải thích được vì sao tắt open-session-in-view và thay bằng gì.

## Câu hỏi phỏng vấn

### Junior

:::interview[JPQL khác SQL thế nào?]{level=junior}
**JPQL viết trên entity và field Java, không phụ thuộc DB; SQL (native) viết trên bảng và cột, gắn chặt với một DB.**

Hibernate dịch JPQL sang SQL của DB đang dùng. Native query chạy nguyên văn, dùng được mọi tính năng của DB đó.
:::

:::interview[@Modifying dùng để làm gì?]{level=junior}
**Đánh dấu `@Query` là UPDATE/DELETE (hoặc INSERT với native) để Spring Data gọi `executeUpdate()` thay vì lấy kết quả.**

Phải chạy trong transaction; trả về số dòng bị ảnh hưởng.
:::

:::interview[Khi nào derived query không còn phù hợp?]{level=junior}
**Khi tên method quá dài, khi cần group by/having/subquery/hàm tổng hợp, hoặc khi điều kiện lọc là động.**

Lúc đó chuyển sang `@Query` (JPQL hoặc native) hoặc Specification.
:::

:::interview[Dùng Hibernate rồi thì còn bị SQL injection không?]{level=junior}
**Còn, nếu bạn nối chuỗi. Hibernate chỉ an toàn khi dùng tham số bind (`:name`, `?1`); nối input vào JPQL/HQL hay native query vẫn bị injection như JDBC.**

JPQL nối chuỗi vẫn đọc được entity khác. Native query nối chuỗi thì chạy được mọi SQL user database cho phép. Chỗ hay sót là `ORDER BY` động: tên cột không bind được. Hãy map tham số sang một danh sách cột cho phép (`Sort` của Spring Data kiểm tra tên thuộc tính với entity; `JpaSort.unsafe` thì bỏ kiểm tra đó). Thêm một lớp: user database của ứng dụng không có quyền `DROP`/`ALTER`.
:::

### Mid

:::interview[Bulk update bằng @Modifying có những tác dụng phụ gì?]{level=mid}
**Nó đi thẳng xuống DB nên persistence context không biết, và bỏ qua `@Version`, cascade, lifecycle callback, audit.**

Entity đã load vẫn giữ giá trị cũ (dùng `clearAutomatically`); thay đổi chưa flush có thể bị ghi đè (dùng `flushAutomatically`).
:::

:::interview[Vì sao @Transactional không hoạt động khi gọi method trong cùng class?]{level=mid}
**Vì transaction do proxy bọc bean áp dụng, còn `this.method()` gọi thẳng object thật, không qua proxy.**

Sửa bằng cách tách method sang bean khác hoặc dùng `TransactionTemplate`.
:::

:::interview[Transaction có rollback khi ném checked exception không?]{level=mid}
**Mặc định không: Spring chỉ rollback với `RuntimeException` và `Error`.**

Muốn rollback với checked exception thì khai báo `rollbackFor`. Nếu exception bị bắt và nuốt bên trong method thì proxy không thấy, transaction vẫn commit.
:::

:::interview[Optimistic và pessimistic locking khác nhau thế nào?]{level=mid}
**Optimistic không khoá, phát hiện xung đột lúc ghi bằng `@Version`; pessimistic khoá dòng ngay khi đọc bằng `SELECT ... FOR UPDATE`.**

Optimistic sinh `WHERE version = ?`, xung đột thì exception và retry; hợp với xung đột hiếm và luồng kéo dài qua nhiều request. Pessimistic bắt transaction khác chờ; hợp với tài nguyên tranh chấp cao trong transaction ngắn.
:::

:::interview[Các kiểu propagation của @Transactional là gì? NESTED khác REQUIRES_NEW thế nào?]{level=mid}
**Propagation quyết định method tham gia transaction đang có hay mở cái mới. NESTED là một savepoint trong cùng transaction; REQUIRES_NEW là một transaction riêng trên connection khác.**

- `REQUIRED` (mặc định): có thì tham gia, chưa có thì mở. `REQUIRES_NEW`: luôn mở mới, tạm dừng cái ngoài. `NESTED`: có thì đặt savepoint, chưa có thì như `REQUIRED`.
- `SUPPORTS`: có thì tham gia, không có thì chạy ngoài transaction. `NOT_SUPPORTED`: tạm dừng transaction đang có. `MANDATORY`: phải có sẵn, không thì exception. `NEVER`: có sẵn thì exception.
- NESTED: lỗi bên trong chỉ rollback về savepoint, nhưng ngoài rollback thì phần trong mất theo. REQUIRES_NEW commit độc lập, ngoài rollback vẫn giữ (hợp với audit log), đổi lại tốn connection thứ hai.
- NESTED cần JDBC savepoint, hợp với JdbcTemplate. Với JPA, savepoint chỉ quay lại dữ liệu trong DB, entity trong persistence context thì không.
:::

:::interview[isolation, timeout và readOnly trong @Transactional làm gì? Isolation.DEFAULT nghĩa là gì?]{level=mid}
**`isolation` chọn mức cô lập, `timeout` giới hạn số giây của transaction, `readOnly` là gợi ý tối ưu cho transaction chỉ đọc. `Isolation.DEFAULT` nghĩa là không đặt gì, dùng mức mặc định của DB.**

- Mặc định khác nhau: MySQL InnoDB là REPEATABLE READ, PostgreSQL là READ COMMITTED. Cùng một đoạn code, đổi DB là đổi hành vi khi chạy đồng thời.
- Cả ba chỉ có tác dụng khi method **mở** transaction mới. Method `REQUIRED` tham gia transaction có sẵn thì các thuộc tính này bị bỏ qua lặng lẽ.
- `timeout` không ngắt code Java đang chạy: Spring đặt query timeout theo thời gian còn lại, quá hạn thì câu SQL kế tiếp lỗi (`TransactionTimedOutException`).
- `readOnly = true`: Hibernate không dirty checking, không flush; driver có thể báo DB là transaction chỉ đọc, và routing datasource có thể đưa nó sang replica.
:::

### Senior

:::interview[Open-session-in-view là gì và vì sao nên tắt?]{level=senior}
**OSIV giữ EntityManager mở suốt request để lazy loading chạy được ở controller và lúc serialize; nên tắt vì nó giữ connection lâu và che N+1.**

Dưới tải cao, pool cạn; tầng view truy cập DB ngoài transaction. Tắt bằng `spring.jpa.open-in-view=false`, rồi fetch đủ dữ liệu trong service và trả DTO.
:::

:::interview[Giải thích UnexpectedRollbackException.]{level=senior}
**Method con `REQUIRED` ném RuntimeException qua proxy nên transaction bị đánh dấu rollback-only; method ngoài nuốt lỗi và commit, Spring thấy dấu đó thì rollback và ném `UnexpectedRollbackException`.**

Muốn phần bên trong thất bại độc lập thì dùng `REQUIRES_NEW` (chấp nhận thêm connection) hoặc tách thành xử lý bất đồng bộ.
:::

:::interview[REQUIRES_NEW có rủi ro gì dưới tải cao?]{level=senior}
**Deadlock connection pool: transaction ngoài bị tạm dừng nhưng vẫn giữ connection, transaction mới cần connection thứ hai.**

Nếu mọi thread đều ở trạng thái đó, không ai lấy được connection thứ hai và hệ thống treo đến khi timeout. Giảm thiểu: hạn chế REQUIRES_NEW, đặt pool lớn hơn số thread có thể lồng transaction, hoặc thiết kế lại để không cần lồng.
:::

:::interview[Thiết kế chức năng "đặt chỗ có giới hạn" sao cho đúng khi đồng thời?]{level=senior}
**Tuỳ mức tranh chấp; đơn giản và nhanh nhất là conditional UPDATE `set seats = seats - 1 where id = ? and seats > 0` rồi kiểm tra số dòng bị ảnh hưởng.**

- Cần logic nghiệp vụ phức tạp trên entity: `@Version` + retry khi tranh chấp thấp, `SELECT ... FOR UPDATE` với lock timeout khi tranh chấp cao.
- Luôn có unique constraint ở DB để chặn đăng ký trùng.
- Flash sale cực lớn: chuyển bộ đếm sang Redis (`DECR`) hoặc hàng đợi rồi ghi DB bất đồng bộ.
:::

:::interview[Entity chỉ đọc: @Immutable và @Transactional(readOnly = true) khác nhau thế nào?]{level=senior}
**`@Immutable` (của Hibernate) đặt trên entity: Hibernate không bao giờ sinh UPDATE cho nó. `readOnly = true` đặt trên một transaction: mọi entity load trong đó không được theo dõi thay đổi và không flush.**

- `@Immutable` hợp với bảng chỉ thêm (log, lịch sử giá, sổ cái) hoặc entity map vào view. Sửa field trong Java bị bỏ qua lặng lẽ. JPQL `UPDATE` lên entity đó thì Hibernate cảnh báo hoặc ném lỗi tuỳ `hibernate.query.immutable_entity_update_query_handling_mode`.
- `readOnly = true`: Spring đặt flush mode `MANUAL` và session read-only. Hibernate không giữ snapshot để dirty checking, nên đỡ bộ nhớ và CPU khi đọc nhiều entity. Nếu cấu hình routing datasource, transaction này có thể đi sang replica.
- Từng câu cũng đánh dấu được bằng hint `org.hibernate.readOnly`.

Hai cái bổ trợ nhau: `@Immutable` nói về bản chất dữ liệu, `readOnly` nói về ý định của use case.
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
| contention | /kənˈten.ʃən/ | tranh chấp tài nguyên | "Under high contention, optimistic retries become expensive." |
| connection pool exhaustion | /kəˈnek.ʃən puːl ɪɡˈzɔːs.tʃən/ | cạn connection pool | "Open session in view led to connection pool exhaustion under load." |

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
