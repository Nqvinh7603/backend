---
title: "ORM và JPA: persistence context, dirty checking và N+1"
description: "Persistence context và cache cấp 1, bốn trạng thái của entity, persist và merge, dirty checking và flush, lazy/eager, bài toán N+1 và bốn cách chữa: fetch join, entity graph, batch fetching, DTO projection."
date: 2026-11-17
area: database
level: mid
kind: concept
series: backend-fundamentals
tags: [persistence-context, entity-lifecycle, dirty-checking, lazy-loading, n-plus-1]
---

> Cụm bài **ORM và JPA**: [1. Entity và repository](/posts/orm-va-jpa) · [2. Quan hệ entity](/posts/jpa-quan-he-va-persistence-context) · [3. Schema E-Learning, DTO, JSON](/posts/jpa-anh-xa-e-learning-va-json) · **4. Persistence context và N+1** · [5. JPQL, @Transactional, locking](/posts/orm-va-jpa-phan-2)

Khi entity đã trỏ vào nhau ([bài 2](/posts/jpa-quan-he-va-persistence-context), [bài 3](/posts/jpa-anh-xa-e-learning-va-json)), Hibernate làm nhiều việc ngầm: sửa field không gọi `save` vẫn có UPDATE, liệt kê 50 khoá học bắn 51 câu SQL, `LazyInitializationException` bất ngờ xuất hiện. Bài này giải thích persistence context, dirty checking, flush và cách phát hiện, chữa N+1. Nên đọc trước [bài 1](/posts/orm-va-jpa) (entity, repository).

:::summary
- Persistence context = cache cấp 1 theo transaction: một dòng DB ứng với đúng một object.
- Bốn trạng thái: transient, managed, detached, removed; `merge` trả về bản managed **mới**.
- Dirty checking: sửa entity managed là có UPDATE khi flush, không cần `save`; flush khác commit.
- Mặc định LAZY mọi quan hệ, fetch có chủ đích theo use case; EAGER thì mọi màn hình trả giá.
- N+1: 1 query lấy N dòng cha, rồi N query lazy; chữa bằng fetch join, `@EntityGraph`, batch, DTO.
- Bẫy số 1: `join fetch` collection kèm `Pageable` phân trang trong RAM, bảng lớn là OOM.

**Hình dung:** bàn của thủ thư: hồ sơ đã mượn nằm trên bàn, chỗ sửa được ghi lại, cuối ngày (commit) mới cập nhật vào kho.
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

## 1. Persistence context và vòng đời entity

**Ý chính:** entity managed nằm trong persistence context; mọi thay đổi của nó tự xuống DB khi flush.

Ví dụ dùng entity `Course`, `Teacher`, `Tag` của bài 2.

### 1.1. Persistence context là gì

**Persistence context** là map `(kiểu entity, id) → object` gắn với một `EntityManager` (Hibernate gọi là `Session`); trong Spring mặc định sống bằng **một transaction**.

| Đảm bảo | Nghĩa là |
| --- | --- |
| **Cache cấp 1** (first-level cache) | `findById(1)` hai lần trong cùng transaction chỉ ra một câu SQL |
| **Identity** | Một dòng DB ứng với đúng **một** object: `em.find(Course.class, 1) == em.find(Course.class, 1)` là `true` |

### 1.2. Bốn trạng thái của entity

```mermaid
stateDiagram-v2
  [*] --> Transient: new Course()
  Transient --> Managed: persist()
  Managed --> Removed: remove()
  Removed --> Managed: persist()
  Managed --> Detached: transaction kết thúc / clear() / detach()
  Detached --> Managed: merge() (trả về bản managed mới)
  Removed --> [*]: flush + commit (DELETE)
  [*] --> Managed: find() / query
```

::::deep[Bảng bốn trạng thái: có id không, context có theo dõi không]
| Trạng thái | Có id? | Context có theo dõi? | Ghi chú |
| --- | --- | --- | --- |
| **Transient (new)** | Thường chưa | Không | Object Java bình thường, chưa liên quan DB |
| **Managed (persistent)** | Có | Có | Mọi thay đổi được tự ghi xuống DB khi flush |
| **Detached** | Có | Không | Context đã đóng; sửa object không có tác dụng gì |
| **Removed** | Có | Có, đã đánh dấu xoá | DELETE chạy khi flush |
::::

| Gọi | Kết quả |
| --- | --- |
| `persist(entity)` | Chính object đó thành managed |
| `merge(entity)` | **Copy** object (thường detached) vào bản managed (load từ DB nếu cần) và **trả về bản đó**; object truyền vào vẫn detached |

Bug hay gặp: tiếp tục sửa object cũ sau khi merge.

:::pitfall[`save()` với id tự gán luôn chạy `merge` và thêm một SELECT]{level=senior}
`save()` của Spring Data gọi `persist` nếu entity "mới" (id `null` hoặc `@Version` `null`), ngược lại gọi `merge`. **Tự gán id** (ví dụ UUID sinh ở app) thì `save` luôn `merge`, thêm một SELECT trước mỗi INSERT. Chữa: implement `Persistable<ID>` hoặc thêm field `@Version`.
:::

### 1.3. Dirty checking và flush

**Dirty checking:** lúc load, Hibernate giữ **snapshot**; lúc **flush**, field nào khác snapshot thì sinh UPDATE.

```java
@Transactional
public void rename(long courseId, String newTitle) {
    Course course = courseRepository.findById(courseId).orElseThrow();
    course.rename(newTitle);
    // Không cần gọi save(): course đang managed,
    // khi transaction commit Hibernate flush và tự sinh UPDATE courses SET title=? ...
}
```

**Flush khác commit:** flush gửi SQL nhưng vẫn trong transaction; commit mới bền vững và hiển thị cho transaction khác. Rollback sau flush vẫn huỷ hết.

- Gọi `save()` cho entity managed là thừa (vô hại nhưng gây hiểu lầm).
- Sửa field entity managed để "định dạng" response là **sửa thật xuống DB**: thêm lý do map sang DTO sớm.

::::deep[Khi nào flush, UPDATE mọi cột và chi phí với job lớn]
Flush xảy ra (với `FlushMode.AUTO` mặc định):

1. Trước khi transaction commit.
2. Trước khi chạy một query có thể bị ảnh hưởng bởi thay đổi đang chờ (để query thấy dữ liệu mới nhất).
3. Khi gọi `flush()` hoặc `saveAndFlush()` thủ công.

Ngoại lệ: với `GenerationType.IDENTITY`, `persist` phải INSERT ngay để lấy id, không chờ flush, nên Hibernate cũng không gom được INSERT thành JDBC batch. [Bài lỗi thường gặp](/posts/loi-thuong-gap-spring-boot-va-cach-debug) có ví dụ lỗi unique bị ném từ `save()` chứ không phải `flush()`.

:::til[Hibernate mặc định UPDATE mọi cột, `@DynamicUpdate` chỉ UPDATE cột đổi]{level=mid}
Mặc định Hibernate UPDATE **tất cả cột** của entity bị đổi, không chỉ cột thay đổi, để tái sử dụng câu SQL đã prepare. `@DynamicUpdate` chỉ UPDATE cột đổi, hữu ích với bảng nhiều cột.
:::

Load 10.000 entity trong một transaction nghĩa là 10.000 snapshot trong heap và flush phải so 10.000 object. Với job lớn: chia lô và `flush()` + `clear()` sau mỗi lô, hoặc dùng `@Transactional(readOnly = true)` khi chỉ đọc (Hibernate bỏ qua snapshot và dirty checking).
::::

## 2. Lazy, eager và bài toán N+1

**Ý chính:** để LAZY, fetch đúng thứ cần; N+1 chữa bằng lấy quan hệ theo lô hoặc trong cùng câu SQL.

### 2.1. Lazy và eager

| Kiểu | Hành vi |
| --- | --- |
| **EAGER** | Load entity là load luôn quan hệ (JOIN hoặc query phụ) |
| **LAZY** | Quan hệ là **proxy** (`@ManyToOne`) hoặc **collection bọc** (`PersistentBag`, `PersistentSet` với `@OneToMany`); chạm dữ liệu mới chạy query |

:::tradeoff[LAZY vs EAGER cho quan hệ entity]{level=mid}
LAZY mọi nơi, kể cả `@ManyToOne`/`@OneToOne` (vốn mặc định EAGER). EAGER là quyết định **tĩnh**: màn hình không cần teacher cũng trả giá. Với JPQL, EAGER không JOIN mà chạy thêm query cho mỗi dòng, chính là N+1.
:::

**`LazyInitializationException`**: chạm quan hệ lazy sau khi context đóng, ví dụ Jackson serialize `course.getTeacher().getName()` ở controller. Sửa bằng fetch đủ trong service, **không** bật EAGER hay `open-in-view` ([bài 5 của cụm](/posts/orm-va-jpa-phan-2)).

Lỗi hay lọt test: `@Transactional` trên test giữ session mở nên lazy vẫn chạy, production thì ném ([bài test Spring Boot](/posts/test-spring-boot-slice-va-testcontainers)).

### 2.2. N+1 là gì

```java
@Transactional(readOnly = true)
public List<CourseSummary> listCourses() {
    return courseRepository.findAll().stream()                 // 1 query: SELECT * FROM courses
            .map(c -> new CourseSummary(c.getTitle(),
                                        c.getTeacher().getName())) // N query: SELECT * FROM teacher WHERE id=?
            .toList();
}
```

50 dòng là 51 round-trip tới DB. Local nhanh nên không ai thấy; production có độ trễ mạng và nhiều request đồng thời thì sập.

Phát hiện: log SQL khi dev, `hibernate.generate_statistics=true`, test đếm số câu query (*datasource-proxy* hoặc *Hypersistence Utils*).

### 2.3. Cách khắc phục

**1. Fetch join trong JPQL**: lấy luôn quan hệ trong một câu SQL có JOIN.

```java
@Query("select c from Course c join fetch c.teacher where c.status = :status")
List<Course> findWithTeacherByStatus(@Param("status") CourseStatus status);
```

**2. `@EntityGraph`**: khai báo quan hệ cần fetch mà không phải viết JPQL, dùng được với derived query.

```java
@EntityGraph(attributePaths = {"teacher", "tags"})
List<Course> findByStatus(CourseStatus status);
```

**3. Batch fetching**: vẫn lazy, gom id vào `WHERE id IN (...)`: N+1 thành 1 + ceil(N/batch). Bật mặc định làm lưới an toàn, hoặc `@BatchSize(size = 50)` trên từng collection/entity.

```yaml
spring.jpa.properties.hibernate.default_batch_fetch_size: 50
```

**4. DTO projection**: chỉ select cột cần, không load entity, không dirty checking; nhanh nhất cho màn hình chỉ đọc.

```java
public record CourseSummary(Long id, String title, String teacherName) {}

@Query("""
       select new com.vinhnq.elearning.dto.CourseSummary(c.id, c.title, t.name)
       from Course c join c.teacher t
       where c.status = :status
       """)
List<CourseSummary> findSummaries(@Param("status") CourseStatus status);
```

:::tradeoff[Chữa N+1: fetch join vs `@EntityGraph` vs batch size vs DTO projection]{level=mid}
| Cách | Số query | Ưu | Nhược |
| --- | --- | --- | --- |
| Fetch join | 1 | Kiểm soát chính xác | Fetch collection + phân trang thì phân trang trong RAM; không fetch được hai `List` cùng lúc |
| `@EntityGraph` | 1 | Không cần viết JPQL | Cùng giới hạn với fetch join |
| Batch size | 1 + N/size | Cấu hình một lần, an toàn với phân trang | Vẫn nhiều hơn 1 query |
| DTO projection | 1 | Nhẹ nhất, chỉ đúng cột cần | Không sửa được entity, phải viết query |
:::

:::pitfall[`join fetch` collection kèm `Pageable` phân trang trong RAM]{level=senior}
Hibernate không dùng được `LIMIT` (mỗi teacher nhân thành nhiều dòng) nên tải hết rồi phân trang trong RAM, cảnh báo `HHH90003004`; bảng lớn là OOM. Chữa: query trang id trước rồi fetch join theo id, hoặc `@BatchSize`. [Bài giỏ hàng và đặt hàng](/posts/gio-hang-va-dat-hang-spring) gặp đúng cảnh báo này ở trang quản trị đơn hàng.
:::

::::deep[Thêm hai chuyện của fetch join với collection]
- **`MultipleBagFetchException`**: fetch join hai collection kiểu `List` trong cùng query. Đổi sang `Set` thì hết lỗi nhưng ra **tích Descartes** (10 tag × 100 enrollment = 1000 dòng cho một course). Nên fetch từng collection bằng query riêng.

:::til[Hibernate 6 tự loại trùng kết quả fetch join]{level=mid}
Ở Hibernate 6, kết quả `join fetch` collection đã tự loại trùng entity cha, không cần `DISTINCT` như Hibernate 5.
:::
::::

## Bài tập

### Bài 6 (luyện thêm): đếm và chữa N+1 trên API danh sách khoá học

**Yêu cầu:** API `GET /courses` trả về tên khoá học kèm username giảng viên. Viết một test chứng minh code hiện tại bị N+1, rồi sửa sao cho số câu SQL không tăng theo số khoá học.

::::deep[Lời giải Bài 6: test đếm query và số đo trên Hibernate 6.6]
Bật thống kê của Hibernate (`spring.jpa.properties.hibernate.generate_statistics=true`) và đếm số câu lệnh đã prepare:

```java
@SpringBootTest
@Transactional
class CourseListQueryCountTest {
    @Autowired CourseRepository courseRepository;
    @Autowired EntityManagerFactory emf;

    @Test
    void listing_courses_uses_a_constant_number_of_queries() {
        Statistics stats = emf.unwrap(SessionFactory.class).getStatistics();
        stats.clear();

        courseRepository.findAllWithTeacher()          // query đã sửa
                .forEach(c -> c.getTeacher().getUsername());

        assertThat(stats.getPrepareStatementCount()).isEqualTo(1);
    }
}
```

```java
public interface CourseRepository extends JpaRepository<Course, Long> {
    @Query("select c from Course c join fetch c.teacher")
    List<Course> findAllWithTeacher();
}
```

Mình chạy thử cùng mapping này trên Hibernate 6.6 + H2 với 50 khoá học, mỗi khoá một giảng viên:

| Cách lấy dữ liệu | Số câu SQL |
| --- | --- |
| `from Course` rồi gọi `getTeacher().getUsername()` trong vòng lặp | 51 |
| Như trên nhưng bật `default_batch_fetch_size = 50` | 2 |
| `join fetch c.teacher` | 1 |

Vòng lặp chạm vào proxy `teacher` của từng khoá học, mỗi lần một câu `SELECT ... FROM teacher WHERE id = ?`. Fetch join lấy cả hai bảng trong một câu JOIN; batch fetching vẫn lazy nhưng gom 50 id vào một câu `IN (...)`.

Senior sẽ làm thêm: trả `CourseSummary` (DTO projection) cho màn hình chỉ đọc; đặt test đếm query cho mọi API danh sách quan trọng để N+1 không quay lại sau refactor; bật `default_batch_fetch_size` làm lưới an toàn cho cả dự án.
::::

## Ghi nhớ

- [ ] Persistence context đảm bảo hai điều gì, sống bao lâu trong Spring.
- [ ] Vì sao sửa object sau `merge` không có tác dụng; vì sao `save()` với id tự gán thêm một SELECT.
- [ ] Vì sao sửa entity không gọi `save` vẫn có UPDATE; flush khác commit ở đâu.
- [ ] Vì sao để LAZY mọi quan hệ và sửa `LazyInitializationException` đúng cách.
- [ ] Bốn cách chữa N+1 và khi nào chọn cách nào.
- [ ] Vì sao `join fetch` collection kèm `Pageable` nguy hiểm và cách làm thay.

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
