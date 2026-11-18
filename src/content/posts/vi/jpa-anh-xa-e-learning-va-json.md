---
title: "ORM và JPA: ánh xạ schema E-Learning, DTO và vòng lặp JSON"
description: "Dựng lại schema E-Learning của khoá (user, full_name, course, chapter, lesson, user_course, user_course_lesson, address), ánh xạ từng quan hệ sang JPA với @EmbeddedId và FK ghép, rồi xử lý vòng lặp JSON khi trả entity hai chiều: @JsonIgnore, @JsonBackReference, @JsonIdentityInfo và DTO."
date: 2026-11-17
area: database
level: mid
kind: practice
series: backend-fundamentals
tags: [jpa, embedded-id, composite-key, jackson-recursion, json-ignore, dto]
---

> Cụm bài **ORM và JPA**: [1. Entity và repository](/posts/orm-va-jpa) · [2. Quan hệ entity](/posts/jpa-quan-he-va-persistence-context) · **3. Schema E-Learning, DTO, JSON** · [4. Persistence context và N+1](/posts/jpa-persistence-context-va-n-plus-1) · [5. JPQL, @Transactional, locking](/posts/orm-va-jpa-phan-2)

[Bài 2](/posts/jpa-quan-he-va-persistence-context) giải thích từng loại quan hệ trên một mô hình rút gọn. Bài này áp chúng vào **schema thật của pet project E-Learning** mà khoá học đưa ra: mười một bảng, ba bộ trạng thái, một quan hệ n-n có thuộc tính và một bảng tiến độ với khoá ghép. Nửa sau giải quyết vấn đề xuất hiện ngay khi trả các entity đó ra API: Jackson lặp vô hạn trên quan hệ hai chiều, vì sao slide dùng `@JsonIgnore`, và vì sao cách đúng là DTO.

Nên đọc trước [bài 1](/posts/orm-va-jpa) (entity, repository, các tầng) và [bài 2](/posts/jpa-quan-he-va-persistence-context) (owning side, `mappedBy`, cascade). Mọi mapping trong bài mình đã chạy thử trên Hibernate 6.6 với H2.

## 1. Schema E-Learning của khoá và cách ánh xạ sang JPA

[Bài 2](/posts/jpa-quan-he-va-persistence-context) dùng một thiết kế rút gọn để giải thích từng loại quan hệ. Slide buổi ORM 2 thì đưa **thiết kế đầy đủ** của pet project E-Learning, và bài tập yêu cầu ánh xạ đúng thiết kế đó. Mục này dựng lại schema ấy và chọn mapping JPA cho từng quan hệ. (Phần truy vấn SQL trên cùng mô hình nằm ở [bài tập SQL JOIN và GROUP BY](/posts/bai-tap-sql-join-group-by).)

### 1.1. Các bảng và quan hệ

```mermaid
erDiagram
  USERS ||--o| FULL_NAME : has
  USERS ||--o{ USER_ADDRESS : "lives at"
  ADDRESS ||--o{ USER_ADDRESS : houses
  USERS ||--o{ USER_COURSE : enrolls
  COURSE ||--o{ USER_COURSE : "enrolled by"
  TEACHER ||--o{ COURSE : teaches
  COURSE ||--o{ CHAPTER : contains
  CHAPTER ||--o{ LESSON : contains
  USER_COURSE ||--o{ USER_COURSE_LESSON : tracks
  LESSON ||--o{ USER_COURSE_LESSON : "progress of"

  USERS {
    bigint id PK
    varchar username UK
    varchar password
    varchar nickname
    varchar status
  }
  FULL_NAME {
    bigint id PK
    varchar first_name
    varchar mid_name
    varchar last_name
    bigint user_id FK
  }
  USER_COURSE {
    bigint user_id PK,FK
    bigint course_id PK,FK
    int rating
    varchar review
    varchar status
  }
  USER_COURSE_LESSON {
    bigint user_id FK
    bigint course_id FK
    bigint lesson_id FK
    varchar status
  }
  LESSON {
    bigint id PK
    varchar name
    varchar type
    varchar url
    int sort_order
    bigint chapter_id FK
  }
  ADMIN {
    bigint id PK
    varchar username UK
    varchar password
    varchar status
  }
```

| Bảng | Cột chính | Vai trò |
| --- | --- | --- |
| `user` | `id`, `username` (unique), `password`, `nickname`, `status` | Học viên |
| `full_name` | `id`, `first_name`, `mid_name`, `last_name`, `status`, `user_id` FK | Phía phụ thuộc của quan hệ 1-1 với `user` |
| `admin`, `teacher` | `id`, `username` (unique), `password`, `status` | Tài khoản quản trị và giảng viên, mỗi loại một bảng |
| `course` | `id`, `name`, `description`, `status`, `teacher_id` FK | Teacher 1-n Course |
| `chapter` | `id`, `name`, `description`, `order`, `status`, `course_id` FK | Course 1-n Chapter |
| `lesson` | `id`, `name`, `description`, `type`, `url`, `order`, `status`, `chapter_id` FK | Chapter 1-n Lesson |
| `user_course` | PK `(user_id, course_id)`, `rating`, `review`, `status` | n-n User–Course **có thuộc tính** (đánh giá, tiến độ khoá) |
| `user_course_lesson` | `user_id`, `course_id`, `lesson_id`, `status` | Tiến độ từng bài của một lượt đăng ký |
| `user_address`, `address` | `(user_id, address_id)`; `country`, `city`, `district`, `street`, `address_detail` | n-n User–Address **thuần** |

Mọi bảng (trừ hai bảng trung gian thuần) có thêm `created_date`, `updated_date`. Ba bộ giá trị cố định:

- `status` của các bảng cấu hình (`user`, `admin`, `teacher`, `course`, `chapter`, `lesson`): `ACTIVE` / `INACTIVE`.
- `status` của `user_course` và `user_course_lesson`: `START` (mặc định) / `PROCESSING` / `DONE`.
- `lesson.type`: `VIDEO` / `PDF` / `DOCX` / `SLIDE`.

### 1.2. Chỗ cần sửa khi làm theo slide

- Lỗi gõ trên sơ đồ: bảng "Tearcher" và cột "tearcher_id" (đúng là `teacher`, `teacher_id`), ghi chú "User_Course_Lession", "Lession" (đúng là `lesson`), và kiểu bài học "SLICE" (đúng là `SLIDE`). Gõ theo y nguyên thì tên bảng, tên cột và hằng enum sai từ đầu, sửa về sau là một migration.
- Hai tên đụng từ khoá SQL, xem khối dưới.

:::pitfall[Cột tên `order` và bảng tên `user` đụng từ khoá SQL]{level=junior}
Thiết kế E-Learning của khoá có cột `order` (thứ tự chương, bài) và bảng `user`. `ORDER` là từ khoá dành riêng trong mọi DBMS, nên `CREATE TABLE chapter (..., order INT)` hay câu SELECT Hibernate sinh ra sẽ lỗi cú pháp. `USER` là từ khoá dành riêng trong PostgreSQL và H2 (MySQL thì không), nên `@Table(name = "user")` chạy trên MySQL nhưng hỏng ngay khi test bằng H2 hoặc chuyển sang PostgreSQL. Cách sửa gọn nhất là đổi tên: `sort_order` (hoặc `position`) và `users`. Có thể giữ tên và quote (`@Column(name = "\"order\"")`, hoặc `hibernate.globally_quoted_identifiers=true`), nhưng khi đó mọi câu SQL viết tay cũng phải quote theo.
:::

### 1.3. Ánh xạ từng bảng

Phần chung (`created_date`, `updated_date`) đặt trong một `@MappedSuperclass`, và mỗi bộ giá trị cố định là một enum lưu dạng chuỗi:

```java
@MappedSuperclass
public abstract class BaseEntity {
    @CreationTimestamp
    @Column(name = "created_date", updatable = false)
    private Instant createdDate;

    @UpdateTimestamp
    @Column(name = "updated_date")
    private Instant updatedDate;
}

public enum Status { ACTIVE, INACTIVE }               // bảng cấu hình
public enum ProgressStatus { START, PROCESSING, DONE } // user_course, user_course_lesson
public enum LessonType { VIDEO, PDF, DOCX, SLIDE }
```

**User – FullName (1-1)**: FK `user_id` nằm ở `full_name` (phía phụ thuộc), nên `FullName` là owning side, có `unique = true` để DB thật sự chặn hai `full_name` cho một user. **User – Address (n-n thuần)**: `@ManyToMany` + `@JoinTable user_address`, dùng `Set`.

```java
@Entity
@Table(name = "users")
public class User extends BaseEntity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String username;

    @Column(nullable = false)
    private String password;            // chỉ lưu hash (BCrypt), không bao giờ trả ra API

    @Column(length = 50)
    private String nickname;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 50)
    private Status status = Status.ACTIVE;

    @OneToOne(mappedBy = "user", cascade = CascadeType.ALL, orphanRemoval = true)
    private FullName fullName;

    @ManyToMany
    @JoinTable(name = "user_address",
        joinColumns = @JoinColumn(name = "user_id"),
        inverseJoinColumns = @JoinColumn(name = "address_id"))
    private Set<Address> addresses = new HashSet<>();

    public void setFullName(FullName fullName) {   // giữ hai chiều đồng bộ
        this.fullName = fullName;
        fullName.setUser(this);
    }
}

@Entity
@Table(name = "full_name")
public class FullName extends BaseEntity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    private String firstName;
    private String midName;
    private String lastName;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 50)
    private Status status = Status.ACTIVE;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false, unique = true)
    private User user;
}

@Entity
@Table(name = "address")
public class Address {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private String country;
    private String city;
    private String district;
    private String street;
    private String addressDetail;

    @ManyToMany(mappedBy = "addresses")
    private Set<User> users = new HashSet<>();
}
```

So với code trên slide: slide dùng `private int id` và `fetch = FetchType.EAGER` ở phía `User`. Nên dùng `Long` (giá trị `null` nghĩa rõ ràng là "chưa lưu") và để LAZY ở phía owning; phía inverse của `@OneToOne` vẫn bị load ngay (xem khối cạm bẫy ở mục 1.4 của [bài 2](/posts/jpa-quan-he-va-persistence-context)), nên nếu API hiếm khi cần họ tên thì có thể bỏ hẳn field `fullName` ở `User`.

**Teacher – Course – Chapter – Lesson (chuỗi 1-n)**: mỗi bảng con giữ FK tới bảng cha bằng `@ManyToOne(fetch = LAZY, optional = false)`. Phía cha chỉ khai báo collection khi thật sự cần điều hướng, và không cascade `REMOVE`.

```java
@Entity
@Table(name = "course")
public class Course extends BaseEntity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 50)
    private String name;

    @Column(length = 1000)
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 50)
    private Status status = Status.ACTIVE;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "teacher_id", nullable = false)
    private Teacher teacher;

    @OneToMany(mappedBy = "course")
    @OrderBy("sortOrder")
    private List<Chapter> chapters = new ArrayList<>();
}

@Entity
@Table(name = "lesson")
public class Lesson extends BaseEntity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 50)
    private String name;

    @Column(length = 1000)
    private String description;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 50)
    private LessonType type;

    private String url;

    @Column(name = "sort_order", nullable = false)
    private int sortOrder;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 50)
    private Status status = Status.ACTIVE;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "chapter_id", nullable = false)
    private Chapter chapter;
}
```

`Teacher` (có `@OneToMany(mappedBy = "teacher") List<Course> courses`), `Admin` và `Chapter` (có `sortOrder` và `@ManyToOne Course course`) viết theo đúng khuôn trên.

**User – Course (n-n có thuộc tính)**: `user_course` có `rating`, `review`, `status`, nên **không** dùng `@ManyToMany` được. Ánh xạ thành entity `UserCourse` với khoá chính ghép `@EmbeddedId`, và `@MapsId` để hai cột của khoá cũng chính là hai FK:

```java
@Embeddable
public class UserCourseId implements Serializable {
    private Long userId;
    private Long courseId;

    protected UserCourseId() {}
    public UserCourseId(Long userId, Long courseId) { this.userId = userId; this.courseId = courseId; }

    @Override public boolean equals(Object o) {
        return o instanceof UserCourseId other
            && Objects.equals(userId, other.userId) && Objects.equals(courseId, other.courseId);
    }
    @Override public int hashCode() { return Objects.hash(userId, courseId); }
}

@Entity
@Table(name = "user_course")
public class UserCourse extends BaseEntity {
    @EmbeddedId
    private UserCourseId id;

    @MapsId("userId")
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id")
    private User user;

    @MapsId("courseId")
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "course_id")
    private Course course;

    private Integer rating;
    private String review;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 50)
    private ProgressStatus status = ProgressStatus.START;

    protected UserCourse() {}
    public UserCourse(User user, Course course) {
        this.id = new UserCourseId(user.getId(), course.getId());
        this.user = user;
        this.course = course;
    }

    public void markInProgress() {
        if (status == ProgressStatus.START) status = ProgressStatus.PROCESSING;
    }
}
```

**Tiến độ từng bài (`user_course_lesson`)**: mình dùng id tự tăng làm khoá chính và giữ bộ ba cột của slide trong một unique constraint. FK ghép `(user_id, course_id)` trỏ về `user_course`, nên DB chặn luôn việc ghi tiến độ cho khoá học mà user chưa đăng ký:

```java
@Entity
@Table(name = "user_course_lesson",
       uniqueConstraints = @UniqueConstraint(columnNames = {"user_id", "course_id", "lesson_id"}))
public class UserCourseLesson extends BaseEntity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumns({
        @JoinColumn(name = "user_id", referencedColumnName = "user_id"),
        @JoinColumn(name = "course_id", referencedColumnName = "course_id")
    })
    private UserCourse userCourse;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "lesson_id")
    private Lesson lesson;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 50)
    private ProgressStatus status = ProgressStatus.START;

    protected UserCourseLesson() {}
    public UserCourseLesson(UserCourse userCourse, Lesson lesson) {
        this.userCourse = userCourse;
        this.lesson = lesson;
    }

    public void complete() { this.status = ProgressStatus.DONE; }
}
```

Mình đã chạy bộ mapping này trên Hibernate 6.6 với H2 (chế độ MySQL): tạo user kèm họ tên và địa chỉ, giảng viên, khoá học, chương, bài, một lượt đăng ký và một dòng tiến độ, rồi đọc lại bằng `find(UserCourse.class, new UserCourseId(userId, courseId))`. Hibernate sinh đúng PK ghép cho `user_course`, FK ghép từ `user_course_lesson` sang `user_course`, `UNIQUE` cho `full_name.user_id`, và với `EnumType.STRING` thì tạo luôn cột kiểu `enum('ACTIVE','INACTIVE')`.

:::tradeoff[`@EmbeddedId` (khoá ghép) hay id tự tăng + unique constraint cho bảng trung gian có thuộc tính]{level=mid}
`UserCourse` dùng `@EmbeddedId` + `@MapsId`: đúng với schema của slide, không thêm cột, và tra cứu theo cặp `(userId, courseId)` là tra theo khoá chính. Cái giá: phải viết class id với `equals`/`hashCode`, và vì id được gán sẵn nên `repository.save()` của Spring Data coi entity là "đã tồn tại" và đi đường `merge`, bắn thêm một SELECT trước INSERT (dùng `entityManager.persist`, implement `Persistable`, hoặc thêm `@Version` để tránh). `UserCourseLesson` dùng id tự tăng + `UNIQUE(user_id, course_id, lesson_id)`: entity đơn giản, `save()` đi đường `persist`, bảng khác muốn trỏ tới chỉ cần một cột FK; đổi lại có thêm một cột và một index. Quy tắc của mình: bảng trung gian ít khi bị bảng khác tham chiếu thì dùng khoá ghép; bảng sẽ có bảng con hoặc được gọi qua API bằng id thì dùng surrogate id. Dù chọn cách nào, **unique constraint trên cặp FK là bắt buộc**.
:::

:::tradeoff[Ba bảng `user`, `admin`, `teacher` riêng hay một bảng tài khoản + vai trò]{level=mid}
Slide tách ba bảng có cột gần giống hệt nhau (`username`, `password`, `status`, ngày tạo/sửa). Ưu điểm: mỗi loại tài khoản có cột riêng thoải mái, phân quyền theo bảng đơn giản. Nhược điểm: đăng nhập phải tìm ở ba nơi, `username` chỉ unique trong từng bảng (một người vừa là giảng viên vừa là học viên phải có hai tài khoản), code xác thực bị nhân ba. Hệ thống thật thường dùng **một bảng `account`** + bảng `role` (hoặc `account_role`), còn thông tin riêng của giảng viên để ở bảng `teacher_profile` 1-1. Trong JPA, phần cột chung có thể gom bằng `@MappedSuperclass` (như `BaseEntity` ở trên); kế thừa entity thật (`@Inheritance`) thì cân nhắc kỹ vì mỗi chiến lược đều có giá (JOIN nhiều bảng hoặc cột NULL).
:::

:::pitfall[FK ghép sang `user_course` không đảm bảo bài học thuộc đúng khoá học]{level=senior}
FK `(user_id, course_id) → user_course` chặn được việc ghi tiến độ khi chưa đăng ký khoá, nhưng `lesson_id` chỉ trỏ tới `lesson`. Không có gì ở DB ngăn một dòng `(user 1, course 1, lesson 99)` trong khi bài 99 thuộc khoá 2, vì quan hệ lesson → chapter → course đi qua hai bước. Cách xử lý: kiểm tra trong service trước khi ghi (`lesson.getChapter().getCourse().getId().equals(courseId)`, nên làm bằng một query `exists` thay vì load hai cấp quan hệ); hoặc nếu cần DB tự đảm bảo, phi chuẩn hoá thêm `course_id` vào `lesson`, tạo `UNIQUE(id, course_id)` trên `lesson` và cho `user_course_lesson` một FK ghép `(lesson_id, course_id) → lesson(id, course_id)`. Cách sau chắc chắn hơn nhưng phải giữ `lesson.course_id` khớp với chương của nó.
:::

:::til[Hibernate tự chọn thứ tự cột của khoá chính ghép khi sinh bảng]{level=senior}
Khi để Hibernate sinh DDL cho `UserCourse`, nó tạo `primary key (course_id, user_id)` chứ không theo thứ tự khai báo `userId, courseId`. Thứ tự cột trong PK ghép quyết định index nào dùng được: PK `(course_id, user_id)` phục vụ tốt "học viên của khoá X" nhưng không giúp "khoá học của user Y". Đây thêm một lý do để viết schema bằng migration (Flyway) thay vì `ddl-auto`, và chủ động thêm index cho chiều tra cứu còn lại.
:::

## 2. Trả entity ra JSON: vòng lặp vô hạn, `@JsonIgnore` và DTO

### 2.1. Vấn đề: quan hệ hai chiều làm Jackson lặp mãi

Trong phần demo của slide, controller `GET /api/v1/users/{id}` trả thẳng entity `User`, và JSON trả về có `full_name` lồng bên trong cùng danh sách `addresses`. Muốn vậy chạy được, slide phải đặt `@JsonIgnore` lên field `FullName.user` và `Address.users`. Lý do: Jackson serialize bằng cách đi qua mọi getter/field. Với mapping hai chiều ở mục 1.3, nó đi `User → fullName → user → fullName → ...` không có điểm dừng.

Mình chạy đúng tình huống đó (Hibernate 6.6, Jackson 2.18, entity ở mục 1.3 chưa có `@JsonIgnore`), kết quả:

```text
JsonMappingException: Document nesting depth (1001) exceeds the maximum allowed
(1000, from `StreamWriteConstraints.getMaxNestingDepth()`)
(through reference chain: elearn.FullName["user"]->elearn.User["fullName"]->elearn.FullName["user"]->...)
```

Các bản Jackson cũ hơn không có giới hạn độ sâu này, nên lỗi hiện ra dưới dạng `StackOverflowError`, được bọc thành `JsonMappingException: Infinite recursion (StackOverflowError)`. Spring trả về 500 cho client.

:::pitfall[Trả entity quan hệ hai chiều ra API làm Jackson lặp vô hạn]{level=mid}
Khi `User` có `fullName` và `FullName` có `user` (hoặc `User.addresses` và `Address.users`), Jackson serialize `User → fullName → user → fullName → ...` mãi. Jackson 2.16 trở lên dừng ở độ sâu 1000 với `JsonMappingException: Document nesting depth (1001) exceeds the maximum allowed`; bản cũ hơn báo `Infinite recursion (StackOverflowError)`. Lỗi chỉ xuất hiện lúc serialize response, tức là sau khi service đã chạy xong và transaction đã commit, nên dễ bị bỏ qua khi test service riêng lẻ. Cách sửa tận gốc là không đưa entity ra API mà map sang DTO; `@JsonIgnore` hay `@JsonBackReference` chỉ cắt vòng lặp.
:::

### 2.2. Cách của slide: `@JsonIgnore` ở phía tham chiếu ngược

```java
@Entity
@Table(name = "full_name")
public class FullName {
    // ...
    @JsonIgnore
    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false, unique = true)
    private User user;
}

@Entity
@Table(name = "address")
public class Address {
    // ...
    @JsonIgnore
    @ManyToMany(mappedBy = "addresses")
    private Set<User> users = new HashSet<>();
}
```

Vòng lặp bị cắt: serialize `User` thì có `fullName`, nhưng trong `fullName` không còn `user`. Đổi lại:

- **Một chiều bị mất vĩnh viễn trong JSON.** API `GET /addresses/{id}` không bao giờ trả được danh sách người ở, kể cả khi màn hình đó cần.
- **Mọi field còn lại của entity đều ra API.** Mình chạy thử bản có `@JsonIgnore`, JSON trả về là `{"id":1,"username":"johndoe","password":"$2a$10$hash","fullName":{"id":1,"lastName":"Doe"}}`. Entity `User` và `Teacher` trên slide đều có cột `password`.

:::pitfall[Trả entity ra API làm lộ cột `password` và mọi cột nội bộ]{level=junior}
Entity ánh xạ **toàn bộ** bảng, nên trả entity ra controller là trả mọi cột: `password` (kể cả đã hash, lộ hash vẫn là sự cố bảo mật vì có thể bị dò offline), trạng thái nội bộ, ngày giờ hệ thống. `@JsonIgnore` trên `password` chữa được từng chỗ, nhưng mỗi cột mới thêm vào bảng sẽ tự động xuất hiện trong API cho tới khi có người nhớ chặn. DTO làm ngược lại: chỉ những field được liệt kê mới ra ngoài, thêm cột vào bảng không đổi hợp đồng API.
:::

### 2.3. Các cách khác của Jackson

| Cách | Đặt ở đâu | JSON của `User` (đã chạy thử) | Ghi chú |
| --- | --- | --- | --- |
| `@JsonIgnore` | Phía tham chiếu ngược | `{"id":1,...,"fullName":{"lastName":"Doe"}}` | Đơn giản; chiều ngược mất hẳn |
| `@JsonManagedReference` / `@JsonBackReference` | `@JsonManagedReference` ở phía cha, `@JsonBackReference` ở phía con | `{"id":1,"fullName":{"lastName":"Doe"}}` | Như `@JsonIgnore` khi ghi, nhưng khi đọc JSON vào thì Jackson tự gán lại tham chiếu ngược |
| `@JsonIdentityInfo` | Trên cả hai class | `{"id":1,"fullName":{"id":7,"lastName":"Doe","user":1}}` | Lần thứ hai gặp cùng object thì chỉ ghi id; client phải hiểu quy ước này |
| DTO (record) | Lớp riêng cho response | `{"id":1,"username":"johndoe","fullName":{...},"cities":[...]}` | Kiểm soát hoàn toàn, không dính Hibernate |

Một lỗi khác cùng gốc, hay gặp khi trả entity có quan hệ LAZY:

:::pitfall[Serialize proxy LAZY của Hibernate báo lỗi `hibernateLazyInitializer`]{level=mid}
Quan hệ `@ManyToOne(fetch = LAZY)` chưa được load là một **proxy** do Hibernate sinh ra (class kiểu `Teacher$HibernateProxy`). Jackson serialize proxy đó sẽ gặp field nội bộ `hibernateLazyInitializer` và báo `InvalidDefinitionException: No serializer found for class org.hibernate.proxy.pojo.bytebuddy.ByteBuddyInterceptor` (mình tái hiện được bằng `getReference` rồi serialize). Nếu proxy được chạm vào sau khi transaction đóng thì lỗi đổi thành `LazyInitializationException`. Đừng "chữa" bằng `@JsonIgnoreProperties({"hibernateLazyInitializer"})`, chuyển sang EAGER hay bật open-in-view: lỗi biến mất nhưng mỗi response lại bắn thêm query không kiểm soát (N+1). Map sang DTO trong service, khi transaction còn mở, và fetch đúng thứ cần.
:::

### 2.4. Cách nên dùng: map sang DTO trong service

```java
public record FullNameResponse(String firstName, String midName, String lastName) {
    static FullNameResponse from(FullName f) {
        return new FullNameResponse(f.getFirstName(), f.getMidName(), f.getLastName());
    }
}

public record AddressResponse(Long id, String country, String city, String district,
                              String street, String addressDetail) {
    static AddressResponse from(Address a) {
        return new AddressResponse(a.getId(), a.getCountry(), a.getCity(), a.getDistrict(),
                                   a.getStreet(), a.getAddressDetail());
    }
}

public record UserResponse(Long id, String username, String nickname, Status status,
                           FullNameResponse fullName, List<AddressResponse> addresses) {
    static UserResponse from(User u) {
        return new UserResponse(u.getId(), u.getUsername(), u.getNickname(), u.getStatus(),
                u.getFullName() == null ? null : FullNameResponse.from(u.getFullName()),
                u.getAddresses().stream().map(AddressResponse::from).toList());
    }
}

public interface UserRepository extends JpaRepository<User, Long> {
    @EntityGraph(attributePaths = {"fullName", "addresses"})   // lấy đủ trong một lần, tránh N+1
    Optional<User> findWithDetailsById(Long id);
}

@Service
public class UserService {
    private final UserRepository userRepository;
    public UserService(UserRepository userRepository) { this.userRepository = userRepository; }

    @Transactional(readOnly = true)
    public UserResponse get(long id) {
        return userRepository.findWithDetailsById(id)
                .map(UserResponse::from)              // map khi transaction còn mở
                .orElseThrow(() -> new UserNotFoundException(id));
    }
}

@RestController
@RequestMapping("/api/v1/users")
public class UserController {
    private final UserService userService;
    public UserController(UserService userService) { this.userService = userService; }

    @GetMapping("/{id}")
    public UserResponse get(@PathVariable long id) { return userService.get(id); }
}
```

Entity giờ không cần annotation Jackson nào, quan hệ hai chiều không còn là vấn đề vì DTO là cây không có vòng, và `password` không bao giờ rời khỏi service. Muốn JSON dùng `snake_case` như ví dụ trên slide (`full_name`, `address_detail`) thì đặt `spring.jackson.property-naming-strategy=SNAKE_CASE` hoặc `@JsonProperty` trên từng field của DTO.

:::tradeoff[Cắt vòng lặp JSON: `@JsonIgnore`, `@JsonBackReference`, `@JsonIdentityInfo` hay DTO]{level=mid}
`@JsonIgnore` và cặp `@JsonManagedReference`/`@JsonBackReference` sửa nhanh nhất (một annotation), nhưng gắn định dạng API vào entity, làm mất hẳn một chiều quan hệ trong mọi response, và vẫn để lộ mọi cột khác. `@JsonIdentityInfo` giữ được cả hai chiều nhưng sinh JSON khó dùng (lúc là object, lúc là id). DTO tốn thêm một lớp và một hàm map cho mỗi response, đổi lại: chỉ field cần thiết ra ngoài, đổi schema không làm vỡ API, không có proxy hay lazy loading lúc serialize, và mỗi API chọn hình dạng JSON riêng. Mình chỉ chấp nhận trả entity ở prototype hoặc tool nội bộ; mọi API thật dùng DTO (hoặc DTO projection ở tầng query, xem [bài 4](/posts/jpa-persistence-context-va-n-plus-1)).
:::

:::til[Jackson 3 đổi package nhưng `@JsonIgnore` vẫn ở chỗ cũ]{level=mid}
Spring Boot 4 chuyển sang Jackson 3, nơi phần lõi đổi package từ `com.fasterxml.jackson.core`/`databind` sang `tools.jackson.*` (ví dụ `com.fasterxml.jackson.databind.ObjectMapper` thành `tools.jackson.databind.ObjectMapper`, thường được tạo qua `JsonMapper.builder()`). Riêng các annotation như `@JsonIgnore`, `@JsonProperty`, `@JsonManagedReference` vẫn nằm trong `com.fasterxml.jackson.annotation`, nên code đặt annotation trên DTO hay entity không phải sửa khi nâng cấp; code dùng trực tiếp `ObjectMapper` thì có.
:::

## Bài tập

Bài tập của buổi ORM về quan hệ, trên pet project **E-Learning** (một bản khoá học khác dùng đề **quản lý khách sạn** với Hotel, Room, Employee; cách làm giống hệt). Đề đầy đủ ở bài [Pet project thực hành](/posts/pet-project-thuc-hanh); các bài tập tạo entity, repository và CRUD ở [bài 1 của cụm](/posts/orm-va-jpa).

### Bài 4: Khai báo quan hệ cho các entity E-Learning và tiếp tục làm API

**Yêu cầu (diễn đạt lại):** bổ sung annotation quan hệ (1-1, 1-n, n-n) cho các entity sao cho khớp với khoá ngoại trong schema E-Learning, rồi tiếp tục hoàn thiện logic dữ liệu phía sau các API.

**Lời giải, phần mapping:** đúng như mục 1.3.

- `User` 1-1 `FullName`: `FullName` giữ FK `user_id` (owning side, `unique = true`), `User` có `mappedBy = "user"` kèm `cascade = ALL` + `orphanRemoval` vì họ tên thuộc về user.
- `Teacher` 1-n `Course` 1-n `Chapter` 1-n `Lesson`: `@ManyToOne(fetch = LAZY, optional = false)` ở phía con, không cascade `REMOVE` từ phía cha.
- `User` n-n `Address`: `@ManyToMany` + `@JoinTable user_address`, kiểu `Set`.
- `User` n-n `Course` có thuộc tính: entity `UserCourse` với `@EmbeddedId` + `@MapsId`.
- Tiến độ: entity `UserCourseLesson`, FK ghép `(user_id, course_id)` sang `user_course`, unique trên bộ ba cột.

**Lời giải, phần API:** ba thao tác chính dùng các quan hệ trên: đăng ký khoá học, đánh dấu hoàn thành một bài, và xem thông tin user (mục 2.4).

```java
@Service
public class LearningService {
    private final UserRepository userRepository;
    private final CourseRepository courseRepository;
    private final LessonRepository lessonRepository;
    private final UserCourseRepository userCourseRepository;
    private final UserCourseLessonRepository progressRepository;
    private final EntityManager entityManager;

    // constructor injection, bỏ qua cho gọn

    @Transactional
    public EnrollmentResponse enroll(long userId, long courseId) {
        UserCourseId id = new UserCourseId(userId, courseId);
        if (userCourseRepository.existsById(id)) {
            throw new AlreadyEnrolledException(userId, courseId);          // → 409
        }
        Course course = courseRepository.findById(courseId)
                .filter(c -> c.getStatus() == Status.ACTIVE)
                .orElseThrow(() -> new CourseNotFoundException(courseId)); // → 404
        UserCourse enrollment = new UserCourse(userRepository.getReferenceById(userId), course);
        entityManager.persist(enrollment);   // id gán sẵn: persist thay vì save() để khỏi merge + SELECT
        return EnrollmentResponse.from(enrollment);
    }

    @Transactional
    public void completeLesson(long userId, long courseId, long lessonId) {
        UserCourse enrollment = userCourseRepository.findById(new UserCourseId(userId, courseId))
                .orElseThrow(() -> new NotEnrolledException(userId, courseId));
        if (!lessonRepository.existsByIdAndChapterCourseId(lessonId, courseId)) {
            throw new LessonNotInCourseException(lessonId, courseId);     // bài không thuộc khoá này
        }
        UserCourseLesson progress = progressRepository
                .findByUserCourseAndLessonId(enrollment, lessonId)
                .orElseGet(() -> progressRepository.save(
                        new UserCourseLesson(enrollment, lessonRepository.getReferenceById(lessonId))));
        progress.complete();                 // dirty checking sinh UPDATE khi commit
        enrollment.markInProgress();         // START → PROCESSING
    }
}

public interface LessonRepository extends JpaRepository<Lesson, Long> {
    boolean existsByIdAndChapterCourseId(Long lessonId, Long courseId);   // lesson.chapter.course.id
}

public interface UserCourseLessonRepository extends JpaRepository<UserCourseLesson, Long> {
    Optional<UserCourseLesson> findByUserCourseAndLessonId(UserCourse userCourse, Long lessonId);
}
```

Giải thích:

- `existsById` trước khi insert vẫn có race condition khi hai request đến cùng lúc. Primary key `(user_id, course_id)` là tuyến phòng thủ cuối: bắt `DataIntegrityViolationException` (hoặc `EntityExistsException`) và trả 409.
- `existsByIdAndChapterCourseId` là derived query đi qua `lesson.chapter.course.id`, chính là phần kiểm tra mà FK ghép không làm được (khối cạm bẫy cuối mục 1.3).
- `completeLesson` không gọi `save` cho `progress` đã tồn tại: entity đang managed nên dirty checking tự ghi (xem [bài 4](/posts/jpa-persistence-context-va-n-plus-1)).

Senior sẽ làm thêm: chuyển `user_course.status` sang `DONE` khi số bài `DONE` bằng tổng số bài của khoá (một câu `COUNT` hoặc cột đếm lưu sẵn, cập nhật nguyên tử); thêm index `(course_id)` cho `user_course` để tra "học viên của khoá"; viết test tích hợp với Testcontainers MySQL vì H2 không bắt được mọi khác biệt về kiểu `enum` và từ khoá.

## Câu hỏi phỏng vấn

### Junior

:::interview[Vì sao không nên trả entity JPA thẳng ra API?]{level=junior}
Entity ánh xạ toàn bộ bảng nên lộ mọi cột, kể cả `password` hay trường nội bộ. Quan hệ hai chiều làm Jackson lặp vô hạn, quan hệ LAZY gây `LazyInitializationException` hoặc lỗi serialize proxy, và Jackson chạm vào quan hệ nào là bắn thêm query (N+1). Ngoài ra API bị buộc vào schema: đổi tên cột là vỡ client. Trả DTO tách hợp đồng API khỏi mô hình lưu trữ.
:::

:::interview[Đặt tên cột là `order` hoặc bảng là `user` có vấn đề gì?]{level=junior}
`ORDER` là từ khoá SQL ở mọi DBMS, nên câu lệnh có cột `order` không quote sẽ lỗi cú pháp. `USER` là từ khoá trong PostgreSQL và H2, nên bảng `user` chạy trên MySQL nhưng hỏng khi test bằng H2 hay chuyển DB. Đổi tên (`sort_order`, `users`) là cách gọn nhất; quote được nhưng mọi SQL viết tay phải quote theo.
:::

### Mid

:::interview[Jackson báo lặp vô hạn khi serialize entity. Vì sao và sửa thế nào?]{level=mid}
Quan hệ hai chiều (`User.fullName` và `FullName.user`) khiến Jackson đi vòng mãi; Jackson mới dừng ở độ sâu 1000 với lỗi "nesting depth", bản cũ báo `Infinite recursion (StackOverflowError)`. Sửa tạm: `@JsonIgnore` hoặc `@JsonBackReference` ở phía ngược, hoặc `@JsonIdentityInfo`. Sửa đúng: map sang DTO trong service, khi đó entity không cần annotation Jackson và không có vòng.
:::

:::interview[Ánh xạ bảng trung gian n-n có thêm cột (rating, status) thế nào?]{level=mid}
Không dùng `@ManyToMany` được vì nó chỉ quản lý hai cột FK. Biến bảng trung gian thành entity riêng với hai `@ManyToOne`. Khoá chính có thể là `@EmbeddedId` gồm hai FK, dùng `@MapsId` để hai cột vừa là PK vừa là FK; hoặc id tự tăng kèm unique constraint trên cặp FK. Cách nào cũng phải có ràng buộc unique trên cặp FK.
:::

:::interview[Lỗi `No serializer found for class ...ByteBuddyInterceptor` khi trả entity là gì?]{level=mid}
Quan hệ LAZY chưa load là một proxy Hibernate; Jackson cố serialize field nội bộ `hibernateLazyInitializer` của proxy và thất bại. Nếu transaction đã đóng thì thành `LazyInitializationException`. Không nên che bằng `@JsonIgnoreProperties` hay EAGER; fetch đúng dữ liệu cần trong service (fetch join, `@EntityGraph`) rồi map sang DTO.
:::

### Senior

:::interview[Entity có `@EmbeddedId` được lưu bằng `repository.save()` thì có gì bất thường?]{level=senior}
Spring Data quyết định persist hay merge dựa vào id: id khác null nghĩa là "đã tồn tại". Khoá ghép luôn được gán trước khi lưu, nên `save()` đi đường `merge` và bắn một SELECT trước mỗi INSERT. Sửa bằng `entityManager.persist`, implement `Persistable<ID>` với `isNew()` tự quyết, hoặc thêm field `@Version` (version null nghĩa là entity mới).
:::

:::interview[Thiết kế ràng buộc sao cho tiến độ bài học chỉ được ghi cho khoá đã đăng ký và bài thuộc đúng khoá đó?]{level=senior}
FK ghép `(user_id, course_id)` từ `user_course_lesson` sang `user_course` đảm bảo đã đăng ký. Bài thuộc khoá thì FK đơn `lesson_id` không đảm bảo được vì lesson nối với course qua chapter. Hoặc kiểm tra trong service bằng một query `exists` theo `lesson.chapter.course.id`, hoặc phi chuẩn hoá `course_id` vào `lesson`, thêm `UNIQUE(id, course_id)` và FK ghép `(lesson_id, course_id)`. Cách DB chắc chắn hơn nhưng phải giữ `lesson.course_id` đồng bộ với chương.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng trong phỏng vấn |
| --- | --- | --- | --- |
| composite key | /kəmˈpɑː.zɪt kiː/ | khoá chính ghép nhiều cột | "The enrolment table uses a composite key of user and course." |
| embedded id | /ɪmˈbed.ɪd aɪ diː/ | class id nhúng cho khoá ghép | "I map the composite key with an embedded id and two MapsId associations." |
| derived identity | /dɪˈraɪvd aɪˈden.tə.ti/ | id lấy từ quan hệ (`@MapsId`) | "With derived identity, the foreign keys double as the primary key." |
| reserved word | /rɪˈzɜːrvd wɜːrd/ | từ khoá dành riêng của SQL | "`order` is a reserved word, so I renamed the column to `sort_order`." |
| serialization | /ˌsɪr.i.ə.ləˈzeɪ.ʃən/ | chuyển object thành JSON | "The bug only showed up during serialization, after the transaction had committed." |
| infinite recursion | /ˈɪn.fə.nət rɪˈkɜːr.ʒən/ | đệ quy vô hạn | "A bidirectional mapping sent Jackson into infinite recursion." |
| back reference | /bæk ˈref.ər.əns/ | tham chiếu ngược từ con về cha | "The back reference is skipped on output and restored on input." |
| DTO (data transfer object) | /diː tiː oʊ/ | object chở dữ liệu ra API | "Controllers only ever see DTOs, never entities." |
| mapped superclass | /mæpt ˈsuː.pər.klæs/ | lớp cha chứa cột chung, không phải entity | "Audit columns live in a mapped superclass." |
| leak | /liːk/ | để lộ dữ liệu | "Returning the entity leaked the password hash." |

## Tổng kết

- Schema E-Learning: chuỗi 1-n Teacher → Course → Chapter → Lesson, 1-1 User–FullName (FK ở `full_name`), n-n thuần User–Address (`@ManyToMany`), n-n có thuộc tính User–Course (entity `UserCourse` với `@EmbeddedId`), tiến độ `UserCourseLesson` với FK ghép.
- Sửa slide: `Tearcher`, `Lession`, `SLICE`; tránh tên `order`, `user`; lưu enum dạng chuỗi.
- Trả entity ra JSON gây lặp vô hạn, lộ field và lỗi proxy. `@JsonIgnore` chỉ cắt vòng lặp; DTO map trong service mới là cách đúng.

Tiếp theo: [ORM và JPA bài 4: persistence context, dirty checking và N+1](/posts/jpa-persistence-context-va-n-plus-1).

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
