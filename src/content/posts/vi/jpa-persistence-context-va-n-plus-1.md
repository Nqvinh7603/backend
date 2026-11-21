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

Khi các entity đã trỏ vào nhau ([bài 2](/posts/jpa-quan-he-va-persistence-context), [bài 3](/posts/jpa-anh-xa-e-learning-va-json)), Hibernate làm nhiều việc ngầm: sửa field không gọi `save` vẫn có UPDATE, API liệt kê 50 khoá học bắn 51 câu SQL, `LazyInitializationException` bất ngờ xuất hiện. Đọc xong, bạn giải thích được persistence context, dirty checking, flush, và biết phát hiện, chữa N+1. Nên đọc trước [bài 1](/posts/orm-va-jpa) (entity, repository) và [bài 2](/posts/jpa-quan-he-va-persistence-context) (quan hệ entity).

:::summary
- Persistence context = cache cấp 1 gắn với một transaction: một dòng DB ứng với đúng một object Java.
- Bốn trạng thái: transient, managed, detached, removed. `merge` trả về bản managed **mới**, object truyền vào vẫn detached.
- Dirty checking: entity managed bị sửa thì tự có UPDATE khi flush, không cần `save`. Flush khác commit.
- Mặc định LAZY mọi quan hệ, fetch có chủ đích theo từng use case. EAGER là quyết định tĩnh mọi màn hình phải trả giá.
- N+1: 1 query lấy N dòng cha, rồi N query lazy lấy quan hệ. Chữa bằng fetch join, `@EntityGraph`, batch fetching hoặc DTO projection.
- Bẫy số 1: `join fetch` collection kèm `Pageable` thì phân trang trong RAM, bảng lớn là OOM.

**Hình dung:** persistence context như bàn làm việc của thủ thư: hồ sơ đã mượn ra nằm trên bàn (không đi kho lần nữa), thủ thư ghi lại chỗ bị sửa và cuối ngày (commit) mới cập nhật vào kho.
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

**Ý chính:** persistence context là nơi Hibernate giữ các entity đang quản lý trong một transaction. Entity ở trạng thái managed thì mọi thay đổi tự được ghi xuống DB khi flush.

Slide không có phần này nhưng vòng senior hay hỏi. Ví dụ dùng entity `Course`, `Teacher`, `Tag` của [bài 2](/posts/jpa-quan-he-va-persistence-context).

### 1.1. Persistence context là gì

**Persistence context** là vùng nhớ gắn với một `EntityManager` (Hibernate gọi là `Session`), dạng map `(kiểu entity, id) → object`. Trong Spring, mặc định nó sống bằng **một transaction**. Nó đảm bảo hai điều:

- **Cache cấp 1 (first-level cache)**: `findById(1)` hai lần trong cùng transaction chỉ ra một câu SQL, lần hai lấy từ context.
- **Identity**: trong cùng context, một dòng DB ứng với đúng **một** object, nên `em.find(Course.class, 1) == em.find(Course.class, 1)` là `true`.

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

- `persist(entity)`: biến chính object đó thành managed.
- `merge(entity)`: **copy** trạng thái object (thường là detached) vào một bản managed (load từ DB nếu cần) và **trả về bản đó**. Object truyền vào vẫn detached. Bug hay gặp: tiếp tục sửa object cũ sau khi merge.

:::pitfall[`save()` với id tự gán luôn chạy `merge` và thêm một SELECT]{level=senior}
`save()` của Spring Data gọi `persist` nếu entity "mới" (id `null` hoặc `@Version` `null`), ngược lại gọi `merge`. Nếu bạn **tự gán id** (ví dụ UUID sinh ở app), `save` luôn đi đường `merge` và bắn thêm một SELECT trước mỗi INSERT. Khắc phục: implement `Persistable<ID>` hoặc thêm field `@Version`.
:::

### 1.3. Dirty checking và flush

Khi load entity, Hibernate giữ một **snapshot** (bản chụp trạng thái ban đầu). Lúc **flush**, nó so từng field với snapshot, field nào khác thì sinh UPDATE. Đó là **dirty checking**.

```java
@Transactional
public void rename(long courseId, String newTitle) {
    Course course = courseRepository.findById(courseId).orElseThrow();
    course.rename(newTitle);
    // Không cần gọi save(): course đang managed,
    // khi transaction commit Hibernate flush và tự sinh UPDATE courses SET title=? ...
}
```

**Flush khác commit.** Flush gửi SQL xuống DB nhưng vẫn trong transaction hiện tại; commit mới làm thay đổi bền vững và hiển thị cho transaction khác. Rollback sau flush vẫn huỷ hết.

- Gọi `save()` cho entity đang managed là thừa (vô hại nhưng gây hiểu lầm).
- Sửa nhầm field của entity managed (ví dụ để "định dạng" cho response) là **thay đổi thật xuống DB**. Thêm một lý do để map sang DTO sớm.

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

**Ý chính:** để quan hệ LAZY rồi fetch đúng thứ cần cho từng use case. N+1 là cái giá khi chạm vào quan hệ lazy trong vòng lặp; chữa bằng cách lấy quan hệ theo lô hoặc trong cùng một câu SQL.

### 2.1. Lazy và eager

- **EAGER**: load entity thì load luôn quan hệ (bằng JOIN hoặc query phụ).
- **LAZY**: quan hệ được thay bằng **proxy** (object giả đứng chỗ, với `@ManyToOne`) hoặc **collection bọc** (`PersistentBag`, `PersistentSet` với `@OneToMany`). Chỉ khi truy cập dữ liệu bên trong, Hibernate mới chạy query.

:::tradeoff[LAZY vs EAGER cho quan hệ entity]{level=mid}
Nên LAZY mọi nơi, kể cả `@ManyToOne`/`@OneToOne` (vốn mặc định EAGER). EAGER là quyết định **tĩnh** áp cho **mọi** use case: màn hình cần hay không cần teacher đều trả giá. Với JPQL, EAGER không được JOIN mà chạy thêm query riêng cho mỗi dòng, chính là N+1. LAZY rồi fetch có chủ đích theo use case mới kiểm soát được.
:::

**`LazyInitializationException`**: truy cập quan hệ lazy sau khi persistence context đã đóng, ví dụ Jackson serialize `course.getTeacher().getName()` ở controller. Sửa đúng là fetch đủ dữ liệu trong service (fetch join, entity graph, DTO projection), **không phải** bật EAGER hay `open-in-view` (xem [bài 5 của cụm](/posts/orm-va-jpa-phan-2)).

Lỗi này hay lọt qua test: `@Transactional` trên test giữ session mở đến hết test nên lazy loading vẫn chạy, còn production thì ném exception; xem [bài test Spring Boot](/posts/test-spring-boot-slice-va-testcontainers).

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

Mỗi khoá học thêm một query lấy giảng viên: **N+1** query, 50 dòng là 51 round-trip (lượt đi về) tới DB. Local nhanh nên không ai thấy; production có độ trễ mạng và nhiều request đồng thời thì sập.

Phát hiện: bật log SQL khi dev, bật `hibernate.generate_statistics=true`, viết test đếm số câu query (*datasource-proxy* hoặc *Hypersistence Utils* hỗ trợ assert số statement).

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

**3. Batch fetching**: vẫn lazy, nhưng gom nhiều id vào một câu `WHERE id IN (...)`. N+1 thành 1 + ceil(N/batch). Nên bật mặc định làm "lưới an toàn", hoặc đặt `@BatchSize(size = 50)` trên từng collection/entity.

```yaml
spring.jpa.properties.hibernate.default_batch_fetch_size: 50
```

**4. DTO projection**: chỉ select đúng cột cần, không load entity, không dirty checking. Nhanh nhất cho màn hình chỉ đọc.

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
Hibernate không dùng được `LIMIT` (mỗi teacher bị nhân thành nhiều dòng), nên tải hết rồi phân trang trong bộ nhớ, kèm cảnh báo `HHH90003004`. Bảng lớn là OOM (hết bộ nhớ heap). Cách làm: query trang id trước, rồi fetch join theo danh sách id đó; hoặc dùng batch fetching (`@BatchSize`). [Bài giỏ hàng và đặt hàng](/posts/gio-hang-va-dat-hang-spring) gặp đúng cảnh báo này ở trang quản trị đơn hàng.
:::

::::deep[Thêm hai chuyện của fetch join với collection]
- **`MultipleBagFetchException`**: fetch join hai collection kiểu `List` trong cùng query. Đổi sang `Set` thì hết lỗi nhưng ra **tích Descartes** (10 tag × 100 enrollment = 1000 dòng cho một course). Nên fetch từng collection bằng query riêng.

:::til[Hibernate 6 tự loại trùng kết quả fetch join]{level=mid}
Ở Hibernate 6, kết quả `join fetch` collection đã tự loại trùng entity cha, không cần `DISTINCT` như Hibernate 5.
:::
::::

## Bài tập

### Bài 6 (luyện thêm, không có trong slide): đếm và chữa N+1 trên API danh sách khoá học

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

- Giải thích được persistence context đảm bảo hai điều gì, và nó sống bao lâu trong Spring.
- Biết vì sao sửa object sau `merge` không có tác dụng, và vì sao `save()` với id tự gán thêm một SELECT.
- Giải thích được vì sao sửa entity không gọi `save` vẫn có UPDATE, và flush khác commit ở đâu.
- Kể được bốn cách chữa N+1 và khi nào chọn cách nào.
- Biết vì sao `join fetch` collection kèm `Pageable` nguy hiểm và cách làm thay.

## Câu hỏi phỏng vấn

### Junior

:::interview[First-level cache (cache cấp 1) của JPA là gì?]{level=junior}
**Là persistence context gắn với một `EntityManager`, trong Spring thường sống bằng một transaction.**

Trong cùng transaction, `findById(1)` lần hai không chạy SQL mà lấy object đã có, và một dòng DB luôn ứng với đúng một object Java. Nó không chia sẻ giữa các transaction hay request; cache dùng chung giữa nhiều request là second-level cache, một thứ khác và phải bật riêng.
:::

:::interview[Flush khác commit thế nào?]{level=junior}
**Flush gửi SQL đang chờ xuống DB nhưng vẫn trong transaction; commit mới kết thúc transaction và làm thay đổi bền vững.**

Sau flush, transaction khác chưa thấy thay đổi và rollback vẫn huỷ được. Hibernate tự flush trước khi commit và trước những query có thể bị ảnh hưởng bởi thay đổi đang chờ.
:::

### Mid

:::interview[Kể các trạng thái của entity. persist và merge khác nhau thế nào?]{level=mid}
**Transient, managed, detached, removed. `persist` biến chính object thành managed; `merge` copy vào một bản managed và trả về bản đó.**

Transient là mới, chưa được quản lý; managed nằm trong persistence context, thay đổi được tự ghi; detached là context đã đóng; removed là đã đánh dấu xoá. Sau `merge`, object truyền vào vẫn detached.
:::

:::interview[Dirty checking là gì? Vì sao sửa entity mà không gọi save vẫn có UPDATE?]{level=mid}
**Hibernate so entity managed với snapshot lúc load, và sinh UPDATE khi flush cho entity bị đổi.**

Flush chạy trước commit hoặc trước query liên quan, nên entity managed trong transaction không cần `save`. Hệ quả: sửa nhầm entity để hiển thị cũng bị lưu xuống DB.
:::

:::interview[LazyInitializationException xảy ra khi nào và cách sửa?]{level=mid}
**Khi truy cập quan hệ lazy sau khi persistence context đóng; sửa bằng cách fetch đủ dữ liệu trong service và trả DTO.**

Thường gặp ở controller hoặc lúc Jackson serialize entity. Fetch bằng fetch join, `@EntityGraph` hoặc DTO projection trong transaction của service. Không sửa bằng EAGER hay open-in-view vì chỉ che giấu vấn đề và gây N+1.
:::

:::interview[Vì sao EntityManagerFactory dùng chung được còn EntityManager thì không? Spring inject EntityManager vào singleton sao vẫn an toàn?]{level=mid}
**`EntityManagerFactory` (`SessionFactory` của Hibernate) chỉ giữ metadata bất biến sau khi khởi tạo nên thread-safe; `EntityManager` (`Session`) giữ persistence context có trạng thái nên mỗi transaction một cái. Spring inject một proxy chuyển mọi lời gọi tới `EntityManager` gắn với transaction hiện tại của thread.**

Factory nặng (đọc mapping, dựng metamodel), tạo một lần cho cả ứng dụng. `EntityManager` giữ map entity, snapshot cho dirty checking, hàng đợi câu SQL chưa flush, và không có đồng bộ nội bộ. Hai thread dùng chung một cái thì dirty checking và thứ tự flush lẫn lộn. `@PersistenceContext` (hoặc constructor injection trong Spring Boot) cho bạn một shared proxy: mỗi lời gọi tìm `EntityManager` của transaction đang chạy trên thread đó. Vì vậy repository singleton vẫn an toàn, miễn là không tự giữ một `EntityManager` tạo bằng tay trong field.
:::

:::interview[Projection trong Spring Data JPA là gì, sao không load luôn entity?]{level=mid}
**Projection chỉ SELECT những cột cần và trả về interface hoặc DTO/record thay vì entity managed; nhẹ hơn vì không vào persistence context, không dirty checking, không lazy loading.**

- Interface projection: khai báo các getter, ví dụ `List<OrderSummary> findByStatus(Status s)`. Interface "đóng" (getter khớp thuộc tính) thì SQL chỉ chọn đúng cột; dùng `@Value` với SpEL (open projection) thì Spring vẫn load cả entity.
- DTO/record: `@Query("select new com.shop.OrderRow(o.id, o.total) from Order o ...")`, hoặc để record làm kiểu trả về của derived query.
- Lợi: ít cột, ít dữ liệu qua mạng, có thể Index Only Scan, không có lazy proxy nên không N+1, không giữ snapshot trong bộ nhớ. Hợp với màn hình danh sách và API đọc; cần sửa dữ liệu thì mới load entity.
:::

### Senior

:::interview[N+1 là gì, phát hiện và xử lý thế nào?]{level=senior}
**Một query lấy N dòng cha rồi mỗi dòng kích hoạt một query lazy, tổng N+1 round-trip; chữa theo use case.**

Phát hiện bằng log SQL, Hibernate statistics, hoặc test assert số câu query. Xử lý: fetch join hoặc `@EntityGraph` cho quan hệ to-one, batch fetching (`default_batch_fetch_size`) làm lưới an toàn, DTO projection cho màn hình chỉ đọc. Với collection + phân trang thì query trang id trước rồi fetch theo id, tránh phân trang trong bộ nhớ.
:::

:::interview[Một batch job xử lý 1 triệu dòng bằng JPA bị OOM và chậm dần. Vì sao và sửa thế nào?]{level=senior}
**Persistence context giữ mọi entity đã load cùng snapshot, nên heap tăng tuyến tính và mỗi lần flush phải dirty-check toàn bộ.**

Sửa:

- Xử lý theo lô (đọc theo keyset), `flush()` + `clear()` sau mỗi lô.
- Bật `hibernate.jdbc.batch_size` và `order_inserts/order_updates`, dùng id SEQUENCE để batch được insert.
- Dùng `readOnly` hoặc `StatelessSession` khi không cần dirty checking, hoặc bulk UPDATE/JDBC thuần cho thao tác hàng loạt.
:::

:::interview[Second-level cache của Hibernate khác first-level cache thế nào? Khi nào bạn bật nó?]{level=senior}
**First-level cache là persistence context, sống trong một transaction và luôn bật. Second-level cache dùng chung cho mọi session của một `SessionFactory`, phải bật và cấu hình riêng; nó chỉ hợp với dữ liệu đọc nhiều, ít sửa.**

- Lưu trạng thái đã "tháo rời" của entity (giá trị các cột), không lưu object. Cần provider (JCache với Ehcache, Infinispan...) và đánh dấu entity bằng `@Cache(usage = READ_WRITE)`.
- `findById` dùng được cache; JPQL thì không, trừ khi bật thêm query cache. Query cache bị xoá mỗi khi bảng liên quan có ghi.
- Bẫy: ghi bằng native SQL hoặc ứng dụng khác thì cache không biết, nên đọc ra dữ liệu cũ. Chạy nhiều instance thì mỗi instance một cache local, phải dùng cache phân tán hoặc chấp nhận dữ liệu cũ trong TTL.

Mình bật cho dữ liệu tham chiếu (danh mục, cấu hình, tỉ giá theo ngày), không bật cho đơn hàng hay số dư. Với dữ liệu cần đúng ngay, cache ở tầng service với chiến lược invalidation rõ ràng dễ kiểm soát hơn.
:::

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

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
