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

`@ManyToMany` chỉ hợp khi bảng trung gian có đúng hai foreign key. Liên kết có thông tin riêng (ngày, điểm) thì tách thành entity `Enrollment`.

```mermaid
flowchart TD
  Q{"Liên kết có<br/>thông tin riêng?"} -->|"không, chỉ 2 khoá"| M["@ManyToMany<br/>dùng Set"]
  Q -->|"có: ngày, điểm"| E["entity Enrollment<br/>hai @ManyToOne"]
```

**3 ý phải nói:**

1. Có thuộc tính riêng thì dùng entity trung gian.
2. Nhiều team dùng entity trung gian ngay từ đầu.
3. Vẫn dùng `@ManyToMany` thì dùng `Set`, không `List`.

## 1. Bảng nối có thêm cột thì tách thành entity

Lúc đầu bảng nối chỉ có `student_id` và `course_id`, `@ManyToMany` lo được hết. Rồi có yêu cầu lưu ngày đăng ký và điểm. Hai thứ này thuộc về từng cặp sinh viên và khoá học, để ở `Student` hay `Course` đều sai chỗ, mà `@JoinTable` thì không map được cột thêm vào field Java. Bảng nối phải thành entity:

```java
@Entity class Enrollment {
    @Id @GeneratedValue Long id;
    @ManyToOne(fetch = LAZY) Student student;
    @ManyToOne(fetch = LAZY) Course course;
    Instant enrolledAt; Integer grade;
}
```

Nhớ thêm `UNIQUE(student_id, course_id)`, không thì một người đăng ký một khoá được hai lần. Khoá ghép `@EmbeddedId` cũng chặn được.

Có entity rồi thì đếm sinh viên từng khoá chỉ là một câu `GROUP BY` trên `Enrollment`, không phải load collection nào.

## 2. `@ManyToMany` với `List` xoá rồi chèn lại các dòng

Sinh viên đang học 5 khoá, map bằng `@ManyToMany List<Course>`. Gỡ một khoá ra khỏi list, log SQL có một DELETE xoá sạch 5 dòng của sinh viên đó, rồi 4 INSERT chèn lại phần còn. `List` không có cột thứ tự nên Hibernate không biết dòng nào ứng với phần tử nào.

Khai `Set<Course>` thì chỉ còn đúng một DELETE cho một dòng. Đổi lại `Course` phải có `equals` và `hashCode` ổn định, không đổi sau khi lưu.

## Câu hỏi nối tiếp

- **Cascade REMOVE trên `@ManyToMany` được không?** Không. Xoá một sinh viên có thể kéo theo xoá cả khoá học mà người khác đang học.
- **`save()` entity khoá ghép có gì lạ?** Id đã có sẵn nên Spring Data tưởng bản cũ và chạy thêm một SELECT, sửa bằng `Persistable`.
- **Bẫy:** Chọn `@ManyToMany` vì ngắn hơn vài dòng, tới khi cần thêm một cột thì phải sửa lại mọi chỗ đang gọi `student.getCourses()`.
