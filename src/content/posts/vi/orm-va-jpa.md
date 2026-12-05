---
title: "ORM và JPA: JDBC, Hibernate, entity và repository"
description: "Vì sao cần ORM, JDBC, JPA, Hibernate và Spring Data JPA là gì, cách định nghĩa entity, repository, service, cấu hình connection pool, quản lý schema bằng Flyway và equals/hashCode cho entity."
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
```mermaid
flowchart LR
  O["Object Course"] -->|"ORM dịch"| R[("Dòng courses")]
  R -->|"ORM dịch"| O
  T["@Transactional"] -.->|"giữ 1 connection<br/>tới khi commit"| P["Pool 10 connection"]
```

- ORM bỏ được hàng trăm dòng map `ResultSet` tay; đổi lại nó giữ connection, sinh SQL và đoán schema thay bạn.
- Các tầng: Spring Data JPA (repository) → JPA (đặc tả) → Hibernate (implementation) → JDBC + driver → DB.
- Connection bị giữ suốt transaction: gọi API chậm trong `@Transactional` làm cạn pool, pool to hơn không cứu được.
- Schema là sự thật: Flyway/Liquibase quản lý, Hibernate chỉ `ddl-auto=validate`.
- Entity: enum `EnumType.STRING`, id `SEQUENCE` hoặc UUID v7 nếu cần batch, `equals` theo id, không Lombok `@Data`.

**Đọc tiếp nếu:** bạn sắp duyệt code JPA do AI sinh có `@Transactional`, `ddl-auto` hay `@Data`.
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

## 1. Vấn đề

Service khoá học viết JDBC tay: 30 câu SQL, câu nào cũng 15 dòng map `ResultSet`. Thêm cột `status`, sửa 9 chỗ, sót 1. Chuyển sang JPA thì hết lỗi đó; tuần sau, một lời gọi thanh toán 2 giây nằm trong `@Transactional` làm cạn pool 10 connection lúc 9 giờ sáng.

## 2. Ý chính

Object và bảng là hai mô hình không khớp (con trỏ với foreign key, collection với query ngược, kế thừa với không gì cả). **ORM** dịch qua lại tự động. Nhưng nó giữ connection, sinh SQL và đoán schema thay bạn, nên lỗi chuyển từ "quên map cột" sang "không thấy chi phí".

| Tầng | Lo việc gì |
| --- | --- |
| **Spring Data JPA** | sinh repository, query từ tên method, phân trang |
| **JPA** (Jakarta Persistence) | đặc tả: `@Entity`, `EntityManager`; không tự chạy |
| **Hibernate** | implementation mặc định của Spring Boot |
| **JDBC + driver** | interface chuẩn và giao thức mạng của từng DB |
| **Connection pool** (HikariCP) | giữ sẵn connection để dùng lại |

`@Transactional` mượn một connection tới khi commit: ngồi lâu thì người sau xếp hàng, dù DB không làm gì.

### 2.1 Năm lỗi hay gặp

| Lỗi | Triệu chứng | Gốc rễ |
| --- | --- | --- |
| Cạn pool | `Connection is not available, request timed out after 30000ms`, CPU DB thấp | transaction giữ connection trong lúc chờ I/O |
| Schema lệch | staging chạy, production thiếu cột | `ddl-auto=update` |
| Enum sai | thêm một trạng thái, đơn cũ đổi trạng thái | enum lưu theo số thứ tự (`ORDINAL`, mặc định) |
| Batch insert không batch | import 1 triệu dòng = 1 triệu round-trip | id `IDENTITY` buộc INSERT ngay |
| Entity "biến mất" khỏi `Set` | `contains` trả `false` sau khi lưu | `hashCode` đổi khi id được gán |

### 2.2 Khi nào dùng gì?

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Entity + `JpaRepository` | CRUD, nghiệp vụ trên một aggregate | báo cáo tổng hợp nhiều bảng |
| DTO projection, JDBC, jOOQ | màn chỉ đọc, báo cáo, bulk update | cần dirty checking và cascade |
| `IDENTITY` | MySQL, insert lẻ | import lớn cần batch |
| `SEQUENCE` / UUID v7 | cần batch insert | MySQL không có sequence (Hibernate giả lập bằng bảng, chậm) |
| Flyway + `validate` | mọi môi trường dùng chung | prototype chạy một lần |

## 3. Trong Java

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

Ngôn ngữ khác: C# EF Core; Python SQLAlchemy, Django ORM; Go GORM hoặc sqlc; Node.js Prisma. Spring Boot 3+ dùng `jakarta.persistence.*`; Boot 4 đi với Hibernate 7.

::::deep[Bẫy của entity và repository]
- **`equals`/`hashCode`**: id `null` trước persist nên `hashCode` theo id đổi sau khi lưu. So theo id khi id khác `null`, và `hashCode` trả hằng số theo class.
- **Lombok `@Data`**: `toString`/`hashCode` duyệt cả quan hệ lazy: query ngầm, `LazyInitializationException`, `StackOverflowError` với quan hệ hai chiều.
- **UUID v4** phân mảnh B-tree InnoDB; dùng v7 (Hibernate 7: `@UuidGenerator(style = VERSION_7)`).
- **`save()` với entity cũ** gọi `merge`, copy toàn bộ state: bind form thẳng vào entity là cột thiếu thành `null`.
- **`deleteByStatus(...)`** SELECT rồi xoá từng entity: 10.000 dòng = 10.001 câu. Một câu `DELETE ... WHERE` thì dùng `@Modifying @Query`.
- **`getReferenceById`** trả proxy chỉ chứa id, không SELECT; hợp để gán foreign key, id sai thì lỗi lộ muộn.
- Hibernate 6+ tự nhận dialect; Hibernate 7 đã xoá `MySQL8Dialect`, nên đừng khai báo `hibernate.dialect` cũ.
- Interface kế thừa `JpaRepository` không cần `@Repository`.
::::

## 4. Làm việc với AI

**Giao cho AI:** sinh entity từ migration, repository, DTO và mapper, test với Testcontainers.

**Tự kiểm:**

- [ ] Không HTTP, gửi mail, sleep bên trong `@Transactional`.
- [ ] `ddl-auto` là `validate` (hoặc `none`) ở mọi môi trường dùng chung; schema đi qua Flyway/Liquibase.
- [ ] Enum có `EnumType.STRING`; entity không `@Data`, không `final`.
- [ ] Import lớn không dùng `IDENTITY` kèm `batch_size` (không có tác dụng).
- [ ] Controller trả DTO, không trả entity.

## 5. Bài tập

### Bài 1: Duyệt `checkout` "transactional nên an toàn"

Pool 10 connection, cổng thanh toán p99 2 giây. Tìm lỗi, nêu cách chứng minh, sửa.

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
- Connection bị giữ suốt 2 giây chờ HTTP: 10 request đồng thời là cạn pool, request thứ 11 chờ 30 s rồi lỗi. "Rollback khi thanh toán lỗi" cũng sai: rollback DB không hoàn tiền đã trừ ở cổng.
- Chứng minh: load test 20 request song song, xem `hikaricp.connections.pending` > 0 trong khi CPU DB thấp.
- Sửa: transaction ngắn 1 đánh dấu `PAYING`; gọi `charge` ngoài transaction, có timeout và idempotency key; transaction ngắn 2 ghi `PAID` hoặc `FAILED`; job đối soát đơn kẹt ở `PAYING`.
::::

### Bài 2: Đọc sự cố cạn pool

9 giờ thứ Hai: `HikariPool-1 - Connection is not available`. `hikaricp.connections.active` = 10 trên mỗi pod (10 pod), `pending` = 40, CPU DB 6%. AI đề xuất tăng `maximum-pool-size` lên 100. Chẩn đoán và làm gì?

::::deep[Lời giải Bài 2]
- Pool cạn mà DB rảnh: connection bị giữ trong lúc **không chạy SQL**. Thread dump cho thấy các thread giữ connection đang chờ HTTP hoặc lock bên trong `@Transactional`.
- Không tăng lên 100: 10 pod × 100 = 1.000 connection, vượt xa `max_connections` mặc định của MySQL (151).
- **15 phút:** lấy thread dump; tắt tính năng gây chờ bằng feature flag hoặc giảm timeout HTTP client.
- **Sửa gốc:** đưa I/O ra ngoài transaction, timeout cho mọi client, cảnh báo khi `pending` > 0 quá 1 phút.
::::

## Tóm tắt

- ORM dịch object và bảng, nhưng giấu connection, SQL và schema.
- `@Transactional` giữ connection tới commit; không I/O bên trong.
- Schema đi qua migration; Hibernate chỉ `validate`.
- Enum `STRING`; id `SEQUENCE` hoặc UUID v7 khi cần batch.
- Không `@Data` trên entity; `equals` theo id cẩn thận.

Đọc tiếp: [Phần 2: Quan hệ entity](/posts/jpa-quan-he-va-persistence-context).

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

Tiếp theo: [ORM và JPA bài 2: quan hệ entity 1-1, 1-n, n-n và mappedBy](/posts/jpa-quan-he-va-persistence-context).
