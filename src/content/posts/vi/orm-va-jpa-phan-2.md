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
### Chọn derived query, JPQL, native query hay Specification
Derived query được sinh từ tên method nên không làm được group by hay lọc động. Khi đó bạn chuyển sang ba cách còn lại.

| Kiểu | Dùng khi |
| --- | --- |
| Derived query | 1–2 điều kiện đơn giản |
| JPQL `@Query` | Join, group by, truy vấn cố định |
| Native | Cú pháp riêng của database, như upsert, `jsonb` |
| Specification | Bộ lọc động, ô bỏ trống thì không lọc |

### Bulk update với @Modifying
**Bulk update** sửa nhiều dòng bằng một câu SQL. Nó bắt buộc có transaction và không cập nhật các entity đã đọc lên trước đó.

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
Spring bọc bean trong một **AOP proxy**, và chính proxy này mở transaction. Lời gọi `this.method()` không đi qua proxy nên không có transaction.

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
**Lost update** xảy ra khi hai người cùng đọc `seats_left = 1` rồi cùng ghi 0, nên khoá học nhận quá chỗ. Chọn cách chặn theo mức tranh chấp.

- `@Version` hợp khi ít xung đột, gặp xung đột thì ném lỗi để thử lại.
- `FOR UPDATE` hợp khi phải đọc nhiều thứ rồi mới quyết.
- `UPDATE` có `where seatsLeft > 0` hợp với phép trừ đơn giản.
- Cách nào cũng cần unique constraint để chặn đăng ký trùng.

### Tắt open-session-in-view
**Open-session-in-view** giữ session JPA mở suốt request, nên connection bị giữ lâu và lỗi N+1 khó thấy.

- Tắt bằng `spring.jpa.open-in-view=false`.
- Chỗ ném `LazyInitializationException` là chỗ cần thêm fetch join.
- Service đọc đủ dữ liệu rồi trả DTO.

### Ghi nhớ
- Câu `@Modifying` bỏ qua `@Version`, cascade và `@PreUpdate`.
- Mặc định Spring chỉ rollback với `RuntimeException` và `Error`.
- Đặt `@Transactional` ở tầng service, không ở controller.
- Truyền giá trị qua tham số như `:id`, không nối chuỗi SQL.
### Điểm phỏng vấn
- Vì sao self-invocation mất transaction? → `this.method()` gọi thẳng object gốc, không qua proxy.
- `UnexpectedRollbackException` từ đâu ra? → Method con `REQUIRED` ném lỗi nên transaction chung bị đánh dấu rollback-only.
- `REQUIRES_NEW` có rủi ro gì? → Một request giữ hai connection, dễ cạn pool khi tải cao.
### Lỗi thường gặp
- Ném checked exception và tưởng đã rollback, trong khi Spring vẫn commit.
- Gọi HTTP hay gửi email trong `@Transactional` làm connection bị giữ suốt lúc chờ.
- Viết tên bảng `users` trong JPQL thay vì tên entity `User`.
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

Lúc chỉ còn một chỗ, hai transaction cùng đọc ra 1, cùng ghi 0, rồi cùng thêm một dòng đăng ký. Cả hai đều commit thành công. Transaction bảo đảm các bước bên trong nó cùng xong hoặc cùng huỷ, nhưng không ngăn hai transaction cùng đọc một giá trị rồi ghi đè lên nhau.

## Chống đăng ký quá chỗ bằng UPDATE có điều kiện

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

Để kiểm chứng, hãy viết test gửi 20 request song song vào khoá còn 5 chỗ, kết quả phải đúng 5 dòng. `findForUpdate` dùng khi phải đọc nhiều thứ rồi mới quyết, còn `@Version` hợp với chỗ hiếm khi hai người cùng sửa. Số đo của từng cách có ở [bài đặt vé 100 ghế](https://steelreed.com/posts/optimistic-va-pessimistic-locking/).

## Gọi qua this làm mất @Transactional (self-invocation)

Giả sử sau này có người tách hàm: controller gọi `register`, và `register` gọi `enroll` ngay trong cùng class. Lời gọi qua `this` không đi qua proxy của Spring nên `enroll` không còn transaction nào. Với `takeSeat` thì bạn biết ngay, vì `@Modifying` đòi có transaction, thiếu thì Spring ném `InvalidDataAccessApiUsageException` với nguyên nhân là `TransactionRequiredException`. Những hàm chỉ gọi `save` thì khó phát hiện hơn: mỗi `save` tự commit riêng, hỏng giữa chừng thì phần đã lưu vẫn còn trong bảng.

Cách sửa là chuyển `enroll` sang một bean khác. `@Transactional` còn vài trường hợp không có tác dụng như bạn nghĩ, chẳng hạn method `private`, hay checked exception vẫn commit. Các trường hợp đó có ở [bài về @Transactional](https://steelreed.com/posts/phong-van-bi-hoi-transactional-khong-chay/).

## @Modifying làm entity trong persistence context bị cũ

Giả sử trong cùng transaction bạn đã đọc `Course` lên trước, rồi mới gọi `takeSeat`. Database đã trừ, nhưng object bạn đang giữ vẫn ghi số chỗ cũ. Đọc lại bằng `findById` cũng ra đúng object cũ đó, vì JPA lấy nó từ persistence context, tức vùng nhớ chứa các entity của transaction. Khai `@Modifying(clearAutomatically = true, flushAutomatically = true)` thì những thay đổi đang chờ được đẩy xuống trước, sau đó persistence context được xoá sạch, nên lần đọc sau lấy dữ liệu mới từ database.

Câu `UPDATE` kiểu này cũng bỏ qua `@Version`, `@PreUpdate` và cascade. Bù lại, đổi trạng thái 10.000 dòng chỉ tốn một câu, trong khi sửa qua entity thì phải đọc lên 10.000 object. Mình dùng entity khi sửa vài dòng và cần những thứ vừa kể.

## Chọn derived query, JPQL, native query hay Specification

Một hai điều kiện thì cứ để Spring Data sinh query từ tên method (derived query), `findByStatus` đọc là hiểu. Tới cỡ `findByStatusAndPriceBetweenAndTeacherNameContainingIgnoreCaseOrderByCreatedAtDesc` thì chuyển sang `@Query`.

Mặc định trong đó là JPQL, viết theo tên entity và field, nên phải viết `from User u`, viết tên bảng `users` là app không khởi động được. JPQL lo được JOIN và GROUP BY cố định. Cần cú pháp riêng của database, như toán tử `jsonb` của PostgreSQL, thì thêm `nativeQuery = true`, và nhớ test trên đúng loại database đó. Màn tìm kiếm có năm ô lọc, ô nào cũng bỏ trống được, thì ghép bằng [Specification](https://steelreed.com/posts/phan-trang-va-loc-dong-jpa-specification/). Viết kiểu nào thì giá trị người dùng gửi lên cũng đi qua tham số như `:id`, đừng nối chuỗi.

## Tắt open-session-in-view

Spring Boot mặc định giữ session JPA mở tới khi viết xong response, nên controller gọi `course.getTeacher()` vẫn ra dữ liệu. Tiện lúc đầu, nhưng mỗi lần gọi như vậy là một câu SQL chạy ngoài service mà bạn khó nhận ra, và connection bị giữ cả request.

Đặt `spring.jpa.open-in-view=false`. Sau đó sẽ có vài chỗ ném `LazyInitializationException`, đó chính là những chỗ service chưa lấy đủ dữ liệu. Thêm fetch join ở đó rồi trả DTO ra ngoài.

## Bài tập

### Bài 1: Import mỗi dòng một transaction với REQUIRES_NEW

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

### Bài 2: Tìm nguyên nhân `UnexpectedRollbackException`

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
