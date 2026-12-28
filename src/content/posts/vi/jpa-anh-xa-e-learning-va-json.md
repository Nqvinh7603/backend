---
title: "ORM và JPA: ánh xạ schema E-Learning, DTO và vòng lặp JSON"
description: "Trả thẳng entity User ra API thì Jackson chạy vòng tới khi báo lỗi, chặn vòng xong thì mật khẩu lại lộ ra. Sửa bằng DTO, rồi ánh xạ phần còn lại của schema E-Learning: bảng đăng ký có điểm đánh giá, khoá ghép, và một lỗi mà khoá ngoại không bắt được."
date: 2026-11-17
area: database
level: mid
access: pro
kind: practice
series: backend-fundamentals
tags: [jpa, embedded-id, composite-key, jackson-recursion, json-ignore, dto]
---

> Cụm bài **ORM và JPA**: [1. Entity và repository](/posts/orm-va-jpa) · [2. Quan hệ entity](/posts/jpa-quan-he-va-persistence-context) · **3. Schema E-Learning, DTO, JSON** · [4. Persistence context và N+1](/posts/jpa-persistence-context-va-n-plus-1) · [5. JPQL, @Transactional, locking](/posts/orm-va-jpa-phan-2)

:::summary
Entity nối hai chiều mà trả ra API thì Jackson đi vòng mãi, và `@JsonIgnore` chỉ cắt được vòng, mọi cột khác vẫn lộ. Chép sang DTO ngay trong service rồi hãy trả. Bảng nối có thêm cột riêng, như điểm đánh giá, thì phải là một entity, còn `@ManyToMany` để dành cho bảng nối chỉ có hai khoá.
:::

::::sheet
### Schema E-Learning
Mỗi quan hệ có một mapping riêng. Chuỗi 1-n **Teacher → Course → Chapter → Lesson** dùng `@ManyToOne(fetch = LAZY)` ở bảng con, không cascade `REMOVE`.

```mermaid
flowchart TD
  T["teacher"] -->|1-n| C["course"]
  C -->|1-n| CH["chapter"]
  CH -->|1-n| L["lesson"]
  U["user"] -->|1-1| F["full_name"]
  U -->|"n-n có thuộc tính"| UC["user_course"]
  C --> UC
  U -->|"n-n thuần"| A["address"]
```

### Chọn mapping theo quan hệ
Bên giữ FK là **owning side**. n-n **thuần** dùng `@ManyToMany`; n-n **có thuộc tính** (`rating`, `status`) phải thành entity riêng.

| Quan hệ | Mapping |
| --- | --- |
| User 1-1 FullName | `FullName` giữ FK, `unique = true` |
| User n-n Address | `@ManyToMany` + `@JoinTable`, `Set` |
| User n-n Course | Entity `UserCourse`, `@EmbeddedId` |

### Entity trung gian có khoá ghép
**`@EmbeddedId`** là khoá ghép, **`@MapsId`** để hai cột khoá cũng là hai FK. Giá: id gán sẵn nên `save()` đi đường merge, bắn thêm một SELECT.

```java
@Entity @Table(name = "user_course")
public class UserCourse {
    @EmbeddedId private UserCourseId id;
    @MapsId("userId") @ManyToOne(fetch = LAZY)
    private User user;
    @MapsId("courseId") @ManyToOne(fetch = LAZY)
    private Course course;
    private Integer rating;
}
```

### Sửa schema trước khi chạy
Một sơ đồ E-Learning hay gặp có vài chỗ phải sửa trước khi chạy. FK ghép sang `user_course` chặn ghi tiến độ khi chưa đăng ký, nhưng **không** đảm bảo bài thuộc đúng khoá.

- Sửa chính tả: `Tearcher`, `Lession`, `SLICE`
- Tránh tên `order`, `user`: đụng từ khoá SQL
- Lưu enum dạng chuỗi (`EnumType.STRING`)
- "Bài thuộc khoá": kiểm trong service

### Trả JSON bằng DTO
Quan hệ hai chiều làm **Jackson lặp vô hạn**, và trả entity là lộ mọi cột kể cả `password`. **`@JsonIgnore`** chỉ cắt vòng; cách đúng là map sang **DTO** trong service khi transaction còn mở.

| Cách | Kết quả |
| --- | --- |
| `@JsonIgnore` | Cắt vòng, mất một chiều, vẫn lộ cột |
| `@JsonIdentityInfo` | Lần hai chỉ ghi id |
| DTO (record) | Kiểm soát hoàn toàn JSON |

### Ghi nhớ
- n-n có thêm cột thì thành entity riêng.
- 1-1: bên giữ FK là owning side, thêm unique.
- Đổi tên `order`, `user` để tránh từ khoá SQL.
- API thật luôn trả DTO, không trả entity.
### Điểm phỏng vấn
- Vì sao không trả entity ra API? → Lộ cột, lặp vô hạn, buộc API vào schema.
- n-n có rating, status? → Entity riêng với hai `@ManyToOne`.
- Lỗi `ByteBuddyInterceptor` là gì? → Jackson serialize proxy LAZY chưa load.
### Lỗi thường gặp
- Trả entity hai chiều ra API, Jackson lặp mãi, client nhận lỗi 500.
- Dùng `@JsonIgnore` rồi tưởng đã hết lộ `password`.
- Tưởng FK ghép đảm bảo bài học thuộc đúng khoá.
::::

Bạn viết xong entity cho trang học online, chạy ứng dụng, gọi thử `GET /api/v1/users/1`. Nhận về lỗi 500, trong log có dòng này:

```text
Document nesting depth (501) exceeds the maximum allowed (500, ...)
(through reference chain: User["fullName"]->FullName["user"]->User["fullName"]->FullName["user"]->...
```

`User` có `fullName`, `FullName` lại trỏ về `user`. Jackson cứ đi theo các field, từ người này sang tên rồi quay lại chính người đó. Spring Boot 4 dùng Jackson 3, nó dừng ở 500 tầng; Jackson 2 thì đi tới 1.000 mới dừng.

## Cắt được vòng, lộ mật khẩu

Tìm trên mạng thì cách đầu tiên thấy là gắn `@JsonIgnore` lên `FullName.user`. Gọi lại, có JSON. Kéo xuống thì thấy trong đó có `password`, đã hash nhưng vẫn là mật khẩu của học viên.

`@JsonIgnore` chỉ bỏ một field. Entity vẫn đi ra ngoài nguyên vẹn, kể cả những cột ai đó sẽ thêm vào năm sau. Và từ nay đổi tên một cột trong database là đổi luôn API. `@JsonManagedReference` với `@JsonBackReference` cũng vậy, chỉ khác cách viết.

Hãy khai rõ API trả gì:

```java
public record UserResponse(Long id, String username, String fullName) {}   // không có password
// service: return new UserResponse(u.getId(), u.getUsername(), u.getFullName().display());
```

Chép trong service, lúc transaction còn mở, vì `fullName` có thể chưa được tải lên. Làm vậy thì tắt được `spring.jpa.open-in-view`, và entity không còn tới tay Jackson nên cũng chẳng cần `@JsonIgnore` nữa. Viết thêm một test gọi API qua MockMvc và kiểm JSON không có `password`; bản sửa bằng `@JsonIgnore` sẽ đỏ ở test này.

## Ai giữ khoá ngoại

Xong API, quay lại schema:

```mermaid
erDiagram
  USERS ||--o| FULL_NAME : has
  USERS ||--o{ USER_COURSE : enrolls
  COURSE ||--o{ USER_COURSE : "enrolled by"
  COURSE ||--o{ CHAPTER : contains
  CHAPTER ||--o{ LESSON : contains
  USER_COURSE ||--o{ USER_COURSE_LESSON : tracks
```

Với mỗi đường nối, hỏi cột khoá ngoại nằm ở bảng nào. Entity của bảng đó giữ quan hệ, bên kia chỉ soi lại bằng `mappedBy`. `full_name` có cột `user_id`, nên `FullName` giữ, kèm `unique = true` để mỗi người chỉ có một tên. Chương thuộc khoá, bài thuộc chương thì đặt `@ManyToOne(fetch = FetchType.LAZY)` ở phía con. Mặc định của `@ManyToOne` là tải luôn, nên phải ghi `LAZY` ra.

Trước khi chạy, đổi vài cái tên. `order` là từ khoá SQL ở đâu cũng vậy, `user` là từ khoá trong PostgreSQL và H2, nên dùng `sort_order` và `users`. Enum thì lưu dạng chữ bằng `EnumType.STRING`, kẻo có người chèn một giá trị vào giữa là dữ liệu cũ đổi nghĩa.

## Đăng ký học có điểm đánh giá

Người học và khoá học là nhiều với nhiều, nên AI thường đề nghị `@ManyToMany Set<Course> courses` cho gọn. Nhưng bảng `user_course` còn có `rating` và `status`, mà `@ManyToMany` chỉ biết hai cột khoá, không có chỗ nào đọc hay ghi điểm. Bảng nối có thêm cột riêng thì cho nó làm entity:

```java
@Embeddable
public record UserCourseId(Long userId, Long courseId) implements Serializable {}

@Entity
@Table(name = "user_course")
public class UserCourse extends BaseEntity {
    @EmbeddedId private UserCourseId id;

    @MapsId("userId")   @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "user_id")
    private User user;
    @MapsId("courseId") @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "course_id")
    private Course course;

    private Integer rating;
    @Enumerated(EnumType.STRING) private EnrollmentStatus status;
}
```

`@EmbeddedId` là khoá chính gồm hai cột. `@MapsId` nói rằng hai cột ấy cũng chính là hai khoá ngoại, khỏi khai thành bốn. Dùng record cho khoá thì có sẵn `equals` và `hashCode`; Hibernate cho phép từ 6.2.

Cách này có một cái giá nhỏ. Id đã có trước khi lưu nên `save()` của Spring Data tưởng đây là dòng cũ, chạy thêm một câu `SELECT` để tìm. Bảng nào còn được bảng khác trỏ tới, mình dùng id tự tăng cho gọn, và đặt `UNIQUE (user_id, course_id)` để không ai đăng ký một khoá hai lần. Còn `@ManyToMany` vẫn đúng cho bảng chỉ có hai khoá, như người dùng và địa chỉ.

## Bài tập

### Bài 1: Có khoá ngoại rồi, khỏi kiểm

`user_course_lesson` ghi tiến độ từng bài. AI viết phần ràng buộc dưới đây và kết luận: "Khoá ngoại đã bảo đảm học viên chỉ ghi được tiến độ cho bài thuộc khoá mình đăng ký, service không cần kiểm nữa." Bạn tìm một dòng dữ liệu sai mà database vẫn nhận.

```sql
CREATE TABLE user_course_lesson (
  id        BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id   BIGINT NOT NULL,
  course_id BIGINT NOT NULL,
  lesson_id BIGINT NOT NULL REFERENCES lesson (id),
  UNIQUE (user_id, course_id, lesson_id),
  FOREIGN KEY (user_id, course_id) REFERENCES user_course (user_id, course_id)
);
```

::::deep[Lời giải Bài 1]
Học viên 1 đăng ký khoá 1. Bài 91 thuộc khoá 2. Chèn `(1, 1, 91)`: cặp `(1, 1)` có trong `user_course`, bài 91 có trong `lesson`, cả hai khoá ngoại đều đồng ý. Học viên vừa hoàn thành ở khoá 1 một bài của khoá 2, và phần trăm tiến độ có thể vượt 100.

Hai khoá ngoại kiểm hai việc riêng, không cái nào hỏi bài 91 thuộc khoá nào. Cách nhẹ nhất là service chạy một câu `exists` đi từ bài lên chương lên khoá trước khi ghi. Muốn database tự giữ thì chép `course_id` vào `lesson`, đặt `UNIQUE (id, course_id)`, rồi cho `(lesson_id, course_id)` trỏ tới cặp đó.

Hậu quả của lỗi này trên một dashboard thật nằm ở [bài SQL trên database E-Learning](https://steelreed.com/posts/bai-tap-sql-e-learning/).
::::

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
