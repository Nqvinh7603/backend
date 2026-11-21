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

Viết `repository.save(entity)` thì dễ, nhưng dùng đúng trên production cần hiểu các tầng bên dưới: JDBC, connection pool, JPA, Hibernate và Spring Data. Đọc xong, bạn định nghĩa được entity, repository, service, và tránh được ba nguồn sự cố thật: pool cạn, schema do `ddl-auto` quản lý, `equals`/`hashCode` sai. Chỉ cần Java và SQL cơ bản (xem cụm [Database](/posts/database)); quan hệ entity ở [bài 2](/posts/jpa-quan-he-va-persistence-context), JPQL, `@Transactional` và locking ở [bài 5](/posts/orm-va-jpa-phan-2).

:::summary
- Các tầng: Spring Data JPA (sinh repository) → JPA (đặc tả) → Hibernate (implementation) → JDBC + driver → DB.
- Entity cần `@Id`, constructor không tham số (`protected`), không `final`; enum lưu bằng `EnumType.STRING`.
- `IDENTITY` tắt batch insert; `SEQUENCE` batch được; UUID thì chọn v7 có thứ tự.
- Connection bị giữ suốt transaction, không chỉ lúc chạy SQL. Pool lớn không làm DB nhanh hơn.
- Production: Flyway/Liquibase + `ddl-auto=validate`; migration đã chạy là bất biến.
- `equals` theo id (qua getter, dùng `instanceof`), `hashCode` hằng số; không Lombok `@Data` trên entity.
- Bẫy số 1: gọi API chậm bên trong `@Transactional` làm cạn pool.

**Hình dung:** ORM là phiên dịch viên giữa hai ngôn ngữ (object và bảng); connection pool là một quầy có 10 nhân viên, khách nào ngồi lâu thì người sau phải xếp hàng.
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

## 1. Đặt vấn đề: vì sao cần database

**Ý chính:** lưu dữ liệu trong `ArrayList` thì mất khi restart, bị giới hạn bởi RAM và không chia sẻ được giữa các instance. Database giải quyết cả ba, cộng thêm truy cập đồng thời an toàn và truy vấn linh hoạt.

Ví dụ app khách sạn (hoặc khoá học) giữ phòng, nhân viên, khách trong `ArrayList`:

- **Mất dữ liệu** khi crash hoặc restart, vì RAM là bộ nhớ tạm.
- **Giới hạn dung lượng**: RAM nhỏ và đắt hơn ổ đĩa nhiều.
- **Không mở rộng được**: hai instance sau load balancer mỗi bên giữ một bản dữ liệu riêng, không đồng bộ.
- **Thiếu** truy cập đồng thời an toàn (transaction, khoá) và truy vấn linh hoạt (lọc, join, tổng hợp).

```mermaid
flowchart LR
  A[Spring Boot app] --> R[Repository / JPA]
  R --> H[Hibernate]
  H --> J[JDBC API]
  J --> D[Database driver<br/>mysql-connector-j]
  D -->|giao thức mạng của MySQL| DB[(MySQL)]
```

## 2. Thuật ngữ

**Ý chính:** driver nói chuyện với DB, JDBC là interface chuẩn trên driver, ORM chuyển object ↔ dòng, JPA là đặc tả của ORM trong Java, Hibernate là bản cài đặt của JPA.

### 2.1. Database driver và JDBC

**Ý chính:** driver lo giao thức mạng riêng của từng DB; JDBC là bộ interface chuẩn mà mọi driver hiện thực, nên code phía trên không phụ thuộc DB cụ thể.

- **Driver** lo: giao thức, bảo mật (xác thực, TLS), xử lý lỗi (mã lỗi, mất kết nối), hiệu năng (prepared statement, nén, batch).
- **JDBC**: `Connection`, `PreparedStatement`, `ResultSet`. Mỗi DB có driver riêng (`mysql-connector-j`, `postgresql`).
- **Connection pool** (slide không nhắc nhưng production luôn có; Spring Boot mặc định dùng **HikariCP**): mở TCP + xác thực tốn vài ms đến vài chục ms, nên pool giữ sẵn kết nối để dùng lại. Pool quá nhỏ thì request chờ, quá lớn thì DB quá tải.

JDBC thuần: tự viết SQL, tự map `ResultSet`, tự quản lý kết nối, lặp lại hàng trăm lần. Đó là lý do ORM ra đời:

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

### 2.2. ORM

**Ý chính:** **ORM (Object-Relational Mapping)** tự động chuyển giữa object Java và dòng trong bảng, theo cả hai chiều. Nó tồn tại vì hai mô hình không khớp nhau (*object-relational impedance mismatch*).

| Java | Relational |
| --- | --- |
| Object có identity (`==`) và equality (`equals`) | Dòng định danh bằng primary key |
| Tham chiếu `course.getTeacher()` | Khoá ngoại `teacher_id` + JOIN |
| Collection `teacher.getCourses()` | Không có, phải query ngược theo FK |
| Kế thừa | Không có khái niệm kế thừa |
| Duyệt đồ thị object tự do | Mỗi lần "đi" là một truy vấn |

### 2.3. JPA và Hibernate

**Ý chính:** JPA là đặc tả (interface + annotation), không tự chạy. Hibernate là implementation mặc định trong Spring Boot. Spring Data JPA nằm trên cùng, sinh repository từ interface.

- **JPA** (Java Persistence API, nay là **Jakarta Persistence**): `EntityManager`, `@Entity`, `@OneToMany`... mô tả cách ánh xạ và thao tác.
- **Hibernate**: implementation phổ biến nhất. Các bản khác: EclipseLink, OpenJPA.
- **Spring Data JPA**: sinh repository, sinh query từ tên method, phân trang.

```mermaid
flowchart TB
  SD[Spring Data JPA<br/>JpaRepository, derived query] --> JPA[JPA spec<br/>EntityManager, annotations]
  JPA --> HB[Hibernate<br/>implementation]
  HB --> JDBC[JDBC + driver]
```

Từ Spring Boot 3, package là `jakarta.persistence.*`; code cũ dùng `javax.persistence.*` không biên dịch được trên Boot 3+.

Chức năng chính của JPA/Hibernate:

- **ORM**: ánh xạ entity với bảng.
- **JPQL**: truy vấn trên entity, Hibernate dịch sang SQL của DB đang dùng (chi tiết ở [bài 5 của cụm](/posts/orm-va-jpa-phan-2)).
- **Tự tạo bảng** (`spring.jpa.hibernate.ddl-auto`): tiện khi học, **không dùng `update`/`create` ở production** (xem mục 3.7).
- **Tối ưu hiệu năng**: cache cấp 1 (persistence context — vùng nhớ Hibernate giữ các entity đã load trong một transaction), cache cấp 2, lazy loading, batch, dirty checking (tự phát hiện field đổi để sinh UPDATE).
- **Tích hợp Spring**: transaction khai báo, repository, exception translation.

## 3. Thực hành cơ bản

**Ý chính:** cần hai dependency, một entity, một interface repository và một service có `@Transactional`. Dễ sai ở: chiến lược id, kích thước pool, quản lý schema, `equals`/`hashCode`.

### 3.1. Cài đặt

**Ý chính:** thêm starter Spring Data JPA và driver MySQL, khai báo datasource trong `application.yml`; Spring Boot tự suy ra driver class và (từ Hibernate 6) cả dialect.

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
Từ Hibernate 6 (Spring Boot 3), dialect (biến thể SQL của từng DB) được suy ra từ metadata của JDBC connection. `MySQL8Dialect` đã deprecated, gộp vào `MySQLDialect`. Dòng `spring.jpa.database-platform=org.hibernate.dialect.MySQL8Dialect` trong hướng dẫn cũ chỉ sinh cảnh báo deprecation trên Boot 3, xoá đi là được.
:::

### 3.2. Định nghĩa entity

**Ý chính:** entity là class có `@Entity`, `@Id` và constructor không tham số. Ba lựa chọn quan trọng nhất: chiến lược sinh id, enum lưu bằng `STRING`, và không dùng Lombok `@Data`.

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

| Annotation / quy tắc | Ý nghĩa |
| --- | --- |
| `@Entity` | Class do JPA quản lý |
| `@Id` | Primary key, **bắt buộc** |
| `@Table` | Tên bảng; bỏ trống thì Spring Boot đổi `CourseCategory` thành `course_category` |
| `@Transient` | Field không lưu xuống DB |
| Constructor không tham số | Hibernate tạo object bằng reflection khi đọc DB. `protected` là đủ và tốt hơn `public`, vì ngăn code khác tạo object rỗng |
| Không `final` (class và method) | Hibernate tạo proxy (subclass) cho lazy loading |

:::tradeoff[Chiến lược sinh id trong JPA: `IDENTITY` vs `SEQUENCE` vs `UUID`]{level=mid}
Slide nói `@GeneratedValue` "để xác định trường tự động tăng"; chính xác là nó **chọn chiến lược sinh id**:

- `IDENTITY`: auto-increment của DB, phổ biến với MySQL. Hibernate phải INSERT ngay để biết id, nên **tắt JDBC batch insert**.
- `SEQUENCE`: sequence của DB (PostgreSQL, Oracle). Hibernate lấy trước một khối id (pooled optimizer, `allocationSize=50`) nên batch được. Tốt nhất khi DB hỗ trợ. MySQL không có sequence, Hibernate giả lập bằng bảng, chậm.
- `UUID`: id sinh ở ứng dụng. UUID v4 ngẫu nhiên làm phân mảnh B-tree index của InnoDB; dùng loại có thứ tự thời gian (UUID v7).
:::

:::pitfall[`EnumType.ORDINAL` làm sai dữ liệu cũ khi chèn thêm hằng enum]{level=junior}
Dùng `@Enumerated(EnumType.STRING)` thay vì mặc định `ORDINAL`. Với `ORDINAL`, JPA lưu số thứ tự của hằng enum, nên chèn một giá trị vào giữa là dữ liệu cũ sai hết.
:::

:::pitfall[Lombok `@Data` trên entity gây query ngầm và `StackOverflowError`]{level=mid}
`toString`/`hashCode` do `@Data` sinh ra duyệt cả quan hệ lazy, gây query ngoài ý muốn, `LazyInitializationException`, hoặc `StackOverflowError` với quan hệ hai chiều.
:::

:::pitfall[`hashCode` dựa trên id tự sinh làm entity "biến mất" khỏi `HashSet`]{level=senior}
Id là `null` trước khi persist, nên `hashCode` theo id đổi sau khi lưu và object "biến mất" khỏi `HashSet`. Cách an toàn: natural key bất biến nếu có, hoặc so sánh theo id nhưng `hashCode` trả hằng số theo class (mục 3.8).
:::

### 3.3. Định nghĩa repository

**Ý chính:** khai báo interface kế thừa `JpaRepository<Entity, KiểuId>`; Spring Data sinh implementation lúc khởi động và sinh query từ tên method (derived query).

```java
public interface CourseRepository extends JpaRepository<Course, Long> {

    List<Course> findByStatus(CourseStatus status);

    Optional<Course> findByTitleIgnoreCase(String title);

    Page<Course> findByTeacherId(Long teacherId, Pageable pageable);

    boolean existsByTitle(String title);
}
```

- Implementation là một proxy dựa trên `SimpleJpaRepository`, có sẵn `save`, `findById`, `findAll`, `deleteById`, phân trang, sắp xếp.
- **Derived query**: Spring Data phân tích tên như `findByStatus` thành JPQL.
- Slide bảo đánh dấu `@Repository`; với interface kế thừa `JpaRepository` thì **không cần** (Spring Data tự phát hiện, exception translation có sẵn). `@Repository` chỉ cần cho class DAO tự viết.
- `save()` gọi `persist` khi entity được coi là mới (thường là id `null`), ngược lại gọi `merge`, tức copy **toàn bộ** state lên dòng DB. Bind form thẳng vào entity rồi `save()` là cột nào không có trên form thành `null`.

:::pitfall[Derived query `deleteBy...` load từng entity rồi xoá từng câu]{level=mid}
`deleteByStatus(...)` (hay `removeBy...`) **SELECT các entity khớp rồi gọi `remove` cho từng cái**, để cascade và lifecycle callback vẫn chạy. Xoá 10.000 dòng = 1 SELECT + 10.000 DELETE, và method phải chạy trong `@Transactional`. Muốn một câu `DELETE ... WHERE` thì dùng `@Modifying @Query` (đổi lại bỏ qua cascade và persistence context; chi tiết ở [bài 5 của cụm ORM](/posts/orm-va-jpa-phan-2)).
:::

:::tradeoff[`findById` vs `getReferenceById`]{level=mid}
- `findById(id)`: SELECT ngay (hoặc lấy từ persistence context), trả `Optional`, biết chắc dòng tồn tại. Dùng khi cần dữ liệu hoặc cần trả 404 rõ ràng.
- `getReferenceById(id)` (tên cũ `getOne`/`getById`, đã deprecated): trả **proxy** chỉ chứa id, không SELECT. Hợp khi chỉ cần gán khoá ngoại: `course.setTeacher(teacherRepository.getReferenceById(teacherId))`. Nhược điểm: id không tồn tại thì lỗi lộ muộn, là `EntityNotFoundException` khi chạm field của proxy hoặc vi phạm FK lúc INSERT.
- Quy tắc: cần dữ liệu hoặc báo lỗi sớm thì `findById`; chỉ cần tham chiếu để ghi FK thì `getReferenceById`.
:::

### 3.4. Định nghĩa service

**Ý chính:** service chứa nghiệp vụ và ranh giới transaction (`@Transactional`), nhận dependency qua constructor.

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

Slide dùng `@Autowired` trên field; nên dùng **constructor injection**: field `final` được, không có trạng thái "chưa inject", test không cần Spring, class quá nhiều dependency lộ ngay ở constructor. Có một constructor thì không cần `@Autowired`. Xem [IoC và Dependency Injection](/posts/ioc-va-dependency-injection).

### 3.5. Các tầng: Controller, DTO, Service, Repository, Entity

**Ý chính:** DTO đi giữa Client, Controller và Service; entity đi giữa Service, Repository và DB. Service là nơi duy nhất thấy cả hai, nên map entity sang DTO ở đây, khi transaction còn mở.

| Thành phần | Việc của nó | Làm việc với |
| --- | --- | --- |
| **Controller** | Nhận HTTP request, map endpoint (`@GetMapping`...), validate input, gọi service, trả response. Không chứa nghiệp vụ. | DTO |
| **DTO** (Data Transfer Object) | Chở dữ liệu giữa client và server, giữa controller và service. Chỉ chứa field use case cần, để **không lộ field nhạy cảm** của entity (mật khẩu, trạng thái nội bộ). | Controller, Service |
| **Service** | Nghiệp vụ, ranh giới transaction, gọi repository, chuyển entity ↔ DTO. | DTO ở trên, entity ở dưới |
| **Repository** | Truy vấn và thay đổi dữ liệu. | Entity |
| **Entity** | Class ánh xạ một bảng. | Repository, ORM |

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
- **Ở service**: controller không cầm entity, quan hệ LAZY được đọc khi transaction còn mở nên không có `LazyInitializationException`, tắt được `open-in-view`. Đổi lại service trả kiểu gắn với API (`CourseResponse`); khi một service phục vụ nhiều loại client thì thêm DTO nội bộ hoặc mapper (MapStruct).
- **Ở controller**: service "sạch", trả entity, nhưng controller đọc quan hệ LAZY sau khi transaction đóng, nên phải fetch trước mọi thứ hoặc bật open-in-view (giữ connection suốt request).
- Mặc định của mình: service nhận và trả DTO; màn hình chỉ đọc thì query thẳng ra DTO projection.
:::

Vì sao không trả thẳng entity (lộ `password`, vòng lặp JSON với quan hệ hai chiều, lỗi proxy LAZY) có ví dụ chạy thật ở [bài 3 của cụm](/posts/jpa-anh-xa-e-learning-va-json). Cấu trúc package của một dự án hoàn chỉnh ở [Thiết kế REST API với Spring Boot](/posts/thiet-ke-rest-api-spring-boot) (mục 4.1).

### 3.6. Connection pool: cấu hình HikariCP

**Ý chính:** Spring giữ connection **suốt cả transaction**, không chỉ lúc chạy SQL. Vì vậy transaction ngắn quan trọng hơn pool lớn, và pool lớn không làm DB nhanh hơn.

- Spring lấy connection khi transaction bắt đầu (hoặc khi repository query ngoài transaction), trả lại khi transaction kết thúc.
- DB chỉ chạy song song thật cỡ số core CPU (cộng thời gian chờ đĩa); vượt quá thì các connection chỉ tranh CPU, lock, bộ nhớ.
- Kích thước pool là cho **toàn hệ thống**, phải chia cho số instance ứng dụng.

::::deep[Bảng tham số HikariCP, công thức chọn kích thước và metric cần xem]
| Tham số (`spring.datasource.hikari.*`) | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `maximum-pool-size` | 10 | Số connection tối đa, gồm cả connection đang rảnh |
| `minimum-idle` | bằng `maximum-pool-size` | HikariCP khuyên để mặc định: pool kích thước cố định |
| `connection-timeout` | 30000 ms | Chờ lấy connection quá lâu thì ném `SQLTransientConnectionException` |
| `max-lifetime` | 1800000 ms (30 phút) | Đóng và thay connection cũ; nên ngắn hơn timeout phía DB hoặc proxy/firewall vài phút |

Công thức khởi điểm của HikariCP: `connections = core_count * 2 + effective_spindle_count`. DB 8 core chạy SSD thì khoảng 16-20 connection cho toàn hệ thống. 10 pod, mỗi pod pool 20 là 200 connection tới cùng một DB, vượt `max_connections` mặc định của MySQL (151).

Trước khi tăng pool, xem metric `hikaricp.connections.pending` và `hikaricp.connections.acquire` (Micrometer qua Actuator) để biết request có thực sự đang chờ connection không.
::::

:::pitfall[Gọi API bên ngoài trong `@Transactional` giữ connection và làm cạn pool]{level=senior}
Method `@Transactional` gọi dịch vụ thanh toán qua HTTP mất 2 giây sẽ giữ một connection suốt 2 giây, dù không chạy SQL. Pool 10 thì 10 request đồng thời là đủ: request thứ 11 chờ rồi ném `SQLTransientConnectionException: ... Connection is not available, request timed out after 30000ms`. Spring mở connection ngay khi vào method (để tắt autocommit), không đợi câu SQL đầu tiên. Cách sửa: gọi bên ngoài **trước hoặc sau** transaction, và luôn đặt timeout cho HTTP client.
:::

### 3.7. Quản lý schema: Flyway thay vì `ddl-auto`

**Ý chính:** production dùng migration có version (Flyway/Liquibase): mỗi thay đổi schema là một file SQL đánh số, review như code, chạy đúng một lần mỗi môi trường. Hibernate chỉ đặt `ddl-auto=validate`.

- `ddl-auto` có các giá trị `none`, `validate`, `update`, `create`, `create-drop`. Spring Boot mặc định `create-drop` với DB nhúng (H2) khi không có Flyway/Liquibase, và `none` với DB thật.
- Flyway ghi lịch sử vào bảng `flyway_schema_history`, kèm checksum (mã kiểm tra nội dung) của từng file.
- Thêm `org.flywaydb:flyway-core` (MySQL thêm `flyway-mysql`); Spring Boot chạy migration lúc khởi động, **trước** khi Hibernate `validate`.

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
- `ddl-auto=update`: không viết SQL, nhưng không xoá hay đổi tên cột (đổi tên field thành thêm cột mới, dữ liệu kẹt ở cột cũ), không migrate dữ liệu, không lịch sử, không review được, schema lệch giữa các môi trường. Chỉ hợp khi prototype.
- Flyway: file SQL thuần, đọc là hiểu. Rollback phải viết migration mới (undo migration là tính năng trả phí).
- Liquibase: changelog XML/YAML/SQL, rollback khai báo, sinh SQL cho nhiều DB; mạnh hơn nhưng phức tạp hơn.
:::

:::pitfall[Sửa file migration đã chạy khiến app không khởi động được]{level=mid}
Sửa `V1__create_courses.sql` sau khi nó đã chạy thì lần khởi động sau Flyway báo `Validate failed: Migrations have failed validation` (checksum mismatch) và app dừng. Migration đã chạy là bất biến: muốn đổi thì tạo file mới `V3__...`. Chỉ dùng `flyway repair` khi hiểu rõ mình làm gì (ví dụ sửa comment trong file).
:::

### 3.8. `equals` và `hashCode` cho entity

**Ý chính:** entity hay nằm trong `Set`, nên `equals`/`hashCode` phải đúng ở mọi trạng thái: trước persist (id `null`), sau persist, và khi là proxy. Có natural key bất biến thì dùng nó; chỉ có id tự sinh thì `equals` theo id, `hashCode` hằng số.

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

- Hai entity transient (id `null`) chỉ bằng nhau khi là cùng một object.
- Natural key bất biến (ISBN, mã khoá học do nghiệp vụ cấp, email không cho đổi) tốt hơn cách trên, dùng cho cả `equals` và `hashCode`.

::::deep[Vì sao `hashCode` hằng số chấp nhận được, và bẫy proxy trong `equals`]
`hashCode` hằng số nên object không "lạc" bucket khi id được gán sau persist. Đổi lại mọi entity cùng class rơi vào cùng bucket, `HashSet` lớn thành tìm tuyến tính; chấp nhận được vì collection entity trong bộ nhớ thường nhỏ. Dùng `Course.class.hashCode()` thay vì `getClass().hashCode()`, vì class của proxy khác class entity.

:::pitfall[Đọc field trực tiếp của Hibernate proxy trong `equals` luôn ra `null`]{level=senior}
Với quan hệ lazy, `course.getTeacher()` trả về một **proxy** (subclass do Hibernate sinh) mà field bên trong chưa được gán; chỉ khi gọi method thì proxy mới chuyển tới object thật. Nên `id.equals(other.id)` đọc field `id` của proxy, luôn `null`, so sánh sai. Đọc qua getter `other.getId()` (Hibernate trả id của proxy không cần query), và kiểm tra kiểu bằng `instanceof` thay vì `getClass() != o.getClass()`.
:::
::::

## Bài tập

Các bài tập của ba buổi ORM đều xây trên pet project **E-Learning** (một bản khoá học khác dùng đề **quản lý khách sạn** với Hotel, Room, Employee; cách làm giống hệt). Đề đầy đủ ở bài [Pet project thực hành](/posts/pet-project-thuc-hanh).

### Bài 1: Tạo entity cho các bảng

**Yêu cầu (diễn đạt lại):** với mỗi bảng trong thiết kế database của pet project, tạo một entity tương ứng.

::::deep[Lời giải Bài 1: danh sách entity và entity `Teacher`]
Theo schema E-Learning của khoá (dựng lại đầy đủ ở [bài 3 của cụm](/posts/jpa-anh-xa-e-learning-va-json)), tạo `User`, `FullName`, `Admin`, `Teacher`, `Course`, `Chapter`, `Lesson`, `UserCourse`, `UserCourseLesson`, `Address`.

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
::::

### Bài 2: Repository cho từng entity

**Yêu cầu (diễn đạt lại):** tạo một repository interface cho mỗi entity.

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

### Bài 3: Thay dữ liệu giả trong API bằng dữ liệu thật (CRUD)

**Yêu cầu (diễn đạt lại):** các endpoint đã định nghĩa ở bài REST (đang trả lại input) giờ phải đọc ghi database thật. Bản khoá học thứ hai yêu cầu tương tự: CRUD đầy đủ cho từng thực thể chính (khách sạn, phòng, nhân viên...).

::::deep[Lời giải Bài 3: `CourseService` với CRUD]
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

Điểm đáng chú ý:

- `update` không gọi `save` (dirty checking).
- `create` dùng `getReferenceById` để khỏi tốn một SELECT.
- `search` có phân trang ngay từ đầu.
- Lỗi không tìm thấy được ném ra để `@RestControllerAdvice` chuyển thành 404.
- `CourseResponse.from` đọc `course.getTeacher().getName()` trong `search` sẽ gây N+1, nên bật `default_batch_fetch_size` hoặc dùng projection (xem [bài 4 của cụm](/posts/jpa-persistence-context-va-n-plus-1)).
::::

## Ghi nhớ

- Giải thích được JPA, Hibernate và Spring Data JPA mỗi cái đứng ở tầng nào.
- Biết vì sao `IDENTITY` làm mất batch insert và khi nào chọn `SEQUENCE` hay UUID v7.
- Giải thích được vì sao pool lớn không làm DB nhanh hơn, và vì sao gọi HTTP trong `@Transactional` làm cạn pool.
- Biết vì sao production dùng Flyway + `validate`, và chuyện gì xảy ra khi sửa migration đã chạy.
- Viết được `equals`/`hashCode` an toàn cho entity chỉ có id tự sinh.

## Câu hỏi phỏng vấn

### Junior

:::interview[JPA và Hibernate khác nhau thế nào?]{level=junior}
**JPA là đặc tả, Hibernate là một implementation của đặc tả đó.**

JPA (Jakarta Persistence) là bộ interface và annotation định nghĩa cách ánh xạ object với bảng. Hibernate cài đặt nó và có thêm tính năng riêng. Code viết theo API JPA có thể đổi sang implementation khác như EclipseLink. Spring Data JPA là lớp trên cùng, sinh repository.
:::

:::interview[Vì sao entity cần constructor không tham số?]{level=junior}
**Vì Hibernate tạo object bằng reflection khi đọc từ DB rồi mới gán field.**

Constructor có thể là `protected` để code bên ngoài không tạo được object rỗng. Hibernate cũng tạo proxy (subclass) cho lazy loading, nên class không được `final`.
:::

:::interview[Vì sao không nên dùng `ddl-auto=update` ở production?]{level=junior}
**Vì nó không xoá hay đổi tên cột, không migrate dữ liệu, không có lịch sử và không review được.**

Đổi tên field chỉ thêm cột mới, dữ liệu nằm lại ở cột cũ; schema các môi trường có thể lệch nhau. Production dùng migration có version (Flyway, Liquibase) chạy lúc deploy, còn Hibernate đặt `ddl-auto=validate` để chỉ kiểm tra entity khớp schema.
:::

### Mid

:::interview[Derived query là gì? Khi nào nên chuyển sang `@Query`?]{level=mid}
**Derived query là query Spring Data sinh từ tên method; chuyển sang `@Query` khi tên quá dài hoặc cần thứ tên method không diễn đạt được.**

Spring Data phân tích tên như `findByStatusAndTeacherId` thành JPQL lúc khởi động (sai tên field là app không khởi động, nên lỗi lộ sớm). Hợp với một hai điều kiện. Chuyển sang `@Query` khi cần join hoặc fetch join, DTO projection, bulk update/delete, hoặc tính năng riêng của DB (native query). Điều kiện lọc động thì dùng Specification hoặc Querydsl.
:::

:::interview[`findById` và `getReferenceById` khác nhau thế nào?]{level=mid}
**`findById` SELECT ngay và trả `Optional`; `getReferenceById` trả proxy chỉ có id, không query.**

`findById` (hoặc lấy từ persistence context) cho biết chắc dòng tồn tại. `getReferenceById` dùng khi chỉ cần gán khoá ngoại để tiết kiệm một SELECT. Nếu id không tồn tại, lỗi chỉ xuất hiện khi chạm field của proxy (`EntityNotFoundException`) hoặc khi INSERT vi phạm FK.
:::

:::interview[Connection pool là gì? Pool 10 connection phục vụ được bao nhiêu request?]{level=mid}
**Pool giữ sẵn connection đã mở để dùng lại; số request phục vụ được phụ thuộc thời gian mỗi transaction giữ connection, không chỉ con số 10.**

Pool tránh chi phí mở TCP + đăng nhập cho mỗi request. Tối đa 10 transaction giữ connection cùng lúc; request khác chờ tới `connection-timeout`. Theo định luật Little, mỗi transaction giữ 20 ms thì 10 connection phục vụ khoảng 500 transaction/giây. Vì vậy giữ transaction ngắn quan trọng hơn tăng pool, và pool lớn quá làm DB quá tải.
:::

:::interview[Hibernate, JdbcTemplate và MyBatis khác nhau thế nào? Khi nào chọn cái nào?]{level=mid}
**Hibernate/JPA là ORM: bạn làm việc với entity, framework sinh SQL, theo dõi thay đổi và quản lý quan hệ. JdbcTemplate và MyBatis là SQL mapper: bạn tự viết SQL, framework chỉ bind tham số và map kết quả sang object.**

| | Hibernate / JPA | MyBatis | JdbcTemplate |
| --- | --- | --- | --- |
| Ai viết SQL | framework (JPQL, derived query) | bạn, trong XML hoặc annotation | bạn, trong code Java |
| Dirty checking, cascade, lazy loading | có | không | không |
| Rủi ro chính | SQL ngầm: N+1, flush bất ngờ | SQL dài, phải tự bảo trì | nhiều code lặp |
| Hợp với | CRUD, domain model nhiều quy tắc | truy vấn phức tạp, báo cáo, schema có sẵn | vài câu đơn giản, batch |

Trong một dự án Spring Boot mình thường dùng JPA cho phần ghi theo aggregate. Truy vấn đọc phức tạp (báo cáo, window function) đi bằng native query, JdbcTemplate hoặc jOOQ. Cả ba đều chống SQL injection như nhau nếu dùng bind parameter; khác nhau ở chỗ bạn nhìn thấy SQL rõ đến đâu.
:::

:::interview[Insert 1 nghìn hay 1 triệu dòng thế nào cho nhanh?]{level=mid}
**Giảm số round trip và số lần commit: gộp nhiều dòng vào một câu hoặc dùng JDBC batch, commit theo lô; tới hàng triệu dòng thì dùng công cụ nạp hàng loạt của DB.**

- Nghìn dòng: `JdbcTemplate.batchUpdate`, hoặc Hibernate `hibernate.jdbc.batch_size` (id không dùng IDENTITY, `flush()` + `clear()` sau mỗi lô). Gói trong một transaction, đừng commit từng dòng.
- MySQL Connector/J chỉ thật sự gộp khi bật `rewriteBatchedStatements=true`: driver viết lại thành `INSERT ... VALUES (...), (...)`. Thiếu cờ này, batch vẫn gửi từng câu. Driver PostgreSQL có `reWriteBatchedInserts=true` tương tự.
- Triệu dòng: `COPY ... FROM STDIN` (PostgreSQL, qua `CopyManager`) hoặc `LOAD DATA INFILE` (MySQL), nhanh hơn INSERT nhiều lần. Nạp vào bảng mới thì có thể tạo index sau khi nạp.
- Chia lô vài nghìn dòng để transaction không quá lớn (undo/WAL, lock giữ lâu, replication lag).
:::

### Senior

:::interview[Vì sao GenerationType.IDENTITY làm mất batch insert? Bạn chọn chiến lược id nào?]{level=senior}
**Vì id chỉ có sau khi INSERT chạy, mà Hibernate cần id ngay lúc persist, nên phải INSERT từng câu.**

Hibernate cần id để đưa entity vào persistence context. SEQUENCE với pooled optimizer lấy trước một khối id nên batch được; đó là lựa chọn tốt nhất trên PostgreSQL/Oracle. Trên MySQL thường vẫn dùng IDENTITY và chấp nhận, hoặc sinh id ở ứng dụng có thứ tự thời gian (UUID v7, Snowflake) để không phân mảnh index, kèm `Persistable` để `save` không SELECT thừa.
:::

:::interview[Bạn cài đặt `equals`/`hashCode` cho entity JPA thế nào?]{level=senior}
**Ưu tiên natural key bất biến; nếu chỉ có id tự sinh thì `equals` theo id khác `null`, `hashCode` hằng số theo class.**

`equals` trả `true` khi cùng object, hoặc khi id khác `null` và bằng id của object kia. Đọc qua getter vì proxy có field rỗng, kiểm tra kiểu bằng `instanceof` vì proxy là subclass. `hashCode` hằng số để không đổi khi id được gán sau persist. Không dùng Lombok `@Data`/`@EqualsAndHashCode` mặc định vì nó dùng mọi field, kể cả quan hệ lazy.
:::

:::interview[Đổi tên một cột trên bảng lớn mà không downtime thế nào?]{level=senior}
**Dùng expand/contract qua nhiều release, vì khi rolling deploy hai phiên bản code chạy cùng lúc nên schema phải hợp với cả hai.**

1. Migration thêm cột mới.
2. Code ghi cả hai cột.
3. Backfill dữ liệu cũ theo lô nhỏ để không khoá bảng lâu.
4. Code đọc cột mới.
5. Ngừng ghi cột cũ.
6. Migration xoá cột cũ ở release sau.

Với MySQL, kiểm tra `ALTER TABLE` có chạy online (`ALGORITHM=INSTANT/INPLACE`) không, hoặc dùng gh-ost/pt-online-schema-change cho bảng rất lớn.
:::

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

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
