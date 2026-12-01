---
title: "Khi nào dùng @ManyToMany, khi nào tách bảng trung gian thành entity riêng?"
level: mid
access: pro
order: 330
subtopic: relationships
tags: [relationships, many-to-many, composite-key]
posts: [jpa-quan-he-va-persistence-context, jpa-anh-xa-e-learning-va-json]
related: [jpa-owning-side-mappedby, jpa-cascade-remove-vs-orphan-removal, jpa-entity-states-persist-merge]
quiz:
  question: "Quan hệ sinh viên và khoá học cần lưu thêm ngày đăng ký và điểm. Nên map thế nào?"
  options:
    - "`@ManyToMany` và thêm field ngày, điểm vào `Student`"
    - "Entity `Enrollment` với hai `@ManyToOne` tới `Student` và `Course`"
    - "`@ManyToMany` với `@JoinTable` khai báo thêm hai cột"
    - "Lưu ngày và điểm dạng JSON trong `Course`"
  answer: 1
  why: "`@ManyToMany` chỉ hợp khi bảng trung gian thuần hai khoá ngoại, không có chỗ cho thuộc tính của liên kết. Có ngày, điểm thì tách thành entity trung gian."
---

## Trả lời ngắn

**`@ManyToMany`** chỉ hợp khi bảng trung gian **thuần hai khoá ngoại**. Ngay khi liên kết có **thuộc tính riêng** (ngày đăng ký, status) hoặc cần query riêng, tách thành **entity trung gian** như `Enrollment` với hai `@ManyToOne`.

```mermaid
flowchart TD
  Q{"Liên kết có<br/>thuộc tính riêng?"} -->|"không, chỉ 2 FK"| M["@ManyToMany<br/>dùng Set"]
  Q -->|"có: ngày, status"| E["entity Enrollment<br/>hai @ManyToOne"]
  E --> K{"Bảng con tham chiếu<br/>cả cặp?"}
  K -->|"có"| C["khoá ghép @EmbeddedId"]
  K -->|"không"| I["id riêng + UNIQUE cặp"]
```

**3 ý phải nói:**

1. Có thuộc tính riêng thì dùng **entity trung gian** với hai `@ManyToOne`; nhu cầu này đến rất sớm nên nhiều team **mặc định** dùng nó.
2. **Khoá ghép `@EmbeddedId`** cho bảng con FK theo cặp (`@Embeddable` phải có `equals/hashCode`); id riêng thì cần `UNIQUE(student_id, course_id)`.
3. Vẫn dùng `@ManyToMany` thì dùng **`Set`, không `List`**: `List` xoá một phần tử là DELETE hết rồi INSERT lại.

## 1. Entity trung gian viết thế nào?

```java
@Entity class Enrollment {
    @EmbeddedId private EnrollmentId id;                       // (studentId, courseId)
    @MapsId("studentId") @ManyToOne(fetch = LAZY) private Student student;
    @MapsId("courseId")  @ManyToOne(fetch = LAZY) private Course course;
    private Integer rating;
    @Enumerated(EnumType.STRING) private Status status;
    private Instant enrolledAt;
}
```

## 2. Khoá ghép hay id riêng?

| Cách | Ưu | Lưu ý |
|---|---|---|
| Khoá ghép `@EmbeddedId` | Bảng con tham chiếu được cả cặp | `@Embeddable` phải có `equals/hashCode` |
| Id surrogate + `UNIQUE(student_id, course_id)` | Đơn giản, FK một cột | Ràng buộc cặp phải kiểm ở chỗ khác |

Ví dụ khoá ghép: bảng `lesson_progress` có FK `(student_id, course_id)` tới `enrollment` và FK `(course_id, lesson_id)` tới `lesson`. **DB tự đảm bảo** chỉ ghi tiến độ cho khoá đã đăng ký, và bài thuộc đúng khoá đó.

## 3. Vẫn dùng `@ManyToMany` thì cần lưu ý gì?

Dùng **`Set`**, không `List`:

- **`List` (bag)**: xoá một phần tử thì Hibernate DELETE toàn bộ dòng của cha trong bảng join rồi INSERT lại phần còn lại.
- **Fetch hai bag cùng lúc** ném `MultipleBagFetchException`.
- **`Set`** DELETE đúng một dòng, nhưng cần `equals/hashCode` ổn định.

## Câu hỏi nối tiếp

- **`save()` entity có `@EmbeddedId` có gì lạ?** Id đã gán nên Spring Data gọi `merge`, sinh SELECT thừa; dùng `Persistable`.
- **Cascade REMOVE trên `@ManyToMany`?** Không bao giờ; quản lý liên kết qua entity trung gian rõ ràng hơn.
- **Đếm số học viên mỗi khoá?** Query trên `Enrollment` với `GROUP BY`, không load collection.
- **Bẫy:** "`@ManyToMany` gọn hơn nên tốt hơn." Nó khó mở rộng và sinh SQL kém hiệu quả.
