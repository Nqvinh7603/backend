---
title: "ORM và JPA: quan hệ entity 1-1, 1-n, n-n và mappedBy"
description: "Ánh xạ quan hệ 1-1, 1-n, n-n trong JPA: đặt khoá ngoại ở đâu, owning side và mappedBy, @MapsId, cascade và orphanRemoval, Set thay vì List cho @ManyToMany, và khi nào cần entity trung gian riêng."
date: 2026-11-17
area: database
level: mid
kind: concept
series: backend-fundamentals
tags: [jpa, entity-relationships, mapped-by, owning-side, cascade, many-to-many]
---

> Cụm bài **ORM và JPA**: [1. Entity và repository](/posts/orm-va-jpa) · **2. Quan hệ entity** · [3. Schema E-Learning, DTO, JSON](/posts/jpa-anh-xa-e-learning-va-json) · [4. Persistence context và N+1](/posts/jpa-persistence-context-va-n-plus-1) · [5. JPQL, @Transactional, locking](/posts/orm-va-jpa-phan-2)

[Bài 1](/posts/orm-va-jpa) dựng entity cho từng bảng riêng lẻ; bài này cho chúng trỏ vào nhau: FK đặt ở đâu, owning side là gì, `mappedBy` nghĩa là gì, cascade tới đâu thì an toàn. Nên đọc trước bài 1 và phần ERD, khoá ngoại trong cụm [Database](/posts/database-erd-join-group-by).

:::summary
- FK đặt ở phía "nhiều"; 1-1 đặt ở bảng phụ thuộc kèm `UNIQUE`; n-n cần bảng trung gian.
- Owning side = bên giữ FK (`@JoinColumn`/`@JoinTable`); bên có `mappedBy` là inverse side.
- Bẫy số 1: chỉ sửa phía `mappedBy` thì FK vẫn `null`; helper method cập nhật cả hai chiều.
- Mọi quan hệ để LAZY, fetch có chủ đích khi cần.
- Cascade `ALL`/`orphanRemoval` chỉ cho composition thật; không bao giờ cho `@ManyToMany`.
- `@ManyToMany` dùng `Set`, không `List`; cần thêm cột thì tách entity trung gian.

**Hình dung:** FK là tên chủ trên giấy đăng ký xe; danh sách xe trong sổ tay của chủ (`mappedBy`) chỉ để tra cứu.
:::

::::sheet
### FK nằm ở đâu
Quan hệ trong Java phải khớp với **khoá ngoại** (FK, cột trỏ tới PK bảng khác) trong DB. Loại quan hệ quyết định FK nằm ở đâu.

| Quan hệ | FK đặt ở | Ghi chú |
| --- | --- | --- |
| 1-1 | Bảng phụ thuộc | Thêm `UNIQUE` |
| 1-n | Phía "nhiều" | Mỗi course lưu `teacher_id` |
| n-n | Bảng trung gian | Hai cột FK |

### Owning side và mappedBy
**Owning side** là bên giữ FK (`@JoinColumn`, `@JoinTable`); Hibernate chỉ nhìn bên này để ghi cột. Bên có **`mappedBy`** là inverse side, chỉ để điều hướng. Hay bị gọi ngược.

```mermaid
flowchart TD
  T["Teacher: @OneToMany(mappedBy)"] -.->|"chỉ điều hướng"| C["Course: @ManyToOne + @JoinColumn"]
  C -->|"Hibernate ghi"| F["Cột teacher_id"]
```

### Helper ghi cả hai chiều
Chỉ sửa phía `mappedBy` thì FK vẫn **`null`**. Viết helper cập nhật cả hai chiều, và để mọi quan hệ **LAZY**.

```java
@OneToMany(mappedBy = "teacher",
    cascade = {PERSIST, MERGE})
private List<Course> courses = new ArrayList<>();

public void addCourse(Course c) {
    courses.add(c);
    c.setTeacher(this); // ghi owning side
}
```

### Quan hệ n-n
Owning side đặt `@ManyToMany` + `@JoinTable`, bên kia `mappedBy`. Dùng **`Set`**, không cascade xoá; cần thêm cột thì tách **entity trung gian**.

- `List` không thứ tự là "bag": xoá một, chèn lại hết
- Thêm cột như ngày đăng ký: entity `Enrollment`
- Không bao giờ cascade `ALL` cho `@ManyToMany`

### Cascade và các bẫy mapping
Cascade `ALL`/**`orphanRemoval`** chỉ cho composition thật (con không sống thiếu cha). `REMOVE` xoá con khi xoá cha; `orphanRemoval` xoá con khi gỡ khỏi collection.

- `@OneToMany` một chiều thiếu `@JoinColumn`: thêm bảng thừa
- Inverse `@OneToOne` không lazy được
- `@MapsId`: profile dùng chung PK với user

### Ghi nhớ
- FK ở phía "nhiều"; 1-1 thêm `UNIQUE`.
- Owning side giữ FK; `mappedBy` là inverse.
- Mọi quan hệ để LAZY, fetch có chủ đích.
- `@ManyToMany` dùng `Set`.
### Điểm phỏng vấn
- `mappedBy` dùng làm gì? → Đánh dấu inverse side, trỏ tên field bên kia.
- REMOVE khác orphanRemoval? → REMOVE theo cha; orphanRemoval khi gỡ khỏi collection.
- Vì sao inverse `@OneToOne` load ngay? → Không có FK, phải query để biết null.
### Lỗi thường gặp
- Chỉ add vào list phía `mappedBy`, FK lưu xuống là `null`.
- Dùng `List` cho `@ManyToMany`, bảng trung gian bị xoá chèn lại.
- Cascade `ALL` cho quan hệ không phải composition.
::::


## 1. Quan hệ giữa các entity

**Ý chính:** quan hệ trong Java phải khớp với FK trong DB; JPA cần biết bên nào giữ FK để ghi cột đó.

### 1.1. Entity, attribute, relationship

Entity là thứ cần lưu (Teacher, Course), attribute là thông tin của nó (id, tên), relationship là liên hệ giữa các entity:

| Loại | Ví dụ |
| --- | --- |
| **One-to-One (1-1)** | Mỗi sinh viên mượn một cuốn sách, mỗi cuốn cho một người mượn |
| **One-to-Many (1-n)** | Mỗi sinh viên mượn được nhiều cuốn |
| **Many-to-Many (n-n)** | Một sinh viên học nhiều lớp, một lớp có nhiều sinh viên |

### 1.2. Biểu diễn trong database quan hệ

Bảng nối nhau bằng foreign key (FK: cột trỏ tới primary key bảng khác, DB không cho trỏ tới dòng không tồn tại). Loại quan hệ quyết định FK nằm ở đâu.

| Quan hệ | FK đặt ở đâu | Vì sao |
| --- | --- | --- |
| 1-1 | **bảng phụ thuộc** (không tồn tại độc lập được), thêm **UNIQUE** | thiếu UNIQUE thì hai dòng trỏ cùng chỗ, quan hệ thực chất thành 1-n |
| 1-n | **bắt buộc** ở phía "nhiều" (mỗi sách lưu `student_id`) | đặt ở phía "một" thì một ô chứa nhiều giá trị, vi phạm dạng chuẩn 1 |
| n-n | **bảng trung gian** (join table) với hai cột FK | cặp hai FK thường là primary key của bảng trung gian |

Mô hình rút gọn dùng trong bài (schema đầy đủ với chapter, lesson, tiến độ, địa chỉ ở [bài 3](/posts/jpa-anh-xa-e-learning-va-json)):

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

Student - Course bản chất là n-n, nhưng cần lưu ngày đăng ký, thanh toán, tiến độ nên bảng trung gian thành entity riêng `Enrollment`.

### 1.3. Owning side và mappedBy (hay bị nói ngược)

Owning side là entity giữ FK (`@JoinColumn`, hoặc `@JoinTable` với n-n); Hibernate chỉ nhìn bên này để ghi FK. Bên có `mappedBy` là inverse side, chỉ để điều hướng. Giá trị của `mappedBy` là **tên field Java** bên kia, không phải tên cột.

:::pitfall[Thay đổi chỉ ở phía `mappedBy` không được ghi xuống DB]{level=mid}
Hay gặp mô tả `mappedBy` là "chỉ định entity sở hữu mối quan hệ (entity không có khoá ngoại)": đúng vị trí FK nhưng **ngược thuật ngữ**. Theo đặc tả JPA, bên có `mappedBy` là *inverse side*, bên giữ FK là *owning side*.

Bug kinh điển: chỉ gọi `teacher.getCourses().add(course)` mà không `course.setTeacher(teacher)` thì `teacher_id` vẫn `null`.
:::

### 1.4. Quan hệ 1-1

`@OneToOne` + `@JoinColumn` ở bảng phụ thuộc, `mappedBy` ở bảng chính. Ví dụ: mỗi `User` có đúng một `UserProfile` (họ tên, ngày sinh).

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

- `@JoinColumn(name = "user_id")` ở `UserProfile` là owning side, giữ FK tới `users`; `mappedBy = "user"` ở `User` là inverse side.
- `CascadeType.ALL` hợp lý vì profile thuộc về user.
- `@OneToOne` và `@ManyToOne` mặc định EAGER (nhiều ví dụ dùng `FetchType.EAGER`), nhưng nên **luôn đặt LAZY** ([bài 4 của cụm](/posts/jpa-persistence-context-va-n-plus-1)).
- `@MapsId`: `user_profiles.user_id` vừa là PK vừa là FK, không cần cột id, index riêng; tìm profile bằng `findById(userId)`.

::::deep[Vì sao phía inverse của @OneToOne vẫn bị load ngay]
:::pitfall[Phía inverse của `@OneToOne` không lazy được]{level=senior}
Với `@OneToOne` hai chiều (`User.profile` có `mappedBy`, `UserProfile` giữ FK), phía inverse **không lazy được** nếu không bật bytecode enhancement: Hibernate phải query để biết `null` hay có object, nên load `User` luôn kéo thêm một query lấy `UserProfile`. Không cần điều hướng từ `User` thì bỏ hẳn field `profile`.
:::
::::

### 1.5. Quan hệ 1-n

`@ManyToOne` + `@JoinColumn` ở phía "nhiều" luôn là owning side; `@OneToMany(mappedBy)` ở phía "một". Ví dụ: `Teacher` dạy nhiều `Course`, FK `teacher_id` nằm ở `courses`. Helper `addCourse` ghi cả hai chiều để FK không `null`.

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

- `@OneToMany` mặc định LAZY: `courses` chỉ query khi gọi tới (`teacher.getCourses().size()`).
- **`orphanRemoval = true`** xoá con khi con bị **gỡ khỏi collection**; `CascadeType.REMOVE` chỉ xoá con khi **xoá cha**. Dùng cho composition thật (`Order` - `OrderLine`).

:::tradeoff[Cascade `ALL` vs chỉ `PERSIST`/`MERGE` trên `@OneToMany`]{level=mid}
`CascadeType.ALL` cho `Teacher.courses` gồm cả `REMOVE`: xoá giảng viên là **xoá mọi khoá học**, course cascade xuống enrollment thì mất luôn dữ liệu học viên.

Dữ liệu nghiệp vụ quan trọng chỉ cascade `PERSIST`/`MERGE`, hoặc không cascade. `ALL` (kèm `orphanRemoval`) chỉ cho composition thật, nơi con không sống thiếu cha.
:::

::::deep[Bẫy @OneToMany một chiều không có @JoinColumn]
**Đừng làm `@OneToMany` một chiều không có `@JoinColumn`**: Hibernate tạo bảng trung gian `teacher_courses` như n-n, thêm bảng và nhiều SQL thừa. Chỉ cần một chiều thì chọn chiều `@ManyToOne`.
::::

### 1.6. Quan hệ n-n

Owning side đặt `@ManyToMany` + `@JoinTable`, bên kia `mappedBy`. Ví dụ kinh điển là `User` - `Address` (người ở nhiều địa chỉ, địa chỉ có nhiều người); pet project dùng `Course` - `Tag`.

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

- `@JoinTable`: `name` là bảng trung gian, `joinColumns` là FK về entity *đang đặt* `@JoinTable`, `inverseJoinColumns` là FK về entity còn lại.
- **Không cascade `REMOVE`/`ALL` cho `@ManyToMany`**: xoá course sẽ xoá luôn tag mà course khác đang dùng.

:::pitfall[`@ManyToMany` kiểu `List` xoá rồi chèn lại toàn bộ bảng trung gian]{level=mid}
**Dùng `Set`, không `List`.** `List` không có `@OrderColumn` là "bag": xoá một phần tử thì Hibernate **xoá toàn bộ** dòng của entity đó trong bảng trung gian rồi chèn lại phần còn lại.
:::

:::tradeoff[`@ManyToMany` vs entity trung gian riêng]{level=mid}
`@ManyToMany` + `@JoinTable` đủ khi bảng trung gian chỉ có hai cột FK (`course_tags`). **Cần thêm cột** (ngày đăng ký, điểm...) thì chuyển sang entity riêng với hai `@ManyToOne`, như `Enrollment`: thêm một entity phải quản lý, nhưng lưu được thuộc tính quan hệ và đặt unique constraint trên cặp FK.
:::

::::deep[Code entity trung gian Enrollment]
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
::::

### 1.7. Bảng tổng hợp

Owning side luôn mang thông tin cột (`@JoinColumn`, `@MapsId`, `@JoinTable`); inverse side luôn là `mappedBy`.

| Annotation | Owning side đặt gì | Inverse side đặt gì | Fetch mặc định |
| --- | --- | --- | --- |
| `@OneToOne` | `@JoinColumn` (hoặc `@MapsId`) | `mappedBy` | EAGER |
| `@ManyToOne` / `@OneToMany` | `@ManyToOne` + `@JoinColumn` | `@OneToMany(mappedBy)` | EAGER / LAZY |
| `@ManyToMany` | `@JoinTable(joinColumns, inverseJoinColumns)` | `mappedBy` | LAZY |

## Bài tập

Bài tập khai báo quan hệ dùng schema E-Learning đầy đủ, lời giải ở [bài 3, Bài 4](/posts/jpa-anh-xa-e-learning-va-json). Bài tạo entity, repository, CRUD ở [bài 1](/posts/orm-va-jpa).

### Đọc thêm

::::deep[Ba chủ đề nên tự đọc thêm]
Nên tự tìm hiểu entity relationship (mục 1), **Filter** trong Spring (servlet filter chạy trước DispatcherServlet, dùng cho logging, trace id, xác thực) và **Dependency Injection** (xem [IoC và Dependency Injection](/posts/ioc-va-dependency-injection)).

Sau bài này: [bài 3](/posts/jpa-anh-xa-e-learning-va-json) áp mapping vào schema E-Learning thật và xử lý vòng lặp JSON, [bài 4](/posts/jpa-persistence-context-va-n-plus-1) nói về persistence context và N+1, [bài 5](/posts/orm-va-jpa-phan-2) về JPQL, `@Transactional` và locking.
::::

## Ghi nhớ

- [ ] FK đặt ở bảng nào cho 1-1, 1-n, n-n; vì sao 1-1 cần `UNIQUE`.
- [ ] Owning side là bên giữ FK; `mappedBy` là inverse side, trỏ tên field bên kia.
- [ ] Vì sao chỉ `teacher.getCourses().add(course)` thì `teacher_id` vẫn `null`.
- [ ] Mọi quan hệ để LAZY; phía inverse của `@OneToOne` không lazy được.
- [ ] Khi nào cascade `ALL`/`orphanRemoval` an toàn, khi nào xoá nhầm dữ liệu.
- [ ] Vì sao `@ManyToMany` dùng `Set`, khi nào tách entity trung gian.

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng trong phỏng vấn |
| --- | --- | --- | --- |
| owning side | /ˈoʊ.nɪŋ saɪd/ | bên sở hữu quan hệ (giữ FK) | "Only changes on the owning side are written to the foreign key." |
| inverse side | /ˈɪn.vɜːrs saɪd/ | bên nghịch đảo (mappedBy) | "The collection with mappedBy is the inverse side." |
| foreign key | /ˈfɔːr.ən kiː/ | khoá ngoại | "The foreign key lives on the many side." |
| join table | /dʒɔɪn ˈteɪ.bəl/ | bảng trung gian | "A many-to-many relationship needs a join table." |
| bidirectional | /ˌbaɪ.dɪˈrek.ʃən.əl/ | hai chiều | "In a bidirectional mapping I keep both sides in sync with helper methods." |
| unidirectional | /ˌjuː.nɪ.dɪˈrek.ʃən.əl/ | một chiều | "A unidirectional many-to-one is usually all you need." |
| cascade | /kæsˈkeɪd/ | lan truyền thao tác | "I avoid cascading removals on many-to-many associations." |
| orphan removal | /ˈɔːr.fən rɪˈmuː.vəl/ | xoá bản ghi mồ côi | "Orphan removal deletes a line item once it's removed from the order." |
| composition | /ˌkɑːm.pəˈzɪʃ.ən/ | quan hệ sở hữu (con không sống thiếu cha) | "Cascade ALL only makes sense for true composition." |

Tiếp theo: [ORM và JPA bài 3: ánh xạ schema E-Learning, DTO và vòng lặp JSON](/posts/jpa-anh-xa-e-learning-va-json).
