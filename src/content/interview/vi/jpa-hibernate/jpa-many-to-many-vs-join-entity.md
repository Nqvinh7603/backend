---
title: "Khi nào dùng @ManyToMany, khi nào tách bảng trung gian thành entity riêng?"
level: mid
access: pro
order: 80
tags: [relationships, many-to-many, composite-key]
posts: [jpa-quan-he-va-persistence-context, jpa-anh-xa-e-learning-va-json]
related: [jpa-owning-side-mappedby, jpa-cascade-remove-vs-orphan-removal, jpa-entity-states-persist-merge]
---

## Trả lời ngắn

`@ManyToMany` chỉ hợp khi bảng trung gian thuần tuý gồm hai khoá ngoại và không bao giờ cần thêm dữ liệu. Ngay khi liên kết có thuộc tính riêng (ngày đăng ký, rating, status) hay cần truy vấn/phân trang riêng, hãy tách thành entity như `Enrollment` với hai `@ManyToOne`. Trong thực tế điều này xảy ra rất sớm, nên nhiều team mặc định dùng entity trung gian.

## Giải thích sâu

```java
@Entity class Enrollment {
    @EmbeddedId private EnrollmentId id;           // (studentId, courseId)
    @MapsId("studentId") @ManyToOne(fetch = LAZY) private Student student;
    @MapsId("courseId")  @ManyToOne(fetch = LAZY) private Course course;
    private Integer rating;
    @Enumerated(EnumType.STRING) private Status status;
    private Instant enrolledAt;
}
```

Khoá có thể là khoá ghép `@EmbeddedId` (class `@Embeddable` implement `equals/hashCode`) hoặc id surrogate riêng kèm `UNIQUE(student_id, course_id)`. Khoá ghép giúp các bảng con tham chiếu được cả cặp: ví dụ bảng `lesson_progress` có FK `(student_id, course_id)` tới `enrollment` và FK `(course_id, lesson_id)` tới `lesson`, nên DB tự đảm bảo chỉ ghi tiến độ cho khoá đã đăng ký và bài thuộc đúng khoá đó.

Nếu vẫn dùng `@ManyToMany`, dùng `Set` thay vì `List`: với `List` (bag), Hibernate xoá một phần tử bằng cách DELETE toàn bộ dòng của cha trong bảng join rồi INSERT lại phần còn lại; fetch hai bag cùng lúc còn ném `MultipleBagFetchException`. `Set` cho phép DELETE đúng một dòng, nhưng đòi hỏi `equals/hashCode` ổn định.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: lưu entity `@EmbeddedId` bằng `save()` có gì lạ? Id đã gán nên Spring Data gọi `merge`, sinh SELECT thừa.
- Ý Senior: không cascade REMOVE trên `@ManyToMany`; quản lý liên kết qua entity trung gian rõ ràng hơn.
- **Hiểu lầm thường gặp:** `@ManyToMany` gọn hơn nên tốt hơn. Nó khó mở rộng và sinh SQL kém hiệu quả.
