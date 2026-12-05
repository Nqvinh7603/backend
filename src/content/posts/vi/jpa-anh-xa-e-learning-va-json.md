---
title: "ORM và JPA: ánh xạ schema E-Learning, DTO và vòng lặp JSON"
description: "Dựng schema E-Learning (user, full_name, course, chapter, lesson, user_course, user_course_lesson, address), ánh xạ từng quan hệ sang JPA với @EmbeddedId và FK ghép, rồi xử lý vòng lặp JSON khi trả entity hai chiều: @JsonIgnore, @JsonBackReference, @JsonIdentityInfo và DTO."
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
```mermaid
erDiagram
  USERS ||--o| FULL_NAME : has
  USERS ||--o{ USER_COURSE : enrolls
  COURSE ||--o{ USER_COURSE : "enrolled by"
  COURSE ||--o{ CHAPTER : contains
  CHAPTER ||--o{ LESSON : contains
  USER_COURSE ||--o{ USER_COURSE_LESSON : tracks
```

- 1-1 User–FullName: FK `user_id` ở `full_name`, nên `FullName` là **owning side**, kèm `unique = true`.
- n-n **thuần** (User–Address) dùng `@ManyToMany`; n-n **có thuộc tính** (`rating`, `status`) thành entity `UserCourse`.
- `UserCourse` dùng `@EmbeddedId` + `@MapsId`: hai cột khoá cũng là hai FK.
- Tránh tên `order`, `user`; lưu enum dạng chuỗi.
- Trả entity ra API làm Jackson lặp vô hạn và lộ `password`; sửa bằng **DTO**.

**Đọc tiếp nếu:** bạn đang ánh xạ một schema thật sang JPA, hoặc từng gặp `Document nesting depth (1001) exceeds the maximum`.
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

## 1. Vấn đề

`GET /api/v1/users/{id}` trả thẳng entity `User`. Jackson đi `User → fullName → user → fullName → ...` tới khi ném `Document nesting depth (1001) exceeds the maximum allowed`, client nhận 500. Sửa bằng `@JsonIgnore` xong thì response vẫn chứa **`password`** đã hash của học viên.

## 2. Ý chính

Schema E-Learning có 11 bảng: `user`, `teacher`, chuỗi `course → chapter → lesson`, bảng đăng ký `user_course` có thuộc tính, và bảng tiến độ `user_course_lesson`.

| Quan hệ | Mapping |
| --- | --- |
| User 1-1 FullName | `FullName` giữ FK `user_id`, `unique = true`; `User` có `mappedBy = "user"` |
| User n-n Address (thuần) | `@ManyToMany` + `@JoinTable user_address`, dùng `Set` |
| Course → Chapter → Lesson | `@ManyToOne(fetch = LAZY, optional = false)` ở bảng con, không cascade `REMOVE` |
| User n-n Course (có `rating`, `status`) | entity `UserCourse`, `@EmbeddedId` + `@MapsId` |
| Tiến độ từng bài | entity `UserCourseLesson`: id tự tăng, `UNIQUE` trên bộ ba cột, FK ghép sang `user_course` |

`@ManyToMany` chỉ quản lý hai cột FK, nên bảng trung gian có thêm cột phải thành entity riêng. Cột chung (`created_date`, `updated_date`) đặt trong `@MappedSuperclass`. `ORDER` là từ khoá trong mọi DBMS, `USER` là từ khoá trong PostgreSQL và H2: đổi thành `sort_order` và `users`.

### 2.1 Trả gì ra API?

| Cách | Dùng khi | Không dùng khi |
| --- | --- | --- |
| DTO (record) map trong service | mặc định | không bao giờ là sai |
| `@JsonIgnore` trên phía inverse | demo, chữa cháy vài phút | API thật: vẫn lộ field nhạy cảm, khoá luôn shape response vào entity |
| `@JsonManagedReference` / `@JsonBackReference` | không nên | cùng nhược điểm, khó đọc hơn |
| Projection interface của Spring Data | chỉ đọc vài cột | cần logic map phức tạp |

Map sang DTO **trong service, khi transaction còn mở**, để quan hệ LAZY đọc được mà không cần `open-in-view`.

## 3. Trong Java

n-n có thuộc tính: khoá ghép cũng là hai FK.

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

public record UserResponse(Long id, String username, String fullName) {}   // không có password
// service: return new UserResponse(u.getId(), u.getUsername(), u.getFullName().display());
```

Record làm `@Embeddable` được từ Hibernate 6.2. Ngôn ngữ khác: TypeORM và Prisma (Node.js) cũng khuyên không trả entity thẳng ra API.

::::deep[Hai lựa chọn khoá và một ràng buộc FK không bắt được]
| | `@EmbeddedId` + `@MapsId` (`UserCourse`) | Id tự tăng + `UNIQUE` (`UserCourseLesson`) |
| --- | --- | --- |
| Được | đúng schema, tra theo khoá chính | entity đơn giản, bảng khác trỏ tới bằng một cột |
| Mất | class id cần `equals`/`hashCode`; `save()` đi đường `merge`, thêm một SELECT | thêm một cột và một index |

Dù chọn cách nào, **unique constraint trên cặp FK là bắt buộc**.

FK ghép `(user_id, course_id)` từ `user_course_lesson` sang `user_course` chặn ghi tiến độ khi chưa đăng ký, nhưng **không** đảm bảo bài học thuộc đúng khoá: `lesson_id` chỉ trỏ tới `lesson`. Kiểm trong service bằng một query `exists` trước khi ghi, hoặc phi chuẩn hoá thêm `course_id` vào `lesson` để DB tự chặn.
::::

## 4. Làm việc với AI

**Giao cho AI:** sinh entity từ DDL, sinh DTO và mapper, test serialize response.

**Tự kiểm trong code AI viết:**

- [ ] Controller không trả entity; response là DTO không có `password`, token, field nội bộ.
- [ ] Bảng trung gian có thêm cột là entity riêng, không `@ManyToMany`.
- [ ] Id là `Long`, quan hệ `@ManyToOne` là `LAZY`.
- [ ] Enum lưu `EnumType.STRING`; không có cột tên `order`, bảng tên `user`.
- [ ] Có unique constraint trên cặp FK của bảng trung gian.

## 5. Bài tập

### Bài 1: Duyệt sửa lỗi vòng lặp JSON

AI sửa lỗi `nesting depth` bằng `@JsonIgnore` trên `FullName.user`, mô tả "đã fix, response OK". Bạn có duyệt không? Nêu test chứng minh vấn đề còn lại.

::::deep[Lời giải Bài 1]
Không. `@JsonIgnore` cắt vòng lặp, nhưng entity vẫn đi ra API nguyên vẹn: `password`, `status` nội bộ, mọi field thêm sau này đều lộ. Shape response bị khoá vào entity, đổi cột là đổi API.

Test: gọi `GET /api/v1/users/1` qua MockMvc, assert JSON **không** có key `password`. Test đỏ với bản sửa của AI.

Sửa: `record UserResponse(Long id, String username, String fullName)`, map trong service khi transaction còn mở. Bỏ `@JsonIgnore`, vì entity không còn đi qua Jackson.
::::

### Bài 2: Chọn mapping cho bảng đăng ký

`user_course` có `user_id`, `course_id`, `rating`, `review`, `status`. AI đề xuất `@ManyToMany Set<Course> courses` trên `User` cho gọn. Chọn, nêu lý do, nêu khi nào `@ManyToMany` là đúng.

::::deep[Lời giải Bài 2]
Không dùng `@ManyToMany`: nó chỉ quản lý hai cột FK, không đọc ghi được `rating`, `review`, `status`. Ánh xạ thành entity `UserCourse` với `@EmbeddedId` + `@MapsId` (mục 3), hoặc id tự tăng + `UNIQUE(user_id, course_id)` nếu bảng khác cần trỏ tới nó.

`@ManyToMany` đúng khi bảng nối thuần, chỉ có hai cột FK, như `user_address`. Nếu có khả năng thêm cột sau này, làm entity ngay từ đầu: đổi về sau là refactor lớn.
::::

## Tóm tắt

- Owning side là bên giữ FK; 1-1 thêm `unique = true`.
- n-n có thuộc tính là entity riêng với `@EmbeddedId` + `@MapsId`.
- Unique constraint trên cặp FK là bắt buộc.
- Tránh tên `order`, `user`; enum lưu dạng chuỗi.
- Không trả entity ra API; map sang DTO trong service.

Đọc thêm: [Phần 4: Persistence context và N+1](/posts/jpa-persistence-context-va-n-plus-1).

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

Tiếp theo: [ORM và JPA bài 4: persistence context, dirty checking và N+1](/posts/jpa-persistence-context-va-n-plus-1).
