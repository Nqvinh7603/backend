---
title: "ORM và JPA: JPQL, native query, @Transactional và locking"
description: "Khoá học 100 chỗ mà có 103 người đăng ký, dù hàm enroll có @Transactional. Sửa bằng một câu UPDATE viết trong repository, rồi đi tiếp qua những chỗ JPA hay làm người mới bất ngờ: gọi qua this, @Modifying, JPQL và native query, open-session-in-view."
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
`@Transactional` gom các bước lại với nhau, nhưng không ngăn hai người cùng đọc một số rồi cùng ghi đè. Với số chỗ hay tồn kho, viết một câu `UPDATE` có điều kiện bằng `@Query` và `@Modifying`. Câu này đi thẳng xuống database, nên entity đã nằm sẵn trong bộ nhớ sẽ thành cũ. API thì tắt `open-in-view` để connection không bị giữ suốt request.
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

Khoá học có 100 chỗ, mở đăng ký lúc 9 giờ. Tới 9 giờ 01, bảng `enrollments` đã có 103 dòng. Hàm `enroll` có `@Transactional`, nó đọc `seatsLeft`, thấy còn thì trừ 1 rồi `save`. Test vẫn xanh, vì trong test chỉ có một người đăng ký.

```mermaid
flowchart LR
  A["Tx A đọc seats_left = 1"] --> W["Cả hai ghi 0"]
  B["Tx B đọc seats_left = 1"] --> W
  W --> X["101 học viên / 100 chỗ"]
```

Lúc chỉ còn một chỗ, hai transaction cùng đọc ra 1, cùng ghi 0, rồi cùng thêm một dòng đăng ký. Cả hai commit êm đẹp. Transaction lo cho các bước bên trong nó cùng xong hoặc cùng huỷ, còn chuyện hai người chen nhau thì nó để mặc.

## Để câu UPDATE tự xét còn chỗ không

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

`takeSeat` vừa xét vừa trừ trong một câu. Người tới sau phải chờ dòng đó, tới lượt thì `seatsLeft` đã là 0, câu lệnh đổi 0 dòng và `enroll` ném lỗi. Một người bấm hai lần thì vướng unique trên cặp (student, course), cả transaction bị huỷ và chỗ vừa trừ được trả lại.

Muốn tin được thì viết test bắn 20 request song song vào khoá còn 5 chỗ, phải ra đúng 5 dòng. `findForUpdate` để dành cho lúc phải đọc nhiều thứ rồi mới quyết, còn `@Version` hợp với chỗ hiếm khi hai người cùng sửa. Số đo của từng cách có ở [bài đặt vé 100 ghế](https://steelreed.com/posts/optimistic-va-pessimistic-locking/).

## Hôm sau có người tách hàm

Controller giờ gọi `register`, và `register` gọi `enroll` ngay trong cùng class. Lời gọi qua `this` không đi qua proxy của Spring nên `enroll` không còn transaction nào. Với `takeSeat` thì bạn biết ngay, vì `@Modifying` đòi có transaction và ném `TransactionRequiredException`. Những hàm chỉ gọi `save` mới đáng sợ: mỗi `save` tự commit riêng, hỏng giữa chừng thì phần trước nằm lại trong bảng.

Chuyển `enroll` sang một bean khác là xong. Annotation này còn vài kiểu không chạy nữa, như method `private`, hay checked exception vẫn commit, có ở [bài về @Transactional](https://steelreed.com/posts/phong-van-bi-hoi-transactional-khong-chay/).

## Entity trong bộ nhớ không biết gì về câu UPDATE

Giả sử trong cùng transaction bạn đã đọc `Course` lên trước, rồi mới gọi `takeSeat`. Database đã trừ, object trong tay bạn vẫn ghi số chỗ cũ, và đọc lại bằng `findById` cũng ra đúng object cũ đó. Khai `@Modifying(clearAutomatically = true, flushAutomatically = true)` thì những thay đổi đang chờ được đẩy xuống trước, sau đó JPA quên hết entity cũ.

Câu `UPDATE` kiểu này cũng bỏ qua `@Version`, `@PreUpdate` và cascade. Bù lại, đổi trạng thái 10.000 dòng chỉ tốn một câu, trong khi đi bằng entity là đọc lên 10.000 object. Mình dùng entity khi sửa vài dòng và cần những thứ vừa kể.

## Khi tên method dài hơn câu query

Một hai điều kiện thì cứ để Spring Data sinh query từ tên method, `findByStatus` đọc là hiểu. Tới cỡ `findByStatusAndPriceBetweenAndTeacherNameContainingIgnoreCaseOrderByCreatedAtDesc` thì chuyển sang `@Query`.

Mặc định trong đó là JPQL, viết theo tên entity và field, nên phải viết `from User u`, viết tên bảng `users` là app không khởi động được. JPQL lo được JOIN và GROUP BY cố định. Cần cú pháp riêng của database, như toán tử `jsonb` của PostgreSQL, thì thêm `nativeQuery = true`, và nhớ test trên đúng loại database đó. Màn tìm kiếm có năm ô lọc, ô nào cũng bỏ trống được, thì ghép bằng [Specification](https://steelreed.com/posts/phan-trang-va-loc-dong-jpa-specification/). Viết kiểu nào thì giá trị người dùng gửi lên cũng đi qua tham số như `:id`, đừng nối chuỗi.

## Tắt open-session-in-view

Spring Boot mặc định giữ session JPA mở tới khi viết xong response, nên controller gọi `course.getTeacher()` vẫn ra dữ liệu. Tiện lúc đầu, nhưng mỗi lần gọi như vậy là một câu SQL chạy lén ngoài service, và connection bị giữ cả request.

Đặt `spring.jpa.open-in-view=false`. Sau đó sẽ có vài chỗ ném `LazyInitializationException`, đó chính là những chỗ service chưa lấy đủ dữ liệu. Thêm fetch join ở đó rồi trả DTO ra ngoài.

## Bài tập

### Bài 1: Duyệt import "mỗi dòng một transaction"

AI mô tả: "mỗi dòng một transaction riêng nhờ `REQUIRES_NEW`, dòng lỗi rollback mà không ảnh hưởng dòng khác". Bạn import 1.000 dòng, dòng 500 sai, và trong database vẫn còn dữ liệu dở của dòng 500. Tìm lỗi, nghĩ ra một test bắt được nó, rồi sửa.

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
`importAll` gọi `importOne` qua `this`, nên không có transaction nào cả. Mỗi `save` tự commit, phần lưu trước khi validate nằm lại.

Sửa chỗ đó xong vẫn còn một lỗi nữa: `InvalidRowException` là checked exception, mặc định Spring gặp nó thì vẫn commit.

Test: import 3 dòng, dòng 2 sai. Database phải có đúng 2 dòng và không có gì của dòng 2.

Sửa: tách `importOne` sang bean `RowImporter`, đặt `@Transactional(propagation = REQUIRES_NEW, rollbackFor = InvalidRowException.class)`, và validate trước khi `save`. Không muốn thêm class thì dùng `TransactionTemplate` trong vòng lặp.
::::

### Bài 2: Đọc sự cố `UnexpectedRollbackException`

Từ khi thêm tích điểm, tỉ lệ đặt hàng lỗi 500 tăng từ 0,1% lên 4%, đúng bằng tỉ lệ tích điểm thất bại. Log có `UnexpectedRollbackException: Transaction silently rolled back because it has been marked as rollback-only` ở `OrderService.placeOrder`, ngay sau dòng `WARN loyalty failed`. Vì sao, 15 phút đầu làm gì, và sửa gốc ở đâu?

::::deep[Lời giải Bài 2]
`loyaltyService.addPoints` cũng có `@Transactional`, mặc định là `REQUIRED`, nên nó chạy chung transaction với `placeOrder`. Nó ném `RuntimeException` ra ngoài là cả transaction bị đánh dấu chỉ được rollback. `placeOrder` bắt lỗi, ghi log rồi chạy tiếp, tới lúc commit thì Spring rollback và ném exception kia. Đơn hàng mất theo điểm.

Trong 15 phút đầu, tắt tích điểm bằng feature flag, rồi dò log tìm những đơn đã bị huỷ để liên hệ khách.

Sửa gốc là đừng để tích điểm làm hỏng đơn. Đặt hàng xong thì phát event, tích điểm chạy ở `@TransactionalEventListener(phase = AFTER_COMMIT)`, hoặc qua outbox nếu không được phép mất. Thêm test: `addPoints` ném lỗi thì đơn vẫn phải được lưu.
::::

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
