---
title: "ORM và JPA: quan hệ entity 1-1, 1-n, n-n và mappedBy"
description: "Ánh xạ quan hệ 1-1, 1-n, n-n trong JPA: đặt foreign key ở đâu, owning side và mappedBy, @MapsId, cascade và orphanRemoval, Set thay vì List cho @ManyToMany, và khi nào cần entity trung gian riêng."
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
```mermaid
flowchart LR
  C["Course.teacher<br/>@ManyToOne"] -->|"Hibernate ghi"| F[("courses.teacher_id")]
  T["Teacher.courses<br/>mappedBy"] -.->|"chỉ để đọc"| F
```

- Database chỉ có một chiều thật: FK nằm ở một bảng. Object trong Java có hai chiều, ORM chỉ tin một chiều.
- **Owning side** là bên giữ FK (`@JoinColumn`, `@JoinTable`); bên có `mappedBy` chỉ để điều hướng.
- Chỉ sửa phía `mappedBy` thì FK vẫn `null`: dùng helper cập nhật cả hai chiều.
- Mọi quan hệ để LAZY; cascade `ALL` và `orphanRemoval` chỉ cho composition thật, không bao giờ cho `@ManyToMany`.
- n-n dùng `Set`; bảng trung gian cần thêm cột thì tách thành entity riêng.

**Đọc tiếp nếu:** bạn sắp map bảng có foreign key, hoặc sắp duyệt entity AI viết có `mappedBy`, `cascade` hay `@ManyToMany`.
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

## 1. Vấn đề

Admin xoá tài khoản một giảng viên đã nghỉ. `DELETE /teachers/7` trả `204`, kéo theo **12 khoá học và 3.400 lượt đăng ký** của học viên. Code không có dòng `delete` nào cho khoá học: chỉ một chữ `cascade = ALL` trên entity.

## 2. Ý chính

FK giống tên chủ trên giấy đăng ký xe. Danh sách xe trong sổ tay của chủ (`mappedBy`) chỉ để tra cứu: ghi thêm xe vào sổ tay không đổi được giấy đăng ký. EF Core, Django ORM, Prisma đều bắt bạn chỉ ra cột FK và đều có tuỳ chọn xoá lan.

Trước khi viết annotation, trả lời ba câu:

- **FK nằm ở đâu** quyết định owning side: 1-n ở phía "nhiều", 1-1 ở bảng phụ thuộc kèm `UNIQUE`, n-n ở bảng trung gian.
- **Con sống thiếu cha được không** quyết định cascade: `OrderLine` không sống thiếu `Order`, còn `Course` vẫn có giá trị khi giảng viên nghỉ.
- **Cần chiều nào**: bắt đầu bằng `@ManyToOne` một chiều, thêm collection khi màn hình thật cần.

| Lựa chọn | Dùng khi | Không dùng khi |
| --- | --- | --- |
| `@ManyToOne` một chiều | mặc định cho mọi 1-n | |
| Thêm `@OneToMany(mappedBy)` | cần đi từ cha sang con, collection nhỏ | con có hàng chục nghìn dòng: query có phân trang |
| `cascade = ALL` + `orphanRemoval` | composition: `Order`-`OrderLine` | dữ liệu sống độc lập: `Teacher`-`Course` |
| `@OneToOne` + `@MapsId` | bảng phụ dùng chung PK với bảng chính | hai bảng có lifecycle riêng |
| `@ManyToMany` + `Set` | bảng trung gian chỉ có hai cột FK | cần thêm cột: ngày đăng ký, điểm |

`@ManyToMany` kiểu `List` là "bag": gỡ 1 tag sinh 1 `DELETE` rồi chèn lại mọi dòng còn lại. Phía inverse của `@OneToOne` không lazy được nếu không có bytecode enhancement.

## 3. Trong Java

Owning side mang thông tin cột; helper giữ hai chiều đồng bộ.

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

Ngôn ngữ khác: EF Core `HasOne().WithMany().HasForeignKey()` kèm `OnDelete(DeleteBehavior.Restrict)`; Django `ForeignKey(on_delete=models.PROTECT)`.

::::deep[Cascade, orphanRemoval và n-n chi tiết]
- `cascade` lan **thao tác** của `EntityManager` (persist, merge, remove) từ cha sang con. `orphanRemoval = true` xoá con khi nó bị gỡ khỏi collection của cha: chỉ đúng cho composition.
- Không bao giờ cascade `REMOVE` trên `@ManyToMany`: xoá một course sẽ xoá luôn tag mà course khác đang dùng.
- `@OneToMany` một chiều thiếu `@JoinColumn` làm Hibernate sinh thêm một bảng nối thừa.
- `@OneToOne` với `@MapsId`: `UserProfile` dùng chung PK với `User`, không cần cột FK riêng, và phía con lazy được.
- Ở tầng DB, thêm `ON DELETE RESTRICT` cho FK quan trọng: lỡ có cascade sai ở code thì DB vẫn từ chối.
::::

## 4. Làm việc với AI

AI hay chép mẫu `cascade = CascadeType.ALL`, `List` cho n-n, `FetchType.EAGER`.

**Giao cho AI:** sinh entity từ migration SQL, viết helper `add…`/`remove…`, integration test lưu rồi đọc lại từ DB.

**Tự kiểm trong code AI viết:**

- [ ] Mỗi `@JoinColumn` khớp đúng cột FK trong migration; `mappedBy` trỏ đúng tên field bên kia.
- [ ] Quan hệ hai chiều có helper cập nhật cả owning side.
- [ ] `@ManyToOne`, `@OneToOne` có `fetch = FetchType.LAZY`.
- [ ] Không có `REMOVE`/`ALL` trên `@ManyToMany` hay quan hệ mà con sống độc lập.
- [ ] `@ManyToMany` dùng `Set`; bảng trung gian có cột thứ ba thì là entity riêng.

## 5. Bài tập

### Bài 1: Duyệt hàm import khoá học

AI viết, mô tả "cascade PERSIST lo việc lưu khoá học". Test đếm `teacher.getCourses().size()` thấy đúng 3. Tìm lỗi, nêu test chứng minh, sửa.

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
Chỉ thêm vào phía `mappedBy`. Cascade `PERSIST` vẫn chèn dòng `courses`, nhưng Hibernate không nhìn collection này để ghi FK, nên `teacher_id` là `null`: lỗi lúc flush nếu cột `NOT NULL`, nếu không thì khoá học mồ côi âm thầm.

Test kia xanh vì đọc collection trong bộ nhớ. Test đúng: `flush()`, `clear()`, rồi query `courses` theo `teacher_id` từ DB.

Sửa: `t.addCourse(new Course(title))`; đặt `nullable = false` và `NOT NULL` trong migration để lỗi lộ sớm.
::::

### Bài 2: Đọc sự cố xoá lan

Sau đợt deploy, "xoá giảng viên nghỉ việc" chạy một lần trên production. Log SQL: `delete from enrollments` 3.400 lần, `delete from courses` 12 lần, `delete from teachers` 1 lần. Diff vừa deploy thêm `cascade = CascadeType.ALL` trên `Teacher.courses`; `Course.enrollments` đã có `cascade = ALL` từ trước. Chẩn đoán, việc làm trong 15 phút, sửa gốc.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** cascade `REMOVE` (nằm trong `ALL`) lan hai tầng, `Teacher` → `Course` → `Enrollment`. Hibernate xoá từng dòng con trước để không vướng FK.
- **15 phút:** tắt chức năng xoá (feature flag hoặc rollback); khôi phục ba bảng từ backup hay point-in-time recovery vào schema tạm, rồi chép lại đúng các dòng bị xoá.
- **Sửa gốc:** `Teacher.courses` chỉ cascade `PERSIST`/`MERGE`; giảng viên nghỉ thì soft delete và chuyển khoá học. Thêm `ON DELETE RESTRICT` ở FK, và test khẳng định xoá teacher còn khoá học thì báo lỗi.
::::

## Tóm tắt

- FK nằm ở một bảng; owning side là bên giữ FK, `mappedBy` chỉ để đọc.
- Chỉ sửa phía `mappedBy` thì FK `null`: dùng helper hai chiều.
- Mọi quan hệ LAZY.
- Cascade `ALL` và `orphanRemoval` chỉ cho composition, không cho `@ManyToMany`.
- n-n dùng `Set`; có thêm cột thì làm entity riêng.

Đọc thêm: [Phần 3: Schema E-Learning, DTO, JSON](/posts/jpa-anh-xa-e-learning-va-json).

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
