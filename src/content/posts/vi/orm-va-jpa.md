---
title: "ORM và JPA: JDBC, Hibernate, entity và repository"
description: "Vì sao cần ORM, JDBC, JPA, Hibernate và Spring Data JPA là gì, cách định nghĩa entity, repository, service, cấu hình connection pool, quản lý schema bằng Flyway và equals/hashCode cho entity."
date: 2026-11-17
area: database
level: junior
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

**Đọc tiếp nếu:** bạn sắp viết entity, repository đầu tiên, hoặc sắp duyệt code JPA do AI sinh có `@Transactional`, `ddl-auto` hay `@Data`.
:::

::::sheet
### ORM giải quyết gì
`ArrayList` mất dữ liệu khi restart và không chia sẻ được giữa các instance. Database giải quyết, nhưng object và bảng không khớp nhau; **ORM** tự chuyển object ↔ dòng theo cả hai chiều.

| Java | Relational |
| --- | --- |
| Identity `==`, `equals` | primary key |
| `course.getTeacher()` | khoá ngoại + JOIN |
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
- Migration đã chạy là bất biến, muốn đổi tạo file mới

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

## 1. Vấn đề thật

Service khoá học viết JDBC tay: 30 câu SQL, câu nào cũng 15 dòng map `ResultSet`. Thêm cột `status`, sửa 9 chỗ, sót 1 nên API trả `null`. Chuyển sang JPA thì hết lỗi đó; tuần sau, một lời gọi thanh toán 2 giây trong `@Transactional` làm cạn pool 10 connection, request thứ 11 chờ 30 giây rồi lỗi.

## 2. Vì sao cần ORM, và nó giấu gì

**Ý chính:** object và bảng là hai mô hình không khớp nhau; ORM dịch qua lại tự động. Nhưng nó giữ connection, sinh SQL và đoán schema thay bạn, nên lỗi chuyển từ "quên map cột" sang "không thấy chi phí".

Hình dung ORM là phiên dịch giữa object và bảng. Connection pool là quầy 10 nhân viên: khách nào ngồi lâu thì người sau xếp hàng, dù nhân viên không làm gì.

```mermaid
flowchart TD
  S["Service @Transactional"] -->|"mượn connection"| P["Pool: 10 connection"]
  S -->|"save(), findById()"| H["ORM: sinh SQL, map object"]
  H -->|"JDBC"| DB[("Database")]
  S -->|"gọi API thanh toán 2 s"| X["Bên ngoài"]
  X -.->|"connection vẫn bị giữ"| P
```

Bài toán không riêng Java: EF Core, Django ORM, Prisma, GORM đều có cùng lợi và cùng bẫy. Năm dạng hay gặp:

| Lỗi | Triệu chứng | Gốc rễ |
| --- | --- | --- |
| Cạn pool | `Connection is not available, request timed out after 30000ms`, CPU của DB thấp | transaction giữ connection trong lúc chờ I/O |
| Schema lệch | staging chạy, production thiếu cột hoặc dữ liệu kẹt ở cột cũ | để ORM tự sửa schema (`ddl-auto=update`) |
| Dữ liệu enum sai | thêm một trạng thái, đơn cũ đổi trạng thái | enum lưu theo số thứ tự |
| Batch insert không batch | import 1 triệu dòng chạy 1 triệu round-trip | id tự tăng của DB (`IDENTITY`) |
| Entity "biến mất" khỏi `Set` | `contains` trả `false` sau khi lưu | `hashCode` đổi khi id được gán |

## 3. Mô hình tư duy

**Ý chính:** ORM tốt cho thao tác theo từng aggregate (tạo, sửa, đọc một vài object); schema thuộc về migration; mỗi transaction phải ngắn như một câu SQL.

Ba câu tự hỏi trước khi viết:

- **Thao tác này theo từng object hay theo cả tập?** Từng object: entity + repository. Cả tập (báo cáo, xoá hàng loạt): query hoặc SQL thẳng.
- **Ai sở hữu schema?** File migration có version, không phải annotation.
- **Transaction đang giữ connection trong lúc làm gì?** Chỉ SQL; mọi I/O khác ở ngoài.

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Entity + `JpaRepository` | CRUD, nghiệp vụ trên một aggregate | báo cáo tổng hợp nhiều bảng |
| Derived query (`findByStatus`) | điều kiện ngắn, 1–2 field | tên method dài hơn một dòng: dùng `@Query` |
| DTO projection, JDBC, jOOQ | màn chỉ đọc, báo cáo, bulk update | cần dirty checking và cascade |
| `IDENTITY` | MySQL, insert lẻ | import lớn cần batch |
| `SEQUENCE` / UUID v7 | cần batch insert | PK lộ ra ngoài mà không muốn đoán được (v7 vẫn lộ thời điểm tạo) |
| Flyway/Liquibase + `validate` | mọi môi trường dùng chung | prototype chạy một lần rồi bỏ |

## 4. Trong Java

**Ý chính:** hai dependency, một entity, một interface repository, một service `@Transactional`; phần còn lại là chọn đúng mặc định.

```java
@Entity
public class Course {
    @Id @GeneratedValue(strategy = GenerationType.SEQUENCE)  // batch được; MySQL thì IDENTITY
    private Long id;
    @Enumerated(EnumType.STRING)                             // không ORDINAL
    private CourseStatus status;
    protected Course() {}                                    // JPA cần, không final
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

Ngôn ngữ khác: C# có EF Core (`DbContext`, migration bằng `dotnet ef`); Python có SQLAlchemy và Django ORM; Go dùng GORM hoặc sqlc; Node.js có Prisma, TypeORM. Từ Spring Boot 3 import là `jakarta.persistence.*`, không còn `javax.persistence.*`; Spring Boot 4 dùng Jakarta Persistence 3.2 và Hibernate 7.

::::deep[Giữ dữ liệu trong `ArrayList` hỏng thế nào]
```mermaid
flowchart LR
  A[Spring Boot app] --> R[Repository / JPA]
  R --> H[Hibernate]
  H --> J[JDBC API]
  J --> D[Database driver<br/>mysql-connector-j]
  D -->|giao thức mạng của MySQL| DB[(MySQL)]
```

Dữ liệu trong `ArrayList` mất khi restart, giới hạn bởi RAM, không chia sẻ được giữa các instance. Ví dụ app khách sạn (hoặc khoá học) giữ phòng, nhân viên, khách trong `ArrayList`:

- **Mất dữ liệu** khi crash hoặc restart, vì RAM là bộ nhớ tạm.
- **Giới hạn dung lượng**: RAM nhỏ và đắt hơn ổ đĩa nhiều.
- **Không mở rộng được**: hai instance sau load balancer mỗi bên giữ một bản riêng, không đồng bộ.
- **Thiếu** truy cập đồng thời an toàn (transaction, khoá) và truy vấn linh hoạt (lọc, join, tổng hợp).
::::

::::deep[Driver, JDBC, JPA, Hibernate: mỗi tầng làm gì]
Driver nói chuyện với DB, JDBC là interface chuẩn, JPA là đặc tả ORM, Hibernate cài đặt JPA.

| Thành phần | Lo việc gì |
| --- | --- |
| **Driver** | Giao thức mạng riêng của DB (`mysql-connector-j`, `postgresql`) |
| **JDBC** | Interface chuẩn: `Connection`, `PreparedStatement`, `ResultSet` |
| **Connection pool** | Giữ sẵn kết nối để dùng lại; Boot mặc định **HikariCP** |

JDBC thuần phải tự viết SQL, map `ResultSet`, quản lý kết nối; vì vậy ORM ra đời:

```java
String sql = "SELECT id, title, price FROM courses WHERE teacher_id = ?";
try (Connection conn = dataSource.getConnection();
     PreparedStatement ps = conn.prepareStatement(sql)) {
    ps.setLong(1, teacherId);
    try (ResultSet rs = ps.executeQuery()) {
        List<Course> result = new ArrayList<>();
        while (rs.next()) {
            result.add(new Course(rs.getLong("id"), rs.getString("title"), rs.getBigDecimal("price")));
        }
        return result;
    }
}
```

**ORM (Object-Relational Mapping)** tự chuyển object ↔ dòng, vì hai mô hình không khớp (*object-relational impedance mismatch*). Ví dụ: `course.getTeacher()` thành khoá ngoại `teacher_id` + JOIN; kế thừa thì bảng không có.

| Tầng | Là gì |
| --- | --- |
| **JPA** (**Jakarta Persistence**) | Đặc tả: `EntityManager`, `@Entity`, `@OneToMany`...; không tự chạy |
| **Hibernate** | Implementation mặc định của Boot |
| **Spring Data JPA** | Sinh repository, query từ tên method, phân trang |

```mermaid
flowchart TB
  SD[Spring Data JPA<br/>JpaRepository, derived query] --> JPA[JPA spec<br/>EntityManager, annotations]
  JPA --> HB[Hibernate<br/>implementation]
  HB --> JDBC[JDBC + driver]
```

Từ Boot 3 dùng `jakarta.persistence.*`, không còn `javax.persistence.*` (JPA đổi tên thành Jakarta Persistence khi chuyển sang Eclipse Foundation). `spring.jpa.hibernate.ddl-auto` tự tạo bảng: **không dùng `update`/`create` ở production** (fold Flyway bên dưới).

| Java | Relational |
| --- | --- |
| Identity (`==`), equality (`equals`) | Primary key |
| `course.getTeacher()` | Khoá ngoại `teacher_id` + JOIN |
| Collection `teacher.getCourses()` | Query ngược theo FK |
| Kế thừa | Không có |
| Duyệt đồ thị object | Mỗi bước là một truy vấn |

| Chức năng JPA/Hibernate | Ghi chú |
| --- | --- |
| ORM | Ánh xạ entity với bảng |
| JPQL | Truy vấn trên entity, dịch sang SQL của DB ([bài 5 của cụm](/posts/orm-va-jpa-phan-2)) |
| Tự tạo bảng | Tiện khi học |
| Tối ưu hiệu năng | Cache cấp 1 và 2, lazy loading, batch, dirty checking |
| Tích hợp Spring | Transaction khai báo, repository, exception translation |

- Driver còn lo bảo mật (xác thực, TLS), xử lý lỗi (mã lỗi, mất kết nối) và hiệu năng (prepared statement, nén, batch), nên code phía trên JDBC không phụ thuộc DB cụ thể.
- Pool ít được nhắc nhưng production luôn có: mở TCP + xác thực tốn vài ms đến vài chục ms. Pool quá nhỏ thì request chờ, quá lớn thì DB quá tải.
- JDBC thuần lặp lại cùng một đoạn code hàng trăm lần.
- Các implementation JPA khác: EclipseLink, OpenJPA.
- Cache cấp 1 là persistence context: vùng nhớ Hibernate giữ các entity đã load trong một transaction. Dirty checking: tự phát hiện field đổi để sinh UPDATE.
::::

::::deep[Cài đặt: dependency, `application.yml` và dialect]
Starter Spring Data JPA, driver MySQL, datasource trong `application.yml`:

```xml
<dependency>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-data-jpa</artifactId>
</dependency>
<dependency>
    <groupId>com.mysql</groupId>
    <artifactId>mysql-connector-j</artifactId>
    <scope>runtime</scope>
</dependency>
```

```yaml
spring:
  datasource:
    url: jdbc:mysql://localhost:3306/elearning
    username: app
    password: ${DB_PASSWORD}        # lấy từ biến môi trường, không commit mật khẩu
    hikari:
      maximum-pool-size: 10
  jpa:
    hibernate:
      ddl-auto: validate            # dev có thể dùng update, prod thì validate + Flyway
    open-in-view: false             # xem bài 5 của cụm
    properties:
      hibernate:
        jdbc.batch_size: 50
        default_batch_fetch_size: 50
logging:
  level:
    org.hibernate.SQL: debug        # in câu SQL khi dev
```

`driver-class-name` thường không cần: Spring Boot suy ra từ URL.

:::til[Hibernate 6 tự nhận diện dialect, không cần khai báo `hibernate.dialect`]{level=junior}
Từ Hibernate 6 (Boot 3), dialect suy ra từ metadata của JDBC connection; `MySQL8Dialect` deprecated, gộp vào `MySQLDialect`. Hibernate 7 (Boot 4) đã xoá hẳn class `MySQL8Dialect`, nên dòng `spring.jpa.database-platform=org.hibernate.dialect.MySQL8Dialect` của hướng dẫn cũ làm app không khởi động: xoá nó đi.
:::
::::

::::deep[Entity: annotation, chiến lược id và ba bẫy]
```java
import jakarta.persistence.*;

@Entity
@Table(name = "courses")
public class Course {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(precision = 12, scale = 2)
    private BigDecimal price;

    @Enumerated(EnumType.STRING)
    private CourseStatus status;

    @Transient
    private int viewCountInMemory; // không lưu xuống DB

    protected Course() {} // JPA cần constructor không tham số

    public Course(String title, BigDecimal price) {
        this.title = title;
        this.price = price;
        this.status = CourseStatus.DRAFT;
    }
    // getter, method nghiệp vụ...
}
```

`@Id` là **bắt buộc**; class và method không `final` để Hibernate tạo proxy cho lazy loading.

:::tradeoff[Chiến lược sinh id trong JPA: `IDENTITY` vs `SEQUENCE` vs `UUID`]{level=mid}
`@GeneratedValue` **chọn chiến lược sinh id**, không chỉ "đánh dấu trường tự tăng".

| Chiến lược | Nguồn id | Batch insert |
| --- | --- | --- |
| `IDENTITY` | Auto-increment (MySQL); INSERT ngay để biết id | **Tắt** |
| `SEQUENCE` | Sequence (PostgreSQL, Oracle), lấy trước khối id (`allocationSize=50`) | Có, tốt nhất |
| `UUID` | Sinh ở app; v4 phân mảnh B-tree InnoDB, dùng v7 | Có |
:::

:::pitfall[`EnumType.ORDINAL` làm sai dữ liệu cũ khi chèn thêm hằng enum]{level=junior}
`ORDINAL` (mặc định) lưu số thứ tự: chèn hằng vào giữa là dữ liệu cũ sai. Dùng `@Enumerated(EnumType.STRING)`.
:::

:::pitfall[Lombok `@Data` trên entity gây query ngầm và `StackOverflowError`]{level=mid}
`toString`/`hashCode` sinh ra duyệt cả quan hệ lazy: query ngầm, `LazyInitializationException`, `StackOverflowError` với quan hệ hai chiều.
:::

:::pitfall[`hashCode` dựa trên id tự sinh làm entity "biến mất" khỏi `HashSet`]{level=senior}
Id `null` trước persist nên `hashCode` đổi sau khi lưu. Cách sửa ở fold `equals`/`hashCode` bên dưới.
:::

| Annotation / quy tắc | Ý nghĩa |
| --- | --- |
| `@Id` | Primary key, **bắt buộc** |
| `@Table` | Bỏ trống: `CourseCategory` thành `course_category` |
| Constructor không tham số | Hibernate tạo object bằng reflection; `protected` là đủ |
| Không `final` (class, method) | Hibernate tạo proxy (subclass) cho lazy loading |

- `@Entity`: class do JPA quản lý. `@Table` đặt tên bảng; bỏ trống thì Spring Boot đổi tên class theo kiểu snake_case. `@Transient`: field không lưu xuống DB.
- Constructor không tham số dùng khi đọc từ DB; `protected` tốt hơn `public` vì ngăn code khác tạo object rỗng.
- `IDENTITY` phổ biến với MySQL; enum `STRING` và không Lombok `@Data` là hai lựa chọn quan trọng còn lại của entity.
- `SEQUENCE` dùng pooled optimizer. MySQL không có sequence, Hibernate giả lập bằng bảng, chậm.
- UUID nên chọn loại có thứ tự thời gian (UUID v7). Hibernate 7 sinh được bằng `@UuidGenerator(style = UuidGenerator.Style.VERSION_7)`; style `TIME` là UUID v1, không phải v7.
::::

::::deep[Repository: derived query, `deleteBy` và `getReferenceById`]
Kế thừa `JpaRepository<Entity, KiểuId>`; Spring Data sinh implementation và query từ tên method (derived query).

```java
public interface CourseRepository extends JpaRepository<Course, Long> {

    List<Course> findByStatus(CourseStatus status);

    Optional<Course> findByTitleIgnoreCase(String title);

    Page<Course> findByTeacherId(Long teacherId, Pageable pageable);

    boolean existsByTitle(String title);
}
```

- Interface kế thừa `JpaRepository` **không cần** `@Repository`.
- `save()` với entity cũ gọi `merge`, copy **toàn bộ** state: bind form thẳng vào entity là cột thiếu thành `null`.

:::pitfall[Derived query `deleteBy...` load từng entity rồi xoá từng câu]{level=mid}
`deleteByStatus(...)` (hay `removeBy...`) **SELECT rồi `remove` từng entity**: 10.000 dòng = 1 SELECT + 10.000 DELETE. Một câu `DELETE ... WHERE`: `@Modifying @Query` ([bài 5 của cụm ORM](/posts/orm-va-jpa-phan-2)).
:::

:::tradeoff[`findById` vs `getReferenceById`]{level=mid}
| | `findById(id)` | `getReferenceById(id)` |
| --- | --- | --- |
| Làm gì | SELECT ngay, trả `Optional` | Trả **proxy** chỉ chứa id, không SELECT |
| Dùng khi | Cần dữ liệu, trả 404 rõ ràng | Chỉ gán FK |
| Nhược điểm | Tốn một SELECT | Id sai thì lỗi lộ muộn |
:::

- Derived query: Spring Data phân tích tên như `findByStatus` thành JPQL.
- Lời khuyên đánh dấu `@Repository` hay gặp, nhưng chỉ class DAO tự viết mới cần; Spring Data tự phát hiện interface và có sẵn exception translation.
- Implementation là proxy dựa trên `SimpleJpaRepository`: `save`, `findById`, `findAll`, `deleteById`, phân trang, sắp xếp. Spring Data sinh nó lúc khởi động.
- `save()` gọi `persist` khi entity được coi là mới (thường là id `null`).
- `deleteBy...` load từng entity để cascade và lifecycle callback vẫn chạy; method phải chạy trong `@Transactional`. `@Modifying @Query` bỏ qua cascade và persistence context.
- `findById` cũng có thể lấy từ persistence context. Ví dụ gán FK: `course.setTeacher(teacherRepository.getReferenceById(teacherId))`. Lỗi lộ muộn là `EntityNotFoundException` hoặc vi phạm FK lúc INSERT.
- Tên cũ của `getReferenceById` là `getOne`/`getById`, đã deprecated. `EntityNotFoundException` nổ khi chạm field của proxy.
::::

::::deep[Service, DTO và các tầng Controller → Repository]
```java
@Service
public class CourseService {

    private final CourseRepository courseRepository;

    public CourseService(CourseRepository courseRepository) { // constructor injection
        this.courseRepository = courseRepository;
    }

    @Transactional
    public CourseResponse create(CreateCourseRequest req) {
        if (courseRepository.existsByTitle(req.title())) {
            throw new DuplicateCourseException(req.title());
        }
        Course saved = courseRepository.save(new Course(req.title(), req.price()));
        return CourseResponse.from(saved);
    }

    @Transactional(readOnly = true)
    public CourseResponse get(long id) {
        return courseRepository.findById(id)
                .map(CourseResponse::from)
                .orElseThrow(() -> new CourseNotFoundException(id));
    }
}
```

Service giữ nghiệp vụ và `@Transactional`. Dùng **constructor injection** thay `@Autowired` trên field: field `final`, test không cần Spring ([IoC và Dependency Injection](/posts/ioc-va-dependency-injection)).

Service thấy cả DTO lẫn entity, nên map ở đây khi transaction còn mở.

```mermaid
flowchart LR
  C[Client] <-->|JSON = DTO| CT[Controller]
  CT <-->|DTO| SV[Service]
  SV <-->|Entity| RP[Repository]
  RP <-->|"Entity ↔ SQL (Hibernate)"| DB[(Database)]
```

```java
public record CourseResponse(Long id, String title, String teacherName) {
    static CourseResponse from(Course c) {
        return new CourseResponse(c.getId(), c.getTitle(), c.getTeacher().getName());
    }
}

@Transactional(readOnly = true)
public CourseResponse get(long id) {                       // trong CourseService
    return courseRepository.findById(id)
            .map(CourseResponse::from)                      // chạm quan hệ LAZY lúc session còn mở
            .orElseThrow(() -> new CourseNotFoundException(id));
}
```

:::tradeoff[Map entity sang DTO ở service hay ở controller]{level=mid}
| Map ở | Được | Mất |
| --- | --- | --- |
| **Service** | Đọc LAZY an toàn, tắt được `open-in-view` | Trả kiểu gắn với API (`CourseResponse`) |
| **Controller** | Service trả entity | Phải fetch trước hoặc bật open-in-view |

Mặc định: service nhận và trả DTO; màn chỉ đọc thì query thẳng ra DTO projection.
:::

| Thành phần | Việc của nó |
| --- | --- |
| **Controller** | Map endpoint (`@GetMapping`...), validate, gọi service |
| **DTO** (Data Transfer Object) | Chỉ field use case cần, **không lộ field nhạy cảm** |
| **Service** | Nghiệp vụ, transaction, entity ↔ DTO |
| **Repository** / **Entity** | Truy vấn dữ liệu / class ánh xạ một bảng |

- DTO đi giữa Client, Controller, Service; entity đi giữa Service, Repository, DB.
- Controller nhận HTTP request, trả response, không chứa nghiệp vụ. DTO chở dữ liệu giữa client và server, giữa controller và service; field nhạy cảm là mật khẩu, trạng thái nội bộ. Service gọi repository; repository cũng thay đổi dữ liệu; entity làm việc với ORM.
- Map ở service: không có `LazyInitializationException`. Map ở controller: service "sạch", nhưng quan hệ LAZY bị đọc sau khi transaction đóng; open-in-view giữ connection suốt request.
- Một service phục vụ nhiều loại client thì thêm DTO nội bộ hoặc mapper (MapStruct).
- Vì sao không trả thẳng entity (lộ `password`, vòng lặp JSON với quan hệ hai chiều, lỗi proxy LAZY): ví dụ chạy thật ở [bài 3 của cụm](/posts/jpa-anh-xa-e-learning-va-json).
- Cấu trúc package dự án hoàn chỉnh: [Thiết kế REST API với Spring Boot](/posts/thiet-ke-rest-api-spring-boot) (mục 4.1).
::::

::::deep[Connection pool: HikariCP, công thức chọn kích thước và metric]
Spring giữ connection **suốt cả transaction**, nên transaction ngắn quan trọng hơn pool lớn.

- DB chỉ chạy song song cỡ số core CPU; thêm connection chỉ tranh CPU, lock, bộ nhớ.
- Kích thước pool là cho **toàn hệ thống**, chia cho số instance.

:::pitfall[Gọi API bên ngoài trong `@Transactional` giữ connection và làm cạn pool]{level=senior}
Gọi thanh toán 2 giây trong `@Transactional` giữ connection 2 giây dù không chạy SQL. Pool 10 thì request thứ 11 chờ rồi ném `SQLTransientConnectionException: ... Connection is not available, request timed out after 30000ms`. Sửa: gọi **trước hoặc sau** transaction, đặt timeout cho HTTP client.
:::

| Tham số (`spring.datasource.hikari.*`) | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `maximum-pool-size` | 10 | Số connection tối đa, gồm cả connection đang rảnh |
| `minimum-idle` | bằng `maximum-pool-size` | HikariCP khuyên để mặc định: pool kích thước cố định |
| `connection-timeout` | 30000 ms | Chờ lấy connection quá lâu thì ném `SQLTransientConnectionException` |
| `max-lifetime` | 1800000 ms (30 phút) | Đóng và thay connection cũ; nên ngắn hơn timeout phía DB hoặc proxy/firewall vài phút |

Công thức khởi điểm của HikariCP: `connections = core_count * 2 + effective_spindle_count`. DB 8 core chạy SSD thì khoảng 16-20 connection cho toàn hệ thống. 10 pod, mỗi pod pool 20 là 200 connection tới cùng một DB, vượt `max_connections` mặc định của MySQL (151).

Trước khi tăng pool, xem metric `hikaricp.connections.pending` và `hikaricp.connections.acquire` (Micrometer qua Actuator) để biết request có thực sự đang chờ connection không.

Spring lấy connection khi transaction bắt đầu (hoặc khi repository query ngoài transaction), trả khi kết thúc; "song song thật" tính cả thời gian chờ đĩa. Pool 10 thì 10 request gọi API chậm đồng thời là đủ cạn. Spring mở connection ngay khi vào method (để tắt autocommit), không đợi câu SQL đầu tiên.
::::

::::deep[Schema: Flyway thay vì `ddl-auto`]
Production: mỗi thay đổi schema là một file SQL đánh số, review như code, chạy một lần mỗi môi trường; Hibernate chỉ `ddl-auto=validate`. Trên Spring Boot 4 thêm `spring-boot-starter-flyway` (Boot 3 chỉ cần `org.flywaydb:flyway-core`); MySQL thêm `flyway-mysql`. Migration chạy **trước** `validate`.

```text
src/main/resources/db/migration/
  V1__create_courses.sql
  V2__add_course_status.sql
```

```sql
-- V2__add_course_status.sql
ALTER TABLE courses ADD COLUMN status VARCHAR(20) NOT NULL DEFAULT 'DRAFT';
CREATE INDEX idx_courses_status ON courses (status);
```

:::tradeoff[`ddl-auto=update` vs Flyway vs Liquibase]{level=mid}
| Cách | Được | Mất |
| --- | --- | --- |
| `ddl-auto=update` | Không viết SQL | Không đổi tên/xoá cột, không lịch sử; chỉ hợp prototype |
| Flyway | SQL thuần | Rollback = migration mới |
| Liquibase | Rollback khai báo, nhiều DB | Phức tạp hơn |
:::

:::pitfall[Sửa file migration đã chạy khiến app không khởi động được]{level=mid}
Sửa `V1__create_courses.sql` đã chạy: `Validate failed: Migrations have failed validation` (checksum mismatch), app dừng. Tạo file mới `V3__...`; `flyway repair` chỉ khi hiểu rõ (ví dụ sửa comment).
:::

- `ddl-auto` có `none`, `validate`, `update`, `create`, `create-drop`. Spring Boot mặc định `create-drop` với DB nhúng (H2) khi không có Flyway/Liquibase, `none` với DB thật.
- Production dùng migration có version (Flyway/Liquibase). Flyway ghi lịch sử và checksum từng file vào `flyway_schema_history`; Spring Boot chạy migration lúc khởi động.
- `ddl-auto=update` không migrate dữ liệu, schema lệch giữa các môi trường; đổi tên field thành thêm cột mới, dữ liệu kẹt ở cột cũ; cũng không review được.
- Flyway: file SQL thuần, đọc là hiểu; undo migration là tính năng trả phí. Liquibase: changelog XML/YAML/SQL, mạnh hơn và sinh SQL cho nhiều DB.
- Migration đã chạy là bất biến.
- Checksum là mã kiểm tra nội dung của file migration.
::::

::::deep[`equals` và `hashCode` cho entity]
Entity hay nằm trong `Set`: `equals`/`hashCode` phải đúng trước persist (id `null`), sau persist và với proxy.

```java
@Entity
public class Course {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    // ...

    public Long getId() { return id; }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof Course other)) return false; // proxy là subclass nên instanceof vẫn đúng
        return id != null && id.equals(other.getId());  // đọc qua getter, không đọc other.id
    }

    @Override
    public int hashCode() {
        return Course.class.hashCode(); // hằng số: không đổi trước và sau persist, giống nhau cho proxy
    }
}
```

Có natural key bất biến (ISBN, mã khoá học do nghiệp vụ cấp, email không cho đổi) thì dùng nó cho cả `equals` và `hashCode`.

Hai entity transient (id `null`) chỉ bằng nhau khi là cùng một object.

`hashCode` hằng số nên object không "lạc" bucket khi id được gán sau persist. Đổi lại mọi entity cùng class rơi vào cùng bucket, `HashSet` lớn thành tìm tuyến tính; chấp nhận được vì collection entity trong bộ nhớ thường nhỏ. Dùng `Course.class.hashCode()` thay vì `getClass().hashCode()`, vì class của proxy khác class entity.

:::pitfall[Đọc field trực tiếp của Hibernate proxy trong `equals` luôn ra `null`]{level=senior}
Với quan hệ lazy, `course.getTeacher()` trả về một **proxy** (subclass do Hibernate sinh) mà field bên trong chưa được gán; chỉ khi gọi method thì proxy mới chuyển tới object thật. Nên `id.equals(other.id)` đọc field `id` của proxy, luôn `null`, so sánh sai. Đọc qua getter `other.getId()` (Hibernate trả id của proxy không cần query), và kiểm tra kiểu bằng `instanceof` thay vì `getClass() != o.getClass()`.
:::
::::

::::deep[Tham khảo]
- Spring Boot 4.0 Release Notes (Hibernate 7.2, Jakarta Persistence 3.2, HikariCP 7.0, Flyway 11.11): https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Release-Notes
- Spring Boot 4.0 Migration Guide (Flyway, Liquibase cần `spring-boot-starter-flyway`, `spring-boot-starter-liquibase`): https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Migration-Guide
- Javadoc Hibernate 7.2: `MySQLDialect` còn, `MySQL8Dialect` không còn (6.6 vẫn có, đánh dấu deprecated): https://docs.hibernate.org/orm/7.2/javadocs/org/hibernate/dialect/MySQLDialect.html
- `UuidGenerator.Style` (`TIME` là RFC 4122 v1, `VERSION_7` là v7): https://docs.hibernate.org/orm/7.2/javadocs/org/hibernate/annotations/UuidGenerator.Style.html
::::

## 5. Làm việc với AI

**Ý chính:** AI sinh entity, repository, service rất nhanh và hay chép mẫu hướng dẫn cũ (`@Data`, `ddl-auto=update`, `MySQL8Dialect`, `javax.persistence`). Phần bạn phải kiểm: connection bị giữ bao lâu, ai sở hữu schema, SQL thật chạy ra sao.

**Giao cho AI:** sinh entity từ migration có sẵn, viết repository và CRUD service, viết migration Flyway cho thay đổi nhỏ, viết integration test với Testcontainers, tóm tắt log SQL.

**Tự kiểm trong code AI viết:**

- [ ] Import là `jakarta.persistence.*`; không còn `javax.persistence` hay `hibernate.dialect` khai báo tay.
- [ ] Không có HTTP, gửi mail, đọc file bên trong method `@Transactional`.
- [ ] Enum có `@Enumerated(EnumType.STRING)`.
- [ ] Không Lombok `@Data`/`@EqualsAndHashCode` trên entity; `equals` theo id hoặc natural key, `hashCode` không đổi sau persist.
- [ ] `ddl-auto` là `validate` (hoặc `none`) ngoài máy dev; mỗi thay đổi schema có một file `V…__*.sql` mới, không sửa file cũ.
- [ ] Import lớn không dùng `IDENTITY` nếu cần batch; `jdbc.batch_size` được đặt.
- [ ] Bật log `org.hibernate.SQL` trong test: số câu SQL khớp kỳ vọng.

**Prompt mẫu:**

```text
Dự án Spring Boot 4, Hibernate 7, MySQL 8, Flyway. Dưới đây là migration V1..V5.
1. Sinh entity (jakarta.persistence) cho các bảng; enum lưu STRING; không dùng Lombok @Data.
2. Với mỗi entity nêu chiến lược id và vì sao (có cần batch insert không).
3. Viết CourseService: không gọi I/O nào ngoài SQL bên trong @Transactional.
4. Viết integration test Testcontainers MySQL với ddl-auto=validate.
Liệt kê mọi chỗ bạn không chắc khớp schema trước khi viết code.
```

## 6. Bài tập thời AI

**Ý chính:** luyện nhìn ra chi phí ORM giấu đi: connection, schema, id.

### Bài 1: Duyệt hàm `checkout` AI viết

AI viết hàm dưới đây, mô tả "transactional nên an toàn, có rollback khi thanh toán lỗi". Pool có 10 connection, cổng thanh toán p99 là 2 giây. Tìm lỗi, nêu cách chứng minh, rồi sửa.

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
- Lỗi: connection bị mượn từ lúc vào method và giữ suốt 2 giây chờ HTTP. 10 request đồng thời là cạn pool; request thứ 11 chờ `connection-timeout` 30000 ms rồi ném `SQLTransientConnectionException`. "Rollback khi thanh toán lỗi" cũng sai: rollback DB không hoàn tiền đã trừ ở cổng thanh toán.
- Chứng minh: load test 20 request song song, xem `hikaricp.connections.pending` > 0 và `hikaricp.connections.acquire` tăng vọt trong khi CPU DB thấp.
- Sửa: tách ba bước. Transaction ngắn 1 đánh dấu đơn `PAYING`; gọi `charge` ngoài transaction, có timeout và idempotency key; transaction ngắn 2 ghi `PAID` hoặc `FAILED`. Thêm job đối soát cho đơn kẹt ở `PAYING`.
::::

### Bài 2: Chọn chiến lược id cho bảng import

Mỗi đêm import 2 triệu dòng giao dịch vào MySQL 8. AI đưa hai phương án: **(A)** `GenerationType.IDENTITY` kèm `hibernate.jdbc.batch_size: 50`; **(B)** UUID v7 sinh ở app, lưu `BINARY(16)`. Chọn một, giải thích, và nói lựa chọn đổi thế nào nếu DB là PostgreSQL.

::::deep[Lời giải Bài 2]
- Chọn **(B)**. Với `IDENTITY`, Hibernate phải INSERT ngay để biết id nên **tắt batch**: `batch_size` trong (A) không có tác dụng, 2 triệu round-trip. UUID v7 có thứ tự thời gian, không phân mảnh B-tree như v4, batch được.
- Cái giá của (B): PK 16 byte thay vì 8, mọi secondary index InnoDB mang theo PK nên phình hơn.
- PostgreSQL: chọn `SEQUENCE` với `allocationSize=50` (pooled optimizer), vừa batch được vừa giữ PK `bigint`.
- Hoặc bỏ ORM cho job này: `JdbcTemplate.batchUpdate` hay `LOAD DATA`, vì import hàng loạt không cần dirty checking.
::::

### Bài 3: Đọc một sự cố

Thứ Hai 9 giờ, API đặt khoá học trả lỗi 5xx. Log: `HikariPool-1 - Connection is not available, request timed out after 30000ms`. Dashboard: `hikaricp.connections.active` = 10 trên mỗi pod (10 pod), `pending` = 40, CPU DB 6%. AI đề xuất tăng `maximum-pool-size` lên 100. Chẩn đoán, việc làm trong 15 phút, và sửa gốc.

::::deep[Lời giải Bài 3]
- Chẩn đoán: pool cạn nhưng DB rảnh, nghĩa là connection bị giữ trong lúc **không chạy SQL**. Thread dump cho thấy các thread giữ connection đang chờ ở một lời gọi HTTP hoặc lock bên trong `@Transactional`.
- Không tăng lên 100: 10 pod × 100 = 1.000 connection, vượt xa `max_connections` mặc định của MySQL (151); DB sẽ từ chối kết nối và lỗi lan sang mọi service.
- 15 phút: lấy thread dump để có bằng chứng; tắt tính năng gây chờ (feature flag) hoặc giảm timeout HTTP client; scale theo số pod chỉ khi tổng connection vẫn dưới mức DB chịu được.
- Sửa gốc: đưa I/O ra ngoài transaction, đặt timeout cho mọi client, thêm cảnh báo khi `pending` > 0 quá 1 phút.
::::

::::deep[Thêm: bài tập trên pet project E-Learning]
Viết `repository.save(entity)` thì dễ; dùng đúng trên production cần hiểu JDBC, connection pool, JPA, Hibernate, Spring Data. Cần Java, SQL cơ bản ([Database](/posts/database)); quan hệ ở [bài 2](/posts/jpa-quan-he-va-persistence-context), JPQL, `@Transactional`, locking ở [bài 5](/posts/orm-va-jpa-phan-2).

Các bài tập của cụm bài ORM đều xây trên pet project **E-Learning** (đề **quản lý khách sạn** với Hotel, Room, Employee cũng làm được; cách làm giống hệt). Đề đầy đủ ở bài [Pet project thực hành](/posts/pet-project-thuc-hanh).

**Bài A: Tạo entity cho các bảng.** Với mỗi bảng trong thiết kế database của pet project, tạo một entity tương ứng.

Theo schema E-Learning (dựng lại đầy đủ ở [bài 3 của cụm](/posts/jpa-anh-xa-e-learning-va-json)), tạo `User`, `FullName`, `Admin`, `Teacher`, `Course`, `Chapter`, `Lesson`, `UserCourse`, `UserCourseLesson`, `Address`.

- Mỗi entity có `@Id` + `@GeneratedValue` (riêng `UserCourse` dùng khoá ghép `@EmbeddedId`) và constructor `protected` không tham số.
- Cột trạng thái và loại bài học là enum lưu bằng `EnumType.STRING`.
- Tránh tên cột `order` vì đụng từ khoá SQL.
- Buổi này chưa cần khai báo quan hệ (đó là Bài 4). Ví dụ `Teacher`, bảng không có khoá ngoại:

```java
@Entity
@Table(name = "teacher")
public class Teacher {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String username;

    @Column(nullable = false)
    private String password;            // hash, không phải mật khẩu gốc

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 50)
    private Status status = Status.ACTIVE;

    @CreationTimestamp
    @Column(name = "created_date", updatable = false)
    private Instant createdDate;

    @UpdateTimestamp
    @Column(name = "updated_date")
    private Instant updatedDate;

    protected Teacher() {}

    public Teacher(String username, String passwordHash) {
        this.username = username;
        this.password = passwordHash;
    }
}
```

Kiểm tra: đặt `ddl-auto=validate` và để Flyway tạo bảng; entity lệch schema thì app không khởi động, lỗi lộ ngay lúc dev thay vì lúc chạy.

**Bài B: Repository cho từng entity.**

```java
public interface TeacherRepository extends JpaRepository<Teacher, Long> {}
public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByUsername(String username);
    boolean existsByUsername(String username);
}
public interface UserCourseRepository extends JpaRepository<UserCourse, UserCourseId> {
    long countByCourseId(Long courseId);
}
```

Không phải entity nào cũng cần repository riêng: entity con chỉ sống trong aggregate (như `FullName` cascade từ `User`) thao tác qua entity cha. Đây là tư tưởng *aggregate root* của DDD.

**Bài C: Thay dữ liệu giả trong API bằng dữ liệu thật (CRUD).** Các endpoint đã định nghĩa ở bài REST (đang trả lại input) giờ phải đọc ghi database thật. Với đề khách sạn thì tương tự: CRUD đầy đủ cho từng thực thể chính (khách sạn, phòng, nhân viên...).

```java
@Service
public class CourseService {
    private final CourseRepository courseRepository;
    private final TeacherRepository teacherRepository;

    public CourseService(CourseRepository courseRepository, TeacherRepository teacherRepository) {
        this.courseRepository = courseRepository;
        this.teacherRepository = teacherRepository;
    }

    @Transactional
    public CourseResponse create(CourseRequest req) {
        // getReferenceById trả về proxy, không SELECT teacher; chỉ cần id để ghi FK.
        // Nếu teacher không tồn tại, FK constraint sẽ báo lỗi khi INSERT.
        Teacher teacher = teacherRepository.getReferenceById(req.teacherId());
        Course course = new Course(req.name(), req.description());
        teacher.addCourse(course);
        return CourseResponse.from(courseRepository.save(course));
    }

    @Transactional(readOnly = true)
    public Page<CourseResponse> search(Pageable pageable) {
        return courseRepository.findAll(pageable).map(CourseResponse::from);
    }

    @Transactional
    public CourseResponse update(long id, CourseRequest req) {
        Course course = courseRepository.findById(id)
                .orElseThrow(() -> new CourseNotFoundException(id));
        course.update(req.name(), req.description()); // dirty checking lo UPDATE
        return CourseResponse.from(course);
    }

    @Transactional
    public void delete(long id) {
        if (!courseRepository.existsById(id)) throw new CourseNotFoundException(id);
        courseRepository.deleteById(id);
    }
}
```

- `update` không gọi `save` (dirty checking).
- `create` dùng `getReferenceById` để khỏi tốn một SELECT.
- `search` có phân trang ngay từ đầu.
- Lỗi không tìm thấy được ném ra để `@RestControllerAdvice` chuyển thành 404.
- `CourseResponse.from` đọc `course.getTeacher().getName()` trong `search` sẽ gây N+1, nên bật `default_batch_fetch_size` hoặc dùng projection (xem [bài 4 của cụm](/posts/jpa-persistence-context-va-n-plus-1)).
::::

## Ghi nhớ

- [ ] Giải thích được JPA, Hibernate, Spring Data JPA mỗi cái ở tầng nào; vì sao import là `jakarta.persistence`.
- [ ] Biết vì sao `IDENTITY` mất batch insert, khi nào chọn `SEQUENCE` hay UUID v7.
- [ ] Giải thích được vì sao pool lớn không làm DB nhanh hơn, và vì sao gọi HTTP trong `@Transactional` làm cạn pool.
- [ ] Biết vì sao production dùng Flyway + `validate`, và sửa migration đã chạy thì sao.
- [ ] Viết được `equals`/`hashCode` an toàn cho entity chỉ có id tự sinh.
- [ ] Duyệt code JPA AI sinh theo checklist mục 5, nhận ra mẫu hướng dẫn cũ (`@Data`, `ddl-auto=update`, `MySQL8Dialect`).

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
