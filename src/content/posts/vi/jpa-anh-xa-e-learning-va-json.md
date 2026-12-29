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
### Các quan hệ trong schema E-Learning
Chuỗi 1-n Teacher → Course → Chapter → Lesson đặt `@ManyToOne(fetch = LAZY)` ở entity con và không cascade `REMOVE`.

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

### Chọn mapping JPA theo loại quan hệ
Bên giữ khoá ngoại (FK) là **owning side**. Bảng nối chỉ có hai khoá thì dùng `@ManyToMany`, có thêm cột như `rating` thì phải là một entity riêng.

| Quan hệ | Mapping |
| --- | --- |
| User 1-1 FullName | `FullName` giữ FK, `unique = true` |
| User n-n Address | `@ManyToMany` + `@JoinTable`, `Set` |
| User n-n Course | Entity `UserCourse`, `@EmbeddedId` |

### Khoá ghép với @EmbeddedId và @MapsId
**`@EmbeddedId`** khai khoá chính gồm hai cột, còn **`@MapsId`** cho biết hai cột đó cũng là hai FK. Vì id có sẵn trước khi lưu nên `save()` gọi merge và chạy thêm một câu SELECT.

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

### Tên cột, enum và khoá ngoại cần sửa trong schema
FK ghép sang `user_course` chặn được việc ghi tiến độ khi chưa đăng ký, nhưng không đảm bảo bài học thuộc đúng khoá.

- Sửa lỗi chính tả `Tearcher`, `Lession`, `SLICE`
- Không đặt tên `order`, `user` vì trùng từ khoá SQL
- Lưu enum dạng chuỗi bằng `EnumType.STRING`
- Kiểm tra bài học thuộc khoá học trong service

### Trả JSON bằng DTO thay cho entity
Entity có quan hệ hai chiều làm Jackson lặp vô hạn, và trả entity thì lộ cả cột `password`. Hãy chép sang **DTO** trong service khi transaction còn mở.

| Cách | Kết quả |
| --- | --- |
| `@JsonIgnore` | Hết lặp, mất một chiều, vẫn lộ các cột khác |
| `@JsonIdentityInfo` | Hết lặp, từ lần thứ hai chỉ ghi id |
| DTO (record) | JSON chỉ có các field bạn khai |

### Ghi nhớ
- Bảng nối n-n có thêm cột thì ánh xạ thành entity riêng.
- Quan hệ 1-1 đặt FK ở owning side và thêm unique.
- Đổi tên `order`, `user` để tránh từ khoá SQL.
- API luôn trả DTO, không trả entity.
### Điểm phỏng vấn
- Vì sao không trả entity ra API? → Vì lộ cột, dễ lặp vô hạn và API đổi theo schema.
- Bảng nối n-n có rating, status thì ánh xạ thế nào? → Tạo entity riêng với hai `@ManyToOne`.
- Lỗi `ByteBuddyInterceptor` là gì? → Jackson đang serialize một proxy LAZY chưa được tải.
### Lỗi thường gặp
- Trả entity hai chiều ra API nên Jackson lặp mãi và client nhận lỗi 500.
- Dùng `@JsonIgnore` rồi tưởng đã hết lộ `password`.
- Tưởng FK ghép đảm bảo bài học thuộc đúng khoá.
::::

Bạn viết xong entity cho trang học online, chạy ứng dụng, gọi thử `GET /api/v1/users/1`. Nhận về lỗi 500, trong log có dòng này:

```text
Document nesting depth (501) exceeds the maximum allowed (500, ...)
(through reference chain: User["fullName"]->FullName["user"]->User["fullName"]->FullName["user"]->...
```

`User` có `fullName`, `FullName` lại trỏ về `user`. Jackson cứ đi theo các field, từ người này sang tên rồi quay lại chính người đó. Spring Boot 4 dùng Jackson 3, nó dừng ở 500 tầng; Jackson 2 thì đi tới 1.000 mới dừng.

## Dùng DTO thay entity để không lộ mật khẩu trong JSON

Tìm cách sửa trên mạng, lời khuyên đầu tiên bạn gặp là gắn `@JsonIgnore` lên `FullName.user`. Gọi lại, có JSON. Kéo xuống thì thấy trong đó có `password`, đã hash nhưng vẫn là mật khẩu của học viên.

`@JsonIgnore` chỉ bỏ một field. Entity vẫn đi ra ngoài nguyên vẹn, kể cả những cột ai đó sẽ thêm vào năm sau. Và từ nay đổi tên một cột trong database là đổi luôn API. `@JsonManagedReference` với `@JsonBackReference` cũng vậy, chỉ khác cách viết.

Hãy dùng một DTO để khai rõ API trả những field nào:

```java
public record UserResponse(Long id, String username, String fullName) {}   // không có password
// service: return new UserResponse(u.getId(), u.getUsername(), u.getFullName().display());
```

Chép trong service, lúc transaction còn mở, vì `fullName` có thể chưa được tải lên. Làm vậy thì tắt được `spring.jpa.open-in-view`, và entity không còn tới tay Jackson nên cũng chẳng cần `@JsonIgnore` nữa. Viết thêm một test gọi API qua MockMvc và kiểm JSON không có `password`; bản sửa bằng `@JsonIgnore` sẽ đỏ ở test này.

## Đặt @ManyToOne ở entity giữ khoá ngoại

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

Với mỗi đường nối, hỏi cột khoá ngoại nằm ở bảng nào. Entity của bảng đó giữ quan hệ, bên kia khai `mappedBy` và chỉ để đọc. `full_name` có cột `user_id`, nên `FullName` giữ, kèm `unique = true` để mỗi người chỉ có một tên. Chương thuộc khoá, bài thuộc chương thì đặt `@ManyToOne(fetch = FetchType.LAZY)` ở phía con. Mặc định `@ManyToOne` là EAGER, tức là tải luôn entity cha, nên phải ghi rõ `LAZY`.

Trước khi chạy, đổi vài cái tên. `order` là từ khoá SQL ở đâu cũng vậy, `user` là từ khoá trong PostgreSQL và H2, nên dùng `sort_order` và `users`. Enum thì lưu dạng chữ bằng `EnumType.STRING`. Nếu lưu theo số thứ tự, chỉ cần có người chèn một giá trị vào giữa enum là dữ liệu cũ bị hiểu sai.

## Dùng @EmbeddedId cho bảng đăng ký có điểm đánh giá

Người học và khoá học là nhiều với nhiều, nên AI thường đề nghị `@ManyToMany Set<Course> courses` cho gọn. Nhưng bảng `user_course` còn có `rating` và `status`, mà `@ManyToMany` chỉ biết hai cột khoá, không có chỗ nào đọc hay ghi điểm. Bảng nối có thêm cột riêng thì ánh xạ nó thành một entity:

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

`@EmbeddedId` là khoá chính gồm hai cột. `@MapsId` nói rằng hai cột ấy cũng chính là hai khoá ngoại, nên bảng không bị thừa thêm hai cột nữa. Dùng record cho khoá thì có sẵn `equals` và `hashCode`; Hibernate cho phép từ 6.2.

Cách này có một nhược điểm nhỏ. Id đã có trước khi lưu nên `save()` của Spring Data tưởng đây là dòng cũ, chạy thêm một câu `SELECT` để tìm. Bảng nào còn được bảng khác trỏ tới, mình dùng id tự tăng cho gọn, và đặt `UNIQUE (user_id, course_id)` để không ai đăng ký một khoá hai lần. Còn `@ManyToMany` vẫn đúng cho bảng chỉ có hai khoá, như người dùng và địa chỉ.

## Bài tập

### Bài 1: Kiểm tra khoá ngoại của bảng user_course_lesson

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
Học viên 1 đăng ký khoá 1. Bài 91 thuộc khoá 2. Chèn `(1, 1, 91)`: cặp `(1, 1)` có trong `user_course`, bài 91 có trong `lesson`, nên cả hai khoá ngoại đều hợp lệ. Học viên vừa hoàn thành ở khoá 1 một bài của khoá 2, và phần trăm tiến độ có thể vượt 100.

Hai khoá ngoại kiểm hai việc riêng, không cái nào kiểm bài 91 thuộc khoá nào. Cách nhẹ nhất là service chạy một câu `exists` đi từ bài lên chương lên khoá trước khi ghi. Muốn database tự giữ thì chép `course_id` vào `lesson`, đặt `UNIQUE (id, course_id)`, rồi cho `(lesson_id, course_id)` trỏ tới cặp đó.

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
