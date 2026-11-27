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

:::summary
```mermaid
flowchart LR
  A["Tx A đọc seats_left = 1"] --> W["Cả hai ghi 0"]
  B["Tx B đọc seats_left = 1"] --> W
  W --> X["101 học viên / 100 chỗ"]
```

- Transaction không phải là khoá: hai transaction cùng đọc rồi cùng ghi vẫn mất cập nhật.
- `@Transactional` chạy qua proxy: `this.method()`, method `private`/`final` thì không có transaction; checked exception mặc định vẫn commit.
- Chống lost update: conditional UPDATE cho thao tác một dòng, `@Version` khi xung đột hiếm, `FOR UPDATE` khi dòng "nóng".
- Derived query cho 1–2 điều kiện, JPQL cho join cố định, native cho tính năng riêng của DB, Specification cho lọc động.
- Bulk `@Modifying` bỏ qua persistence context và `@Version`; tắt open-session-in-view.

**Đọc tiếp nếu:** service của bạn trừ tồn kho, giữ chỗ hay chuyển tiền qua JPA, hoặc bạn sắp duyệt code AI viết có `@Transactional`, `@Query` hay `@Lock`.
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

## 1. Vấn đề thật

Khoá học giới hạn 100 chỗ, mở đăng ký lúc 9 giờ; 9 giờ 01 bảng `enrollments` có 103 dòng. Hàm `enroll` có `@Transactional`, đọc `seatsLeft`, trừ 1, lưu; test một luồng xanh. Bản sửa hôm sau gọi method `@Transactional` qua `this`: vẫn 103.

## 2. Vì sao xảy ra

**Ý chính:** transaction lo "tất cả hoặc không gì", không lo "một người một lượt". Annotation chỉ có tác dụng khi lời gọi đi qua proxy, nên nhiều bug là do tưởng có transaction mà không có.

Hình dung proxy của `@Transactional` như lễ tân: khách qua cửa chính thì được mở sổ (transaction); người trong nhà gọi nhau qua `this` thì lễ tân không biết.

```mermaid
sequenceDiagram
  participant A as Transaction A
  participant DB as courses (id 42)
  participant B as Transaction B
  A->>DB: SELECT seats_left → 1
  B->>DB: SELECT seats_left → 1
  A->>DB: UPDATE seats_left = 0, COMMIT
  B->>DB: UPDATE seats_left = 0, COMMIT
  Note over DB: hai người cùng nhận chỗ cuối
```

Lỗi này có ở mọi ORM và mọi DB ở isolation mặc định (InnoDB `REPEATABLE READ`, PostgreSQL `READ COMMITTED`), kể cả Django, EF Core hay Prisma. Các dạng hay gặp:

| Lỗi | Triệu chứng | Gốc rễ |
| --- | --- | --- |
| Lost update | bán quá chỗ, số dư lệch | đọc ở app rồi ghi giá trị tính sẵn |
| Self-invocation | `@Transactional` như không có, mỗi `save` tự commit | gọi qua `this`, không qua proxy |
| Checked exception | lỗi nghiệp vụ mà dữ liệu vẫn được ghi | mặc định chỉ rollback với `RuntimeException`/`Error` |
| `UnexpectedRollbackException` | method ngoài "bắt lỗi rồi" mà vẫn hỏng | method con `REQUIRED` đánh dấu rollback-only |
| Dữ liệu cũ sau bulk | entity trong bộ nhớ khác DB | `@Modifying` đi thẳng xuống DB |

## 3. Mô hình tư duy

**Ý chính:** với mỗi thao tác ghi, hỏi bất biến nào phải giữ ("không quá 100 chỗ") và ai đảm bảo nó. Có ba lựa chọn: một câu SQL nguyên tử, version, hoặc khoá dòng; transaction chỉ gom các bước lại.

Ba quy tắc cho `@Transactional`:

- Đặt trên method `public` của bean ở tầng service, được gọi từ bean khác.
- Lỗi nghiệp vụ là unchecked, hoặc khai báo `rollbackFor`.
- Bên trong chỉ có SQL; HTTP, email, file để sau commit.

| Công cụ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Conditional UPDATE (`where seatsLeft > 0`) | thao tác đơn giản trên một dòng | cần chạy logic entity, callback, `@Version` |
| `@Version` (optimistic) | xung đột hiếm, sửa form qua nhiều request | dòng "nóng": hàng nghìn người cùng giữ chỗ |
| `FOR UPDATE` (pessimistic) | xung đột thường xuyên, logic nhiều bước | khoá nhiều dòng không theo thứ tự cố định |
| Derived query | 1–2 điều kiện | tên method thành một câu dài |
| JPQL `@Query` | join, group by cố định | window function, upsert |
| Native `@Query` | tính năng riêng của DB | không có integration test trên đúng DB |
| Specification | bộ lọc động | truy vấn cố định |
| Bulk `@Modifying` | sửa hàng nghìn dòng một câu | cần cascade, audit, `@Version` |

## 4. Trong Java

**Ý chính:** đẩy bất biến xuống một câu SQL nguyên tử; khi cần logic entity thì dùng `@Version` hoặc `@Lock`; transaction bọc ngoài.

```java
public interface CourseRepository extends JpaRepository<Course, Long> {
    @Modifying                                     // một câu, DB tự khoá dòng rất ngắn
    @Query("update Course c set c.seatsLeft = c.seatsLeft - 1 where c.id = :id and c.seatsLeft > 0")
    int takeSeat(@Param("id") Long id);            // trả 0 = hết chỗ

    @Lock(LockModeType.PESSIMISTIC_WRITE)          // SELECT ... FOR UPDATE
    @Query("select c from Course c where c.id = :id")
    Optional<Course> findForUpdate(@Param("id") Long id);
}

@Service
class EnrollmentService {                          // gọi từ controller, đi qua proxy
    @Transactional                                 // AlreadyEnrolledException là unchecked
    public void enroll(long courseId, long studentId) {
        if (courseRepository.takeSeat(courseId) == 0) throw new CourseFullException(courseId);
        enrollmentRepository.saveAndFlush(new Enrollment(studentId, courseId)); // unique (student, course)
    }
}
// Cách thứ ba: field @Version long version; xung đột → ObjectOptimisticLockingFailureException
```

Ngôn ngữ khác: Django có `select_for_update()` và `F('seats') - 1`; EF Core có `[ConcurrencyCheck]`/`RowVersion` và `ExecuteUpdate`; Go viết thẳng `UPDATE ... WHERE seats_left > 0` rồi đọc `RowsAffected()`. Code dưới đây dùng Spring Boot 4 (Spring Framework 7, Spring Data JPA 4, Hibernate 7).

::::deep[Derived query không đủ, và "load rồi sửa" tốn một SELECT]
Derived query hết sức khi truy vấn phức tạp hoặc lọc động; "load rồi sửa" tốn một SELECT mỗi lần update.

Derived query sinh truy vấn từ tên method; phức tạp lên thì thành thế này:

```java
List<Course> findByStatusAndPriceBetweenAndTeacherNameContainingIgnoreCaseOrderByCreatedAtDesc(
        CourseStatus status, BigDecimal min, BigDecimal max, String teacherName);
```

Tên dài khó review, không có GROUP BY/HAVING/subquery, không có điều kiện động. Giải pháp: `@Query` với **JPQL** hoặc **native SQL**; lọc động dùng **Specification/Criteria** (fold Specification bên dưới).

Load rồi sửa giữ validation, `@Version`, callback; bulk update chỉ một câu SQL nhưng bỏ qua hết.

:::tradeoff[Load rồi sửa entity hay bulk update `@Modifying`]{level=mid}
Load rồi sửa: cập nhật 10.000 dòng là load 10.000 entity, nhưng giữ được validation, `@Version`, callback `@PreUpdate`, cascade và audit. **Bulk update/delete** (`@Modifying` + `@Query`): một câu SQL, bỏ qua hết những thứ đó.
:::

- Cách "chuẩn" của JPA: load entity, sửa field, để dirty checking (Hibernate so entity với bản chụp lúc load) sinh UPDATE; mỗi update tốn một SELECT.
- Bulk update dùng JPQL hoặc native, tác động thẳng lên nhiều dòng.
- "Select trước" không phải lúc nào cũng xấu: nó cho validation nghiệp vụ. Chỉ cần gán khoá ngoại thì `getReferenceById(id)` trả proxy mà không SELECT.
- Giới hạn của derived query: tên method dài, khó đọc; không hỗ trợ hàm tổng hợp phức tạp, nhưng join đơn giản qua property path thì có, như `TeacherName` ở trên; mỗi tổ hợp bộ lọc cần một method khác.
::::

::::deep[JPQL: truy vấn trên entity, tên entity sau `FROM`, cờ `-parameters`]
JPQL viết trên entity và field Java, Hibernate dịch sang SQL; UPDATE/DELETE cần `@Modifying` và transaction.

**JPQL** (Jakarta Persistence Query Language) truy vấn trên **tên entity và field**, không phải bảng và cột; cùng câu chạy trên MySQL, PostgreSQL... nhờ dialect.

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

Sau `FROM` là tên entity (`User`), không phải tên bảng.

:::pitfall[Sau `FROM` trong JPQL là tên entity, không phải tên bảng]{level=mid}
`SELECT u FROM user u` sai: sau `FROM` là **tên entity** (mặc định tên class `User`, phân biệt hoa thường), trừ khi khai báo `@Entity(name = "user")`. `user` còn là từ khoá của PostgreSQL: đặt tên bảng `users`.
:::

:::til[Từ Spring 6.1, bỏ `@Param` cần cờ biên dịch `-parameters`]{level=mid}
Hay gặp ví dụ bỏ `@Param` ở method update. Cách đó chỉ chạy khi biên dịch với cờ `-parameters` (Spring Boot parent POM bật sẵn). Từ Spring 6.1, Spring không còn đọc tên tham số từ debug info, nên thiếu cờ này thì app lỗi lúc chạy. Ghi `@Param` tường minh là an toàn nhất.
:::
::::

::::deep[Bulk update và delete với `@Modifying`]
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

`@Modifying` gọi `executeUpdate()`, trả `int` số dòng. **Bắt buộc có transaction** (không thì `TransactionRequiredException`), vì repository mặc định read-only.

:::pitfall[Bulk `@Modifying` bỏ qua persistence context, `@Version` và callback]{level=senior}
| Bỏ qua | Hậu quả |
| --- | --- |
| Persistence context | Entity đã load giữ giá trị cũ; `clearAutomatically = true` xoá context, `flushAutomatically = true` flush trước |
| `@Version` | Không tăng version |
| Cascade, callback | Bulk delete cha không xoá con; FK báo lỗi |
| Cache cấp 2 | Invalidate cả vùng cache của entity |

`clearAutomatically` detach mọi entity đã load: thay đổi sau câu bulk âm thầm mất.
:::

- `@Modifying` báo Spring Data đây không phải SELECT. Đặt `@Transactional` trên method hoặc gọi từ service có transaction.
- Muốn tăng version thì tự `set u.version = u.version + 1`. Callback bị bỏ qua gồm `@PreUpdate`, `@PreRemove`, Envers audit. Cache cấp 2 bỏ qua theo từng entity nên Hibernate invalidate cả vùng.
- `clearAutomatically = true` xoá context sau khi chạy; `flushAutomatically = true` flush thay đổi đang chờ trước khi chạy.
- Persistence context là bộ nhớ đệm entity của EntityManager; bulk đi thẳng xuống DB. `flushAutomatically` giúp thay đổi đang chờ không bị mất.
- Không tăng version nên optimistic locking không bảo vệ được.
- [Bài giỏ hàng và đặt hàng](/posts/gio-hang-va-dat-hang-spring) gặp đúng lỗi `clearAutomatically` với giỏ hàng: chỉ giữ `flushAutomatically`, rồi `refresh` entity nào cần giá trị mới.
::::

::::deep[Hạn chế của JPQL và HQL của Hibernate]
Không có window function, CTE đệ quy, `ON CONFLICT`/`ON DUPLICATE KEY`, hint, kiểu JSON, full-text search; và không kiểm soát trực tiếp SQL sinh ra.

JPQL không chậm vì bước dịch (plan được cache) mà vì SQL sinh ra và entity được quản lý.

:::til[JPQL không chậm vì bước dịch: query plan được cache]{level=mid}
Bước dịch chạy lần đầu rồi nằm trong *query plan cache*. Chậm thật đến từ **câu SQL sinh ra** (join thừa, cột thừa) và **entity được quản lý** (snapshot, dirty checking).
:::

- Phụ thuộc cách map entity: quan hệ không map phải join tường minh theo điều kiện. Muốn xem SQL sinh ra phải bật log.
- Chậm còn do không dùng tính năng riêng của DB.

Từ Hibernate 6 (và Hibernate 7 hiện nay), Hibernate đã bổ sung khá nhiều qua HQL: CTE, window function, set operation. Nhưng đó là HQL, không còn là JPQL chuẩn, nên gắn code với Hibernate.

Câu hay gặp "JPQL hiệu suất thấp hơn native vì phải dịch sang SQL" không chính xác lắm, vì plan được cache. Query JPQL đi theo quan hệ đã map.
::::

::::deep[Native query: upsert, window function, không nối chuỗi SQL]
SQL chạy nguyên văn: đủ mọi tính năng của DB nhưng gắn chặt DB đó, không được kiểm tra lúc build. Luôn dùng tham số bind.

**Câu SQL viết trực tiếp** cho DB đang dùng: SELECT, INSERT, UPDATE, DELETE, upsert, CTE, window function, hint.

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

`deleteInactiveBefore` là một native delete đầy đủ: `@Modifying` + `@Transactional`, tham số có `@Param`, trả số dòng bị xoá, thống nhất dùng `users`.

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

Phụ thuộc DB (sang PostgreSQL: `on duplicate key` thành `on conflict`), đổi tên field không báo lỗi lúc biên dịch, sai chỉ lộ lúc chạy: cần integration test với Testcontainers đúng DB production.

- Phải biết tên bảng, cột: mất trừu tượng.
- Phân trang cần thêm `countQuery`.
- Trả entity thì entity vào persistence context; trả projection thì không.

Luôn dùng **tham số bind** (`:name`, `?1`); nối input vào query là **SQL injection**:

```java
// SAI: username = "x' or '1'='1" sẽ trả về mọi user
em.createNativeQuery("select * from users where username = '" + username + "'");

// ĐÚNG
em.createNativeQuery("select * from users where username = :u", User.class)
  .setParameter("u", username);
```

Bind không thay được tên cột hay hướng sắp xếp: map từ **whitelist**, hoặc dùng `Sort` của Spring Data (kiểm tra property tồn tại).
::::

::::deep[Chọn kiểu truy vấn: bảng so sánh đầy đủ]
:::tradeoff[Derived query, JPQL, native query hay Specification]{level=mid}
| Cần | Dùng |
| --- | --- |
| 1–2 điều kiện | Derived query |
| Join, group by cố định | JPQL `@Query` |
| Tính năng riêng của DB | Native `@Query` |
| Bộ lọc động | Specification / Criteria |
:::

| | Derived query | JPQL `@Query` | Native `@Query` | Specification / Criteria |
| --- | --- | --- | --- | --- |
| Truy vấn đơn giản | Tốt nhất | Được | Thừa | Thừa |
| Join, group by | Rất hạn chế | Tốt | Tốt | Được nhưng dài |
| Điều kiện động | Không | Kém | Kém | Tốt nhất |
| Tính năng riêng của DB | Không | Hạn chế | Đầy đủ | Không |
| Kiểm tra khi khởi động | Có | Có (parse lúc boot) | Không | Có (type-safe với metamodel) |
| Phụ thuộc DB | Không | Không | Có | Không |

Truy vấn báo cáo rất phức tạp có thể cân nhắc jOOQ hoặc `JdbcClient` (Spring 6.1+).
::::

::::deep[Truy vấn động với Specification]
Mỗi bộ lọc là một `Specification` nhỏ, trả `null` khi không có giá trị; ghép lại thì chỉ bộ lọc có giá trị mới vào WHERE.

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

`Specification.allOf` có từ Spring Data JPA 3.0 (bản cũ: `Specification.where(a).and(b)`). Từ Spring Data JPA 4.0 (Spring Boot 4), `Specification.where(...)` không nhận `null` nữa, dùng `Specification.unrestricted()` làm điểm bắt đầu; `toPredicate` vẫn được trả `null` như các spec ở trên. Phân trang kèm lọc động (`Pageable`, `Page` hay `Slice`, gộp OR các khoảng giá, chặn cột sort lạ): [bài phân trang và lọc động](/posts/phan-trang-va-loc-dong-jpa-specification).

Tránh `(:p is null or col = :p)` và `like '%keyword%'`: DB khó dùng index.

:::pitfall[`(:p is null or col = :p)` làm DB khó chọn index]{level=mid}
`where (:status is null or c.status = :status)` viết nhanh nhưng DB khó chọn index tốt cho mọi tổ hợp. `like '%keyword%'` không dùng được index B-tree: dùng full-text index hoặc Elasticsearch.
:::
::::

::::deep[`@Transactional`: proxy, self-invocation, checked exception, rollback-only]
`@Transactional` chỉ chạy khi lời gọi đi qua proxy; bug thường do không qua proxy, exception không rollback, hoặc giữ connection quá lâu.

**AOP proxy** đứng trước bean: lấy connection từ pool, `setAutoCommit(false)`, gắn vào thread qua `ThreadLocal`, gọi method thật rồi commit hoặc rollback.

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

:::pitfall[`@Transactional` bị bỏ qua khi tự gọi trong cùng class]{level=mid}
**Self-invocation:** `this.method()` không qua proxy, `@Transactional` của method được gọi **bị bỏ qua hoàn toàn**.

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

Sửa: tách `generateOne` sang bean khác, hoặc dùng `TransactionTemplate`.
:::

:::pitfall[Checked exception mặc định không làm rollback]{level=mid}
Chỉ `RuntimeException` và `Error` làm rollback; `IOException` hay checked exception tuỳ chỉnh thì **vẫn commit**. Dùng `@Transactional(rollbackFor = Exception.class)` hoặc unchecked exception.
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

Exception đi qua proxy đánh dấu cả transaction *rollback-only*; bắt ở ngoài không gỡ được. Muốn độc lập: `REQUIRES_NEW`, hoặc tốt hơn là event/outbox.
:::

**Propagation** hay dùng: `REQUIRED` (mặc định), `REQUIRES_NEW` (luôn tạo mới), `NESTED` (savepoint).

`REQUIRES_NEW` và gọi dịch vụ chậm trong transaction đều giữ connection lâu, dễ cạn pool.

:::pitfall[`REQUIRES_NEW` có thể gây deadlock connection pool]{level=senior}
Transaction ngoài vẫn **giữ connection** khi transaction mới lấy thêm một cái; dưới tải cao mọi thread chờ cái thứ hai, pool cạn, hệ thống treo.
:::

:::pitfall[Gọi dịch vụ chậm trong `@Transactional` giữ connection và khoá]{level=senior}
Gọi HTTP, gửi email, upload file *bên trong* `@Transactional` giữ connection (và có thể cả khoá dòng). Đưa ra ngoài, hoặc dùng `@TransactionalEventListener(phase = AFTER_COMMIT)`.
:::

**Đặt `@Transactional` ở tầng service**; không có thì mỗi lời gọi repository commit riêng.
::::

::::deep[Propagation đủ bảy loại, method không public, `readOnly = true`]
Ba loại propagation hay dùng:

| Propagation | Hành vi |
| --- | --- |
| `REQUIRED` (mặc định) | Có transaction thì tham gia, chưa có thì tạo mới |
| `REQUIRES_NEW` | Luôn tạo transaction mới, tạm dừng transaction ngoài |
| `NESTED` | Savepoint trong transaction hiện tại (chỉ với JDBC DataSourceTransactionManager) |

Bốn loại propagation còn lại:

| Propagation | Hành vi |
| --- | --- |
| `SUPPORTS` | Có thì tham gia, không thì chạy không transaction |
| `MANDATORY` | Bắt buộc phải có sẵn, không có thì ném exception |
| `NOT_SUPPORTED` | Tạm dừng transaction hiện tại, chạy không transaction |
| `NEVER` | Có transaction là ném exception |

**Method không public / final.** Proxy không chặn được method `private`. Từ Spring 6, method `protected` và package-private được hỗ trợ khi dùng proxy class (CGLIB), nhưng method `final` hoặc `static` thì không bao giờ.

:::til[`readOnly = true` đổi flush mode của Hibernate, không chỉ là gợi ý]{level=senior}
Với Hibernate, Spring đặt flush mode `MANUAL` và đánh dấu session read-only: không giữ snapshot, không dirty checking, tiết kiệm bộ nhớ và CPU. Với MySQL driver, nó còn gửi `SET SESSION TRANSACTION READ ONLY`. Routing datasource có thể dựa vào đó để chuyển query sang replica. Nhưng nó **không** chặn bạn gọi `@Modifying` bên trong (tuỳ DB mới báo lỗi), nên đừng coi là cơ chế bảo mật.
:::

Propagation là cách method tham gia transaction đang có. `REQUIRES_NEW`: dùng tiết kiệm và đặt pool đủ lớn.

Tầng service là nơi định nghĩa một đơn vị nghiệp vụ; không đặt ở controller hay repository (repository của Spring Data đã có transaction riêng cho từng method). Thiếu transaction ở service thì mất tính nguyên tử.

Self-invocation: tách bean là cách sạch nhất; `TransactionTemplate` là mở transaction bằng code. Nuốt exception: method bên trong tham gia cùng transaction (`REQUIRED`); muốn phần cộng điểm độc lập thì làm bất đồng bộ.
::::

::::deep[Optimistic locking với `@Version`, retry và ETag]
Lost update: khoá còn 1 chỗ, hai người cùng đọc `seats_left = 1`, cùng ghi `seats_left = 0`, khoá nhận 101 học viên. Chặn bằng version, khoá dòng hoặc UPDATE có điều kiện.

Giả định xung đột hiếm: không khoá khi đọc, lúc ghi mới kiểm tra.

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

Spring bọc thành `ObjectOptimisticLockingFailureException`: trả `409 Conflict` hoặc **retry** cả transaction.

```java
@Retryable(retryFor = ObjectOptimisticLockingFailureException.class, maxAttempts = 3,
           backoff = @Backoff(delay = 50, multiplier = 2))
@Transactional
public void enroll(long courseId, long studentId) { ... }
```

Thứ tự proxy quan trọng: retry phải bọc **bên ngoài** transaction, mỗi lần thử là một transaction mới. Spring Retry mặc định có order cao hơn transaction nên đúng như vậy; tách ra hai bean là cách chắc chắn nhất. Đoạn trên dùng thư viện Spring Retry (`retryFor`, `@Backoff`), hợp với Spring Boot 3.

`@Version` cũng là cách đúng để làm optimistic concurrency qua HTTP: trả version dưới dạng `ETag`, client gửi lại bằng `If-Match`, version lệch thì trả `412` (xem bài [thiết kế REST API](/posts/thiet-ke-rest-api-spring-boot)).

Trên Spring Boot 4, Spring Boot không còn quản lý phiên bản Spring Retry (muốn dùng tiếp phải tự ghi version). Spring Framework 7 có sẵn `@Retryable` trong `org.springframework.resilience.annotation`, bật bằng `@EnableResilientMethods` trên một class `@Configuration`. `maxRetries` là số lần thử **lại**, không tính lần đầu:

```java
@Service
class EnrollmentFacade {                    // bean ngoài: retry
    @Retryable(includes = ObjectOptimisticLockingFailureException.class,
               maxRetries = 2, delay = 50, multiplier = 2)
    public void enroll(long courseId, long studentId) {
        enrollmentService.enroll(courseId, studentId);  // bean trong: @Transactional
    }
}
```
::::

::::deep[Pessimistic locking, lock mode và SKIP LOCKED]
Giả định xung đột thường xuyên: khoá dòng ngay khi đọc.

```java
public interface CourseRepository extends JpaRepository<Course, Long> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "3000"))
    @Query("select c from Course c where c.id = :id")
    Optional<Course> findForUpdate(@Param("id") Long id);
}
```

Sinh `SELECT ... FOR UPDATE`, chỉ có tác dụng **trong transaction**. Luôn đặt lock timeout; khoá nhiều dòng thì **theo thứ tự cố định** để tránh deadlock.

- Khoá giữ đến khi commit hoặc rollback; lock timeout để không chờ vô hạn; thứ tự cố định ví dụ id tăng dần.
- `PESSIMISTIC_READ` → khoá chia sẻ (`FOR SHARE`): nhiều người cùng đọc, không ai sửa được. `PESSIMISTIC_WRITE` → khoá độc quyền (`FOR UPDATE`).
- Hàng đợi job: `FOR UPDATE SKIP LOCKED` cho nhiều worker lấy job khác nhau mà không chờ nhau (Hibernate: lock timeout `-2`).
- Optimistic giống sửa tài liệu chung: lúc lưu mới phát hiện người khác đã lưu bản mới hơn. Retry để đọc lại dữ liệu mới.
::::

::::deep[Conditional UPDATE và so sánh ba cách chống lost update]
Thường chỉ cần một câu UPDATE có điều kiện:

```java
@Modifying
@Transactional
@Query("update Course c set c.seatsLeft = c.seatsLeft - 1 where c.id = :id and c.seatsLeft > 0")
int takeSeat(@Param("id") Long id); // trả 0 nghĩa là hết chỗ
```

Một câu, khoá rất ngắn, không lost update; nhưng bỏ qua `@Version` và persistence context (fold bulk `@Modifying`).

Xung đột hiếm: `@Version`; thường xuyên: `FOR UPDATE`; thao tác đơn giản một dòng: conditional UPDATE.

Isolation level mặc định: InnoDB `REPEATABLE READ`, PostgreSQL `READ COMMITTED` ([Database](/posts/database)).

:::tradeoff[Optimistic, pessimistic hay conditional UPDATE]{level=senior}
| | Optimistic (`@Version`) | Pessimistic (`FOR UPDATE`) | Conditional UPDATE |
| --- | --- | --- | --- |
| Khi nào hợp | Xung đột hiếm, đọc nhiều | Xung đột thường xuyên, tài nguyên "nóng" | Thao tác đơn giản trên một dòng |
| Khi xung đột | Exception, retry | Chờ (timeout, deadlock) | Trả 0 dòng |
| Rủi ro | Retry storm | Deadlock, cạn connection | Bỏ qua logic entity |
| Chi phí khi không xung đột | Gần như 0 | Giữ khoá, người khác chờ | Thấp |
| Qua nhiều request (sửa form 5 phút) | Được (version đi cùng DTO/ETag) | Không | Không áp dụng |
:::

Optimistic: retry storm khi tải cao; pessimistic khi xung đột có thể timeout. Locking ở ứng dụng phối hợp với isolation level của DB.
::::

::::deep[Open Session in View (OSIV)]
OSIV giữ `EntityManager` mở suốt request để lazy loading chạy ở controller và lúc serialize; cái giá là giữ connection lâu và che N+1, nên tắt.

Spring Boot mặc định `spring.jpa.open-in-view=true` (kèm cảnh báo lúc khởi động).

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

Tắt bằng `spring.jpa.open-in-view=false`; chỗ nào ném `LazyInitializationException` là chỗ cần fetch join hoặc DTO projection.

:::tradeoff[Có nên bật open-session-in-view]{level=senior}
Nên **tắt**: giữ connection tới hết request (pool cạn nhanh dưới tải), che N+1 ở tầng view, controller và serializer âm thầm truy cập DB.

Tắt bằng `spring.jpa.open-in-view=false`; chỗ nào ném `LazyInitializationException` là chỗ cần fetch join, entity graph hoặc DTO projection.
:::

- Một interceptor mở `EntityManager` từ đầu request đến khi ghi xong response.
- Connection bị giữ từ lần truy cập DB đầu tiên đến hết request, kể cả lúc render và gọi dịch vụ khác.
- Lazy loading ở tầng view chạy ngầm, mỗi lần một query, ở chế độ auto-commit ngoài transaction. OSIV xoá nhoà ranh giới tầng.
- `LazyInitializationException` sau khi tắt là điều tốt: nó chỉ đúng chỗ cần sửa trong service.
- Cùng gốc vấn đề: entity cất vào HTTP session cũng mất persistence context ở request sau, chạm field lazy là lỗi; vì vậy session chỉ nên giữ id hoặc DTO.
::::

::::deep[Tham khảo]
- Spring Framework 7, Resilience Features (`@Retryable`, `@EnableResilientMethods`, `maxRetries`): https://docs.spring.io/spring-framework/reference/core/resilience.html
- Spring Boot 4.0 Migration Guide, "Dependency Management for Spring Retry": https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide
- Spring Data JPA, `Specification` (`allOf` từ 3.0, `unrestricted()` từ 4.0, `where` không nhận `null` từ 4.0): https://docs.spring.io/spring-data/jpa/reference/api/java/org/springframework/data/jpa/domain/Specification.html
- Spring Boot, thuộc tính `spring.jpa.open-in-view` (mặc định `true`): https://docs.spring.io/spring-boot/appendix/application-properties/index.html
- Spring Boot 4.0 Release Notes (Hibernate 7.2, Jakarta Persistence 3.2, Spring Data 2025.1): https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Release-Notes
::::

## 5. Làm việc với AI

**Ý chính:** AI viết `@Transactional` và `@Query` trông đúng, qua được test một luồng. Phần bạn phải kiểm: lời gọi có đi qua proxy không, exception nào rollback, bất biến được giữ ở đâu khi chạy song song.

**Giao cho AI:** viết JPQL/native query, Specification cho bộ lọc, test song song, giải thích stack trace `UnexpectedRollbackException`.

**Tự kiểm trong code AI viết:**

- [ ] Method `@Transactional` là `public`, không `final`, được gọi từ bean khác (không qua `this`).
- [ ] Exception nghiệp vụ là unchecked, hoặc có `rollbackFor`.
- [ ] Không có HTTP, email, upload file bên trong transaction.
- [ ] Thao tác "kiểm tra rồi trừ" dùng conditional UPDATE, `@Version` hoặc `@Lock`, không phải đọc rồi `save`.
- [ ] Mọi `@Query` dùng tham số bind; sort động map từ whitelist.
- [ ] `@Modifying` có transaction và xử lý persistence context (`flushAutomatically`, `refresh`).
- [ ] Có test song song chứng minh, và `spring.jpa.open-in-view=false`.

**Prompt mẫu:**

```text
Dưới đây là EnrollmentService và CourseRepository (Spring Boot 4, MySQL 8).
1. Liệt kê mọi method @Transactional, ai gọi nó, lời gọi có đi qua proxy không.
2. Với mỗi exception có thể ném, transaction commit hay rollback?
3. Bất biến "không quá maxSeats" được giữ ở đâu khi 2 instance cùng chạy?
4. Viết test Testcontainers: 20 request song song vào khoá còn 5 chỗ, phải có đúng 5 enrollment.
Chưa sửa code cho tới khi tôi duyệt câu trả lời 1-3.
```

## 6. Bài tập thời AI

**Ý chính:** luyện nhìn ra transaction chỉ có trên giấy, và chọn cách giữ bất biến theo mức tranh chấp.

### Bài 1: Duyệt hàm import AI viết

AI viết code dưới đây, mô tả "mỗi dòng một transaction riêng nhờ `REQUIRES_NEW`, dòng lỗi rollback mà không ảnh hưởng dòng khác". Import 1.000 dòng, dòng 500 sai: kỳ vọng 999 dòng hợp lệ, nhưng DB còn cả bản ghi dở của dòng 500. Tìm lỗi, nêu test chứng minh, rồi sửa.

```java
@Service
public class ImportService {
    public void importAll(List<Row> rows) {
        for (Row r : rows) {
            try { importOne(r); } catch (InvalidRowException e) { log.warn("skip {}", r, e); }
        }
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void importOne(Row r) throws InvalidRowException { ... }  // save rồi mới validate
}
```

::::deep[Lời giải Bài 1]
- Lỗi 1: `importOne` được gọi qua `this` nên không có transaction nào: mỗi `save` tự commit trong transaction riêng của repository, nên phần đã `save` trước khi validate vẫn nằm lại trong DB.
- Lỗi 2: dù có đi qua proxy, `InvalidRowException` là checked exception nên mặc định vẫn commit.
- Test: import 3 dòng, dòng 2 sai; khẳng định DB có đúng 2 dòng và không có bản ghi nào của dòng 2.
- Sửa: tách `importOne` sang bean `RowImporter`, khai báo `@Transactional(propagation = REQUIRES_NEW, rollbackFor = InvalidRowException.class)`, validate trước khi `save`. Hoặc dùng `TransactionTemplate` trong vòng lặp.
::::

### Bài 2: Chọn cách chống bán quá chỗ

Khoá học hot mở 500 chỗ, 20.000 người bấm đăng ký trong một phút, chạy 6 instance. AI đưa hai phương án: **(A)** `@Version` trên `Course` + retry 3 lần; **(B)** conditional UPDATE `where seatsLeft > 0` + unique constraint `(student_id, course_id)`. Chọn một, giải thích, nêu khi nào phương án kia đúng.

::::deep[Lời giải Bài 2]
- Chọn **(B)**. Một dòng "nóng" bị hàng nghìn người cùng sửa: với (A), gần như mọi lần ghi đều xung đột, retry nhân số câu SQL lên vài lần (retry storm) mà nhiều người vẫn nhận lỗi. (B) chỉ một câu, DB khoá dòng rất ngắn, trả 0 dòng là hết chỗ; unique constraint chặn đăng ký trùng; đúng cả khi chạy nhiều instance.
- (A) đúng khi xung đột hiếm và cần logic entity, hoặc khi sửa qua nhiều request (form 5 phút, version đi kèm DTO hoặc `ETag`).
- Cần nhiều bước có logic (kiểm tra học phí, khuyến mãi) mà vẫn tranh chấp cao: `FOR UPDATE` với lock timeout.
::::

### Bài 3: Đọc một sự cố

Sau khi thêm tính năng tích điểm, tỉ lệ đặt hàng lỗi 500 tăng từ 0,1% lên 4%, dù đó chỉ là những lần tích điểm thất bại. Log có `UnexpectedRollbackException: Transaction silently rolled back because it has been marked as rollback-only` từ `OrderService.placeOrder`, cùng lúc với `WARN Could not add points` từ `LoyaltyService`. Chẩn đoán, việc làm trong 15 phút, và sửa gốc.

::::deep[Lời giải Bài 3]
- Chẩn đoán: `loyaltyService.addPoints` cũng `@Transactional` (`REQUIRED`), tham gia transaction của `placeOrder`. Nó ném `RuntimeException`, đi qua proxy nên đánh dấu cả transaction rollback-only; `placeOrder` bắt lỗi rồi log `WARN`, nhưng lúc commit Spring rollback và ném `UnexpectedRollbackException`.
- 15 phút: tắt tích điểm bằng feature flag để đặt hàng chạy lại; dò log tìm các đơn bị rollback để liên hệ khách.
- Sửa gốc: tích điểm không được làm hỏng đơn hàng, nên tách khỏi transaction: phát event, xử lý bằng `@TransactionalEventListener(phase = AFTER_COMMIT)` hoặc outbox. Thêm test: `addPoints` ném lỗi thì đơn vẫn được lưu.
::::

::::deep[Thêm: hoàn thiện pet project E-Learning]
Bài này giải hai việc: **truy vấn phức tạp** khi derived query không đủ, và **cập nhật hiệu quả** mà không select trước. Sau đó là `@Transactional` hỏng ở đâu, khoá lạc quan và bi quan, và vì sao nên tắt open-session-in-view. Nên đọc trước [bài 4 về persistence context và N+1](/posts/jpa-persistence-context-va-n-plus-1).

**Yêu cầu:** hoàn thành pet project E-Learning: mọi API đã thiết kế phải chạy với dữ liệu thật, dùng JPQL/native query ở chỗ derived query không đủ. Đề tổng thể ở bài [Pet project thực hành](/posts/pet-project-thuc-hanh).

Mình chia thành bốn việc, mỗi việc dùng một kỹ thuật trong bài:

1. Màn hình tìm kiếm khoá học nhiều bộ lọc → Specification + phân trang + `@EntityGraph`.
2. Thống kê số học viên theo khoá học của một giảng viên → JPQL group by + DTO projection.
3. Đăng ký khoá học giới hạn chỗ, an toàn khi đồng thời → conditional UPDATE + unique constraint.
4. Vô hiệu hoá hàng loạt khoá học quá hạn → bulk update `@Modifying` chạy từ cron job.

**1. Tìm kiếm nhiều bộ lọc** → Specification + phân trang (fold Specification), cộng `@EntityGraph` để lấy teacher trong cùng query:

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

- [ ] Giải thích được vì sao transaction không chặn lost update; chọn conditional UPDATE, `@Version` hay `FOR UPDATE` tuỳ mức xung đột.
- [ ] Self-invocation, checked exception, nuốt exception làm hỏng `@Transactional`.
- [ ] Derived query, JPQL, native hay Specification: chọn theo độ phức tạp và lọc động.
- [ ] Bulk `@Modifying` bỏ qua persistence context, `@Version`, cascade, cache cấp 2.
- [ ] Luôn dùng tham số bind; sort động map từ whitelist.
- [ ] Tắt open-session-in-view; dùng fetch join, entity graph hoặc DTO projection.
- [ ] Duyệt code AI viết theo checklist mục 5, đòi test song song làm bằng chứng.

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
