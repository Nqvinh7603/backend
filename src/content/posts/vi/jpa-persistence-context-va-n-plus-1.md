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

Khi các entity đã trỏ vào nhau ([bài 2](/posts/jpa-quan-he-va-persistence-context), [bài 3](/posts/jpa-anh-xa-e-learning-va-json)), Hibernate bắt đầu làm những việc "ngầm" khiến người mới bất ngờ: vì sao sửa một field mà không gọi `save` vẫn có câu UPDATE? Vì sao một API liệt kê 50 khoá học lại bắn ra 51 câu SQL? Vì sao `LazyInitializationException` xuất hiện? Hiểu Hibernate *thực sự* làm gì ở đây là thứ phân biệt junior và senior.

Nội dung: persistence context và bốn trạng thái của entity, dirty checking và flush, lazy/eager và bài toán N+1. Nên đọc trước [bài 1](/posts/orm-va-jpa) (entity, repository) và [bài 2](/posts/jpa-quan-he-va-persistence-context) (quan hệ entity). Sau bài này, [bài 5](/posts/orm-va-jpa-phan-2) bàn về JPQL, native query, `@Transactional`, locking và open-session-in-view.

## 1. Persistence context và vòng đời entity

Đây là phần slide không có nhưng gần như chắc chắn bị hỏi ở vòng senior. Ví dụ dùng các entity `Course`, `Teacher`, `Tag` của [bài 2](/posts/jpa-quan-he-va-persistence-context).

### 1.1. Persistence context là gì

**Persistence context** là một vùng nhớ gắn với một `EntityManager` (Hibernate gọi là `Session`), chứa các entity đang được quản lý, theo dạng map `(kiểu entity, id) → object`. Trong Spring, mặc định một persistence context sống bằng **một transaction**.

Nó đảm bảo hai điều:

- **Cache cấp 1 (first-level cache)**: gọi `findById(1)` hai lần trong cùng transaction chỉ ra một câu SQL, lần hai lấy từ context.
- **Identity**: trong cùng context, một dòng DB tương ứng đúng **một** object Java, nên `em.find(Course.class, 1) == em.find(Course.class, 1)` là `true`.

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

| Trạng thái | Có id? | Context có theo dõi? | Ghi chú |
| --- | --- | --- | --- |
| **Transient (new)** | Thường chưa | Không | Object Java bình thường, chưa liên quan DB |
| **Managed (persistent)** | Có | Có | Mọi thay đổi được tự ghi xuống DB khi flush |
| **Detached** | Có | Không | Context đã đóng; sửa object không có tác dụng gì |
| **Removed** | Có | Có, đã đánh dấu xoá | DELETE chạy khi flush |

`persist` và `merge` khác nhau:

- `persist(entity)`: biến chính object đó thành managed.
- `merge(entity)`: **copy** trạng thái của object (thường là detached) vào một bản managed (load từ DB nếu cần) và **trả về bản managed đó**. Object truyền vào vẫn detached. Bug hay gặp là tiếp tục sửa object cũ sau khi merge.

:::pitfall[`save()` với id tự gán luôn chạy `merge` và thêm một SELECT]{level=senior}
`save()` của Spring Data gọi `persist` nếu entity "mới" (id `null` hoặc `@Version` `null`), ngược lại gọi `merge`. Hệ quả: nếu bạn **tự gán id** (ví dụ UUID sinh ở app), `save` luôn đi đường `merge` và bắn thêm một câu SELECT trước mỗi INSERT. Khắc phục bằng cách implement `Persistable<ID>` hoặc thêm field `@Version`.
:::

### 1.3. Dirty checking và flush

Khi một entity được load vào context, Hibernate giữ một **bản chụp (snapshot)** trạng thái ban đầu. Lúc **flush**, nó so từng field của entity với snapshot; field nào khác thì sinh câu UPDATE. Đó là **dirty checking**.

```java
@Transactional
public void rename(long courseId, String newTitle) {
    Course course = courseRepository.findById(courseId).orElseThrow();
    course.rename(newTitle);
    // Không cần gọi save(): course đang managed,
    // khi transaction commit Hibernate flush và tự sinh UPDATE courses SET title=? ...
}
```

Flush xảy ra (với `FlushMode.AUTO` mặc định):

1. Trước khi transaction commit.
2. Trước khi chạy một query có thể bị ảnh hưởng bởi thay đổi đang chờ (để query thấy dữ liệu mới nhất).
3. Khi gọi `flush()` hoặc `saveAndFlush()` thủ công.

Chú ý: **flush khác commit**. Flush gửi SQL xuống DB trong transaction hiện tại; commit mới làm thay đổi bền vững và hiển thị cho transaction khác. Rollback sau flush vẫn huỷ hết.

Hệ quả cần nhớ:

- Gọi `save()` cho entity đang managed là thừa (vô hại nhưng gây hiểu lầm).
- Sửa nhầm field của entity managed (ví dụ để "định dạng" cho response) là **thay đổi thật xuống DB**. Thêm một lý do để map sang DTO sớm.

:::til[Hibernate mặc định UPDATE mọi cột, `@DynamicUpdate` chỉ UPDATE cột đổi]{level=mid}
Khi dirty checking phát hiện entity thay đổi, mặc định Hibernate UPDATE **tất cả cột**, không chỉ cột thay đổi (để tái sử dụng câu SQL đã prepare). `@DynamicUpdate` cho UPDATE chỉ cột đổi, hữu ích với bảng nhiều cột.
:::

- Load 10.000 entity trong một transaction nghĩa là 10.000 snapshot trong heap và flush so sánh 10.000 object. Với job xử lý lớn: chia lô và `flush()` + `clear()` sau mỗi lô, hoặc dùng `@Transactional(readOnly = true)` khi chỉ đọc (Hibernate bỏ qua snapshot và dirty checking).

## 2. Lazy, eager và bài toán N+1

### 2.1. Lazy và eager

- **EAGER**: load entity thì load luôn quan hệ (bằng JOIN hoặc query phụ).
- **LAZY**: quan hệ được thay bằng **proxy** (với `@ManyToOne`) hoặc **collection bọc** (`PersistentBag`, `PersistentSet` với `@OneToMany`). Chỉ khi truy cập dữ liệu bên trong, Hibernate mới chạy query.

:::tradeoff[LAZY vs EAGER cho quan hệ entity]{level=mid}
Vì sao nên LAZY mọi nơi (kể cả `@ManyToOne`/`@OneToOne`, vốn mặc định EAGER): EAGER là quyết định **tĩnh** áp cho **mọi** use case. Màn hình nào cần teacher cũng phải trả giá, màn hình không cần cũng phải trả giá. Và với JPQL, EAGER không được JOIN mà chạy thêm query riêng cho mỗi dòng, chính là N+1. LAZY rồi fetch có chủ đích theo từng use case là cách kiểm soát được.
:::

**`LazyInitializationException`** xảy ra khi truy cập quan hệ lazy sau khi persistence context đã đóng (entity đã detached), ví dụ trả entity ra controller rồi Jackson serialize `course.getTeacher().getName()`. Cách sửa đúng là fetch đủ dữ liệu trong service (fetch join, entity graph, DTO projection), **không phải** bật EAGER hay `open-in-view` (xem [bài 5 của cụm](/posts/orm-va-jpa-phan-2)).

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

Một query lấy N khoá học, rồi mỗi khoá học thêm một query lấy giảng viên: tổng cộng **N+1** query. Với 50 dòng là 51 round-trip tới DB. Ở local chạy nhanh nên không ai thấy, lên production với độ trễ mạng và nhiều request đồng thời thì sập.

Cách phát hiện: bật log SQL khi dev; dùng `hibernate.generate_statistics=true`; viết test đếm số câu query (thư viện như *datasource-proxy* hoặc *Hypersistence Utils* hỗ trợ assert số statement).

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

**3. Batch fetching**: vẫn lazy, nhưng khi cần khởi tạo, Hibernate gom nhiều id vào một câu `WHERE id IN (...)`. N+1 thành 1 + ceil(N/batch).

```yaml
spring.jpa.properties.hibernate.default_batch_fetch_size: 50
```

Hoặc đặt `@BatchSize(size = 50)` trên từng collection/entity. Đây là cấu hình "lưới an toàn" nên bật mặc định.

**4. DTO projection**: chỉ select đúng cột cần, không load entity, không có dirty checking. Nhanh nhất cho màn hình chỉ đọc.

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

Cạm bẫy của fetch join với collection:


:::pitfall[`join fetch` collection kèm `Pageable` phân trang trong RAM]{level=senior}
**Join fetch collection + `Pageable`**: Hibernate không thể dùng `LIMIT` (mỗi teacher bị nhân thành nhiều dòng), nên tải hết rồi phân trang trong bộ nhớ, kèm cảnh báo `HHH90003004`. Với bảng lớn là OOM. Cách làm: query trang id trước, rồi fetch join theo danh sách id đó; hoặc dùng batch fetching.
:::

- **`MultipleBagFetchException`**: fetch join hai collection kiểu `List` trong cùng query. Dù đổi sang `Set` thì vẫn ra **tích Descartes** (10 tag × 100 enrollment = 1000 dòng cho một course). Nên fetch từng collection bằng query riêng.

:::til[Hibernate 6 tự loại trùng kết quả fetch join]{level=mid}
Ở Hibernate 6, kết quả `join fetch` collection đã được tự loại trùng entity cha, không cần `DISTINCT` như Hibernate 5.
:::

## Bài tập

### Bài 6 (luyện thêm, không có trong slide): đếm và chữa N+1 trên API danh sách khoá học

**Yêu cầu:** API `GET /courses` trả về tên khoá học kèm username giảng viên. Viết một test chứng minh code hiện tại bị N+1, rồi sửa sao cho số câu SQL không tăng theo số khoá học.

**Lời giải.** Bật thống kê của Hibernate (`spring.jpa.properties.hibernate.generate_statistics=true`) và đếm số câu lệnh đã prepare:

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

Giải thích: vòng lặp chạm vào proxy `teacher` của từng khoá học, mỗi lần một câu `SELECT ... FROM teacher WHERE id = ?`. Fetch join lấy cả hai bảng trong một câu JOIN; batch fetching vẫn lazy nhưng gom 50 id vào một câu `IN (...)`.

Senior sẽ làm thêm: trả `CourseSummary` (DTO projection) thay vì entity cho màn hình chỉ đọc; đặt test đếm query cho mọi API danh sách quan trọng để N+1 không quay lại sau một lần refactor; bật `default_batch_fetch_size` làm lưới an toàn cho cả dự án.

## Câu hỏi phỏng vấn

### Junior

:::interview[First-level cache (cache cấp 1) của JPA là gì?]{level=junior}
Là persistence context gắn với một `EntityManager`, trong Spring thường sống bằng một transaction. Trong cùng transaction, `findById(1)` lần hai không chạy SQL mà lấy object đã có, và một dòng DB luôn tương ứng đúng một object Java. Nó không chia sẻ giữa các transaction hay các request; cache dùng chung giữa nhiều request là second-level cache, một thứ khác và phải bật riêng.
:::

:::interview[Flush khác commit thế nào?]{level=junior}
Flush gửi các câu SQL đang chờ (INSERT, UPDATE, DELETE sinh từ dirty checking) xuống DB, nhưng vẫn nằm trong transaction hiện tại: transaction khác chưa thấy, và rollback vẫn huỷ được. Commit mới kết thúc transaction và làm thay đổi bền vững. Hibernate tự flush trước khi commit và trước những query có thể bị ảnh hưởng bởi thay đổi đang chờ.
:::

### Mid

:::interview[Kể các trạng thái của entity. persist và merge khác nhau thế nào?]{level=mid}
Transient (mới, chưa được quản lý), managed (trong persistence context, thay đổi được tự ghi), detached (context đã đóng), removed (đã đánh dấu xoá). `persist` biến chính object thành managed. `merge` copy trạng thái của object vào một bản managed và trả về bản đó, object truyền vào vẫn detached.
:::

:::interview[Dirty checking là gì? Vì sao sửa entity mà không gọi save vẫn có UPDATE?]{level=mid}
Khi load entity, Hibernate giữ snapshot. Lúc flush (trước commit hoặc trước query liên quan), nó so entity với snapshot và sinh UPDATE cho entity bị đổi. Entity managed trong transaction nên không cần `save`. Hệ quả: sửa nhầm entity để hiển thị cũng bị lưu xuống DB.
:::

:::interview[LazyInitializationException xảy ra khi nào và cách sửa?]{level=mid}
Khi truy cập quan hệ lazy sau khi persistence context đóng, thường là ở controller hoặc lúc Jackson serialize entity. Sửa bằng cách fetch đủ dữ liệu trong transaction của service (fetch join, `@EntityGraph`, DTO projection) và trả DTO. Không sửa bằng EAGER hay open-in-view vì chỉ che giấu vấn đề và gây N+1.
:::

### Senior

:::interview[N+1 là gì, phát hiện và xử lý thế nào?]{level=senior}
Một query lấy N dòng cha rồi mỗi dòng kích hoạt một query lazy lấy quan hệ, tổng N+1 round-trip. Phát hiện bằng log SQL, Hibernate statistics, hoặc test assert số câu query. Xử lý theo use case: fetch join hoặc `@EntityGraph` cho quan hệ to-one, batch fetching (`default_batch_fetch_size`) làm lưới an toàn, DTO projection cho màn hình chỉ đọc. Với collection + phân trang thì query trang id trước rồi fetch theo id, tránh phân trang trong bộ nhớ.
:::

:::interview[Một batch job xử lý 1 triệu dòng bằng JPA bị OOM và chậm dần. Vì sao và sửa thế nào?]{level=senior}
Persistence context giữ mọi entity đã load cùng snapshot, nên heap tăng tuyến tính và mỗi lần flush phải dirty-check toàn bộ. Sửa: xử lý theo lô (đọc theo keyset), `flush()` + `clear()` sau mỗi lô, bật `hibernate.jdbc.batch_size` và `order_inserts/order_updates`, dùng id SEQUENCE để batch được insert, dùng `readOnly` hoặc `StatelessSession` khi không cần dirty checking, hoặc bulk UPDATE/JDBC thuần cho thao tác hàng loạt.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu dùng trong phỏng vấn |
| --- | --- | --- | --- |
| persistence context | /pərˈsɪs.təns ˈkɑːn.tekst/ | vùng quản lý entity của EntityManager | "The persistence context acts as a first-level cache within a transaction." |
| first-level cache | /fɜːrst ˈlev.əl kæʃ/ | cache cấp 1 trong một transaction | "The second findById call was served from the first-level cache." |
| snapshot | /ˈsnæp.ʃɑːt/ | bản chụp trạng thái ban đầu | "Hibernate compares each managed entity with its snapshot on flush." |
| lazy loading | /ˈleɪ.zi ˈloʊ.dɪŋ/ | tải trễ | "Lazy loading defers the query until you touch the association." |
| eager fetching | /ˈiː.ɡər ˈfetʃ.ɪŋ/ | tải ngay | "Eager fetching is a static decision that every use case pays for." |
| dirty checking | /ˈdɜːr.ti ˈtʃek.ɪŋ/ | kiểm tra thay đổi tự động | "Thanks to dirty checking, I don't need to call save on a managed entity." |
| flush | /flʌʃ/ | đẩy thay đổi xuống DB | "A flush sends SQL to the database, but nothing is visible until commit." |
| detached | /dɪˈtætʃt/ | đã tách khỏi context | "Modifying a detached entity has no effect unless you merge it." |
| N+1 problem | /en plʌs wʌn ˈprɑː.bləm/ | lỗi N+1 query | "The N+1 problem showed up as fifty-one queries for one page." |
| fetch join | /fetʃ dʒɔɪn/ | join kèm tải quan hệ | "A fetch join loads the teacher in the same query." |
| projection | /prəˈdʒek.ʃən/ | chỉ chọn một số cột | "For read-only screens I use a DTO projection." |

## Tổng kết

- Persistence context là cache cấp 1 và là nơi dirty checking xảy ra; nắm bốn trạng thái entity và khác biệt persist/merge; flush không phải commit.
- LAZY mặc định, fetch có chủ đích theo use case; nhận diện N+1 bằng log và test đếm query, sửa bằng fetch join, entity graph, batch size hoặc projection.

Tiếp theo: [ORM và JPA bài 5: JPQL, native query, @Transactional và locking](/posts/orm-va-jpa-phan-2).

---

Ghi chép dựa trên khoá Fundamentals of Backend (Ronin Engineer), viết lại theo cách hiểu của mình.
