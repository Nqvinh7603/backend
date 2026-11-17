---
title: "ORM và JPA (phần 1): entity, quan hệ, persistence context và N+1"
description: "Vì sao cần ORM, JPA và Hibernate là gì, cách định nghĩa entity, repository, các quan hệ 1-1, 1-n, n-n, vòng đời entity, dirty checking và bài toán N+1."
date: 2026-11-17
area: database
level: mid
kind: concept
series: backend-fundamentals
tags: [jpa, hibernate, persistence-context, dirty-checking, lazy-loading, n-plus-1]
---

Hầu hết backend Java đều đọc ghi database qua JPA/Hibernate. Viết `repository.save(entity)` thì dễ, nhưng hiểu Hibernate *thực sự* làm gì phía sau mới là thứ phân biệt junior và senior: vì sao sửa một field mà không gọi `save` vẫn có câu UPDATE? Vì sao một API liệt kê 50 khoá học lại bắn ra 51 câu SQL? Vì sao `LazyInitializationException` xuất hiện?

Đây là phần 1 của chủ đề ORM, gồm: vấn đề ORM giải quyết, JPA/Hibernate, entity và repository, các quan hệ giữa entity, rồi đi sâu vào persistence context, vòng đời entity, dirty checking, lazy/eager và N+1. Phần 2 ([ORM và JPA phần 2](/posts/orm-va-jpa-phan-2)) bàn về JPQL, native query, `@Transactional`, locking và open-session-in-view.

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
- **JPQL**: ngôn ngữ truy vấn trên entity, Hibernate dịch sang SQL của DB đang dùng (chi tiết ở phần 2).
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
    open-in-view: false             # xem phần 2
    properties:
      hibernate:
        jdbc.batch_size: 50
        default_batch_fetch_size: 50
logging:
  level:
    org.hibernate.SQL: debug        # in câu SQL khi dev
```

`driver-class-name` thường không cần khai báo: Spring Boot tự suy ra từ URL.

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

### 3.5. Luồng các tầng

Client → Controller → Service → Repository → DB. Controller nhận và trả DTO, Service chứa nghiệp vụ và ranh giới transaction, Repository làm việc với entity, Entity ánh xạ bảng. Chi tiết về các tầng ở bài [Web và REST API](/posts/web-va-rest-api).

## 4. Quan hệ giữa các entity

### 4.1. Entity, attribute, relationship

- **Entity (thực thể)**: đối tượng cần lưu trữ, ví dụ Teacher, Course, Student.
- **Attribute (thuộc tính)**: các thông tin của thực thể: id, tên, tuổi...
- **Relationship (quan hệ)**: liên hệ giữa các thực thể, có ba loại:
  - **One-to-One (1-1)**: mỗi sinh viên chỉ được mượn một cuốn sách, mỗi cuốn chỉ cho một sinh viên mượn.
  - **One-to-Many (1-n)**: mỗi sinh viên mượn được nhiều cuốn sách.
  - **Many-to-Many (n-n)**: một sinh viên học nhiều lớp, một lớp có nhiều sinh viên.

### 4.2. Biểu diễn trong database quan hệ

Database quan hệ gồm nhiều bảng, mỗi bảng là một entity; các bảng liên kết với nhau qua khoá:

- **Primary key (khoá chính)**: cột (hoặc nhóm cột) định danh duy nhất mỗi dòng.
- **Foreign key (khoá ngoại)**: cột trỏ tới primary key của bảng khác, là "điểm chung" để nối hai bảng. DB kiểm tra ràng buộc: không thể trỏ tới dòng không tồn tại.

Cách đặt khoá ngoại theo từng loại quan hệ:

- **1-1**: về lý thuyết đặt FK ở bảng nào cũng được, nhưng **nên đặt ở bảng phụ thuộc** (bảng không tồn tại độc lập được) và thêm **UNIQUE** cho cột FK, nếu không thì DB vẫn cho phép hai dòng trỏ cùng một chỗ và quan hệ thực chất thành 1-n.
- **1-n**: FK **bắt buộc** đặt ở bảng phía "nhiều" (mỗi cuốn sách lưu `student_id`). Đặt ở phía "một" thì một ô phải chứa nhiều giá trị, vi phạm dạng chuẩn 1.
- **n-n**: cần **bảng trung gian** (join table) gồm hai cột FK trỏ về hai bảng; cặp hai cột này thường là primary key của bảng trung gian.

Thiết kế rút gọn cho pet project E-Learning:

```mermaid
erDiagram
  USERS ||--|| USER_PROFILES : has
  TEACHERS ||--o{ COURSES : teaches
  STUDENTS ||--o{ ENROLLMENTS : makes
  COURSES ||--o{ ENROLLMENTS : has
  COURSES }o--o{ TAGS : labeled_with

  USERS {
    bigint id PK
    varchar username
  }
  USER_PROFILES {
    bigint user_id PK,FK
    varchar full_name
  }
  TEACHERS {
    bigint id PK
    varchar name
  }
  COURSES {
    bigint id PK
    bigint teacher_id FK
    varchar title
  }
  STUDENTS {
    bigint id PK
    varchar name
  }
  ENROLLMENTS {
    bigint id PK
    bigint student_id FK
    bigint course_id FK
    datetime enrolled_at
  }
  TAGS {
    bigint id PK
    varchar name
  }
```

Để ý: quan hệ Student - Course về bản chất là n-n, nhưng vì cần lưu thêm thông tin (ngày đăng ký, trạng thái thanh toán, tiến độ), ta biến bảng trung gian thành một entity riêng `Enrollment`. Đây là cách làm phổ biến ngoài thực tế.

### 4.3. Owning side và mappedBy (slide nói ngược)

Trước khi vào từng loại, cần nắm khái niệm quan trọng nhất của quan hệ hai chiều trong JPA:

- **Owning side (bên sở hữu)**: entity **giữ khoá ngoại**, được đánh dấu bằng `@JoinColumn` (hoặc `@JoinTable` với n-n). Hibernate **chỉ nhìn vào bên này** để quyết định ghi gì vào cột FK.
- **Inverse side (bên nghịch đảo)**: entity khai báo `mappedBy = "tênFieldBênKia"`. Bên này chỉ để điều hướng trong Java, **thay đổi ở đây không được ghi xuống DB**.

:::pitfall[Thay đổi chỉ ở phía `mappedBy` không được ghi xuống DB]{level=mid}
Trong quan hệ hai chiều của JPA, bên giữ khoá ngoại (`@JoinColumn`) là *owning side*, bên khai báo `mappedBy` là *inverse side*, và Hibernate chỉ nhìn owning side để ghi cột FK. Slide mô tả `mappedBy` là "chỉ định entity sở hữu mối quan hệ (entity không có khoá ngoại)". Ý về vị trí FK là đúng (bên có `mappedBy` không giữ FK), nhưng **thuật ngữ bị ngược**: theo đặc tả JPA, bên có `mappedBy` là *inverse side*, còn bên giữ FK mới là *owning side*. Nhầm chỗ này dẫn tới bug kinh điển: chỉ gọi `teacher.getCourses().add(course)` mà không `course.setTeacher(teacher)` thì cột `teacher_id` vẫn `null`.
:::

Giá trị của `mappedBy` là **tên field Java** ở entity bên kia, không phải tên cột.

### 4.4. Quan hệ 1-1

Ví dụ: mỗi `User` có đúng một `UserProfile` (họ tên, ngày sinh), và profile không tồn tại độc lập.

```java
@Entity
@Table(name = "users")
public class User {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String username;

    @OneToOne(mappedBy = "user", cascade = CascadeType.ALL, orphanRemoval = true)
    private UserProfile profile;

    public void setProfile(UserProfile profile) { // giữ hai chiều đồng bộ
        this.profile = profile;
        profile.setUser(this);
    }
}

@Entity
@Table(name = "user_profiles")
public class UserProfile {
    @Id
    private Long id; // dùng chung giá trị với users.id

    @OneToOne(fetch = FetchType.LAZY)
    @MapsId
    @JoinColumn(name = "user_id")
    private User user;

    private String fullName;
}
```

- `@OneToOne` khai báo quan hệ 1-1.
- `@JoinColumn(name = "user_id")` ở `UserProfile`: đây là owning side, giữ FK trỏ tới `users`.
- `mappedBy = "user"` ở `User`: inverse side, `"user"` là tên field trong `UserProfile`.
- `cascade = CascadeType.ALL`: thao tác persist, merge, remove... trên `User` lan sang `UserProfile`. Hợp lý ở đây vì profile thuộc về user.
- Slide dùng `fetch = FetchType.EAGER`: lấy user là lấy luôn profile. Mặc định của `@OneToOne` và `@ManyToOne` đúng là EAGER, nhưng khuyến nghị là **luôn đặt LAZY** rồi fetch có chủ đích khi cần (lý do ở mục 6).

Mẹo senior: `@MapsId` cho `UserProfile` dùng chung primary key với `User` (`user_profiles.user_id` vừa là PK vừa là FK). Không cần cột id riêng, không cần index riêng, và tìm profile chỉ cần `findById(userId)`.

:::pitfall[Phía inverse của `@OneToOne` không lazy được]{level=senior}
Với quan hệ `@OneToOne` hai chiều (ví dụ `User` có field `profile` với `mappedBy`, `UserProfile` giữ FK), **phía inverse của @OneToOne không lazy được** trong Hibernate (không có bytecode enhancement): Hibernate phải query để biết là `null` hay có object, nên load `User` luôn kéo theo một query lấy `UserProfile`. Nếu không thật sự cần điều hướng từ `User`, bỏ hẳn field `profile` ở `User`.
:::

### 4.5. Quan hệ 1-n

Ví dụ: một `Teacher` dạy nhiều `Course`, mỗi `Course` do một `Teacher` dạy. FK `teacher_id` nằm ở bảng `courses` (phía nhiều).

```java
@Entity
public class Teacher {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String name;

    @OneToMany(mappedBy = "teacher", cascade = {CascadeType.PERSIST, CascadeType.MERGE})
    private List<Course> courses = new ArrayList<>();

    public void addCourse(Course course) {
        courses.add(course);
        course.setTeacher(this); // ghi vào owning side, nếu không FK sẽ null
    }

    public void removeCourse(Course course) {
        courses.remove(course);
        course.setTeacher(null);
    }
}

@Entity
public class Course {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "teacher_id", nullable = false)
    private Teacher teacher;
}
```

- `@OneToMany` ở phía "một", `@ManyToOne` ở phía "nhiều".
- `@ManyToOne` + `@JoinColumn` là owning side. Trong quan hệ 1-n hai chiều, owning side **luôn** là phía `@ManyToOne`.
- `fetch = FetchType.LAZY` ở `@OneToMany` (cũng là mặc định): lấy `Teacher` thì danh sách `courses` chỉ được query khi gọi tới, ví dụ `teacher.getCourses().size()`.

:::tradeoff[Cascade `ALL` vs chỉ `PERSIST`/`MERGE` trên `@OneToMany`]{level=mid}
Slide dùng `cascade = CascadeType.ALL` cho `Teacher.courses`. Cân nhắc kỹ: `ALL` bao gồm `REMOVE`, xoá giảng viên là **xoá luôn mọi khoá học** (và nếu khoá học cũng cascade xuống enrollment thì xoá luôn dữ liệu học viên). Với dữ liệu nghiệp vụ quan trọng, thường chỉ cascade `PERSIST`/`MERGE`, hoặc không cascade. `ALL` (kèm `orphanRemoval`) chỉ hợp với quan hệ composition thật sự, nơi con không tồn tại nếu thiếu cha (ví dụ `Order` - `OrderLine`).
:::

- **`orphanRemoval = true`** khác `CascadeType.REMOVE`: nó xoá con khi con bị **gỡ khỏi collection** (không còn cha), còn `REMOVE` chỉ xoá con khi **xoá cha**. Dùng cho quan hệ composition thật sự (ví dụ `Order` - `OrderLine`).
- **Đừng làm `@OneToMany` một chiều không có `@JoinColumn`**: Hibernate sẽ tạo bảng trung gian `teacher_courses` như n-n, thêm một bảng và nhiều câu SQL thừa. Nếu chỉ cần một chiều, hãy chọn chiều `@ManyToOne`.

### 4.6. Quan hệ n-n

Ví dụ trong slide: mỗi `User` có nhiều `Address`, mỗi `Address` có nhiều `User` ở. Trong pet project: một `Course` gắn nhiều `Tag`, một `Tag` thuộc nhiều `Course`.

```java
@Entity
public class Course {
    // ...
    @ManyToMany
    @JoinTable(
        name = "course_tags",
        joinColumns = @JoinColumn(name = "course_id"),        // FK của entity hiện tại
        inverseJoinColumns = @JoinColumn(name = "tag_id"))    // FK của entity bên kia
    private Set<Tag> tags = new HashSet<>();

    public void addTag(Tag tag) { tags.add(tag); tag.getCourses().add(this); }
    public void removeTag(Tag tag) { tags.remove(tag); tag.getCourses().remove(this); }
}

@Entity
public class Tag {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true)
    private String name;

    @ManyToMany(mappedBy = "tags")
    private Set<Course> courses = new HashSet<>();
}
```

- `@ManyToMany` khai báo quan hệ n-n.
- `@JoinTable` đặt ở owning side: `name` là bảng trung gian, `joinColumns` là FK trỏ về entity *đang đặt* `@JoinTable`, `inverseJoinColumns` là FK trỏ về entity còn lại.
- `mappedBy = "tags"` ở `Tag`: inverse side.

Những điều slide không nói:

:::pitfall[`@ManyToMany` kiểu `List` xoá rồi chèn lại toàn bộ bảng trung gian]{level=mid}
**Dùng `Set`, không dùng `List`** cho `@ManyToMany`. `List` không có `@OrderColumn` là một "bag" trong Hibernate: xoá một phần tử khiến Hibernate **xoá toàn bộ** dòng của entity đó trong bảng trung gian rồi chèn lại phần còn lại.
:::

- **Không dùng `CascadeType.REMOVE` hay `ALL` cho `@ManyToMany`**: xoá một course sẽ xoá luôn các tag, mà tag đó đang được course khác dùng.

:::tradeoff[`@ManyToMany` vs entity trung gian riêng]{level=mid}
`@ManyToMany` + `@JoinTable` đủ khi bảng trung gian chỉ có hai cột FK (ví dụ `course_tags`). **Bảng trung gian cần thêm cột** (ngày đăng ký, điểm số...) thì `@ManyToMany` không đủ nữa; chuyển sang entity riêng với hai `@ManyToOne`, như `Enrollment`. Đổi lại phải tự quản lý thêm một entity, nhưng được lưu thuộc tính của quan hệ và đặt unique constraint trên cặp FK.
:::

```java
@Entity
@Table(name = "enrollments",
       uniqueConstraints = @UniqueConstraint(columnNames = {"student_id", "course_id"}))
public class Enrollment {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "student_id")
    private Student student;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "course_id")
    private Course course;

    private Instant enrolledAt;
}
```

### 4.7. Bảng tổng hợp

| Annotation | Owning side đặt gì | Inverse side đặt gì | Fetch mặc định |
| --- | --- | --- | --- |
| `@OneToOne` | `@JoinColumn` (hoặc `@MapsId`) | `mappedBy` | EAGER |
| `@ManyToOne` / `@OneToMany` | `@ManyToOne` + `@JoinColumn` | `@OneToMany(mappedBy)` | EAGER / LAZY |
| `@ManyToMany` | `@JoinTable(joinColumns, inverseJoinColumns)` | `mappedBy` | LAZY |

## 5. Persistence context và vòng đời entity

Đây là phần slide không có nhưng gần như chắc chắn bị hỏi ở vòng senior.

### 5.1. Persistence context là gì

**Persistence context** là một vùng nhớ gắn với một `EntityManager` (Hibernate gọi là `Session`), chứa các entity đang được quản lý, theo dạng map `(kiểu entity, id) → object`. Trong Spring, mặc định một persistence context sống bằng **một transaction**.

Nó đảm bảo hai điều:

- **Cache cấp 1 (first-level cache)**: gọi `findById(1)` hai lần trong cùng transaction chỉ ra một câu SQL, lần hai lấy từ context.
- **Identity**: trong cùng context, một dòng DB tương ứng đúng **một** object Java, nên `em.find(Course.class, 1) == em.find(Course.class, 1)` là `true`.

### 5.2. Bốn trạng thái của entity

```mermaid
stateDiagram-v2
  [*] --> Transient: new Course()
  Transient --> Managed: persist()
  Managed --> Removed: remove()
  Removed --> Managed: persist()
  Managed --> Detached: transaction kết thúc / clear() / detach()
  Detached --> Managed: merge() (trả về bản managed mới)
  Removed --> [*]: flush + commit (DELETE)
  [*] --> Managed: find() / query
```

| Trạng thái | Có id? | Context có theo dõi? | Ghi chú |
| --- | --- | --- | --- |
| **Transient (new)** | Thường chưa | Không | Object Java bình thường, chưa liên quan DB |
| **Managed (persistent)** | Có | Có | Mọi thay đổi được tự ghi xuống DB khi flush |
| **Detached** | Có | Không | Context đã đóng; sửa object không có tác dụng gì |
| **Removed** | Có | Có, đã đánh dấu xoá | DELETE chạy khi flush |

`persist` và `merge` khác nhau:

- `persist(entity)`: biến chính object đó thành managed.
- `merge(entity)`: **copy** trạng thái của object (thường là detached) vào một bản managed (load từ DB nếu cần) và **trả về bản managed đó**. Object truyền vào vẫn detached. Bug hay gặp là tiếp tục sửa object cũ sau khi merge.

:::pitfall[`save()` với id tự gán luôn chạy `merge` và thêm một SELECT]{level=senior}
`save()` của Spring Data gọi `persist` nếu entity "mới" (id `null` hoặc `@Version` `null`), ngược lại gọi `merge`. Hệ quả: nếu bạn **tự gán id** (ví dụ UUID sinh ở app), `save` luôn đi đường `merge` và bắn thêm một câu SELECT trước mỗi INSERT. Khắc phục bằng cách implement `Persistable<ID>` hoặc thêm field `@Version`.
:::

### 5.3. Dirty checking và flush

Khi một entity được load vào context, Hibernate giữ một **bản chụp (snapshot)** trạng thái ban đầu. Lúc **flush**, nó so từng field của entity với snapshot; field nào khác thì sinh câu UPDATE. Đó là **dirty checking**.

```java
@Transactional
public void rename(long courseId, String newTitle) {
    Course course = courseRepository.findById(courseId).orElseThrow();
    course.rename(newTitle);
    // Không cần gọi save(): course đang managed,
    // khi transaction commit Hibernate flush và tự sinh UPDATE courses SET title=? ...
}
```

Flush xảy ra (với `FlushMode.AUTO` mặc định):

1. Trước khi transaction commit.
2. Trước khi chạy một query có thể bị ảnh hưởng bởi thay đổi đang chờ (để query thấy dữ liệu mới nhất).
3. Khi gọi `flush()` hoặc `saveAndFlush()` thủ công.

Chú ý: **flush khác commit**. Flush gửi SQL xuống DB trong transaction hiện tại; commit mới làm thay đổi bền vững và hiển thị cho transaction khác. Rollback sau flush vẫn huỷ hết.

Hệ quả cần nhớ:

- Gọi `save()` cho entity đang managed là thừa (vô hại nhưng gây hiểu lầm).
- Sửa nhầm field của entity managed (ví dụ để "định dạng" cho response) là **thay đổi thật xuống DB**. Thêm một lý do để map sang DTO sớm.

:::til[Hibernate mặc định UPDATE mọi cột, `@DynamicUpdate` chỉ UPDATE cột đổi]{level=mid}
Khi dirty checking phát hiện entity thay đổi, mặc định Hibernate UPDATE **tất cả cột**, không chỉ cột thay đổi (để tái sử dụng câu SQL đã prepare). `@DynamicUpdate` cho UPDATE chỉ cột đổi, hữu ích với bảng nhiều cột.
:::

- Load 10.000 entity trong một transaction nghĩa là 10.000 snapshot trong heap và flush so sánh 10.000 object. Với job xử lý lớn: chia lô và `flush()` + `clear()` sau mỗi lô, hoặc dùng `@Transactional(readOnly = true)` khi chỉ đọc (Hibernate bỏ qua snapshot và dirty checking).

## 6. Lazy, eager và bài toán N+1

### 6.1. Lazy và eager

- **EAGER**: load entity thì load luôn quan hệ (bằng JOIN hoặc query phụ).
- **LAZY**: quan hệ được thay bằng **proxy** (với `@ManyToOne`) hoặc **collection bọc** (`PersistentBag`, `PersistentSet` với `@OneToMany`). Chỉ khi truy cập dữ liệu bên trong, Hibernate mới chạy query.

:::tradeoff[LAZY vs EAGER cho quan hệ entity]{level=mid}
Vì sao nên LAZY mọi nơi (kể cả `@ManyToOne`/`@OneToOne`, vốn mặc định EAGER): EAGER là quyết định **tĩnh** áp cho **mọi** use case. Màn hình nào cần teacher cũng phải trả giá, màn hình không cần cũng phải trả giá. Và với JPQL, EAGER không được JOIN mà chạy thêm query riêng cho mỗi dòng, chính là N+1. LAZY rồi fetch có chủ đích theo từng use case là cách kiểm soát được.
:::

**`LazyInitializationException`** xảy ra khi truy cập quan hệ lazy sau khi persistence context đã đóng (entity đã detached), ví dụ trả entity ra controller rồi Jackson serialize `course.getTeacher().getName()`. Cách sửa đúng là fetch đủ dữ liệu trong service (fetch join, entity graph, DTO projection), **không phải** bật EAGER hay `open-in-view` (xem phần 2).

### 6.2. N+1 là gì

```java
@Transactional(readOnly = true)
public List<CourseSummary> listCourses() {
    return courseRepository.findAll().stream()                 // 1 query: SELECT * FROM courses
            .map(c -> new CourseSummary(c.getTitle(),
                                        c.getTeacher().getName())) // N query: SELECT * FROM teacher WHERE id=?
            .toList();
}
```

Một query lấy N khoá học, rồi mỗi khoá học thêm một query lấy giảng viên: tổng cộng **N+1** query. Với 50 dòng là 51 round-trip tới DB. Ở local chạy nhanh nên không ai thấy, lên production với độ trễ mạng và nhiều request đồng thời thì sập.

Cách phát hiện: bật log SQL khi dev; dùng `hibernate.generate_statistics=true`; viết test đếm số câu query (thư viện như *datasource-proxy* hoặc *Hypersistence Utils* hỗ trợ assert số statement).

### 6.3. Cách khắc phục

**1. Fetch join trong JPQL**: lấy luôn quan hệ trong một câu SQL có JOIN.

```java
@Query("select c from Course c join fetch c.teacher where c.status = :status")
List<Course> findWithTeacherByStatus(@Param("status") CourseStatus status);
```

**2. `@EntityGraph`**: khai báo quan hệ cần fetch mà không phải viết JPQL, dùng được với derived query.

```java
@EntityGraph(attributePaths = {"teacher", "tags"})
List<Course> findByStatus(CourseStatus status);
```

**3. Batch fetching**: vẫn lazy, nhưng khi cần khởi tạo, Hibernate gom nhiều id vào một câu `WHERE id IN (...)`. N+1 thành 1 + ceil(N/batch).

```yaml
spring.jpa.properties.hibernate.default_batch_fetch_size: 50
```

Hoặc đặt `@BatchSize(size = 50)` trên từng collection/entity. Đây là cấu hình "lưới an toàn" nên bật mặc định.

**4. DTO projection**: chỉ select đúng cột cần, không load entity, không có dirty checking. Nhanh nhất cho màn hình chỉ đọc.

```java
public record CourseSummary(Long id, String title, String teacherName) {}

@Query("""
       select new com.vinhnq.elearning.dto.CourseSummary(c.id, c.title, t.name)
       from Course c join c.teacher t
       where c.status = :status
       """)
List<CourseSummary> findSummaries(@Param("status") CourseStatus status);
```

:::tradeoff[Chữa N+1: fetch join vs `@EntityGraph` vs batch size vs DTO projection]{level=mid}
| Cách | Số query | Ưu | Nhược |
| --- | --- | --- | --- |
| Fetch join | 1 | Kiểm soát chính xác | Fetch collection + phân trang thì phân trang trong RAM; không fetch được hai `List` cùng lúc |
| `@EntityGraph` | 1 | Không cần viết JPQL | Cùng giới hạn với fetch join |
| Batch size | 1 + N/size | Cấu hình một lần, an toàn với phân trang | Vẫn nhiều hơn 1 query |
| DTO projection | 1 | Nhẹ nhất, chỉ đúng cột cần | Không sửa được entity, phải viết query |
:::

Cạm bẫy của fetch join với collection:


:::pitfall[`join fetch` collection kèm `Pageable` phân trang trong RAM]{level=senior}
**Join fetch collection + `Pageable`**: Hibernate không thể dùng `LIMIT` (mỗi teacher bị nhân thành nhiều dòng), nên tải hết rồi phân trang trong bộ nhớ, kèm cảnh báo `HHH90003004`. Với bảng lớn là OOM. Cách làm: query trang id trước, rồi fetch join theo danh sách id đó; hoặc dùng batch fetching.
:::

- **`MultipleBagFetchException`**: fetch join hai collection kiểu `List` trong cùng query. Dù đổi sang `Set` thì vẫn ra **tích Descartes** (10 tag × 100 enrollment = 1000 dòng cho một course). Nên fetch từng collection bằng query riêng.

:::til[Hibernate 6 tự loại trùng kết quả fetch join]{level=mid}
Ở Hibernate 6, kết quả `join fetch` collection đã được tự loại trùng entity cha, không cần `DISTINCT` như Hibernate 5.
:::

## Bài tập

Các bài tập của ba buổi ORM đều xây trên pet project **E-Learning** (một bản khoá học khác dùng đề **quản lý khách sạn** với Hotel, Room, Employee; cách làm giống hệt). Đề đầy đủ của pet project ở bài [Pet project thực hành](/posts/pet-project-thuc-hanh).

### Bài 1: Tạo entity cho các bảng

**Yêu cầu (diễn đạt lại):** với mỗi bảng trong thiết kế database của pet project, tạo một entity tương ứng.

Lời giải: theo ERD ở mục 4.2, tạo `User`, `UserProfile`, `Teacher`, `Student`, `Course`, `Tag`, `Enrollment`. Mỗi entity có `@Id` + `@GeneratedValue`, constructor `protected` không tham số, enum dùng `EnumType.STRING`, field tiền dùng `BigDecimal`. Ví dụ `Student`:

```java
@Entity
@Table(name = "students")
public class Student {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String email;

    private String name;

    @OneToMany(mappedBy = "student")
    private Set<Enrollment> enrollments = new HashSet<>();

    protected Student() {}

    public Student(String email, String name) {
        this.email = email;
        this.name = name;
    }
}
```

Kiểm tra: đặt `ddl-auto=validate` và để Flyway tạo bảng; nếu entity lệch schema, app sẽ không khởi động được, phát hiện lỗi ngay lúc dev thay vì lúc chạy.

### Bài 2: Repository cho từng entity

**Yêu cầu (diễn đạt lại):** tạo một repository interface cho mỗi entity.

```java
public interface TeacherRepository extends JpaRepository<Teacher, Long> {}
public interface StudentRepository extends JpaRepository<Student, Long> {
    Optional<Student> findByEmail(String email);
}
public interface EnrollmentRepository extends JpaRepository<Enrollment, Long> {
    boolean existsByStudentIdAndCourseId(Long studentId, Long courseId);
    long countByCourseId(Long courseId);
}
```

Thực tế không phải entity nào cũng cần repository riêng: entity con chỉ sống trong aggregate (như `UserProfile` cascade từ `User`) có thể thao tác qua entity cha. Đây là tư tưởng *aggregate root* của DDD.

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
        Course course = new Course(req.title(), req.price());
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
        course.update(req.title(), req.price()); // dirty checking lo UPDATE
        return CourseResponse.from(course);
    }

    @Transactional
    public void delete(long id) {
        if (!courseRepository.existsById(id)) throw new CourseNotFoundException(id);
        courseRepository.deleteById(id);
    }
}
```

Điểm đáng chú ý: `update` không gọi `save` (dirty checking), `create` dùng `getReferenceById` để khỏi tốn một SELECT, `search` có phân trang ngay từ đầu, và lỗi không tìm thấy được ném ra để `@RestControllerAdvice` chuyển thành 404. Lưu ý `CourseResponse.from` mà đọc `course.getTeacher().getName()` trong `search` sẽ gây N+1, nên bật `default_batch_fetch_size` hoặc dùng projection.

### Bài 4: Khai báo quan hệ giữa các entity

**Yêu cầu (diễn đạt lại):** bổ sung các annotation quan hệ (1-1, 1-n, n-n) cho entity đúng với các khoá ngoại trong database, và tiếp tục hoàn thiện logic dữ liệu cho API.

Lời giải: áp dụng đúng các mapping ở mục 4.4 đến 4.6:

- `User` 1-1 `UserProfile` với `@MapsId`, chỉ đặt `cascade` + `orphanRemoval` ở phía `User`.
- `Teacher` 1-n `Course`: `@ManyToOne(fetch = LAZY)` ở `Course` là owning side, có helper `addCourse`/`removeCourse`.
- `Course` n-n `Tag` qua `@JoinTable course_tags`, dùng `Set`, không cascade REMOVE.
- `Student` - `Course` qua entity `Enrollment` (vì có `enrolled_at`), unique constraint `(student_id, course_id)`.

API đăng ký học dùng các quan hệ này:

```java
@Transactional
public EnrollmentResponse enroll(long courseId, long studentId) {
    if (enrollmentRepository.existsByStudentIdAndCourseId(studentId, courseId)) {
        throw new AlreadyEnrolledException(studentId, courseId);  // → 409
    }
    Enrollment e = new Enrollment(
            studentRepository.getReferenceById(studentId),
            courseRepository.getReferenceById(courseId),
            Instant.now());
    return EnrollmentResponse.from(enrollmentRepository.save(e));
}
```

Kiểm tra `exists` rồi mới insert vẫn có race condition khi hai request đến cùng lúc; unique constraint ở DB là tuyến phòng thủ cuối, bắt `DataIntegrityViolationException` và chuyển thành 409.

### Đọc thêm từ slide

Slide gợi ý tự tìm hiểu entity relationship (đã trình bày ở mục 4), **Filter** trong Spring (servlet filter chạy trước DispatcherServlet, dùng cho logging, trace id, xác thực) và **Dependency Injection** (xem [IoC và Dependency Injection](/posts/ioc-va-dependency-injection)).

## Câu hỏi phỏng vấn

### Junior

:::interview[JPA và Hibernate khác nhau thế nào?]{level=junior}
JPA (Jakarta Persistence) là đặc tả: bộ interface và annotation định nghĩa cách ánh xạ object với bảng. Hibernate là một implementation của đặc tả đó (và có thêm tính năng riêng). Code viết theo API JPA có thể đổi sang implementation khác như EclipseLink. Spring Data JPA là lớp trên cùng, sinh repository.
:::

:::interview[Vì sao entity cần constructor không tham số?]{level=junior}
Khi đọc dữ liệu từ DB, Hibernate tạo object bằng reflection rồi gán field, nên cần constructor không tham số. Nó có thể là `protected` để code bên ngoài không tạo được object rỗng. Hibernate cũng tạo proxy (subclass) cho lazy loading, nên class không được `final`.
:::

:::interview[Trong quan hệ 1-n, khoá ngoại đặt ở đâu và vì sao?]{level=junior}
Ở bảng phía "nhiều" (mỗi course lưu `teacher_id`). Đặt ở phía "một" thì một ô phải chứa nhiều giá trị, vi phạm dạng chuẩn 1. Trong JPA, phía `@ManyToOne` giữ FK và là owning side.
:::

:::interview[mappedBy dùng để làm gì?]{level=junior}
Đánh dấu phía inverse của quan hệ hai chiều, giá trị là tên field ở entity bên kia. Phía có `mappedBy` không giữ FK và thay đổi ở đó không được ghi xuống DB; Hibernate chỉ dựa vào owning side (bên có `@JoinColumn`/`@JoinTable`).
:::

### Mid

:::interview[Kể các trạng thái của entity. persist và merge khác nhau thế nào?]{level=mid}
Transient (mới, chưa được quản lý), managed (trong persistence context, thay đổi được tự ghi), detached (context đã đóng), removed (đã đánh dấu xoá). `persist` biến chính object thành managed. `merge` copy trạng thái của object vào một bản managed và trả về bản đó, object truyền vào vẫn detached.
:::

:::interview[Dirty checking là gì? Vì sao sửa entity mà không gọi save vẫn có UPDATE?]{level=mid}
Khi load entity, Hibernate giữ snapshot. Lúc flush (trước commit hoặc trước query liên quan), nó so entity với snapshot và sinh UPDATE cho entity bị đổi. Entity managed trong transaction nên không cần `save`. Hệ quả: sửa nhầm entity để hiển thị cũng bị lưu xuống DB.
:::

:::interview[LazyInitializationException xảy ra khi nào và cách sửa?]{level=mid}
Khi truy cập quan hệ lazy sau khi persistence context đóng, thường là ở controller hoặc lúc Jackson serialize entity. Sửa bằng cách fetch đủ dữ liệu trong transaction của service (fetch join, `@EntityGraph`, DTO projection) và trả DTO. Không sửa bằng EAGER hay open-in-view vì chỉ che giấu vấn đề và gây N+1.
:::

:::interview[CascadeType.REMOVE và orphanRemoval khác nhau ra sao?]{level=mid}
`REMOVE` xoá con khi cha bị xoá. `orphanRemoval` xoá con khi con bị gỡ khỏi collection của cha (mất liên kết), kể cả khi cha vẫn còn. Cả hai chỉ phù hợp với quan hệ sở hữu thật sự, không bao giờ dùng cho `@ManyToMany`.
:::

:::interview[Vì sao nên dùng Set thay vì List cho @ManyToMany?]{level=mid}
`List` không có cột thứ tự là bag: khi xoá một phần tử, Hibernate xoá hết các dòng của entity đó trong bảng trung gian rồi chèn lại phần còn lại. `Set` cho phép xoá đúng một dòng. Fetch join hai bag cùng lúc còn gây `MultipleBagFetchException`.
:::

### Senior

:::interview[N+1 là gì, phát hiện và xử lý thế nào?]{level=senior}
Một query lấy N dòng cha rồi mỗi dòng kích hoạt một query lazy lấy quan hệ, tổng N+1 round-trip. Phát hiện bằng log SQL, Hibernate statistics, hoặc test assert số câu query. Xử lý theo use case: fetch join hoặc `@EntityGraph` cho quan hệ to-one, batch fetching (`default_batch_fetch_size`) làm lưới an toàn, DTO projection cho màn hình chỉ đọc. Với collection + phân trang thì query trang id trước rồi fetch theo id, tránh phân trang trong bộ nhớ.
:::

:::interview[Vì sao GenerationType.IDENTITY làm mất batch insert? Bạn chọn chiến lược id nào?]{level=senior}
Với IDENTITY, id chỉ có sau khi INSERT chạy, mà Hibernate cần id ngay khi persist để đưa entity vào persistence context, nên phải INSERT từng câu, không gom batch được. SEQUENCE với pooled optimizer lấy trước một khối id nên batch được; đó là lựa chọn tốt nhất trên PostgreSQL/Oracle. Trên MySQL thường vẫn dùng IDENTITY và chấp nhận, hoặc sinh id ở ứng dụng (UUID v7, Snowflake) có thứ tự thời gian để không phân mảnh index, kèm `Persistable` để `save` không SELECT thừa.
:::

:::interview[Vì sao @OneToOne phía inverse luôn bị load ngay dù đặt LAZY?]{level=senior}
Để tạo proxy, Hibernate cần biết quan hệ là `null` hay có giá trị. Phía owning có cột FK nên biết ngay; phía inverse không có cột nào, nên phải query bảng kia. Cách xử lý: dùng `@MapsId` và chỉ map một chiều từ phía con, hoặc bật bytecode enhancement, hoặc thay bằng truy vấn tường minh khi cần.
:::

:::interview[Một batch job xử lý 1 triệu dòng bằng JPA bị OOM và chậm dần. Vì sao và sửa thế nào?]{level=senior}
Persistence context giữ mọi entity đã load cùng snapshot, nên heap tăng tuyến tính và mỗi lần flush phải dirty-check toàn bộ. Sửa: xử lý theo lô (đọc theo keyset), `flush()` + `clear()` sau mỗi lô, bật `hibernate.jdbc.batch_size` và `order_inserts/order_updates`, dùng id SEQUENCE để batch được insert, dùng `readOnly` hoặc `StatelessSession` khi không cần dirty checking, hoặc bulk UPDATE/JDBC thuần cho thao tác hàng loạt.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng trong phỏng vấn |
| --- | --- | --- | --- |
| persistence context | /pərˈsɪs.təns ˈkɑːn.tekst/ | vùng quản lý entity của EntityManager | "The persistence context acts as a first-level cache within a transaction." |
| entity | /ˈen.tə.ti/ | thực thể | "Each entity maps to one table." |
| owning side | /ˈoʊ.nɪŋ saɪd/ | bên sở hữu quan hệ (giữ FK) | "Only changes on the owning side are written to the foreign key." |
| inverse side | /ˈɪn.vɜːrs saɪd/ | bên nghịch đảo (mappedBy) | "The collection with mappedBy is the inverse side." |
| foreign key | /ˈfɔːr.ən kiː/ | khoá ngoại | "The foreign key lives on the many side." |
| join table | /dʒɔɪn ˈteɪ.bəl/ | bảng trung gian | "A many-to-many relationship needs a join table." |
| lazy loading | /ˈleɪ.zi ˈloʊ.dɪŋ/ | tải trễ | "Lazy loading defers the query until you touch the association." |
| eager fetching | /ˈiː.ɡər ˈfetʃ.ɪŋ/ | tải ngay | "Eager fetching is a static decision that every use case pays for." |
| dirty checking | /ˈdɜːr.ti ˈtʃek.ɪŋ/ | kiểm tra thay đổi tự động | "Thanks to dirty checking, I don't need to call save on a managed entity." |
| flush | /flʌʃ/ | đẩy thay đổi xuống DB | "A flush sends SQL to the database, but nothing is visible until commit." |
| detached | /dɪˈtætʃt/ | đã tách khỏi context | "Modifying a detached entity has no effect unless you merge it." |
| cascade | /kæsˈkeɪd/ | lan truyền thao tác | "I avoid cascading removals on many-to-many associations." |
| orphan removal | /ˈɔːr.fən rɪˈmuː.vəl/ | xoá bản ghi mồ côi | "Orphan removal deletes a line item once it's removed from the order." |
| N+1 problem | /en plʌs wʌn ˈprɑː.bləm/ | lỗi N+1 query | "The N+1 problem showed up as fifty-one queries for one page." |
| fetch join | /fetʃ dʒɔɪn/ | join kèm tải quan hệ | "A fetch join loads the teacher in the same query." |
| projection | /prəˈdʒek.ʃən/ | chỉ chọn một số cột | "For read-only screens I use a DTO projection." |
| impedance mismatch | /ɪmˈpiː.dəns ˈmɪs.mætʃ/ | độ vênh giữa hai mô hình | "ORM exists because of the object-relational impedance mismatch." |
| connection pool | /kəˈnek.ʃən puːl/ | nhóm kết nối dùng lại | "HikariCP keeps a pool of ready connections." |

## Tổng kết

- ORM giải quyết độ vênh giữa object và bảng; JPA là đặc tả, Hibernate là implementation, Spring Data JPA sinh repository.
- Entity cần `@Id`, constructor không tham số; chọn chiến lược id ảnh hưởng trực tiếp tới batch insert.
- Quan hệ: FK ở phía nhiều; bên giữ FK là owning side, bên `mappedBy` là inverse side; dùng helper method giữ hai chiều đồng bộ; cẩn thận với cascade.
- Persistence context là cache cấp 1 và là nơi dirty checking xảy ra; nắm bốn trạng thái entity và khác biệt persist/merge.
- LAZY mặc định, fetch có chủ đích theo use case; nhận diện và sửa N+1 bằng fetch join, entity graph, batch size hoặc projection.

Tiếp theo: [ORM và JPA phần 2: JPQL, native query, transaction và locking](/posts/orm-va-jpa-phan-2).

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
