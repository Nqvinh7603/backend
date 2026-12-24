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
  why: "`@ManyToMany` chỉ hợp khi bảng trung gian thuần hai foreign key, không có chỗ cho thuộc tính của liên kết. Có ngày, điểm thì tách thành entity trung gian."
  wrong:
    - "Ngày và điểm thuộc về từng cặp sinh viên và khoá học. Để trên `Student` thì mỗi sinh viên chỉ có một ngày, một điểm."
    - "`@JoinTable` chỉ khai báo tên bảng và hai cột foreign key; không có cách map cột thêm vào field Java."
    - "`Course` có nhiều sinh viên, nên JSON đó phải chứa cả danh sách: mất foreign key, khó query và khó sửa từng điểm."
---

## Trả lời ngắn

**`@ManyToMany`** chỉ hợp khi bảng trung gian **chỉ có hai foreign key**. Liên kết có **thông tin riêng** (ngày, điểm) thì tách **entity trung gian** `Enrollment`.

```mermaid
flowchart TD
  Q{"Liên kết có<br/>thông tin riêng?"} -->|"không, chỉ 2 khoá"| M["@ManyToMany<br/>dùng Set"]
  Q -->|"có: ngày, điểm"| E["entity Enrollment<br/>hai @ManyToOne"]
```

**3 ý phải nói:**

1. Có thuộc tính riêng thì dùng entity trung gian.
2. Nhiều team dùng entity trung gian ngay từ đầu.
3. Vẫn dùng `@ManyToMany` thì dùng `Set`, không `List`.

## 1. Entity trung gian viết thế nào?

Giống phiếu đăng ký học: không chỉ nối sinh viên với môn học mà còn ghi ngày đăng ký và điểm.

```java
@Entity class Enrollment {
    @Id @GeneratedValue Long id;
    @ManyToOne(fetch = LAZY) Student student;
    @ManyToOne(fetch = LAZY) Course course;
    Instant enrolledAt; Integer grade;
}
```

Thêm `UNIQUE(student_id, course_id)` để một sinh viên không đăng ký một môn hai lần, hoặc dùng khoá ghép `@EmbeddedId`.

## 2. Vì sao `@ManyToMany` nên dùng `Set`?

- `List`: xoá một phần tử thì Hibernate xoá hết dòng của cha trong bảng nối rồi chèn lại phần còn lại.
- `Set`: xoá đúng một dòng, nhưng cần `equals/hashCode` ổn định.

## 3. Đếm số sinh viên mỗi môn thế nào?

Query trên `Enrollment` với `GROUP BY course`, không load cả collection vào bộ nhớ.

## Câu hỏi nối tiếp

- **Cascade REMOVE trên `@ManyToMany` được không?** Không bao giờ: xoá một sinh viên có thể xoá luôn môn học.
- **`save()` entity khoá ghép có gì lạ?** Id đã có nên Spring Data chạy thêm SELECT; dùng `Persistable`.
- **Bẫy:** "`@ManyToMany` gọn hơn nên tốt hơn." Nó khó mở rộng và sinh SQL kém.
