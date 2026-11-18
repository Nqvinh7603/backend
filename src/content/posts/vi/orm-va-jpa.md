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

Hầu hết backend Java đều đọc ghi database qua JPA/Hibernate. Viết `repository.save(entity)` thì dễ, nhưng để dùng đúng trên production cần hiểu các tầng bên dưới: JDBC và driver, connection pool, đặc tả JPA, Hibernate, và cách Spring Data sinh repository từ một interface.

Đây là bài 1 của cụm ORM và JPA: vấn đề ORM giải quyết, các thuật ngữ, cài đặt, định nghĩa entity, repository và service, rồi những thứ hay gây sự cố thật: kích thước connection pool, quản lý schema bằng Flyway thay vì `ddl-auto`, `equals`/`hashCode` của entity. Chỉ cần biết Java và SQL cơ bản (xem cụm [Database](/posts/database)). Quan hệ giữa các entity, persistence context và N+1 nằm ở [bài 2](/posts/jpa-quan-he-va-persistence-context); JPQL, `@Transactional` và locking ở [bài 3](/posts/orm-va-jpa-phan-2).

## 1. Đặt vấn đề: vì sao cần database

Giả sử ứng dụng quản lý khách sạn (hoặc khoá học) lưu mọi thứ trong `ArrayList`: danh sách phòng, nhân viên, khách. Chạy được, nhưng:

- **Mất dữ liệu** khi ứng dụng crash hoặc restart, vì RAM là bộ nhớ tạm.
- **Giới hạn dung lượng**: RAM nhỏ và đắt hơn ổ đĩa nhiều.
- **Không mở rộng được**: dữ liệu nằm trong một tiến trình trên một máy. Chạy hai instance sau load balancer thì mỗi instance có một bản dữ liệu riêng, không đồng bộ.
- Còn thiếu thứ quan trọng không kém: **truy cập đồng thời an toàn** (transaction, khoá) và **truy vấn linh hoạt** (lọc, join, tổng hợp).

Giải pháp: dùng database. Kiến trúc cơ bản:

```mermaid
flowchart LR
  A[Spring Boot app] --> R[Repository / JPA]
  R --> H[Hibernate]
  H --> J[JDBC API]
  J --> D[Database driver<br/>mysql-connector-j]
  D -->|giao thức mạng của MySQL| DB[(MySQL)]
```

## 2. Thuật ngữ

### 2.1. Database driver và JDBC

Để nói chuyện với database cần một thành phần lo: **giao thức** mạng riêng của từng DB, **bảo mật** (xác thực, TLS), **xử lý lỗi** (mã lỗi, mất kết nối) và **hiệu năng** (prepared statement, nén, batch). Thành phần đó là **database driver**.

Trong Java, **JDBC** là bộ interface chuẩn (`Connection`, `PreparedStatement`, `ResultSet`); mỗi DB cung cấp một driver hiện thực JDBC (`mysql-connector-j`, `postgresql`). Nhờ vậy code phía trên không phụ thuộc DB cụ thể.

Một thành phần nữa slide không nhắc nhưng luôn có trong production: **connection pool** (Spring Boot mặc định dùng **HikariCP**). Mở một kết nối TCP + xác thực tới DB tốn vài ms đến vài chục ms, nên pool giữ sẵn một số kết nối để tái sử dụng. Kích thước pool là tham số quan trọng: quá nhỏ thì request phải chờ, quá lớn thì DB quá tải vì quá nhiều kết nối đồng thời.

Viết JDBC thuần trông như thế này, và đây chính là lý do ORM ra đời:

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

Database quan hệ tổ chức dữ liệu theo **bảng, dòng, khoá ngoại**. Java tổ chức theo **class, object, tham chiếu**. Hai mô hình này không khớp nhau (gọi là *object-relational impedance mismatch*):

| Java | Relational |
| --- | --- |
| Object có identity (`==`) và equality (`equals`) | Dòng định danh bằng primary key |
| Tham chiếu `course.getTeacher()` | Khoá ngoại `teacher_id` + JOIN |
| Collection `teacher.getCourses()` | Không có, phải query ngược theo FK |
| Kế thừa | Không có khái niệm kế thừa |
| Duyệt đồ thị object tự do | Mỗi lần "đi" là một truy vấn |

**ORM (Object-Relational Mapping)** là kỹ thuật chuyển đổi tự động giữa object Java và dòng trong bảng, theo cả hai chiều.

### 2.3. JPA và Hibernate

Không có ORM thì với mỗi truy vấn ta phải tự viết SQL, tự map `ResultSet` sang object, tự quản lý kết nối, và lặp lại hàng trăm lần.

- **JPA** (Java Persistence API, nay là **Jakarta Persistence**) là **đặc tả**: một bộ interface và annotation (`EntityManager`, `@Entity`, `@OneToMany`...) mô tả cách ánh xạ object với bảng và cách thao tác chúng. JPA không tự chạy được.
- **Hibernate** là **implementation** phổ biến nhất của JPA, và là mặc định trong Spring Boot. Các implementation khác: EclipseLink, OpenJPA.
- **Spring Data JPA** là lớp nằm trên JPA: sinh repository từ interface, sinh query từ tên method, hỗ trợ phân trang.

```mermaid
flowchart TB
  SD[Spring Data JPA<br/>JpaRepository, derived query] --> JPA[JPA spec<br/>EntityManager, annotations]
  JPA --> HB[Hibernate<br/>implementation]
  HB --> JDBC[JDBC + driver]
```

Lưu ý phiên bản: từ Spring Boot 3, package là `jakarta.persistence.*`, không còn `javax.persistence.*`. Tài liệu hoặc code cũ dùng `javax` sẽ không biên dịch được trên Boot 3+.

Các chức năng chính của JPA/Hibernate:

- **ORM**: ánh xạ entity với bảng.
- **JPQL**: ngôn ngữ truy vấn trên entity, Hibernate dịch sang SQL của DB đang dùng (chi tiết ở [bài 5 của cụm](/posts/orm-va-jpa-phan-2)).
- **Tự tạo bảng** từ entity (`spring.jpa.hibernate.ddl-auto`). Tiện khi học, nhưng **không dùng `update` hay `create` ở production**: nó không xoá cột, không migrate dữ liệu, không review được. Production dùng **Flyway** hoặc **Liquibase** và đặt `ddl-auto=validate`.
- **Tối ưu hiệu năng**: cache cấp 1 (persistence context), cache cấp 2, lazy loading, batch, dirty checking.
- **Tích hợp với Spring**: transaction khai báo, repository, exception translation.

## 3. Thực hành cơ bản

### 3.1. Cài đặt

Hai dependency: Spring Data JPA starter và driver MySQL.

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

Cấu hình datasource (URL, username, password) trong `application.yml`:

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

`driver-class-name` thường không cần khai báo: Spring Boot tự suy ra từ URL.

:::til[Hibernate 6 tự nhận diện dialect, không cần khai báo `hibernate.dialect`]{level=junior}
Từ Hibernate 6 (Spring Boot 3), dialect được suy ra từ metadata của JDBC connection. Các class như `MySQL8Dialect` đã deprecated và gộp vào `MySQLDialect`. Hướng dẫn cũ vẫn bảo khai báo `spring.jpa.database-platform=org.hibernate.dialect.MySQL8Dialect`; trên Boot 3 dòng đó chỉ sinh cảnh báo deprecation lúc khởi động, xoá đi là được.
:::

### 3.2. Định nghĩa entity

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

Các annotation slide nêu, kèm chi tiết bổ sung:

- `@Entity`: đánh dấu class là entity được JPA quản lý.
- `@Id`: primary key. Mọi entity **bắt buộc** có id.
- **Constructor không tham số**: Hibernate dùng reflection để tạo object khi đọc từ DB. Không cần `public`, `protected` là đủ và tốt hơn vì ngăn code khác tạo object rỗng.

:::tradeoff[Chiến lược sinh id trong JPA: `IDENTITY` vs `SEQUENCE` vs `UUID`]{level=mid}
`@GeneratedValue`: slide nói "để xác định trường tự động tăng", nhưng chính xác là **chọn chiến lược sinh id**:

- `IDENTITY`: dùng auto-increment của DB. Phổ biến với MySQL. Nhược điểm: Hibernate phải INSERT ngay để biết id, nên **tắt JDBC batch insert**.
- `SEQUENCE`: dùng sequence (PostgreSQL, Oracle). Hibernate lấy trước một khối id (pooled optimizer, `allocationSize=50`) nên batch insert được. Đây là lựa chọn tốt nhất khi DB hỗ trợ. MySQL không có sequence, Hibernate sẽ giả lập bằng bảng, chậm.
- `UUID`: id sinh ở ứng dụng. UUID v4 ngẫu nhiên làm phân mảnh B-tree index của InnoDB; nếu dùng UUID hãy chọn loại có thứ tự thời gian (UUID v7).
:::

- `@Table`: tên bảng. Không khai báo thì Hibernate tự suy từ tên class (Spring Boot đổi `CourseCategory` thành `course_category`).
- `@Transient`: field không lưu xuống DB.

:::pitfall[`EnumType.ORDINAL` làm sai dữ liệu cũ khi chèn thêm hằng enum]{level=junior}
`@Enumerated(EnumType.STRING)`: nên dùng thay vì mặc định `ORDINAL`; với `ORDINAL`, JPA lưu số thứ tự của hằng enum, nên chèn thêm một giá trị enum vào giữa là dữ liệu cũ sai hết.
:::

Thêm vài quy tắc không có trong slide nhưng gây bug thật:

- **Class entity và method không nên `final`**: Hibernate tạo proxy (subclass) cho lazy loading.

:::pitfall[Lombok `@Data` trên entity gây query ngầm và `StackOverflowError`]{level=mid}
**Không dùng Lombok `@Data`** trên entity JPA: `toString`/`hashCode` sinh ra sẽ duyệt cả các quan hệ lazy, gây query ngoài ý muốn, `LazyInitializationException` hoặc `StackOverflowError` với quan hệ hai chiều.
:::

:::pitfall[`hashCode` dựa trên id tự sinh làm entity "biến mất" khỏi `HashSet`]{level=senior}
**`equals`/`hashCode`** của entity JPA: không dựa trên id tự sinh một cách ngây thơ (id là `null` trước khi persist, nên object đổi hashCode sau khi lưu và "biến mất" khỏi `HashSet`). Cách an toàn: dùng natural key bất biến nếu có, hoặc so sánh theo id nhưng cho `hashCode` trả hằng số theo class.
:::

### 3.3. Định nghĩa repository

```java
public interface CourseRepository extends JpaRepository<Course, Long> {

    List<Course> findByStatus(CourseStatus status);

    Optional<Course> findByTitleIgnoreCase(String title);

    Page<Course> findByTeacherId(Long teacherId, Pageable pageable);

    boolean existsByTitle(String title);
}
```

- Interface kế thừa `JpaRepository<Entity, KiểuId>`; Spring Data sinh implementation lúc khởi động (một proxy dựa trên `SimpleJpaRepository`).
- `JpaRepository` có sẵn `save`, `findById`, `findAll`, `deleteById`, phân trang và sắp xếp.
- Method đặt tên theo quy ước (**derived query**) như `findByStatus` được Spring Data phân tích và sinh JPQL.
- Slide bảo đánh dấu `@Repository`. Với interface kế thừa `JpaRepository` thì **không cần**: Spring Data tự phát hiện, và exception translation đã có sẵn. `@Repository` chỉ cần cho class DAO tự viết.

:::pitfall[Derived query `deleteBy...` load từng entity rồi xoá từng câu]{level=mid}
Spring Data hiện thực `deleteByStatus(...)` (hay `removeBy...`) bằng cách **SELECT các entity khớp điều kiện rồi gọi `remove` cho từng cái**, để cascade và lifecycle callback vẫn chạy. Xoá 10.000 dòng nghĩa là 1 câu SELECT + 10.000 câu DELETE, và method phải chạy trong `@Transactional`. Muốn một câu `DELETE ... WHERE` duy nhất thì dùng `@Modifying @Query` (đổi lại nó bỏ qua cascade và persistence context; chi tiết ở [bài 3 của cụm ORM](/posts/orm-va-jpa-phan-2)).
:::

:::tradeoff[`findById` vs `getReferenceById`]{level=mid}
- `findById(id)`: chạy SELECT ngay (hoặc lấy từ persistence context), trả `Optional`, biết chắc dòng có tồn tại. Dùng khi cần đọc dữ liệu hoặc cần trả 404 rõ ràng.
- `getReferenceById(id)` (tên cũ `getOne`/`getById`, đã deprecated): trả về một **proxy** chỉ chứa id, không SELECT. Hợp khi chỉ cần gán khoá ngoại, ví dụ `course.setTeacher(teacherRepository.getReferenceById(teacherId))`. Nhược điểm: nếu id không tồn tại, lỗi lộ ra muộn, là `EntityNotFoundException` khi chạm vào field của proxy hoặc vi phạm FK lúc INSERT.
- Quy tắc: cần dữ liệu hoặc cần báo lỗi sớm thì `findById`; chỉ cần tham chiếu để ghi FK thì `getReferenceById`.
:::

### 3.4. Định nghĩa service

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

Slide dùng `@Autowired` trên field. Cách được khuyến nghị là **constructor injection** như trên: field có thể `final`, không có trạng thái "chưa inject", dễ viết unit test không cần Spring, và class có quá nhiều dependency sẽ lộ ra ngay ở constructor. Với một constructor duy nhất, không cần `@Autowired`. Xem thêm [IoC và Dependency Injection](/posts/ioc-va-dependency-injection).

### 3.5. Các tầng: Controller, DTO, Service, Repository, Entity

Slide cuối phần thực hành chia ứng dụng thành năm thành phần, mỗi thành phần một việc:

| Thành phần | Việc của nó | Làm việc với |
| --- | --- | --- |
| **Controller** | Nhận HTTP request, map endpoint (`@GetMapping`...), validate input, gọi service, trả response. Không chứa nghiệp vụ. | DTO |
| **DTO** (Data Transfer Object) | Object chở dữ liệu giữa client và server, giữa controller và service. Chỉ chứa field mà use case cần, để **không lộ field nhạy cảm hoặc không cần thiết** của entity (mật khẩu, trạng thái nội bộ). | Controller, Service |
| **Service** | Logic nghiệp vụ, ranh giới transaction, gọi repository, chuyển entity thành DTO và ngược lại. | DTO ở phía trên, entity ở phía dưới |
| **Repository** | Truy vấn và thay đổi dữ liệu. | Entity |
| **Entity** | Class ánh xạ một bảng. | Repository, ORM |

Quy tắc quan trọng nhất là **DTO và entity đi qua những ranh giới khác nhau**:

```mermaid
flowchart LR
  C[Client] <-->|JSON = DTO| CT[Controller]
  CT <-->|DTO| SV[Service]
  SV <-->|Entity| RP[Repository]
  RP <-->|"Entity ↔ SQL (Hibernate)"| DB[(Database)]
```

DTO chỉ đi giữa Client, Controller và Service; entity chỉ đi giữa Service, Repository và DB, với ORM đứng giữa Repository và DB. Service là nơi duy nhất nhìn thấy cả hai, nên việc map entity sang DTO nằm ở đây, **khi transaction còn mở**:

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
Map ở **service**: controller không bao giờ cầm entity, mọi quan hệ LAZY được đọc khi transaction còn mở nên không gặp `LazyInitializationException`, và có thể tắt `open-in-view`. Đổi lại service trả về kiểu gắn với API (ví dụ `CourseResponse`), nên khi một service phục vụ nhiều kiểu client, người ta thêm một lớp DTO nội bộ hoặc dùng mapper (MapStruct). Map ở **controller**: service "sạch" hơn, trả entity, nhưng controller phải đọc quan hệ LAZY sau khi transaction đã đóng, nên buộc phải fetch trước mọi thứ cần dùng hoặc bật open-in-view (giữ connection suốt request). Mặc định của mình: service nhận và trả DTO; với màn hình chỉ đọc thì query thẳng ra DTO projection.
:::

Vì sao không trả thẳng entity (lộ `password`, vòng lặp JSON với quan hệ hai chiều, lỗi proxy LAZY) có ví dụ chạy thật ở [bài 3 của cụm](/posts/jpa-anh-xa-e-learning-va-json). Cấu trúc package và vai trò từng tầng trong một dự án Spring Boot hoàn chỉnh ở bài [Thiết kế REST API với Spring Boot](/posts/thiet-ke-rest-api-spring-boot) (mục 4.1).

### 3.6. Connection pool: cấu hình HikariCP

Mỗi câu SQL cần một connection. Spring lấy connection từ HikariCP khi transaction bắt đầu (hoặc khi repository chạy query ngoài transaction) và trả lại khi transaction kết thúc. Vì vậy **thời gian giữ connection bằng thời gian của cả transaction**, không phải thời gian chạy câu SQL.

| Tham số (`spring.datasource.hikari.*`) | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `maximum-pool-size` | 10 | Số connection tối đa, gồm cả connection đang rảnh |
| `minimum-idle` | bằng `maximum-pool-size` | HikariCP khuyên để mặc định: pool kích thước cố định |
| `connection-timeout` | 30000 ms | Chờ lấy connection quá lâu thì ném `SQLTransientConnectionException` |
| `max-lifetime` | 1800000 ms (30 phút) | Đóng và thay connection cũ; nên ngắn hơn timeout phía DB hoặc proxy/firewall vài phút |

Chọn kích thước: pool lớn **không** làm DB nhanh hơn. DB chỉ thực sự chạy song song cỡ số core CPU (cộng phần thời gian chờ đĩa); vượt quá đó các connection chỉ tranh nhau CPU, lock và bộ nhớ. Tài liệu HikariCP đưa công thức khởi điểm `connections = core_count * 2 + effective_spindle_count`, ví dụ DB 8 core chạy SSD thì khoảng 16-20 connection **cho toàn hệ thống**. Con số đó phải chia cho **số instance ứng dụng**: 10 pod, mỗi pod pool 20 là 200 connection tới cùng một DB, vượt `max_connections` mặc định của MySQL (151). Trước khi tăng pool, nhìn metric `hikaricp.connections.pending` và `hikaricp.connections.acquire` (Micrometer qua Actuator) để biết request có thực sự đang chờ connection hay không.

:::pitfall[Gọi API bên ngoài trong `@Transactional` giữ connection và làm cạn pool]{level=senior}
Một method `@Transactional` gọi dịch vụ thanh toán qua HTTP mất 2 giây sẽ giữ một connection DB suốt 2 giây đó, dù không chạy câu SQL nào. Với pool 10, chỉ cần 10 request đồng thời là request thứ 11 phải chờ, rồi ném `SQLTransientConnectionException: ... Connection is not available, request timed out after 30000ms`. Spring mở connection ngay khi vào method `@Transactional` (để tắt autocommit), không đợi tới câu SQL đầu tiên. Cách sửa: gọi bên ngoài **trước hoặc sau** transaction, để transaction chỉ bao quanh phần đọc ghi DB, và luôn đặt timeout cho HTTP client.
:::

### 3.7. Quản lý schema: Flyway thay vì `ddl-auto`

`spring.jpa.hibernate.ddl-auto` cho Hibernate tự sinh DDL từ entity. Các giá trị: `none`, `validate`, `update`, `create`, `create-drop`. Spring Boot mặc định `create-drop` với DB nhúng (H2) khi không có Flyway/Liquibase, và `none` với DB thật.

Production dùng **migration có version**: mỗi thay đổi schema là một file SQL đánh số, commit cùng code, review như code, chạy đúng một lần trên mỗi môi trường. Flyway ghi lịch sử vào bảng `flyway_schema_history` kèm checksum của từng file.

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

Thêm dependency `org.flywaydb:flyway-core` (với MySQL thêm `flyway-mysql`), Spring Boot tự chạy migration lúc khởi động, **trước** khi Hibernate `validate` schema.

:::tradeoff[`ddl-auto=update` vs Flyway vs Liquibase]{level=mid}
- `ddl-auto=update`: không phải viết SQL, nhưng không xoá hay đổi tên cột (đổi tên field thành thêm cột mới, dữ liệu kẹt ở cột cũ), không migrate dữ liệu, không có lịch sử, không review được, và schema có thể lệch giữa các môi trường. Chỉ hợp khi prototype.
- Flyway: file SQL thuần, đơn giản, đọc là hiểu. Rollback phải tự viết migration mới (undo migration là tính năng bản trả phí).
- Liquibase: changelog dạng XML/YAML/SQL, có rollback khai báo, sinh SQL cho nhiều loại DB; mạnh hơn nhưng phức tạp hơn.
- Đa số dự án Spring chọn Flyway + `ddl-auto=validate`: migration lo thay đổi, Hibernate chỉ kiểm tra entity khớp schema.
:::

:::pitfall[Sửa file migration đã chạy khiến app không khởi động được]{level=mid}
Flyway lưu checksum của mỗi migration đã chạy. Sửa nội dung `V1__create_courses.sql` sau khi nó đã chạy trên một môi trường thì lần khởi động sau Flyway báo `Validate failed: Migrations have failed validation` (checksum mismatch) và app dừng. Migration đã chạy là bất biến: muốn đổi gì thì tạo file mới `V3__...`. Chỉ dùng `flyway repair` khi hiểu rõ mình đang làm gì (ví dụ sửa comment trong file).
:::

### 3.8. `equals` và `hashCode` cho entity

Entity hay được bỏ vào `Set` (quan hệ `@ManyToMany`, `@OneToMany` kiểu `Set`) nên `equals`/`hashCode` phải đúng qua mọi trạng thái: trước khi persist (id `null`), sau khi persist (có id), và khi là proxy của Hibernate. Một cách cài đặt an toàn khi chỉ có id tự sinh:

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
- `hashCode` hằng số nên object không "lạc" bucket khi id được gán sau persist. Đổi lại mọi entity cùng class rơi vào cùng bucket, `HashSet` lớn thành tìm tuyến tính; chấp nhận được vì collection entity trong bộ nhớ thường nhỏ. Dùng `Course.class.hashCode()` thay vì `getClass().hashCode()` vì class của proxy khác class entity.
- Nếu entity có **natural key bất biến** (ISBN, mã khoá học do nghiệp vụ cấp, email không cho đổi) thì dùng nó cho cả `equals` và `hashCode`, tốt hơn cách trên.

:::pitfall[Đọc field trực tiếp của Hibernate proxy trong `equals` luôn ra `null`]{level=senior}
Với quan hệ lazy, `course.getTeacher()` trả về một **proxy** (subclass do Hibernate sinh ra) mà các field bên trong chưa được gán; chỉ khi gọi method thì proxy mới chuyển tiếp tới object thật. Vì vậy trong `equals`, viết `id.equals(other.id)` sẽ đọc field `id` của proxy, luôn là `null`, nên so sánh sai. Hãy đọc qua getter `other.getId()` (Hibernate trả id của proxy mà không cần query), và kiểm tra kiểu bằng `instanceof` thay vì `getClass() != o.getClass()`, vì class của proxy khác class của entity.
:::

## Bài tập

Các bài tập của ba buổi ORM đều xây trên pet project **E-Learning** (một bản khoá học khác dùng đề **quản lý khách sạn** với Hotel, Room, Employee; cách làm giống hệt). Đề đầy đủ của pet project ở bài [Pet project thực hành](/posts/pet-project-thuc-hanh).

### Bài 1: Tạo entity cho các bảng

**Yêu cầu (diễn đạt lại):** với mỗi bảng trong thiết kế database của pet project, tạo một entity tương ứng.

Lời giải: theo schema E-Learning của khoá (dựng lại đầy đủ ở [bài 3 của cụm](/posts/jpa-anh-xa-e-learning-va-json)), tạo `User`, `FullName`, `Admin`, `Teacher`, `Course`, `Chapter`, `Lesson`, `UserCourse`, `UserCourseLesson`, `Address`. Mỗi entity có `@Id` + `@GeneratedValue` (riêng `UserCourse` dùng khoá ghép `@EmbeddedId`), constructor `protected` không tham số, các cột trạng thái và loại bài học là enum lưu bằng `EnumType.STRING`, và tránh tên cột `order` vì đụng từ khoá SQL. Ở buổi này chưa cần khai báo quan hệ (đó là Bài 4); ví dụ `Teacher`, một bảng không có khoá ngoại:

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

Kiểm tra: đặt `ddl-auto=validate` và để Flyway tạo bảng; nếu entity lệch schema, app sẽ không khởi động được, phát hiện lỗi ngay lúc dev thay vì lúc chạy.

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

Thực tế không phải entity nào cũng cần repository riêng: entity con chỉ sống trong aggregate (như `FullName` cascade từ `User`) có thể thao tác qua entity cha. Đây là tư tưởng *aggregate root* của DDD.

### Bài 3: Thay dữ liệu giả trong API bằng dữ liệu thật (CRUD)

**Yêu cầu (diễn đạt lại):** các endpoint đã định nghĩa ở bài REST (đang trả lại input) giờ phải đọc ghi database thật. Bản khoá học thứ hai yêu cầu tương tự: viết CRUD đầy đủ cho từng thực thể chính (khách sạn, phòng, nhân viên...).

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

Điểm đáng chú ý: `update` không gọi `save` (dirty checking), `create` dùng `getReferenceById` để khỏi tốn một SELECT, `search` có phân trang ngay từ đầu, và lỗi không tìm thấy được ném ra để `@RestControllerAdvice` chuyển thành 404. Lưu ý `CourseResponse.from` mà đọc `course.getTeacher().getName()` trong `search` sẽ gây N+1, nên bật `default_batch_fetch_size` hoặc dùng projection (xem [bài 4 của cụm](/posts/jpa-persistence-context-va-n-plus-1)).

## Câu hỏi phỏng vấn

### Junior

:::interview[JPA và Hibernate khác nhau thế nào?]{level=junior}
JPA (Jakarta Persistence) là đặc tả: bộ interface và annotation định nghĩa cách ánh xạ object với bảng. Hibernate là một implementation của đặc tả đó (và có thêm tính năng riêng). Code viết theo API JPA có thể đổi sang implementation khác như EclipseLink. Spring Data JPA là lớp trên cùng, sinh repository.
:::

:::interview[Vì sao entity cần constructor không tham số?]{level=junior}
Khi đọc dữ liệu từ DB, Hibernate tạo object bằng reflection rồi gán field, nên cần constructor không tham số. Nó có thể là `protected` để code bên ngoài không tạo được object rỗng. Hibernate cũng tạo proxy (subclass) cho lazy loading, nên class không được `final`.
:::

:::interview[Vì sao không nên dùng `ddl-auto=update` ở production?]{level=junior}
Nó không xoá hay đổi tên cột (đổi tên field chỉ thêm cột mới, dữ liệu nằm lại ở cột cũ), không migrate dữ liệu, không có lịch sử thay đổi và không review được; schema ở các môi trường có thể lệch nhau. Production dùng migration có version (Flyway, Liquibase) chạy lúc deploy, còn Hibernate đặt `ddl-auto=validate` để chỉ kiểm tra entity khớp schema.
:::

### Mid

:::interview[Derived query là gì? Khi nào nên chuyển sang `@Query`?]{level=mid}
Spring Data phân tích tên method như `findByStatusAndTeacherId` thành JPQL lúc khởi động (sai tên field là app không khởi động được, nên lỗi lộ sớm). Hợp với truy vấn một hai điều kiện. Chuyển sang `@Query` khi tên method dài khó đọc, cần join hoặc fetch join, cần DTO projection, cần bulk update/delete, hoặc cần tính năng riêng của DB (native query). Với điều kiện lọc động thì dùng Specification hoặc Querydsl.
:::

:::interview[`findById` và `getReferenceById` khác nhau thế nào?]{level=mid}
`findById` chạy SELECT ngay (hoặc lấy từ persistence context) và trả `Optional`, nên biết chắc dòng tồn tại. `getReferenceById` trả về proxy chỉ có id, không query; dùng khi chỉ cần gán khoá ngoại để tiết kiệm một SELECT. Nếu id không tồn tại, lỗi chỉ xuất hiện khi chạm vào field của proxy (`EntityNotFoundException`) hoặc khi INSERT vi phạm FK.
:::

:::interview[Connection pool là gì? Pool 10 connection phục vụ được bao nhiêu request?]{level=mid}
Pool giữ sẵn các connection đã mở và xác thực để tái sử dụng, tránh chi phí mở TCP + đăng nhập cho mỗi request. Tối đa 10 transaction giữ connection cùng lúc; request khác phải chờ tới `connection-timeout`. Thông lượng phụ thuộc thời gian giữ connection (định luật Little): nếu mỗi transaction giữ connection 20 ms thì 10 connection phục vụ khoảng 500 transaction/giây. Vì vậy giữ transaction ngắn quan trọng hơn tăng pool, và pool lớn quá làm DB quá tải.
:::

### Senior

:::interview[Vì sao GenerationType.IDENTITY làm mất batch insert? Bạn chọn chiến lược id nào?]{level=senior}
Với IDENTITY, id chỉ có sau khi INSERT chạy, mà Hibernate cần id ngay khi persist để đưa entity vào persistence context, nên phải INSERT từng câu, không gom batch được. SEQUENCE với pooled optimizer lấy trước một khối id nên batch được; đó là lựa chọn tốt nhất trên PostgreSQL/Oracle. Trên MySQL thường vẫn dùng IDENTITY và chấp nhận, hoặc sinh id ở ứng dụng (UUID v7, Snowflake) có thứ tự thời gian để không phân mảnh index, kèm `Persistable` để `save` không SELECT thừa.
:::

:::interview[Bạn cài đặt `equals`/`hashCode` cho entity JPA thế nào?]{level=senior}
Ưu tiên natural key bất biến nếu có. Nếu chỉ có id tự sinh: `equals` trả `true` khi cùng object, hoặc khi id khác `null` và bằng id của object kia (đọc qua getter vì proxy có field rỗng, kiểm tra kiểu bằng `instanceof` vì proxy là subclass); `hashCode` trả hằng số theo class để không đổi khi id được gán sau persist. Không dùng Lombok `@Data`/`@EqualsAndHashCode` mặc định vì nó dùng mọi field, kể cả quan hệ lazy.
:::

:::interview[Đổi tên một cột trên bảng lớn mà không downtime thế nào?]{level=senior}
Dùng expand/contract qua nhiều release, vì khi rolling deploy hai phiên bản code chạy cùng lúc nên schema phải tương thích với cả hai: (1) migration thêm cột mới; (2) code ghi cả hai cột; (3) backfill dữ liệu cũ theo lô nhỏ để không khoá bảng lâu; (4) code đọc cột mới; (5) ngừng ghi cột cũ; (6) migration xoá cột cũ ở release sau. Với MySQL cần kiểm tra `ALTER TABLE` có chạy online (`ALGORITHM=INSTANT/INPLACE`) không, hoặc dùng công cụ như gh-ost/pt-online-schema-change cho bảng rất lớn.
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

## Tổng kết

- ORM giải quyết độ vênh giữa object và bảng; JPA là đặc tả, Hibernate là implementation, Spring Data JPA sinh repository.
- Entity cần `@Id`, constructor không tham số; chọn chiến lược id ảnh hưởng trực tiếp tới batch insert.
- Connection bị giữ suốt transaction: chọn kích thước pool theo số core của DB và số instance ứng dụng, không gọi I/O chậm bên trong transaction.
- Schema đi qua Flyway/Liquibase, Hibernate chỉ `validate`; migration đã chạy là bất biến.
- `equals` theo id (đọc qua getter, dùng `instanceof`), `hashCode` hằng số; không dùng Lombok `@Data` trên entity.

Tiếp theo: [ORM và JPA bài 2: quan hệ entity 1-1, 1-n, n-n và mappedBy](/posts/jpa-quan-he-va-persistence-context).

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
