---
title: "MyBatis nâng cao: dynamic SQL, N+1, cache, batch insert và phân trang"
description: "Dynamic SQL với where, if, foreach; N+1 do nested select và cách nạp danh sách có phân trang; cache cấp 1 và cấp 2 khi nào trả dữ liệu cũ; batch insert bằng ExecutorType.BATCH; OFFSET hay keyset."
date: 2026-12-05
area: database
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [mybatis, dynamic-sql, n-plus-1, batch-insert, pagination, cache]
---

> Cụm bài **MyBatis**: [1. Mapper, #{} và resultMap](/posts/mybatis-co-ban-spring-boot) · **2. Dynamic SQL, N+1, cache, batch, phân trang**

:::summary
```mermaid
flowchart TB
  L["Trang 20 user, mỗi user kèm role"] --> Q{"Nạp role thế nào?"}
  Q -->|"nested select"| N["21 câu SQL: N+1"]
  Q -->|"JOIN + LIMIT 20"| J["LIMIT cắt theo dòng role"]
  Q -->|"trang user, rồi role WHERE IN"| T["2 câu, đúng 20 user"]
```

- **Dynamic SQL**: `<where>`, `<if>`, `<foreach>` ghép câu theo tham số. `<foreach>` với list rỗng sinh `IN ()`, lỗi cú pháp.
- `<collection select=...>` chạy một câu cho mỗi dòng cha: 20 user thành 21 câu (**N+1**).
- **Cache cấp 1** chỉ sống trong một `SqlSession`. **Cache cấp 2** dùng chung theo namespace, dễ trả dữ liệu cũ.
- Insert 10.000 dòng: `ExecutorType.BATCH`, gửi mỗi lô 1.000 dòng, thay vì 10.000 lần gọi DB.
- `OFFSET` càng sâu càng chậm. Bảng lớn dùng **keyset** (`WHERE id > ?`).

**Đọc tiếp nếu:** API danh sách của bạn nhanh lúc test nhưng chậm trên production.
:::

## 1. Vấn đề

API danh sách user chạy 40 ms lúc test với 10 user. Trên production mỗi trang sinh 21 câu SQL, và trang 5.000 mất 3 giây. Mapper vẫn trả đúng dữ liệu, nên không ai thấy lỗi.

## 2. Ý chính

MyBatis chạy đúng SQL bạn viết, và cũng chạy đúng số câu bạn lỡ viết ra. Bốn chỗ hay gây chậm hoặc sai: N+1, insert từng dòng, phân trang, cache.

### 2.1 Mỗi việc chọn cách nào?

| Việc | Cách nên dùng | Bẫy |
| --- | --- | --- |
| Danh sách cha kèm con | trang cha, rồi con `WHERE parent_id IN (...)` | JOIN + `LIMIT` đếm theo dòng con |
| Một bản ghi kèm con | JOIN + `<collection>` (**nested result**, gom dòng JOIN thành object) | thiếu `<id>` thì gom sai |
| Insert nhiều dòng | `ExecutorType.BATCH`, flush mỗi 1.000 dòng | `<foreach>` 50.000 dòng vượt giới hạn tham số của DB |
| Phân trang | `LIMIT ? OFFSET ?` cho vài trang đầu; keyset cho bảng lớn | `OFFSET 100000` vẫn đọc rồi bỏ 100.000 dòng |

### 2.2 Có nên bật cache cấp 2?

| Cách cache | Dùng khi | Không dùng khi |
| --- | --- | --- |
| Cache cấp 2 (`<cache/>` trong XML) | bảng tra cứu ít đổi, app chạy một instance | app chạy nhiều instance, bảng bị ghi từ service khác |
| Redis + `@Cacheable` | cần cache chung cho nhiều instance | dữ liệu đổi liên tục, cần đọc mới nhất |

### 2.3 Cache cấp 1 gây bất ngờ ở đâu?

- Trong một `@Transactional`, gọi `findById(7)` hai lần chỉ chạy **1 câu SQL**. Lần hai lấy từ cache.
- Ngoài transaction, mỗi lần gọi mapper mở một `SqlSession` mới, nên cache cấp 1 coi như không có.
- Mọi `insert`, `update`, `delete` trong cùng session xoá cache cấp 1.
- Chỗ khác sửa dòng đó (JDBC, service khác) thì lần đọc lại trong transaction vẫn ra giá trị cũ. Cần đọc mới thì đặt `flushCache="true"` cho câu đó.

## 3. Trong Java

Batch insert: gom nhiều câu `INSERT` rồi gửi một lần.

```java
@Service
@RequiredArgsConstructor
public class UserImporter {
    private final SqlSessionFactory factory;

    public void importAll(List<User> users) {               // ví dụ 10.000 user
        try (SqlSession session = factory.openSession(ExecutorType.BATCH)) {
            UserMapper mapper = session.getMapper(UserMapper.class);
            for (int i = 0; i < users.size(); i++) {
                mapper.insert(users.get(i));                  // chưa gửi DB, chỉ gom lại
                if ((i + 1) % 1000 == 0) session.flushStatements(); // gửi một lô 1.000 câu
            }
            session.commit();                                 // 10 lần gửi thay vì 10.000
        }
    }
}
// MySQL: thêm rewriteBatchedStatements=true vào JDBC URL để lô thành INSERT nhiều VALUES
```

Session mở tay vẫn lấy connection của Spring (trong `@Transactional` thì chung transaction đó và `commit()` không làm gì), nhưng Spring không flush hay đóng nó, nên giữ `try`. Bean `SqlSessionTemplate` với `ExecutorType.BATCH` thì Spring lo hộ. Ngôn ngữ khác: Go dùng `pgx.Batch`; Node.js gửi một `INSERT` nhiều `VALUES`.

## 4. Làm việc với AI

**Giao cho AI:** mapper dynamic SQL, code batch insert, test đếm số câu SQL cho mỗi API danh sách.

**Tự kiểm trong code AI viết:**

- [ ] Không có `<collection select=...>` trên API trả danh sách.
- [ ] Gọi `<foreach>` chỉ khi list khác rỗng.
- [ ] Batch có chia lô và flush; MySQL có `rewriteBatchedStatements=true`.
- [ ] Không có `<cache/>` khi app chạy nhiều instance hoặc bảng bị ghi từ chỗ khác.
- [ ] Phân trang có `ORDER BY` một cột duy nhất, ví dụ `id`.

## 5. Bài tập

### Bài 1: Chọn trong hai đề xuất

API "20 user mỗi trang, kèm role". AI đưa hai phương án. (A) Một câu JOIN `users` với `user_roles`, `<collection>` gom role, `LIMIT 20`. (B) Hai câu: `SELECT ... FROM users ORDER BY id LIMIT 20`, rồi `SELECT ... FROM user_roles WHERE user_id IN (...)`. Chọn và giải thích.

::::deep[Lời giải Bài 1]
Chọn **B**. Ở (A), `LIMIT 20` đếm theo dòng JOIN. User đầu có 15 role chiếm 15 dòng; user thứ hai có 5 role thì trang 1 chỉ còn 2 user. (B) luôn đúng 2 câu và đúng 20 user mỗi trang. Gom role trong Java bằng `Collectors.groupingBy(UserRole::getUserId)`. Test: user có 15 role vẫn ra trang đủ 20 user.
::::

### Bài 2: Giá cũ sau khi cập nhật

App chạy 3 instance. Admin đổi giá sản phẩm: instance 1 trả giá mới, instance 2 và 3 trả giá cũ suốt 1 giờ. `ProductMapper.xml` có `<cache flushInterval="3600000"/>`. Chẩn đoán, việc làm trong 15 phút, và cách sửa gốc.

::::deep[Lời giải Bài 2]
Cache cấp 2 nằm trong bộ nhớ của từng instance. Câu `update` chỉ xoá cache của instance chạy nó, nên hai instance kia giữ giá cũ tới hết `flushInterval` (3.600.000 ms = 1 giờ). Trong 15 phút: restart lần lượt instance 2 và 3. Sửa gốc: bỏ `<cache/>`. Nếu cần cache, dùng Redis với TTL ngắn và xoá key khi cập nhật giá.
::::

## Tóm tắt

- Danh sách kèm con: hai câu với `IN`, không dùng nested select.
- Cache cấp 1 chỉ trong một `SqlSession`; cache cấp 2 nên tắt khi chạy nhiều instance.
- Insert nhiều dòng: `ExecutorType.BATCH` và chia lô.
- Trang sâu trên bảng lớn dùng keyset, không dùng `OFFSET` lớn.

Đọc thêm: [MyBatis với Spring Boot](/posts/mybatis-co-ban-spring-boot).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| dynamic SQL | /daɪˈnæmɪk ˌes kjuː ˈel/ | câu SQL ghép theo tham số | "We build the search query with dynamic SQL tags like `<where>` and `<if>`." |
| nested select | /ˈnestɪd sɪˈlekt/ | câu con chạy cho từng dòng cha | "A nested select per row is how N+1 sneaks into MyBatis." |
| nested result | /ˈnestɪd rɪˈzʌlt/ | gom dòng JOIN thành object lồng nhau | "For a single order with its items, one JOIN with a nested result is fine." |
| second-level cache | /ˈsekənd ˈlevl kæʃ/ | cache dùng chung theo namespace | "We keep the second-level cache off because we run several instances." |
| batch executor | /bætʃ ɪɡˈzekjətə/ | bộ chạy gom nhiều câu rồi gửi một lần | "The batch executor sends a thousand inserts in one round trip." |
| keyset pagination | /ˈkiːset ˌpædʒɪˈneɪʃn/ | phân trang bằng `WHERE id > ?` | "Keyset pagination stays fast on page 5,000." |
