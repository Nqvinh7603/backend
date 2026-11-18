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

[Bài 1](/posts/orm-va-jpa) đã dựng entity, repository và service cho từng bảng riêng lẻ. Ở bài này các entity bắt đầu trỏ vào nhau: khoá ngoại đặt ở bảng nào, entity nào "sở hữu" quan hệ, `mappedBy` nghĩa là gì, cascade đến đâu thì an toàn. Đây cũng là chỗ slide nói ngược thuật ngữ và là nguồn của bug kinh điển "đã add vào list mà cột FK vẫn `null`".

Nội dung: ánh xạ quan hệ 1-1, 1-n, n-n (owning side, `mappedBy`, cascade, `orphanRemoval`) trên một mô hình rút gọn. Nên đọc trước bài 1 và phần ERD, khoá ngoại trong cụm [Database](/posts/database-erd-join-group-by). Sau bài này, [bài 3](/posts/jpa-anh-xa-e-learning-va-json) áp các mapping vào schema E-Learning thật của khoá và xử lý vòng lặp JSON, [bài 4](/posts/jpa-persistence-context-va-n-plus-1) nói về persistence context và N+1, [bài 5](/posts/orm-va-jpa-phan-2) về JPQL, `@Transactional` và locking.

## 1. Quan hệ giữa các entity

### 1.1. Entity, attribute, relationship

- **Entity (thực thể)**: đối tượng cần lưu trữ, ví dụ Teacher, Course, Student.
- **Attribute (thuộc tính)**: các thông tin của thực thể: id, tên, tuổi...
- **Relationship (quan hệ)**: liên hệ giữa các thực thể, có ba loại:
  - **One-to-One (1-1)**: mỗi sinh viên chỉ được mượn một cuốn sách, mỗi cuốn chỉ cho một sinh viên mượn.
  - **One-to-Many (1-n)**: mỗi sinh viên mượn được nhiều cuốn sách.
  - **Many-to-Many (n-n)**: một sinh viên học nhiều lớp, một lớp có nhiều sinh viên.

### 1.2. Biểu diễn trong database quan hệ

Database quan hệ gồm nhiều bảng, mỗi bảng là một entity; các bảng liên kết với nhau qua khoá:

- **Primary key (khoá chính)**: cột (hoặc nhóm cột) định danh duy nhất mỗi dòng.
- **Foreign key (khoá ngoại)**: cột trỏ tới primary key của bảng khác, là "điểm chung" để nối hai bảng. DB kiểm tra ràng buộc: không thể trỏ tới dòng không tồn tại.

Cách đặt khoá ngoại theo từng loại quan hệ:

- **1-1**: về lý thuyết đặt FK ở bảng nào cũng được, nhưng **nên đặt ở bảng phụ thuộc** (bảng không tồn tại độc lập được) và thêm **UNIQUE** cho cột FK, nếu không thì DB vẫn cho phép hai dòng trỏ cùng một chỗ và quan hệ thực chất thành 1-n.
- **1-n**: FK **bắt buộc** đặt ở bảng phía "nhiều" (mỗi cuốn sách lưu `student_id`). Đặt ở phía "một" thì một ô phải chứa nhiều giá trị, vi phạm dạng chuẩn 1.
- **n-n**: cần **bảng trung gian** (join table) gồm hai cột FK trỏ về hai bảng; cặp hai cột này thường là primary key của bảng trung gian.

Thiết kế rút gọn dùng cho các ví dụ trong bài (schema đầy đủ của khoá, với chapter, lesson, tiến độ học và địa chỉ, được ánh xạ ở [bài 3](/posts/jpa-anh-xa-e-learning-va-json)):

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

### 1.3. Owning side và mappedBy (slide nói ngược)

Trước khi vào từng loại, cần nắm khái niệm quan trọng nhất của quan hệ hai chiều trong JPA:

- **Owning side (bên sở hữu)**: entity **giữ khoá ngoại**, được đánh dấu bằng `@JoinColumn` (hoặc `@JoinTable` với n-n). Hibernate **chỉ nhìn vào bên này** để quyết định ghi gì vào cột FK.
- **Inverse side (bên nghịch đảo)**: entity khai báo `mappedBy = "tênFieldBênKia"`. Bên này chỉ để điều hướng trong Java, **thay đổi ở đây không được ghi xuống DB**.

:::pitfall[Thay đổi chỉ ở phía `mappedBy` không được ghi xuống DB]{level=mid}
Trong quan hệ hai chiều của JPA, bên giữ khoá ngoại (`@JoinColumn`) là *owning side*, bên khai báo `mappedBy` là *inverse side*, và Hibernate chỉ nhìn owning side để ghi cột FK. Slide mô tả `mappedBy` là "chỉ định entity sở hữu mối quan hệ (entity không có khoá ngoại)". Ý về vị trí FK là đúng (bên có `mappedBy` không giữ FK), nhưng **thuật ngữ bị ngược**: theo đặc tả JPA, bên có `mappedBy` là *inverse side*, còn bên giữ FK mới là *owning side*. Nhầm chỗ này dẫn tới bug kinh điển: chỉ gọi `teacher.getCourses().add(course)` mà không `course.setTeacher(teacher)` thì cột `teacher_id` vẫn `null`.
:::

Giá trị của `mappedBy` là **tên field Java** ở entity bên kia, không phải tên cột.

### 1.4. Quan hệ 1-1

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
- Slide dùng `fetch = FetchType.EAGER`: lấy user là lấy luôn profile. Mặc định của `@OneToOne` và `@ManyToOne` đúng là EAGER, nhưng khuyến nghị là **luôn đặt LAZY** rồi fetch có chủ đích khi cần (lý do ở [bài 4 của cụm](/posts/jpa-persistence-context-va-n-plus-1)).

Mẹo senior: `@MapsId` cho `UserProfile` dùng chung primary key với `User` (`user_profiles.user_id` vừa là PK vừa là FK). Không cần cột id riêng, không cần index riêng, và tìm profile chỉ cần `findById(userId)`.

:::pitfall[Phía inverse của `@OneToOne` không lazy được]{level=senior}
Với quan hệ `@OneToOne` hai chiều (ví dụ `User` có field `profile` với `mappedBy`, `UserProfile` giữ FK), **phía inverse của @OneToOne không lazy được** trong Hibernate (không có bytecode enhancement): Hibernate phải query để biết là `null` hay có object, nên load `User` luôn kéo theo một query lấy `UserProfile`. Nếu không thật sự cần điều hướng từ `User`, bỏ hẳn field `profile` ở `User`.
:::

### 1.5. Quan hệ 1-n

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

### 1.6. Quan hệ n-n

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

### 1.7. Bảng tổng hợp

| Annotation | Owning side đặt gì | Inverse side đặt gì | Fetch mặc định |
| --- | --- | --- | --- |
| `@OneToOne` | `@JoinColumn` (hoặc `@MapsId`) | `mappedBy` | EAGER |
| `@ManyToOne` / `@OneToMany` | `@ManyToOne` + `@JoinColumn` | `@OneToMany(mappedBy)` | EAGER / LAZY |
| `@ManyToMany` | `@JoinTable(joinColumns, inverseJoinColumns)` | `mappedBy` | LAZY |

## Bài tập

Bài tập khai báo quan hệ của buổi này làm trên schema E-Learning đầy đủ, nên lời giải nằm ở [bài 3, Bài 4](/posts/jpa-anh-xa-e-learning-va-json). Các bài tạo entity, repository và CRUD ở [bài 1](/posts/orm-va-jpa).

### Đọc thêm từ slide

Slide gợi ý tự tìm hiểu entity relationship (đã trình bày ở mục 1), **Filter** trong Spring (servlet filter chạy trước DispatcherServlet, dùng cho logging, trace id, xác thực) và **Dependency Injection** (xem [IoC và Dependency Injection](/posts/ioc-va-dependency-injection)).

## Câu hỏi phỏng vấn

### Junior

:::interview[Trong quan hệ 1-n, khoá ngoại đặt ở đâu và vì sao?]{level=junior}
Ở bảng phía "nhiều" (mỗi course lưu `teacher_id`). Đặt ở phía "một" thì một ô phải chứa nhiều giá trị, vi phạm dạng chuẩn 1. Trong JPA, phía `@ManyToOne` giữ FK và là owning side.
:::

:::interview[mappedBy dùng để làm gì?]{level=junior}
Đánh dấu phía inverse của quan hệ hai chiều, giá trị là tên field ở entity bên kia. Phía có `mappedBy` không giữ FK và thay đổi ở đó không được ghi xuống DB; Hibernate chỉ dựa vào owning side (bên có `@JoinColumn`/`@JoinTable`).
:::

:::interview[`@OneToMany` một chiều không có `@JoinColumn` sinh ra gì?]{level=junior}
Hibernate coi nó như n-n và tạo thêm bảng trung gian (ví dụ `teacher_courses`), mỗi lần thêm con là thêm một INSERT vào bảng đó, dù về nghiệp vụ chỉ cần cột `teacher_id` ở bảng con. Nếu chỉ cần một chiều, map `@ManyToOne` ở phía con; nếu cần cả hai chiều, thêm `@OneToMany(mappedBy = ...)` ở phía cha.
:::

### Mid

:::interview[CascadeType.REMOVE và orphanRemoval khác nhau ra sao?]{level=mid}
`REMOVE` xoá con khi cha bị xoá. `orphanRemoval` xoá con khi con bị gỡ khỏi collection của cha (mất liên kết), kể cả khi cha vẫn còn. Cả hai chỉ phù hợp với quan hệ sở hữu thật sự, không bao giờ dùng cho `@ManyToMany`.
:::

:::interview[Vì sao nên dùng Set thay vì List cho @ManyToMany?]{level=mid}
`List` không có cột thứ tự là bag: khi xoá một phần tử, Hibernate xoá hết các dòng của entity đó trong bảng trung gian rồi chèn lại phần còn lại. `Set` cho phép xoá đúng một dòng. Fetch join hai bag cùng lúc còn gây `MultipleBagFetchException`.
:::

:::interview[Khi nào dùng `@ManyToMany`, khi nào tách bảng trung gian thành entity riêng?]{level=mid}
`@ManyToMany` + `@JoinTable` khi bảng trung gian chỉ có hai cột FK (course–tag, user–address). Ngay khi quan hệ cần thuộc tính riêng (ngày đăng ký, điểm, trạng thái, đánh giá) thì phải là entity riêng với hai `@ManyToOne`, có unique constraint trên cặp FK. Nhiều team mặc định dùng entity riêng ngay từ đầu vì thêm cột vào quan hệ là chuyện thường xảy ra.
:::

### Senior

:::interview[Vì sao @OneToOne phía inverse luôn bị load ngay dù đặt LAZY?]{level=senior}
Để tạo proxy, Hibernate cần biết quan hệ là `null` hay có giá trị. Phía owning có cột FK nên biết ngay; phía inverse không có cột nào, nên phải query bảng kia. Cách xử lý: dùng `@MapsId` và chỉ map một chiều từ phía con, hoặc bật bytecode enhancement, hoặc thay bằng truy vấn tường minh khi cần.
:::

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

## Tổng kết

- FK ở phía nhiều; với 1-1 đặt ở bảng phụ thuộc và thêm `UNIQUE`; n-n cần bảng trung gian.
- Bên giữ FK là owning side, bên `mappedBy` là inverse side; dùng helper method giữ hai chiều đồng bộ.
- Mặc định LAZY; cascade `ALL`/`orphanRemoval` chỉ cho composition thật; `Set` cho `@ManyToMany`; quan hệ có thuộc tính thì tách entity trung gian.

Tiếp theo: [ORM và JPA bài 3: ánh xạ schema E-Learning, DTO và vòng lặp JSON](/posts/jpa-anh-xa-e-learning-va-json).

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
