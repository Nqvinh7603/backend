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

:::summary
```mermaid
flowchart LR
  C["Course.teacher<br/>@ManyToOne"] -->|"Hibernate ghi"| F[("courses.teacher_id")]
  T["Teacher.courses<br/>mappedBy"] -.->|"chỉ để đọc"| F
```

- Database chỉ có một chiều thật: FK nằm ở một bảng. Object trong Java có hai chiều, ORM chỉ tin một chiều.
- Owning side là bên giữ FK (`@JoinColumn`, `@JoinTable`); bên có `mappedBy` chỉ để điều hướng.
- Chỉ sửa phía `mappedBy` thì FK vẫn `null`: dùng helper cập nhật cả hai chiều.
- Mọi quan hệ để LAZY; cascade `ALL` và `orphanRemoval` chỉ cho composition thật, không bao giờ cho `@ManyToMany`.
- n-n dùng `Set`; bảng trung gian cần thêm cột thì tách thành entity riêng.

**Đọc tiếp nếu:** bạn sắp map bảng có khoá ngoại, hoặc sắp duyệt entity AI viết có `mappedBy`, `cascade` hay `@ManyToMany`.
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

## 1. Vấn đề thật

Admin xoá tài khoản một giảng viên đã nghỉ. Một request `DELETE /teachers/7` trả `204`, kéo theo **12 khoá học và 3.400 lượt đăng ký** của học viên. Code không có dòng `delete` nào cho khoá học: chỉ một chữ `cascade = ALL` trên entity.

## 2. Vì sao xảy ra

**Ý chính:** trong database quan hệ chỉ có một chiều thật là khoá ngoại; object có hai chiều, nên ORM phải biết chiều nào là sự thật và thao tác lan tới đâu.

Hình dung FK là tên chủ trên giấy đăng ký xe. Danh sách xe trong sổ tay của chủ (`mappedBy`) chỉ để tra cứu: ghi thêm xe vào sổ tay không đổi được giấy đăng ký.

```mermaid
flowchart TD
  subgraph OBJ["Trong bộ nhớ: hai chiều"]
    T["Teacher.courses"] <--> C["Course.teacher"]
  end
  subgraph DB["Trong database: một chiều"]
    CT[("courses.teacher_id → teachers.id")]
  end
  C -->|"owning side: ORM ghi cột"| CT
  T -.->|"inverse side: bỏ qua khi ghi"| CT
```

Lỗi này không riêng JPA. EF Core, Django ORM, Prisma, GORM đều bắt bạn chỉ ra cột FK (`HasForeignKey`, `ForeignKey`, `@relation(fields: ...)`) và đều có tuỳ chọn xoá lan. Bốn dạng hay gặp:

| Lỗi | Triệu chứng | Gốc rễ |
| --- | --- | --- |
| FK `null` | lưu xong, `teacher_id` trống hoặc lỗi `NOT NULL` | chỉ sửa phía `mappedBy` |
| Xoá lan | xoá một dòng cha, mất cả cây dữ liệu | cascade `REMOVE`/`ALL` cho quan hệ không phải composition |
| Ghi lại cả bảng trung gian | gỡ 1 tag, log có 1 `DELETE` và 49 `INSERT` | n-n kiểu `List` không thứ tự ("bag") |
| Query thừa | mỗi lần load `User` có thêm một query lấy profile | phía inverse của 1-1 không lazy được |

## 3. Mô hình tư duy

**Ý chính:** trước khi viết annotation, trả lời ba câu: FK nằm ở bảng nào, con có sống được thiếu cha không, và code thật sự cần đi theo chiều nào.

- **FK nằm ở đâu** quyết định owning side: 1-n đặt ở phía "nhiều", 1-1 ở bảng phụ thuộc kèm `UNIQUE`, n-n ở bảng trung gian.
- **Con sống thiếu cha được không** quyết định cascade: `OrderLine` không sống thiếu `Order`, còn `Course` thì vẫn có giá trị khi giảng viên nghỉ.
- **Cần chiều nào** quyết định một chiều hay hai chiều: bắt đầu bằng `@ManyToOne` một chiều, thêm collection khi màn hình thật cần.

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `@ManyToOne` một chiều | mặc định cho mọi 1-n | |
| Thêm `@OneToMany(mappedBy)` | cần đi từ cha sang con, collection nhỏ | con có hàng chục nghìn dòng: query có phân trang |
| `cascade = ALL` + `orphanRemoval` | composition: `Order`-`OrderLine` | dữ liệu nghiệp vụ sống độc lập: `Teacher`-`Course` |
| `@OneToOne` + `@MapsId` | bảng phụ dùng chung PK với bảng chính | hai bảng có vòng đời riêng |
| `@ManyToMany` + `Set` | bảng trung gian chỉ có hai cột FK | cần thêm cột: ngày đăng ký, điểm |
| Entity trung gian (hai `@ManyToOne`) | quan hệ có thuộc tính riêng | chỉ là nhãn, không bao giờ thêm cột |

## 4. Trong Java

**Ý chính:** owning side mang thông tin cột, inverse side chỉ có `mappedBy` trỏ tên field Java bên kia; helper giữ hai chiều đồng bộ.

```java
@Entity
public class Course {
    @ManyToOne(fetch = FetchType.LAZY, optional = false)   // mặc định EAGER: đổi sang LAZY
    @JoinColumn(name = "teacher_id", nullable = false)     // owning side: giữ FK
    private Teacher teacher;

    @ManyToMany
    @JoinTable(name = "course_tags",
        joinColumns = @JoinColumn(name = "course_id"),
        inverseJoinColumns = @JoinColumn(name = "tag_id"))
    private Set<Tag> tags = new HashSet<>();               // Set, không List
}

@Entity
public class Teacher {
    @OneToMany(mappedBy = "teacher",                       // tên field, không phải tên cột
               cascade = {CascadeType.PERSIST, CascadeType.MERGE})  // không REMOVE
    private List<Course> courses = new ArrayList<>();

    public void addCourse(Course c) {
        courses.add(c);
        c.setTeacher(this);                                // ghi owning side, nếu không FK null
    }
}
```

Ngôn ngữ khác: EF Core khai báo `HasOne().WithMany().HasForeignKey()` và `OnDelete(DeleteBehavior.Restrict)`; Django dùng `ForeignKey(on_delete=models.PROTECT, related_name=...)`; Prisma ghi `@relation(fields: [teacherId], references: [id], onDelete: Restrict)`. Mapping dưới đây đúng với Jakarta Persistence 3.2 và Hibernate 7 (Spring Boot 4).

::::deep[FK đặt ở đâu và mô hình ERD dùng trong bài]
Entity là thứ cần lưu (Teacher, Course), attribute là thông tin của nó (id, tên), relationship là liên hệ giữa các entity:

| Loại | Ví dụ |
| --- | --- |
| **One-to-One (1-1)** | Mỗi sinh viên mượn một cuốn sách, mỗi cuốn cho một người mượn |
| **One-to-Many (1-n)** | Mỗi sinh viên mượn được nhiều cuốn |
| **Many-to-Many (n-n)** | Một sinh viên học nhiều lớp, một lớp có nhiều sinh viên |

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
::::

::::deep[Owning side và mappedBy: thuật ngữ hay bị nói ngược]
Owning side là entity giữ FK (`@JoinColumn`, hoặc `@JoinTable` với n-n); Hibernate chỉ nhìn bên này để ghi FK. Bên có `mappedBy` là inverse side, chỉ để điều hướng. Giá trị của `mappedBy` là **tên field Java** bên kia, không phải tên cột.

:::pitfall[Thay đổi chỉ ở phía `mappedBy` không được ghi xuống DB]{level=mid}
Hay gặp mô tả `mappedBy` là "chỉ định entity sở hữu mối quan hệ (entity không có khoá ngoại)": đúng vị trí FK nhưng **ngược thuật ngữ**. Theo đặc tả JPA, bên có `mappedBy` là *inverse side*, bên giữ FK là *owning side*.

Bug kinh điển: chỉ gọi `teacher.getCourses().add(course)` mà không `course.setTeacher(teacher)` thì `teacher_id` vẫn `null`.
:::

Owning side luôn mang thông tin cột (`@JoinColumn`, `@MapsId`, `@JoinTable`); inverse side luôn là `mappedBy`.

| Annotation | Owning side đặt gì | Inverse side đặt gì | Fetch mặc định |
| --- | --- | --- | --- |
| `@OneToOne` | `@JoinColumn` (hoặc `@MapsId`) | `mappedBy` | EAGER |
| `@ManyToOne` / `@OneToMany` | `@ManyToOne` + `@JoinColumn` | `@OneToMany(mappedBy)` | EAGER / LAZY |
| `@ManyToMany` | `@JoinTable(joinColumns, inverseJoinColumns)` | `mappedBy` | LAZY |
::::

::::deep[Quan hệ 1-1 với @MapsId]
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

:::pitfall[Phía inverse của `@OneToOne` không lazy được]{level=senior}
Với `@OneToOne` hai chiều (`User.profile` có `mappedBy`, `UserProfile` giữ FK), phía inverse **không lazy được** nếu không bật bytecode enhancement: Hibernate phải query để biết `null` hay có object, nên load `User` luôn kéo thêm một query lấy `UserProfile`. Không cần điều hướng từ `User` thì bỏ hẳn field `profile`. Tài liệu Hibernate 7 khuyên dùng `@OneToOne` một chiều với `@MapsId`.
:::
::::

::::deep[Quan hệ 1-n đầy đủ, cascade và orphanRemoval]
`@ManyToOne` + `@JoinColumn` ở phía "nhiều" luôn là owning side; `@OneToMany(mappedBy)` ở phía "một". Helper `addCourse` ghi cả hai chiều để FK không `null`.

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

**Đừng làm `@OneToMany` một chiều không có `@JoinColumn`**: Hibernate tạo bảng trung gian `teacher_courses` như n-n, thêm bảng và nhiều SQL thừa. Chỉ cần một chiều thì chọn chiều `@ManyToOne`.
::::

::::deep[Quan hệ n-n, Set thay vì List và entity trung gian]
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

::::deep[Tham khảo]
- Hibernate ORM 7.2 User Guide, mục Associations (`@ManyToOne`/`@OneToOne` mặc định EAGER, `@OneToOne` hai chiều phía cha không lazy được nếu không có bytecode enhancement, `@ManyToMany` xoá rồi chèn lại bảng trung gian, không cascade `REMOVE` cho n-n): https://docs.hibernate.org/orm/7.2/userguide/html_single/
- Jakarta Persistence 3.2: https://jakarta.ee/specifications/persistence/3.2/
- Spring Boot 4.0 dùng Jakarta Persistence 3.2 và Hibernate 7: https://github.com/spring-projects/spring-boot/wiki/Spring-Boot-4.0-Release-Notes
::::

## 5. Làm việc với AI

**Ý chính:** AI sinh entity rất nhanh và hay chép mẫu `cascade = CascadeType.ALL`, `List` cho n-n, `FetchType.EAGER`; phần bạn phải tự kiểm là FK, vòng đời dữ liệu và SQL sinh ra.

**Giao cho AI:** sinh entity từ migration SQL có sẵn, viết helper `add…`/`remove…` cho hai chiều, viết integration test lưu rồi đọc lại từ DB. AI cũng tóm tắt tốt log SQL dài thành "câu nào chạy bao nhiêu lần".

**Tự kiểm trong code AI viết:**

- [ ] Mỗi `@JoinColumn` khớp đúng cột FK trong migration; `mappedBy` trỏ đúng tên field bên kia.
- [ ] Quan hệ hai chiều có helper cập nhật cả owning side.
- [ ] `@ManyToOne` và `@OneToOne` có `fetch = FetchType.LAZY`.
- [ ] Không có `REMOVE`/`ALL` trên `@ManyToMany` hay trên quan hệ mà con sống độc lập.
- [ ] `@ManyToMany` dùng `Set`; bảng trung gian có cột thứ ba thì là entity riêng.
- [ ] Không có `@OneToMany` một chiều thiếu `@JoinColumn` (sinh bảng thừa).
- [ ] Bật `spring.jpa.show-sql` hoặc log SQL trong test: số câu SQL khớp với kỳ vọng.

**Prompt mẫu:**

```text
Dưới đây là migration của bảng teachers, courses, tags, course_tags, enrollments.
1. Sinh entity JPA (Jakarta Persistence 3.2). Mọi @ManyToOne/@OneToOne để LAZY.
2. Với mỗi quan hệ, nêu bảng nào giữ FK, bên nào là owning side, bên nào mappedBy.
3. Nêu cascade bạn chọn cho từng quan hệ và vì sao; không cascade REMOVE nếu con sống độc lập.
4. Viết integration test: thêm course qua teacher.addCourse, flush, clear, đọc lại và kiểm teacher_id.
Chưa viết service cho tới khi tôi duyệt bảng ở bước 2 và 3.
```

## 6. Bài tập thời AI

**Ý chính:** luyện đọc mapping và log SQL, không luyện gõ annotation.

### Bài 1: Duyệt hàm import khoá học AI viết

AI viết hàm dưới đây, kèm mô tả "cascade PERSIST lo việc lưu khoá học". Test gọi hàm rồi đếm `teacher.getCourses().size()` thấy đúng 3. Tìm lỗi, nêu test chứng minh, rồi sửa.

```java
@Transactional
public void importCourses(long teacherId, List<String> titles) {
    Teacher t = teacherRepository.findById(teacherId).orElseThrow();
    for (String title : titles) {
        t.getCourses().add(new Course(title));   // Teacher.courses có mappedBy = "teacher"
    }
}
```

::::deep[Lời giải Bài 1]
- Lỗi: chỉ thêm vào phía `mappedBy`. Cascade `PERSIST` vẫn chèn dòng `courses`, nhưng Hibernate không nhìn collection này để ghi FK, nên `teacher_id` là `null`. Nếu cột `NOT NULL` thì lỗi lúc flush; nếu không, khoá học mồ côi âm thầm.
- Test kia xanh vì đọc lại collection trong bộ nhớ. Test đúng: `flush()`, `clear()`, rồi query `courses` theo `teacher_id` từ DB, hoặc đọc lại `course.getTeacher().getId()`.
- Sửa: gọi `t.addCourse(new Course(title))`, helper ghi `course.setTeacher(this)`. Đặt `nullable = false` trên `@JoinColumn` và `NOT NULL` trong migration để lỗi lộ sớm.
::::

### Bài 2: Chọn giữa hai thiết kế Student-Course

Học viên đăng ký khoá học; tháng sau sản phẩm cần lưu ngày đăng ký, sau nữa là điểm và tiến độ. AI đưa hai phương án: **(A)** `@ManyToMany List<Course> courses` với `@JoinTable(name = "student_courses")`; **(B)** entity `Enrollment` với hai `@ManyToOne` và unique constraint trên cặp FK. Chọn một, giải thích, và nêu khi nào lựa chọn kia mới đúng.

::::deep[Lời giải Bài 2]
- Chọn **(B)**. Quan hệ có thuộc tính riêng (ngày đăng ký, điểm), không đặt được vào `@JoinTable`. Entity riêng còn cho unique constraint `(student_id, course_id)`, query trực tiếp `Enrollment`, phân trang theo ngày.
- (A) còn hai lỗi: `List` không thứ tự là bag, gỡ một khoá là xoá rồi chèn lại mọi dòng của học viên đó; và chuyển từ (A) sang (B) sau này cần migration dữ liệu.
- (A) chỉ đúng khi bảng trung gian chắc chắn chỉ có hai cột FK, như `Course`-`Tag`, và khi đó dùng `Set`.
::::

### Bài 3: Đọc một sự cố

Sau đợt deploy, chức năng "xoá giảng viên nghỉ việc" chạy một lần trên production. Log SQL của request đó:

```text
delete from enrollments where id=?      -- 3400 lần
delete from courses where id=?          -- 12 lần
delete from teachers where id=?         -- 1 lần
```

Diff vừa deploy có dòng `@OneToMany(mappedBy = "teacher", cascade = CascadeType.ALL)` trên `Teacher.courses`, và `Course.enrollments` đã có `cascade = ALL` từ trước. Chẩn đoán, việc làm trong 15 phút, và sửa gốc.

::::deep[Lời giải Bài 3]
- Chẩn đoán: cascade `REMOVE` (nằm trong `ALL`) lan hai tầng, `Teacher` → `Course` → `Enrollment`. Hibernate xoá từng dòng con trước để không vướng FK, nên log có 3.400 câu `delete` riêng lẻ.
- 15 phút: tắt chức năng xoá (feature flag hoặc rollback), khoanh thời điểm, khôi phục ba bảng từ backup hoặc point-in-time recovery vào một schema tạm rồi chép lại đúng các dòng bị xoá.
- Sửa gốc: `Teacher.courses` chỉ cascade `PERSIST`/`MERGE`. Giảng viên nghỉ thì đánh dấu trạng thái (soft delete), chuyển khoá học cho người khác. Thêm `ON DELETE RESTRICT` ở FK để DB từ chối lần sau, và một test khẳng định xoá teacher còn khoá học thì báo lỗi.
::::

::::deep[Thêm: bài tập trên schema E-Learning và đọc thêm]
Bài tập khai báo quan hệ dùng schema E-Learning đầy đủ, lời giải ở [bài 3, Bài 4](/posts/jpa-anh-xa-e-learning-va-json). Bài tạo entity, repository, CRUD ở [bài 1](/posts/orm-va-jpa). Nên đọc trước bài 1 và phần ERD, khoá ngoại trong cụm [Database](/posts/database-erd-join-group-by).

Nên tự tìm hiểu thêm **Filter** trong Spring (servlet filter chạy trước DispatcherServlet, dùng cho logging, trace id, xác thực) và **Dependency Injection** (xem [IoC và Dependency Injection](/posts/ioc-va-dependency-injection)).

Sau bài này: [bài 3](/posts/jpa-anh-xa-e-learning-va-json) áp mapping vào schema E-Learning thật và xử lý vòng lặp JSON, [bài 4](/posts/jpa-persistence-context-va-n-plus-1) nói về persistence context và N+1, [bài 5](/posts/orm-va-jpa-phan-2) về JPQL, `@Transactional` và locking.
::::

## Ghi nhớ

- [ ] Nói được FK đặt ở bảng nào cho 1-1, 1-n, n-n; vì sao 1-1 cần `UNIQUE`.
- [ ] Owning side là bên giữ FK; `mappedBy` là inverse side, trỏ tên field bên kia.
- [ ] Giải thích được vì sao chỉ `teacher.getCourses().add(course)` thì `teacher_id` vẫn `null`.
- [ ] Mọi quan hệ để LAZY; biết phía inverse của `@OneToOne` không lazy được.
- [ ] Chọn cascade theo câu hỏi "con có sống thiếu cha không"; biết khi nào `ALL`/`orphanRemoval` xoá nhầm dữ liệu.
- [ ] Chọn `@ManyToMany` với `Set` hay entity trung gian riêng.
- [ ] Duyệt entity AI sinh theo checklist mục 5, đòi test flush-clear-đọc lại làm bằng chứng.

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
