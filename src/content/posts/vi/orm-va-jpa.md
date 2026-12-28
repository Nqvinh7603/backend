---
title: "ORM và JPA: JDBC, Hibernate, entity và repository"
description: "Thêm một cột mà phải sửa chín chỗ, sót một chỗ. ORM bỏ được việc chép tay đó, nhưng cũng giấu đi connection và câu SQL nó gửi. Viết entity và repository đầu tiên, rồi xem những chỗ hay hỏng khi lên production."
date: 2026-11-17
area: database
level: junior
access: free
kind: concept
series: backend-fundamentals
tags: [jpa, hibernate, jdbc, spring-data-jpa, hikaricp, flyway]
---

> Cụm bài **ORM và JPA**: **1. Entity và repository** · [2. Quan hệ entity](/posts/jpa-quan-he-va-persistence-context) · [3. Schema E-Learning, DTO, JSON](/posts/jpa-anh-xa-e-learning-va-json) · [4. Persistence context và N+1](/posts/jpa-persistence-context-va-n-plus-1) · [5. JPQL, @Transactional, locking](/posts/orm-va-jpa-phan-2)

:::summary
ORM chép dữ liệu qua lại giữa object và bảng thay bạn. JPA là bản quy định, Hibernate là thư viện làm theo nó, Spring Data JPA viết hộ phần repository. Đổi lại bạn phải tự nhớ những thứ nó giấu: transaction giữ một connection tới lúc commit, và cấu trúc bảng thì để migration lo.
:::

::::sheet
### ORM giải quyết gì
`ArrayList` mất dữ liệu khi restart và không chia sẻ được giữa các instance. Database giải quyết, nhưng object và bảng không khớp nhau; **ORM** tự chuyển object ↔ dòng theo cả hai chiều.

| Java | Relational |
| --- | --- |
| Identity `==`, `equals` | primary key |
| `course.getTeacher()` | foreign key + JOIN |
| Kế thừa | không có |

### Các tầng bên dưới
**JPA** là đặc tả, không tự chạy; **Hibernate** là implementation mặc định; **Spring Data JPA** sinh repository từ interface.

```mermaid
flowchart TD
  SD["Spring Data JPA: repository"] --> JPA["JPA: đặc tả, annotation"]
  JPA --> HB["Hibernate: implementation"]
  HB --> J["JDBC + driver"]
  J --> DB[("MySQL")]
```

### Entity, repository, service
Entity cần `@Id`, constructor không tham số `protected`, không `final`. Repository chỉ là interface; service giữ nghiệp vụ, `@Transactional` và map sang **DTO**.

```java
@Entity
public class Course {
    @Id @GeneratedValue(strategy = IDENTITY)
    private Long id;
    @Enumerated(EnumType.STRING)
    private CourseStatus status;
    protected Course() {}
}
interface CourseRepository
    extends JpaRepository<Course, Long> {}
```

### Chọn chiến lược sinh id
`@GeneratedValue` chọn **cách sinh id**, và nó quyết định có batch insert được không.

| Chiến lược | Batch insert | Ghi chú |
| --- | --- | --- |
| `IDENTITY` | không | INSERT ngay để biết id |
| `SEQUENCE` | có | lấy trước khối id |
| UUID | có | chọn v7 có thứ tự |

### Pool và schema trên production
Connection bị giữ **suốt transaction**, không chỉ lúc chạy SQL. Schema đổi bằng migration có version.

- Transaction ngắn quan trọng hơn pool lớn
- Pool chia cho toàn hệ thống: 10 pod × 20 = 200
- Flyway/Liquibase + `ddl-auto=validate`
- Migration đã chạy là immutable, muốn đổi tạo file mới

### Ghi nhớ
- Enum lưu bằng `EnumType.STRING`, không `ORDINAL`.
- `equals` theo id, `hashCode` hằng số.
- Không Lombok `@Data` trên entity.
- Từ Boot 3 dùng `jakarta.persistence.*`.
### Điểm phỏng vấn
- JPA khác Hibernate? → JPA là đặc tả, Hibernate là implementation.
- Vì sao `IDENTITY` tắt batch? → Phải INSERT ngay để lấy id.
- `findById` hay `getReferenceById`? → Cần dữ liệu thì findById, chỉ gán FK thì reference.
### Lỗi thường gặp
- Gọi API chậm trong `@Transactional`, giữ connection và cạn pool.
- Dùng `ddl-auto=update` ở production, schema lệch giữa môi trường.
- Sửa file migration đã chạy, Flyway báo checksum mismatch.
::::

Service quản lý khoá học có 30 câu SQL. Câu nào chạy xong cũng kèm chừng 15 dòng Java chép từng cột vào object. Hôm bảng có thêm cột `status`, phải sửa 9 chỗ, và bạn sửa được 8. Màn hình còn lại hiện khoá học không có trạng thái, chẳng ai báo lỗi.

Java nói chuyện với database qua JDBC: gửi câu SQL, nhận về một `ResultSet` rồi tự đọc từng dòng, từng cột. ORM (object relational mapping) làm phần chép đó. Bạn khai một lần class nào ứng với bảng nào, nó lo hai chiều.

## Khai một lần rồi thôi chép tay

```java
@Entity
public class Course {
    @Id @GeneratedValue(strategy = GenerationType.SEQUENCE)  // batch được; MySQL thì IDENTITY
    private Long id;
    @Enumerated(EnumType.STRING)                             // không ORDINAL
    private CourseStatus status;
    protected Course() {}                                    // JPA cần; class không final
}

public interface CourseRepository extends JpaRepository<Course, Long> {
    List<Course> findByStatus(CourseStatus status);          // Spring Data sinh query
}

@Transactional                                               // giữ connection tới khi commit
public CourseResponse publish(long id) {
    Course c = repo.findById(id).orElseThrow();
    c.publish();                                             // dirty checking sinh UPDATE
    return CourseResponse.from(c);                           // map DTO khi session còn mở
}
```

`Course` là một entity, mỗi object ứng với một dòng trong bảng. `CourseRepository` chỉ là interface, bạn không viết phần thân. Spring Data đọc tên `findByStatus` rồi tự sinh câu SQL.

Method `publish` nằm trong một service. Nó không có dòng nào lưu lại, mà bảng vẫn đổi. Khi đọc khoá học lên, Hibernate nhớ giá trị ban đầu, tới cuối transaction so lại, thấy khác thì gửi `UPDATE`. Việc này gọi là dirty checking. Kết quả trả ra là một DTO, object chỉ chứa những gì cần gửi đi, để người ngoài không thấy hết các cột của bảng.

Phỏng vấn hay hỏi JPA khác Hibernate thế nào. JPA là bản quy định: có những annotation gì, chúng phải làm gì. Hibernate là thư viện làm theo bản đó. Spring Data JPA đứng trên, viết hộ repository, còn dưới cùng vẫn là JDBC. Gặp bài cũ dùng `javax.persistence` thì đổi thành `jakarta.persistence`, tên này dùng từ Spring Boot 3.

## Chín giờ sáng thứ hai, hết connection

Mở một kết nối tới database khá tốn, nên app giữ sẵn một nhóm để dùng lại, gọi là connection pool. Spring Boot dùng HikariCP, mặc định 10 cái. `@Transactional` mượn một cái và giữ tới lúc commit, kể cả khi đang không chạy câu SQL nào.

```mermaid
flowchart LR
  O["Object Course"] -->|"ORM dịch"| R[("Dòng courses")]
  R -->|"ORM dịch"| O
  T["@Transactional"] -.->|"giữ 1 connection<br/>tới khi commit"| P["Pool 10 connection"]
```

Rồi có người đặt lời gọi sang cổng thanh toán, mất 2 giây, vào giữa một method `@Transactional`. Mười connection, mỗi cái bận 2 giây, nên cả service chỉ phục vụ được 5 request mỗi giây. Sáng thứ hai khách vào đông hơn thế, hàng chờ dài ra, ai chờ quá 30 giây thì nhận `Connection is not available, request timed out after 30000ms`. Trong khi đó CPU của database gần như ngồi chơi.

Tăng pool chỉ dời ngày hỏng lại. Hãy đưa mọi thứ phải chờ mạng ra ngoài transaction. Khi đọc code AI viết, đây là chỗ mình xem đầu tiên: trong method `@Transactional` có gọi HTTP hay gửi mail không.

## Để migration sửa bảng

Hibernate có chế độ `ddl-auto=update`, tự thêm cột còn thiếu mỗi lần app khởi động. Dùng một mình trên máy thì tiện. Lên tới nhiều môi trường thì mỗi nơi một kiểu, vì nó không xoá, không đổi tên, và chẳng để lại dấu vết gì. Hãy viết thay đổi thành file SQL cho Flyway chạy, còn Hibernate đặt `validate`: bảng lệch với entity thì app không khởi động.

Trong đoạn code trên có hai chữ đáng để ý. `EnumType.STRING` lưu tên trạng thái. Không ghi thì mặc định là số thứ tự 0, 1, 2, sau này ai chèn một trạng thái vào giữa là dữ liệu cũ đổi nghĩa.

Chữ kia là `SEQUENCE`. Với nó, Hibernate xin trước một loạt id nên gom được nhiều lệnh thêm vào một lần gửi. `IDENTITY` thì phải thêm xong từng dòng mới biết id, có bật batch cũng vô ích. PostgreSQL thì dùng `SEQUENCE`. MySQL không có sequence nên dùng `IDENTITY`, lúc nào nhập cả triệu dòng thì viết riêng bằng JDBC.

::::deep[Vài cái bẫy khác của entity và repository]
Đừng gắn `@Data` của Lombok lên entity. `toString` và `hashCode` nó sinh ra đi qua cả các object liên quan, làm chạy thêm query, hoặc gọi vòng tới `StackOverflowError` khi hai entity trỏ vào nhau.

Tự viết `equals` thì so theo id khi id khác `null`, và cho `hashCode` trả một hằng số. Lý do là id chưa có lúc mới tạo object. Nếu `hashCode` tính theo id, lưu xong nó đổi, và object bỏ trong `HashSet` từ trước sẽ tìm không ra.

`save()` với một entity đã có id sẽ gọi `merge`, chép đè toàn bộ các trường. Gắn thẳng dữ liệu form vào entity rồi `save` thì trường nào form không gửi sẽ thành `null`.

`deleteByStatus(...)` đọc hết các dòng lên rồi xoá từng cái, 10.000 dòng là 10.001 câu lệnh. Muốn một câu `DELETE` thì viết `@Modifying @Query`.

`getReferenceById` trả về một object đại diện chỉ có id, không đọc database. Nó hợp khi bạn chỉ cần gán khoá ngoại. Id sai thì tới lúc ghi mới lộ.

Từ Hibernate 6, dialect được tự nhận ra. Cấu hình cũ có `hibernate.dialect` với `MySQL8Dialect` thì xoá đi, class đó không còn trong Hibernate 7. Cần UUID thì dùng `@UuidGenerator(style = VERSION_7)`.
::::

## Báo cáo thì cứ viết SQL

ORM hợp với việc đọc một vài object, sửa rồi lưu. Báo cáo cộng số từ năm bảng, hay sửa một cột cho cả trăm nghìn dòng, thì viết SQL ngắn hơn và nhanh hơn. Dùng cả hai trong một dự án là chuyện bình thường.

Một khoá học còn có giáo viên, chương, bài học. Nối chúng lại là việc của [bài 2](https://steelreed.com/posts/jpa-quan-he-va-persistence-context/).

## Bài tập

### Bài 1: "Có @Transactional nên an toàn"

AI viết method thanh toán này và khẳng định như trên. Pool có 10 connection, cổng thanh toán có lúc mất 2 giây. Tìm lỗi, nêu cách chứng minh, và sửa.

```java
@Transactional
public OrderResponse checkout(long orderId) {
    Order order = orderRepository.findById(orderId).orElseThrow();
    PaymentResult r = paymentClient.charge(order.getTotal());   // HTTP, ~2 s
    order.markPaid(r.transactionId());
    return OrderResponse.from(order);
}
```

::::deep[Lời giải Bài 1]
Connection bị giữ suốt 2 giây chờ cổng thanh toán, nên tối đa 5 request mỗi giây, đông hơn là xếp hàng rồi lỗi. Còn một lỗi nặng hơn: nếu `markPaid` hỏng, database quay về như cũ, nhưng tiền thì cổng thanh toán đã trừ rồi.

Chứng minh bằng cách gửi 20 request cùng lúc và nhìn chỉ số `hikaricp.connections.pending`. Nó lớn hơn 0 trong khi CPU của database vẫn thấp.

Sửa thành ba đoạn. Transaction ngắn thứ nhất đổi đơn sang `PAYING`. Gọi `charge` bên ngoài transaction, có timeout, kèm một mã riêng cho lần thanh toán này (idempotency key) để gọi lại không trừ tiền hai lần. Transaction ngắn thứ hai ghi `PAID` hoặc `FAILED`. Thêm một job đi hỏi lại cổng thanh toán về những đơn kẹt ở `PAYING`.
::::

### Bài 2: Tăng pool lên 100?

Chín giờ sáng thứ hai, log đầy `HikariPool-1 - Connection is not available`. App chạy 10 bản, bản nào cũng có `hikaricp.connections.active` = 10 và `pending` = 40. CPU database 6%. AI đề nghị tăng `maximum-pool-size` lên 100. Bạn nghĩ sao, và làm gì?

::::deep[Lời giải Bài 2]
Connection hết mà database rảnh, vậy chúng đang bị giữ trong lúc không chạy SQL. Lấy thread dump, tức bản ghi mỗi thread đang đứng ở dòng nào, sẽ thấy các thread đang chờ HTTP hoặc chờ khoá bên trong `@Transactional`.

Tăng lên 100 thì 10 bản cần 1.000 connection, trong khi MySQL mặc định chỉ nhận 151.

Trong 15 phút đầu, lấy thread dump để biết chỗ nào chờ, rồi tắt tính năng đó hoặc giảm timeout của lời gọi HTTP. Sau đó đưa lời gọi ra khỏi transaction, đặt timeout cho mọi HTTP client, và báo động khi `pending` lớn hơn 0 quá một phút.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng trong phỏng vấn |
| --- | --- | --- | --- |
| entity | /ˈen.tə.ti/ | thực thể | "Each entity maps to one table." |
| impedance mismatch | /ɪmˈpiː.dəns ˈmɪs.mætʃ/ | độ vênh giữa hai mô hình | "ORM exists because of the object-relational impedance mismatch." |
| database driver | /ˈdeɪ.tə.beɪs ˈdraɪ.vər/ | thư viện nói chuyện với DB | "The driver implements JDBC and speaks the MySQL wire protocol." |
| specification | /ˌspes.ə.fəˈkeɪ.ʃən/ | đặc tả | "JPA is a specification; Hibernate is one implementation of it." |
| connection pool | /kəˈnek.ʃən puːl/ | nhóm kết nối dùng lại | "HikariCP keeps a pool of ready connections." |
| pool exhaustion | /puːl ɪɡˈzɔːs.tʃən/ | cạn connection trong pool | "Slow HTTP calls inside transactions caused pool exhaustion." |
| derived query | /dɪˈraɪvd ˈkwɪr.i/ | query sinh từ tên method | "Derived queries are fine until the method name gets too long." |
| schema migration | /ˈskiː.mə maɪˈɡreɪ.ʃən/ | thay đổi schema có version | "Every schema change ships as a versioned Flyway migration." |
| proxy | /ˈprɑːk.si/ | object đại diện do Hibernate sinh | "getReferenceById returns a proxy without hitting the database." |
| natural key | /ˈnætʃ.ər.əl kiː/ | khoá tự nhiên từ nghiệp vụ | "If there's an immutable natural key, I base equals and hashCode on it." |
| constructor injection | /kənˈstrʌk.tər ɪnˈdʒek.ʃən/ | tiêm phụ thuộc qua constructor | "Constructor injection lets the fields be final." |
