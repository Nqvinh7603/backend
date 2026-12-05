---
title: "ORM và JPA: persistence context, dirty checking và N+1"
description: "Persistence context và cache cấp 1, bốn trạng thái của entity, persist và merge, dirty checking và flush, lazy/eager, bài toán N+1 và bốn cách chữa: fetch join, entity graph, batch fetching, DTO projection."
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
```mermaid
stateDiagram-v2
  [*] --> Transient: new Course()
  Transient --> Managed: persist()
  Managed --> Removed: remove()
  Managed --> Detached: transaction kết thúc / clear()
  Detached --> Managed: merge() (trả bản managed mới)
  [*] --> Managed: find() / query
```

- **Persistence context** = cache cấp 1 theo transaction: một dòng DB ứng với đúng một object.
- Bốn trạng thái: transient, managed, detached, removed; `merge` trả về bản managed **mới**.
- **Dirty checking**: sửa entity managed là có UPDATE khi flush, không cần `save`; flush khác commit.
- **N+1**: 1 query lấy N dòng cha, rồi N query lazy; chữa bằng fetch join, `@EntityGraph`, batch, DTO.
- `join fetch` collection kèm `Pageable` phân trang **trong RAM**: bảng lớn là OOM.

**Đọc tiếp nếu:** API danh sách của bạn chạy chậm dần theo số dòng, hoặc bạn từng gặp UPDATE "tự nhiên" xuất hiện.
:::

::::sheet
### Persistence context
Vùng nhớ gắn với một `EntityManager`, trong Spring mặc định sống bằng **một transaction**. Nó là map `(kiểu entity, id) → object`.

- **Cache cấp 1**: `findById(1)` hai lần chỉ ra một SQL
- **Identity**: một dòng DB ứng với đúng một object
- Theo dõi thay đổi để tự UPDATE khi flush
- Đóng transaction thì entity thành detached

### Bốn trạng thái của entity
Chỉ entity **managed** mới được theo dõi. `merge` **copy** vào một bản managed và trả về bản đó; object truyền vào vẫn detached.

```mermaid
flowchart TD
  T["Transient: new Course()"] -->|"persist()"| M["Managed"]
  M -->|"remove()"| R["Removed: DELETE khi flush"]
  M -->|"context đóng"| D["Detached"]
  D -->|"merge() trả bản mới"| M
```

### Dirty checking và flush
Hibernate giữ **snapshot** lúc load; khi flush, field nào khác snapshot thì sinh UPDATE. **Flush khác commit**: flush gửi SQL, commit mới làm thay đổi bền vững.

```java
@Transactional
public void rename(long id, String title) {
  Course c = repo.findById(id).orElseThrow();
  c.rename(title);
  // không cần save(): c đang managed,
  // UPDATE tự chạy khi flush trước commit
}
```

### N+1 là gì
Để mọi quan hệ **LAZY**, fetch có chủ đích theo use case. N+1 là cái giá khi chạm quan hệ lazy trong vòng lặp: 50 khoá học thành **51 query**.

```mermaid
sequenceDiagram
  participant A as Service
  participant D as Database
  A->>D: SELECT * FROM courses (1 query)
  loop mỗi course
    A->>D: SELECT teacher WHERE id=? (N query)
  end
```

### Bốn cách chữa N+1
Lấy quan hệ **theo lô** hoặc **trong cùng một câu SQL**. Phát hiện bằng log SQL hoặc test đếm số câu query.

| Cách | Số query | Lưu ý |
| --- | --- | --- |
| `join fetch` | 1 | Collection + phân trang: phân trang trong RAM |
| `@EntityGraph` | 1 | Không cần viết JPQL |
| Batch size 50 | 1 + N/50 | An toàn với phân trang |
| DTO projection | 1 | Nhẹ nhất, chỉ đọc |

### Ghi nhớ
- Gọi `save()` cho entity managed là thừa.
- Sửa nhầm entity managed để định dạng response là sửa DB thật.
- Job lớn: `flush()` + `clear()` sau mỗi lô.
- Chỉ đọc: `@Transactional(readOnly = true)` bỏ dirty checking.
### Điểm phỏng vấn
- persist khác merge? → persist biến chính object thành managed; merge trả bản managed mới.
- `LazyInitializationException` sửa thế nào? → Fetch đủ trong service; không bật EAGER, open-in-view.
- N+1 phát hiện, xử lý thế nào? → Đếm query; fetch join, entity graph, batch, DTO.
### Lỗi thường gặp
- `join fetch` collection kèm `Pageable`: tải hết rồi phân trang trong RAM, OOM.
- Tiếp tục sửa object cũ sau `merge`, thay đổi không bao giờ được lưu.
- Để `@ManyToOne` EAGER mặc định: JPQL bắn thêm query mỗi dòng.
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

## 1. Vấn đề

`GET /courses` trả 50 khoá học kèm tên giảng viên: Hibernate bắn **51 câu SQL**. Local nhanh nên không ai thấy; production có độ trễ mạng 2 ms mỗi câu và 200 request đồng thời thì connection pool cạn. Cùng tuần, một controller "định dạng" tiêu đề cho response, và tiêu đề trong DB đổi theo.

## 2. Ý chính

Persistence context là map `(kiểu entity, id) → object` gắn với một `EntityManager`; trong Spring mặc định sống bằng một transaction. `findById(1)` hai lần chỉ ra một câu SQL, và trả về cùng một object.

Lúc load, Hibernate giữ **snapshot**; lúc **flush**, field nào khác snapshot thì sinh UPDATE. Flush gửi SQL nhưng vẫn trong transaction; commit mới bền. Vì vậy sửa field entity managed để "định dạng" response là sửa thật xuống DB.

| Cách chữa N+1 | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Fetch join (`join fetch`) | một use case cần quan hệ, không phân trang collection | collection + `Pageable`; hai `List` cùng lúc |
| `@EntityGraph` | derived query, không muốn viết JPQL | cùng giới hạn với fetch join |
| `default_batch_fetch_size` | lưới an toàn cho cả app, chịu được phân trang | cần đúng 1 query |
| DTO projection | màn hình chỉ đọc, vài cột | cần sửa entity |
| EAGER | gần như không bao giờ | mọi màn hình trả giá; với JPQL EAGER cũng là N+1 |

Mặc định LAZY mọi quan hệ, kể cả `@ManyToOne` và `@OneToOne` (vốn mặc định EAGER). Chạm quan hệ lazy sau khi context đóng là `LazyInitializationException`: fetch đủ trong service, đừng bật EAGER hay `open-in-view`.

## 3. Trong Java

Cùng một màn hình, hai cách: N+1 và một câu.

```java
// N+1: 1 query lấy course, rồi 1 query cho teacher của mỗi course
@Transactional(readOnly = true)
public List<CourseSummary> listCourses() {
    return courseRepository.findAll().stream()
            .map(c -> new CourseSummary(c.getId(), c.getTitle(), c.getTeacher().getName()))
            .toList();                              // 50 course -> 51 câu SQL
}

// Một câu: DTO projection, không load entity, không dirty checking
public record CourseSummary(Long id, String title, String teacherName) {}

@Query("""
       select new com.vinhnq.elearning.dto.CourseSummary(c.id, c.title, t.name)
       from Course c join c.teacher t where c.status = :status""")
List<CourseSummary> findSummaries(@Param("status") CourseStatus status);   // 1 câu SQL
```

Phát hiện N+1: `spring.jpa.properties.hibernate.generate_statistics=true` và test đếm số câu prepare (datasource-proxy). Ngôn ngữ khác: Django có `select_related`, `prefetch_related`; TypeORM có `relations` và `leftJoinAndSelect`.

::::deep[merge, save với id tự gán và phân trang kèm fetch join]
- `merge(entity)` **copy** object vào bản managed và trả về bản đó; object truyền vào vẫn detached. Bug hay gặp: tiếp tục sửa object cũ sau khi merge.
- `save()` của Spring Data gọi `persist` nếu entity "mới" (id `null`), ngược lại gọi `merge`. Tự gán id (UUID sinh ở app) thì `save` luôn `merge`, thêm một SELECT trước mỗi INSERT. Chữa: implement `Persistable<ID>` hoặc thêm `@Version`.
- `join fetch` collection kèm `Pageable`: Hibernate không dùng được `LIMIT` (mỗi cha nhân thành nhiều dòng), nên tải hết rồi phân trang trong RAM, cảnh báo `HHH90003004`. Chữa: query trang id trước rồi fetch join theo id, hoặc `@BatchSize`.
- Fetch join hai `List` cùng lúc ném `MultipleBagFetchException`; đổi sang `Set` thì ra tích Descartes. Fetch từng collection bằng query riêng.
- `@Transactional` trên test giữ session mở nên lazy vẫn chạy trong test, production thì ném.
::::

## 4. Làm việc với AI

**Giao cho AI:** test đếm số query cho mỗi endpoint danh sách, chuyển query đọc sang DTO projection.

**Tự kiểm trong code AI viết:**

- [ ] Không có `FetchType.EAGER`; `@ManyToOne` ghi rõ `LAZY`.
- [ ] Endpoint danh sách có test đếm query, số câu không tăng theo số dòng.
- [ ] Không có `join fetch` collection cùng `Pageable`.
- [ ] Không sửa field entity managed chỉ để định dạng response.
- [ ] Không bật `spring.jpa.open-in-view` để "chữa" `LazyInitializationException`.

## 5. Bài tập

### Bài 1: Duyệt "sửa N+1"

AI sửa N+1 của trang quản trị bằng đoạn dưới, mô tả "1 query, có phân trang". Bảng có 2 triệu đơn. Tìm lỗi, nêu dấu hiệu trong log, sửa.

```java
@Query("select o from Order o join fetch o.lines")
Page<Order> findAllWithLines(Pageable pageable);
```

::::deep[Lời giải Bài 1]
Fetch join collection kèm `Pageable`: SQL không còn `LIMIT` được vì mỗi đơn nhân thành nhiều dòng. Hibernate tải **toàn bộ** 2 triệu đơn kèm dòng vào RAM rồi mới cắt trang; log có `HHH90003004: firstResult/maxResults specified with collection fetch; applying in memory`. Dữ liệu test nhỏ nên chạy được, production thì OOM.

Sửa: trang danh sách chỉ cần tổng và trạng thái, nên phân trang trên `orders` không fetch dòng (hoặc DTO projection). Nếu cần dòng: lấy trang id trước (`select o.id from Order o ...` với `Pageable`), rồi `join fetch` theo `where o.id in :ids`; hoặc bật `default_batch_fetch_size`.
::::

### Bài 2: Đọc sự cố UPDATE "tự nhiên"

Log production có hàng nghìn `UPDATE courses SET title=?, ...` mỗi giờ dù không ai sửa khoá học. Tiêu đề trong DB bị viết hoa hết. Code `GET /courses/{id}`: service `@Transactional` gọi `course.setTitle(course.getTitle().toUpperCase())` rồi trả entity. Chẩn đoán, sửa.

::::deep[Lời giải Bài 2]
- **Chẩn đoán:** `course` đang managed trong transaction. Dirty checking thấy `title` khác snapshot nên sinh UPDATE khi commit: một endpoint GET đang ghi DB.
- **Sửa:** map sang DTO và định dạng trên DTO: `new CourseResponse(c.getId(), c.getTitle().toUpperCase())`. Đặt `@Transactional(readOnly = true)` cho service đọc: Hibernate bỏ dirty checking, không flush. Chạy script khôi phục tiêu đề từ bản backup hay audit log.
::::

## Tóm tắt

- Persistence context là cache cấp 1: một dòng DB, một object.
- Sửa entity managed là có UPDATE khi flush, không cần `save`.
- Mặc định LAZY; fetch có chủ đích theo use case.
- N+1 chữa bằng fetch join, `@EntityGraph`, batch hoặc DTO projection.
- Không `join fetch` collection cùng `Pageable`.

Đọc thêm: [Phần 5: JPQL, @Transactional, locking](/posts/orm-va-jpa-phan-2).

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

Tiếp theo: [ORM và JPA bài 5: JPQL, native query, @Transactional và locking](/posts/orm-va-jpa-phan-2) (open-session-in-view nằm ở đó).
