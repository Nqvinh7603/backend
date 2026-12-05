---
title: "ORM và JPA: JPQL, native query, @Transactional và locking"
description: "Giới hạn của derived query, JPQL và native query với @Query và @Modifying, truy vấn động, các cạm bẫy của @Transactional, optimistic và pessimistic locking, open-session-in-view."
date: 2026-11-17
area: database
level: senior
access: pro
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

**Đọc tiếp nếu:** service của bạn trừ tồn kho, giữ chỗ hay chuyển tiền qua JPA.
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
Hai người cùng đọc `seats_left = 1` rồi cùng ghi 0: khoá học nhận quá chỗ. Chọn cách chặn theo **mức contention**.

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

## 1. Vấn đề

Khoá học 100 chỗ mở đăng ký lúc 9 giờ; 9 giờ 01 bảng `enrollments` có 103 dòng. Hàm `enroll` có `@Transactional`, đọc `seatsLeft`, trừ 1, lưu; test một luồng xanh. Bản sửa hôm sau gọi method qua `this` và từ đó không còn transaction nào.

## 2. Ý chính

Transaction lo **"tất cả hoặc không gì"**, không lo **"một người một lượt"**. Hai transaction cùng đọc `seats_left = 1` rồi cùng ghi 0 là **lost update**, ở mọi ORM và mọi DB với isolation mặc định.

| Lỗi | Triệu chứng | Gốc rễ |
| --- | --- | --- |
| Lost update | bán quá chỗ, số dư lệch | đọc ở app rồi ghi giá trị tính sẵn |
| Self-invocation | `@Transactional` như không có | gọi qua `this`, không qua proxy |
| Checked exception | lỗi nghiệp vụ mà dữ liệu vẫn ghi | mặc định chỉ rollback với `RuntimeException`/`Error` |
| `UnexpectedRollbackException` | method ngoài "bắt lỗi rồi" mà vẫn hỏng | method con `REQUIRED` đánh dấu rollback-only |

### 2.1 Giữ invariant bằng gì, truy vấn bằng gì?

| Công cụ | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Conditional UPDATE (`where seatsLeft > 0`) | thao tác đơn giản trên một dòng | cần logic entity, callback, `@Version` |
| `@Version` (optimistic) | xung đột hiếm, sửa form qua nhiều request | dòng "nóng": hàng nghìn người cùng giữ chỗ |
| `FOR UPDATE` (pessimistic) | xung đột thường xuyên, logic nhiều bước | khoá nhiều dòng không theo thứ tự cố định |
| JPQL `@Query` | join, group by cố định (viết trên tên entity) | window function, upsert |
| Native `@Query` | tính năng riêng của DB | không có integration test trên đúng DB |
| Specification | bộ lọc động | truy vấn cố định |

Ba quy tắc cho `@Transactional`: đặt trên method `public` của bean service, gọi từ bean khác; lỗi nghiệp vụ là unchecked hoặc khai báo `rollbackFor`; bên trong chỉ có SQL.

## 3. Trong Java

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
    @Transactional                                 // exception nghiệp vụ là unchecked
    public void enroll(long courseId, long studentId) {
        if (courseRepository.takeSeat(courseId) == 0) throw new CourseFullException(courseId);
        enrollmentRepository.saveAndFlush(new Enrollment(studentId, courseId)); // unique (student, course)
    }
}
```

Ngôn ngữ khác: Django có `select_for_update()` và `F('seats') - 1`; EF Core có `RowVersion` và `ExecuteUpdate`.

::::deep[Bulk update, JPQL và open-session-in-view]
- **Load rồi sửa** giữ validation, `@Version`, `@PreUpdate`, cascade, audit, nhưng 10.000 dòng là 10.000 entity. **Bulk `@Modifying`** chỉ một câu SQL nhưng bỏ qua hết, và entity đã load trong persistence context thành cũ: dùng `@Modifying(clearAutomatically = true, flushAutomatically = true)`.
- **JPQL** truy vấn trên tên entity và field (`select u from User u`), không phải bảng; interface projection (`getTeacherName()`) cho kết quả gọn. Mọi tham số phải bind; sort động map từ whitelist.
- **Derived query** tên dài như `findByStatusAndPriceBetweenAndTeacherNameContainingIgnoreCaseOrderByCreatedAtDesc` thì chuyển sang `@Query`.
- **Open-session-in-view** (mặc định bật trong Boot) giữ session tới khi render xong: query lazy chạy ngầm từ controller, connection bị giữ cả request. Đặt `spring.jpa.open-in-view=false`.
- **Retry cho `@Version`** bọc ngoài transaction; lỗi là `ObjectOptimisticLockingFailureException`.
::::

## 4. Làm việc với AI

**Giao cho AI:** JPQL/native query, Specification cho bộ lọc, test Testcontainers chạy song song.

**Tự kiểm:**

- [ ] Method `@Transactional` là `public`, không `final`, gọi từ bean khác.
- [ ] Exception nghiệp vụ là unchecked, hoặc có `rollbackFor`.
- [ ] "Kiểm tra rồi trừ" dùng conditional UPDATE, `@Version` hoặc `@Lock`, không đọc rồi `save`.
- [ ] Có test 20 request song song vào khoá còn 5 chỗ: đúng 5 enrollment.

## 5. Bài tập

### Bài 1: Duyệt import "mỗi dòng một transaction"

AI mô tả: "mỗi dòng một transaction riêng nhờ `REQUIRES_NEW`, dòng lỗi rollback mà không ảnh hưởng dòng khác". Import 1.000 dòng, dòng 500 sai, nhưng DB còn bản ghi dở của dòng 500. Tìm lỗi, nêu test, sửa.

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
- `importOne` gọi qua `this` nên không có transaction: mỗi `save` tự commit, phần đã lưu trước khi validate nằm lại.
- Dù qua proxy, `InvalidRowException` là checked nên mặc định vẫn commit.
- Test: import 3 dòng, dòng 2 sai; DB có đúng 2 dòng, không bản ghi nào của dòng 2.
- Sửa: tách `importOne` sang bean `RowImporter` với `@Transactional(propagation = REQUIRES_NEW, rollbackFor = InvalidRowException.class)`, validate trước `save`. Hoặc `TransactionTemplate` trong vòng lặp.
::::

### Bài 2: Đọc sự cố `UnexpectedRollbackException`

Sau khi thêm tích điểm, đặt hàng lỗi 500 tăng từ 0,1% lên 4%, đúng bằng tỉ lệ tích điểm thất bại. Log: `UnexpectedRollbackException: Transaction silently rolled back because it has been marked as rollback-only` từ `OrderService.placeOrder`, ngay sau `WARN loyalty failed`. Chẩn đoán, việc trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- `loyaltyService.addPoints` cũng `@Transactional` (`REQUIRED`), tham gia transaction của `placeOrder`. Nó ném `RuntimeException` qua proxy nên đánh dấu cả transaction rollback-only; `placeOrder` bắt lỗi rồi log, nhưng lúc commit Spring rollback và ném `UnexpectedRollbackException`.
- **15 phút:** tắt tích điểm bằng feature flag; dò log tìm đơn bị rollback để liên hệ khách.
- **Sửa gốc:** tích điểm không được làm hỏng đơn: phát event, xử lý bằng `@TransactionalEventListener(AFTER_COMMIT)` hoặc outbox. Test: `addPoints` ném lỗi thì đơn vẫn được lưu.
::::

## Tóm tắt

- Transaction gom bước, không xếp hàng người; lost update vẫn xảy ra.
- `@Transactional` chỉ chạy qua proxy; checked exception mặc định commit.
- Một dòng: conditional UPDATE; xung đột hiếm: `@Version`; dòng nóng nhiều bước: `FOR UPDATE`.
- JPQL cho join cố định, Specification cho lọc động.
- Bulk `@Modifying` bỏ qua persistence context; tắt open-in-view.

Đọc thêm: [Optimistic và pessimistic locking](/posts/optimistic-va-pessimistic-locking).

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
