---
title: "ORM và JPA: quan hệ entity 1-1, 1-n, n-n và mappedBy"
description: "Xoá một giảng viên mà mất luôn 12 khoá học và 3.400 lượt đăng ký. Đi từ sự cố đó tới cột khoá ngoại, mappedBy, cascade, và cách chọn mapping cho quan hệ 1-1, 1-n, n-n trong JPA."
date: 2026-11-17
area: database
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [jpa, entity-relationships, mapped-by, owning-side, cascade, many-to-many]
---

> Cụm bài **ORM và JPA**: [1. Entity và repository](/posts/orm-va-jpa) · **2. Quan hệ entity** · [3. Schema E-Learning, DTO, JSON](/posts/jpa-anh-xa-e-learning-va-json) · [4. Persistence context và N+1](/posts/jpa-persistence-context-va-n-plus-1) · [5. JPQL, @Transactional, locking](/posts/orm-va-jpa-phan-2)

:::summary
Trong database, quan hệ chỉ là một cột khoá ngoại nằm ở một bảng. Bên entity giữ cột đó mới ghi được nó, bên có `mappedBy` chỉ để đọc, nên khi thêm con phải gán cả hai chiều. Cascade xoá và `orphanRemoval` chỉ dùng khi con không thể sống thiếu cha, như dòng hàng của một đơn.
:::

::::sheet
### FK nằm ở đâu
Quan hệ trong Java phải khớp với **foreign key** (FK, cột trỏ tới PK bảng khác) trong DB. Loại quan hệ quyết định FK nằm ở đâu.

| Quan hệ | FK đặt ở | Ghi chú |
| --- | --- | --- |
| 1-1 | Bảng phụ thuộc | Thêm `UNIQUE` |
| 1-n | Phía "nhiều" | Mỗi course lưu `teacher_id` |
| n-n | Bảng trung gian | Hai cột FK |

### Owning side và mappedBy
**Owning side** là bên giữ FK (`@JoinColumn`, `@JoinTable`); Hibernate chỉ nhìn bên này để ghi cột. Bên có **`mappedBy`** là inverse side, chỉ để điều hướng. Nhiều người hay hiểu ngược hai bên này.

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

Một giảng viên nghỉ việc, admin bấm xoá tài khoản. `DELETE /teachers/7` trả về 204, gọn gàng. Lát sau học viên gọi tới hỏi khoá học của họ đâu rồi. Trong database mất 12 khoá học và 3.400 lượt đăng ký.

Tìm khắp code không có dòng nào xoá khoá học. Thủ phạm là mấy chữ `cascade = CascadeType.ALL` trên entity `Teacher`, được chép từ một ví dụ nào đó. Muốn tránh thì phải hiểu Hibernate nhìn quan hệ giữa hai bảng thế nào, và nó bắt đầu từ một cột.

## Cột teacher_id nằm ở bảng courses

Một giảng viên có nhiều khoá học. Database ghi điều đó bằng cột `teacher_id` ở bảng `courses`, bảng `teachers` không có gì cả. Bên Java thì lại có hai đầu: `course.getTeacher()` và `teacher.getCourses()`. Hai đầu cùng nói về một cột, nên Hibernate chỉ nghe theo một đầu.

```mermaid
flowchart LR
  C["Course.teacher<br/>@ManyToOne"] -->|"Hibernate ghi"| F[("courses.teacher_id")]
  T["Teacher.courses<br/>mappedBy"] -.->|"chỉ để đọc"| F
```

Đầu được nghe gọi là owning side, chỗ bạn đặt `@JoinColumn`. Đầu kia khai `mappedBy`, nghĩa là "cột này do field bên đó lo, tôi chỉ xem". Giống giấy đăng ký xe và cuốn sổ tay của chủ xe: ghi thêm một chiếc vào sổ tay thì giấy đăng ký vẫn đứng tên người cũ.

```java
@Entity
public class Course {
    @ManyToOne(fetch = FetchType.LAZY, optional = false)   // mặc định EAGER: đổi sang LAZY
    @JoinColumn(name = "teacher_id", nullable = false)     // owning side: giữ FK
    private Teacher teacher;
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

Method `addCourse` có mặt vì chuyện sổ tay. Gọi thẳng `teacher.getCourses().add(c)` thì trong bộ nhớ thấy đủ, còn `teacher_id` lưu xuống vẫn trống. Có `addCourse` thì người khác khỏi phải nhớ gán hai chỗ.

Nhiều khi bạn chẳng cần tới đầu `courses`. Mình bắt đầu bằng một mình `@ManyToOne`, màn hình nào cần danh sách khoá học thì viết query có phân trang. Giảng viên có vài khoá thì thêm collection cho tiện, còn con lên tới hàng chục nghìn dòng thì đừng.

## Xoá cha kéo theo con

`cascade` nói rằng việc gì làm với cha thì làm luôn với con: lưu, gộp, xoá. `ALL` gồm cả xoá. Hibernate xoá con trước, từng dòng một, rồi mới xoá cha, nên khoá ngoại không báo lỗi và mọi thứ trôi qua êm ru.

Trước khi viết chữ `ALL`, hỏi xem con còn nghĩa gì khi cha biến mất. Một dòng hàng không có đơn thì vô nghĩa, nên `Order` với `OrderLine` dùng `cascade = ALL` là hợp. Thêm `orphanRemoval = true` thì gỡ một dòng hàng khỏi `order.getLines()` là nó bị xoá khỏi bảng. Khoá học thì khác: giảng viên nghỉ, học viên vẫn đang học. Quan hệ kiểu đó chỉ nên lan `PERSIST` và `MERGE`, như code ở trên.

Mình cũng để database giữ thêm một chốt: khoá ngoại quan trọng khai `ON DELETE RESTRICT`. Nó không cản được Hibernate đã xoá con trước, nhưng cản được mọi câu `DELETE` viết tay còn bỏ sót con.

## Quan hệ 1-1 và n-n

Hồ sơ người dùng là kiểu 1-1 hay gặp. Dùng `@MapsId` để `UserProfile` lấy luôn khoá chính của `User`, khỏi thêm cột. Đừng khai thêm đầu ngược lại bên `User` nếu không cần, vì `User` không có cột nào cho biết hồ sơ có hay không, Hibernate phải đi hỏi mỗi lần tải, ghi LAZY cũng vậy.

Khoá học và tag là n-n, cần một bảng nối. Khai kiểu `Set`. Với `List`, gỡ một tag thì Hibernate xoá hết dòng nối của khoá học đó rồi chèn lại những dòng còn lại. Và đừng cho cascade xoá ở đây, vì tag "Java" còn khoá khác đang dùng.

Khi bảng nối cần thêm một cột, chẳng hạn ngày đăng ký hay điểm, hãy biến nó thành entity riêng như `Enrollment` với hai `@ManyToOne`. Mình thường làm vậy ngay từ đầu cho những thứ có vẻ sẽ lớn, đổi về sau mệt hơn nhiều.

## Bài tập

### Bài 1: Duyệt hàm import khoá học

AI viết hàm này và ghi "cascade PERSIST lo việc lưu khoá học". Test đếm `teacher.getCourses().size()` thấy đúng 3 nên xanh. Tìm lỗi, viết một test làm nó đỏ, rồi sửa.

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
Khoá học chỉ được thêm vào phía `mappedBy`. Cascade `PERSIST` vẫn lưu dòng mới, nhưng không ai gán `teacher`, nên `teacher_id` là `null`. Mapping hoặc cột có ràng buộc NOT NULL thì lỗi hiện ra lúc flush. Không có thì khoá học nằm mồ côi, chẳng ai biết.

Test kia xanh vì nó đọc danh sách trong bộ nhớ. Hãy gọi `flush()`, `clear()`, rồi query bảng `courses` theo `teacher_id`.

Sửa bằng `t.addCourse(new Course(title))`, và đặt NOT NULL cho cột trong migration để lần sau lỗi lộ ngay.
::::

### Bài 2: 15 phút sau khi bấm xoá

Quay lại sự cố đầu bài. Log SQL có `delete from enrollments` 3.400 lần, `delete from courses` 12 lần, `delete from teachers` 1 lần. Diff vừa deploy chỉ thêm `cascade = CascadeType.ALL` trên `Teacher.courses`. Vì sao mất cả lượt đăng ký, 15 phút đầu bạn làm gì, và sau đó sửa gốc ra sao?

::::deep[Lời giải Bài 2]
`Course.enrollments` đã có `cascade = ALL` từ trước. Trước đây không ai xoá khoá học nên nó nằm im. Diff mới nối thêm một nấc, lệnh xoá đi từ giảng viên sang khoá học rồi sang lượt đăng ký.

Việc đầu tiên là tắt nút xoá, bằng feature flag hoặc rollback bản deploy, để không ai bấm thêm lần nữa. Rồi khôi phục backup (hoặc point-in-time recovery) sang một schema tạm và chép lại đúng những dòng đã mất. Đừng khôi phục đè cả database, vì từ lúc đó tới giờ đã có dữ liệu mới.

Sửa gốc: `Teacher.courses` chỉ cascade `PERSIST` và `MERGE`, xem lại luôn `Course.enrollments`. Giảng viên nghỉ thì đánh dấu ngừng hoạt động và chuyển khoá học cho người khác. Thêm `ON DELETE RESTRICT` cho khoá ngoại, cùng một test khẳng định xoá giảng viên còn khoá học thì phải báo lỗi.
::::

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
