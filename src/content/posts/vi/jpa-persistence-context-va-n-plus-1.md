---
title: "ORM và JPA: persistence context, dirty checking và N+1"
description: "Trang danh sách 50 khoá học gửi 51 câu SQL. Lần theo nó để hiểu persistence context, vì sao sửa entity mà không gọi save vẫn có UPDATE, và chọn fetch join, batch hay DTO cho đúng màn hình."
date: 2026-11-17
area: database
level: mid
access: pro
kind: concept
series: backend-fundamentals
tags: [persistence-context, entity-lifecycle, dirty-checking, lazy-loading, n-plus-1]
---

> Cụm bài **ORM và JPA**: [1. Entity và repository](/posts/orm-va-jpa) · [2. Quan hệ entity](/posts/jpa-quan-he-va-persistence-context) · [3. Schema E-Learning, DTO, JSON](/posts/jpa-anh-xa-e-learning-va-json) · **4. Persistence context và N+1** · [5. JPQL, @Transactional, locking](/posts/orm-va-jpa-phan-2)

:::summary
N+1 là khi một câu lấy danh sách rồi mỗi dòng lại kéo thêm một câu nữa. Màn hình chỉ đọc thì lấy thẳng DTO bằng một câu, cần entity thì `join fetch`, và bật batch fetching làm lưới đỡ cho phần còn lại. Entity lấy ra trong transaction luôn bị Hibernate theo dõi, nên sửa nó là sửa database, kể cả khi bạn không gọi `save`.
:::

::::sheet
### Persistence context là cache cấp 1 của Hibernate
**Persistence context** là bảng tra từ `(kiểu entity, id)` sang object. Trong Spring, mặc định nó tồn tại trong một transaction.

- Gọi `findById(1)` hai lần chỉ chạy một câu SQL
- Mỗi dòng trong DB ứng với đúng một object
- Hibernate theo dõi thay đổi để tự UPDATE khi flush
- Transaction đóng thì entity thành detached

### Bốn trạng thái của entity trong JPA
Hibernate chỉ theo dõi entity **managed**. `merge` chép dữ liệu sang một bản managed rồi trả bản đó về, còn object truyền vào vẫn detached.

```mermaid
flowchart TD
  T["Transient: new Course()"] -->|"persist()"| M["Managed"]
  M -->|"remove()"| R["Removed: DELETE khi flush"]
  M -->|"context đóng"| D["Detached"]
  D -->|"merge() trả bản mới"| M
```

### Dirty checking sinh UPDATE khi flush
**Dirty checking** là bước Hibernate so entity với bản chụp lúc tải lên, entity nào khác thì sinh UPDATE. Flush chỉ gửi SQL đi, commit mới lưu hẳn thay đổi.

```java
@Transactional
public void rename(long id, String title) {
  Course c = repo.findById(id).orElseThrow();
  c.rename(title);
  // không cần save(): c đang managed,
  // UPDATE tự chạy khi flush trước commit
}
```

### Lỗi N+1 query là gì
**N+1** xảy ra khi vòng lặp đọc một quan hệ LAZY chưa tải, nên danh sách 50 khoá học cần tới 51 câu SQL. Vẫn để mọi quan hệ LAZY và chọn cách tải cho từng màn hình.

```mermaid
sequenceDiagram
  participant A as Service
  participant D as Database
  A->>D: SELECT * FROM courses (1 query)
  loop mỗi course
    A->>D: SELECT teacher WHERE id=? (N query)
  end
```

### Bốn cách sửa lỗi N+1 query
Bạn tải quan hệ trong cùng một câu SQL hoặc tải theo lô. Log SQL và test đếm số câu query giúp phát hiện lỗi này.

| Cách | Số query | Lưu ý |
| --- | --- | --- |
| `join fetch` | 1 | Collection kèm phân trang bị cắt trang trong RAM |
| `@EntityGraph` | 1 | Không cần viết JPQL |
| Batch size 50 | 1 + N/50 | Dùng được với phân trang |
| DTO projection | 1 | Nhẹ nhất, chỉ dùng để đọc |

### Ghi nhớ
- Gọi `save()` cho entity managed là thừa.
- Sửa entity managed để định dạng response là sửa cả DB.
- Job lớn cần gọi `flush()` và `clear()` sau mỗi lô.
- `@Transactional(readOnly = true)` bỏ qua dirty checking.
### Điểm phỏng vấn
- persist khác merge thế nào? → persist biến chính object đó thành managed, merge trả về một bản managed khác.
- `LazyInitializationException` sửa thế nào? → Tải đủ dữ liệu trong service, không bật EAGER hay open-in-view.
- Phát hiện và sửa N+1 thế nào? → Đếm số query, rồi dùng fetch join, entity graph, batch hoặc DTO.
### Lỗi thường gặp
- `join fetch` collection kèm `Pageable` nên Hibernate tải hết vào RAM và hết bộ nhớ.
- Sửa tiếp object cũ sau `merge` nên thay đổi không được lưu.
- Để `@ManyToOne` EAGER mặc định nên JPQL chạy thêm query cho từng dòng.
::::

::::lab
**Nhiệm vụ:** Viết `GET /accounts/{id}/transfers` cho MiniWallet (Phase 1, `wallet-service`): mỗi dòng có tên người gửi và người nhận; đếm câu SQL để thấy N+1 rồi sửa.

**Tự viết:** `TransferHistoryService` (bốn cách đọc), query trong `TransferRepository`, test đếm SQL · **Được nhờ agent:** hai `@ManyToOne(fetch = LAZY)` chỉ đọc `sender`/`receiver` trên `Transfer`, dữ liệu test.

1. Chèn dữ liệu: An gửi 10 transfer cho 10 account khác; bật `hibernate.generate_statistics` trong test.
2. Viết bản naive `@Transactional(readOnly = true)`: derived query rồi đọc `getSender().getOwner()`; in `getPrepareStatementCount()`.
3. Sửa bằng ba cách `join fetch`, `@EntityGraph`, DTO projection `select new …`; mỗi cách in lại số câu SQL.
4. Trong một transaction gọi `em.find(Account.class, 1L)` hai lần, so bằng `==` và đếm SQL.
5. Trả entity ra khỏi service rồi đọc `getReceiver().getOwner()` ở ngoài, với `open-in-view: false` của bộ khung.

### Kết quả phải thấy
```text
naive        rows=10 statements=12  first=TransferRow[transferId=10, from=An, to=User11, amount=10.00]
join fetch   rows=10 statements=1  first=TransferRow[transferId=10, from=An, to=User11, amount=10.00]
entity graph rows=10 statements=1  first=TransferRow[transferId=10, from=An, to=User11, amount=10.00]
projection   rows=10 statements=1  first=TransferRow[transferId=10, from=An, to=User11, amount=10.00]
same tx: find(1) == find(1) -> true, statements=1
```

### Thử phá
Bước 5 ném `org.hibernate.LazyInitializationException: Could not initialize proxy [miniwallet.service.domain.Account#11] - no session`. Đừng sửa bằng cách bật lại `open-in-view`: lỗi biến mất nhưng N+1 vẫn nằm đó, chỉ chạy ở controller.

### Agent hỏi lại bạn
- 10 dòng, mỗi dòng hai tên, sao naive ra 12 câu chứ không phải 21?
- `join fetch` một collection kèm `Limit` thì Hibernate làm gì?
- Khi nào chọn DTO projection thay vì `@EntityGraph`?
::::

Trang danh sách khoá học hiện 50 dòng, mỗi dòng có tên giảng viên. Trên máy bạn, bấm là ra ngay. Lên production, database nằm ở máy khác, mỗi câu SQL tốn thêm 2 ms truyền qua mạng, mà trang này gửi tới 51 câu. Riêng thời gian truyền đã hơn 100 ms, và suốt lúc đó request giữ một connection. 200 người cùng mở trang thì connection pool hết connection.

Đoạn code gây ra chuyện đó trông rất bình thường:

```java
// N+1: 1 query lấy course, rồi 1 query cho teacher của mỗi course
@Transactional(readOnly = true)
public List<CourseSummary> listCourses() {
    return courseRepository.findAll().stream()
            .map(c -> new CourseSummary(c.getId(), c.getTitle(), c.getTeacher().getName()))
            .toList();                              // 50 course -> 51 câu SQL
}
```

`findAll()` lấy 50 khoá học bằng một câu. Quan hệ `teacher` để LAZY nên lúc này Hibernate chỉ có id của giảng viên, và đặt tạm vào đó một object thay thế, gọi là proxy. Tới khi bạn gọi `getName()`, nó mới gửi câu SQL lấy giảng viên. Vòng lặp gọi 50 lần thì có 50 câu, cộng câu đầu là 51. Lỗi này có tên N+1.

Nhiều người sửa bằng cách đổi quan hệ sang EAGER. Với `findAll()` hay JPQL thì số câu SQL vẫn như cũ, vì Hibernate chạy câu của bạn trước, thấy thiếu giảng viên rồi chạy thêm từng câu. Tệ hơn, từ giờ màn hình nào đọc khoá học cũng phải tải thêm giảng viên dù không dùng. Cứ để LAZY hết, kể cả `@ManyToOne` và `@OneToOne` vốn mặc định là EAGER, rồi chọn cách lấy cho từng màn hình.

## DTO projection và join fetch sửa lỗi N+1

Trang này chỉ hiển thị, không sửa gì, nên mình lấy đúng ba cột cần dùng ra một DTO. Tên giảng viên được JOIN ngay trong cùng một câu SQL:

```java
// Một câu: DTO projection, không load entity, không dirty checking
public record CourseSummary(Long id, String title, String teacherName) {}

@Query("""
       select new com.vinhnq.elearning.dto.CourseSummary(c.id, c.title, t.name)
       from Course c join c.teacher t where c.status = :status""")
List<CourseSummary> findSummaries(@Param("status") CourseStatus status);   // 1 câu SQL
```

Chỗ nào cần chính entity để sửa thì viết `join fetch c.teacher`, hoặc đặt `@EntityGraph` lên method nếu không muốn viết JPQL. Hai cách này cho ra cùng một kiểu SQL.

Khi dự án lớn dần, sẽ có chỗ bạn quên làm việc này. Đặt `hibernate.default_batch_fetch_size` khoảng 50 ngay từ đầu. Khi code đọc một giảng viên chưa tải, Hibernate gom luôn id của các giảng viên còn lại vào một câu `in (...)`. Trang ở trên khi đó còn 2 câu. Cách này tốn hơn DTO một chút, nhưng chỗ bị quên cũng không còn gửi hàng chục câu SQL.

Muốn bắt lỗi này trước khi lên production, [viết test đếm số câu SQL](https://steelreed.com/interview/jpa-hibernate/jpa-n-plus-one-query-count-test/) cho các API danh sách, chạy với 5 dòng rồi 50 dòng. Số câu SQL ở hai lần chạy phải bằng nhau.

## Dirty checking tự sinh UPDATE khi không gọi save()

Nếu cả 50 khoá học do một người dạy, đoạn code đầu bài chỉ gửi 2 câu. Hibernate nhớ những gì nó đã lấy. Trong một transaction, nó giữ một bảng tra từ (kiểu entity, id) sang object, gọi là persistence context. Hỏi lại cùng một id thì bạn nhận đúng object cũ, không có câu SQL nào.

Cũng nhờ giữ như vậy mà nó biết bạn đã sửa gì. Lúc lấy entity ra, Hibernate chụp lại giá trị ban đầu. Trước khi commit, nó so từng object với bản chụp, object nào khác thì sinh một câu `UPDATE` cho dòng đó. Bước so sánh gọi là dirty checking, bước gửi SQL đi gọi là flush. Vì vậy trong method `@Transactional`, lấy khoá học ra rồi đổi tiêu đề là đủ, dòng `save()` phía sau thừa. Flush xong vẫn chưa phải commit: transaction rollback thì các câu vừa gửi mất hết.

Cơ chế này tiện, nhưng Hibernate không phân biệt được bạn sửa để lưu hay chỉ sửa để hiển thị. Bài 2 là một trường hợp như thế. Method chỉ đọc thì ghi `@Transactional(readOnly = true)`, Hibernate bỏ hẳn bước so sánh.

## Entity thành detached khi transaction đóng

Transaction đóng thì persistence context cũng đóng theo. Bạn vẫn dùng được object, nhưng Hibernate không theo dõi nó nữa. Trạng thái này gọi là detached.

```mermaid
stateDiagram-v2
  [*] --> Transient: new Course()
  Transient --> Managed: persist()
  Managed --> Removed: remove()
  Managed --> Detached: transaction kết thúc / clear()
  Detached --> Managed: merge() (trả bản managed mới)
  [*] --> Managed: find() / query
```

Có hai lỗi hay xảy ra ở đây. Đọc một quan hệ LAZY chưa tải thì gặp `LazyInitializationException`. Hãy tải đủ trong service rồi mới trả ra; bật `open-in-view` thì lỗi biến mất nhưng N+1 chuyển sang controller, [phần 5](https://steelreed.com/posts/orm-va-jpa-phan-2/) nói kỹ hơn. Lỗi thứ hai nằm ở `merge`. Nó chép object của bạn sang một bản managed khác rồi trả bản đó về, nên phải dùng giá trị trả về. Sửa tiếp trên object cũ thì thay đổi không được lưu.

`save()` của Spring Data cũng gọi `merge` khi entity đã có id. Nếu bạn tự sinh UUID trong app thì mỗi lần thêm mới sẽ có một câu `SELECT` thừa chạy trước. Thêm cột `@Version` hoặc implement `Persistable` thì hết.

## Bài tập

### Bài 1: join fetch collection kèm phân trang Pageable

AI sửa N+1 của trang quản trị bằng đoạn dưới và ghi "1 query, có phân trang". Bảng có 2 triệu đơn. Nó hỏng ở đâu, log sẽ báo gì, và bạn sửa thế nào?

```java
@Query("select o from Order o join fetch o.lines")
Page<Order> findAllWithLines(Pageable pageable);
```

::::deep[Lời giải Bài 1]
Mỗi đơn có nhiều dòng hàng, join vào thì một đơn thành nhiều dòng kết quả, nên `LIMIT 20` không còn nghĩa là 20 đơn. Hibernate phải tải cả 2 triệu đơn vào RAM rồi mới cắt trang. Log có dòng `HHH90003004: firstResult/maxResults specified with collection fetch; applying in memory`. Dữ liệu test ít nên vẫn chạy bình thường, còn production thì hết bộ nhớ.

Trang danh sách thường chỉ cần tổng tiền và trạng thái, nên phân trang trên `orders` và đừng lấy dòng hàng. Nếu thật sự cần thì lấy một trang id trước (`select o.id from Order o ...` với `Pageable`), rồi `join fetch` với `where o.id in :ids`. Bật `default_batch_fetch_size` cũng giải quyết được.
::::

### Bài 2: UPDATE từ một API chỉ đọc

Sau một lần deploy, log production đầy `UPDATE courses SET title=?, ...` dù không ai sửa khoá học, và tiêu đề trong database lần lượt thành chữ hoa hết. `GET /courses/{id}` gọi một service có `@Transactional`, trong đó có dòng `course.setTitle(course.getTitle().toUpperCase())` rồi trả entity về. Chuyện gì đang xảy ra, và bạn sửa thế nào?

::::deep[Lời giải Bài 2]
`course` đang được theo dõi. Lúc commit, Hibernate thấy `title` khác bản chụp nên sinh `UPDATE`. Người viết chỉ định viết hoa để hiển thị, còn API đọc thì đang ghi database.

Chuyển sang DTO rồi viết hoa trên DTO: `new CourseResponse(c.getId(), c.getTitle().toUpperCase())`. Đặt `readOnly = true` cho service đọc để lần sau lỡ tay cũng không ghi xuống. Tiêu đề đã hỏng thì khôi phục từ backup hoặc audit log, vì không thể đoán lại chữ thường từ chữ hoa.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng trong phỏng vấn |
| --- | --- | --- | --- |
| persistence context | /pərˈsɪs.təns ˈkɑːn.tekst/ | vùng quản lý entity của EntityManager | "The persistence context acts as a first-level cache within a transaction." |
| first-level cache | /fɜːrst ˈlev.əl kæʃ/ | cache cấp 1 trong một transaction | "The second findById call was served from the first-level cache." |
| snapshot | /ˈsnæp.ʃɑːt/ | bản chụp trạng thái ban đầu | "Hibernate compares each managed entity with its snapshot on flush." |
| lazy loading | /ˈleɪ.zi ˈloʊ.dɪŋ/ | tải trễ | "Lazy loading defers the query until you touch the association." |
| dirty checking | /ˈdɜːr.ti ˈtʃek.ɪŋ/ | kiểm tra thay đổi tự động | "Thanks to dirty checking, I don't need to call save on a managed entity." |
| flush | /flʌʃ/ | đẩy thay đổi xuống DB | "A flush sends SQL to the database, but nothing is visible until commit." |
| N+1 problem | /en plʌs wʌn ˈprɑː.bləm/ | lỗi N+1 query | "The N+1 problem showed up as fifty-one queries for one page." |
| fetch join | /fetʃ dʒɔɪn/ | join kèm tải quan hệ | "A fetch join loads the teacher in the same query." |
| projection | /prəˈdʒek.ʃən/ | chỉ chọn một số cột | "For read-only screens I use a DTO projection." |
