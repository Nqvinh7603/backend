---
title: "MyBatis nâng cao: dynamic SQL, N+1, cache, batch insert và phân trang"
description: "API danh sách user chạy 40 ms lúc test, lên production thì mỗi trang 21 câu SQL và trang 5.000 mất 3 giây. Sửa từng chỗ bằng MyBatis: nạp role bằng hai câu, phân trang theo id, nhập 10.000 dòng theo lô, và biết lúc nào cache trả dữ liệu cũ."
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
Danh sách có kèm dữ liệu con thì chạy hai câu, một câu lấy trang cha, một câu lấy con bằng `IN`. Trang sâu thì đi tiếp từ id của dòng cuối thay cho `OFFSET`. Nhập nhiều dòng thì dùng `ExecutorType.BATCH` bên trong một transaction. App chạy nhiều instance thì đừng bật cache cấp 2.
:::

API danh sách user trả về trong 40 ms lúc test, khi database có 10 user. Lên production, mỗi trang 20 user chạy 21 câu SQL, và ai bấm tới trang 5.000 thì chờ 3 giây. Dữ liệu vẫn đúng nên không có test nào đỏ.

## Sửa lỗi N+1 của collection select bằng WHERE IN

**Lấy trang user bằng một câu, rồi lấy role của đúng những user đó bằng một câu `WHERE IN`.**

```mermaid
flowchart TB
  L["Trang 20 user, mỗi user kèm role"] --> Q{"Nạp role thế nào?"}
  Q -->|"nested select"| N["21 câu SQL: N+1"]
  Q -->|"JOIN + LIMIT 20"| J["LIMIT cắt theo dòng role"]
  Q -->|"trang user, rồi role WHERE IN"| T["2 câu, đúng 20 user"]
```

`<collection select="...">` trong file mapper khiến MyBatis chạy thêm một câu tìm role cho mỗi user. Đó là lỗi N+1. Hãy đi theo nhánh cuối:

```xml
<select id="findRolesOf" resultType="UserRole">
  SELECT user_id, role_name FROM user_roles WHERE user_id IN
  <foreach collection="userIds" item="id" open="(" separator="," close=")">#{id}</foreach>
</select>
```

- Danh sách rỗng thì `<foreach>` không viết ra gì và câu lệnh sai cú pháp. Hãy kiểm tra trong Java và trả về luôn.
- Màn tìm kiếm: dùng `<if>` cho từng ô có điền, bọc bằng `<where>` để bỏ chữ `AND` thừa ở đầu.
- Trang chi tiết một user: JOIN một câu là đủ, nhớ khai `<id>` trong `resultMap` để MyBatis biết dòng nào là cùng một người.

## Thay OFFSET lớn bằng phân trang keyset

**Đi tiếp từ id của dòng cuối trang trước thì trang nào cũng nhanh như trang đầu, miễn là có index trên `id`.**

| | `OFFSET` | Keyset |
| --- | --- | --- |
| Câu SQL | `LIMIT 20 OFFSET 99980` | `WHERE id > #{lastId} ORDER BY id LIMIT 20` |
| Trang 5.000 | Đọc rồi bỏ 99.980 dòng | Đọc thẳng 20 dòng |
| Nhảy tới trang bất kỳ | Được | Không, chỉ có "trang sau" |
| Hợp với | Màn quản trị chỉ xem vài trang đầu | Danh sách đi sâu |

Cách nào cũng phải `ORDER BY` một cột không trùng, nếu không cùng một user có thể hiện ở hai trang.

## Nhập 10.000 dòng theo lô bằng ExecutorType.BATCH

**Dùng `ExecutorType.BATCH` để gửi từng lô 1.000 câu, và đặt trong `@Transactional` để lỗi ở lô nào cũng huỷ hết.**

Gọi `insert` 10.000 lần là 10.000 lượt gửi. Nối tất cả vào một câu `INSERT` thì vướng giới hạn: PostgreSQL nhận tối đa 65.535 tham số mỗi câu, 50.000 user với hai cột đã là 100.000.

```java
@Service
@RequiredArgsConstructor
public class UserImporter {
    private final SqlSessionFactory factory;

    @Transactional                                            // thiếu dòng này thì lô nào gửi là lưu luôn lô đó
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

Session này mượn connection của Spring, và ngoài transaction thì connection tự commit những gì đã gửi. Mình thử nhập 3.000 user với một dòng hỏng ở lô thứ ba: không có `@Transactional` thì hai lô đầu nằm lại trong bảng, có thì bảng sạch.

Giữ cả khối `try`, vì Spring không đóng hộ session này.

## Dùng cache cấp 1 và cache cấp 2 của MyBatis đúng chỗ

**Cache cấp 1 sống trong một transaction và thường có lợi. Cache cấp 2 nằm riêng ở từng instance, nên app nhiều instance đừng bật.**

| Cache | Dễ sai ở đâu | Cách làm |
| --- | --- | --- |
| Cấp 1, luôn có | Service khác vừa sửa dòng đó, bạn đọc lại vẫn ra giá trị cũ | Đặt `flushCache="true"` cho câu cần hỏi lại database |
| Cấp 2, bật bằng `<cache/>` | Mỗi instance giữ một bản | Chỉ dùng cho bảng tra cứu ít đổi trên app một máy. Từ hai instance thì dùng Redis với `@Cacheable` |

Hai lần `findById(7)` trong một transaction trả về cùng một object. Bạn `setStatus` mà chưa lưu thì lần đọc sau cũng thấy status mới, dù database chưa đổi.

## Bài tập

### Bài 1: Chọn JOIN kèm LIMIT hay hai câu SQL dùng IN

API trả 20 user mỗi trang, kèm role. AI đưa hai phương án. (A) Một câu JOIN `users` với `user_roles`, `<collection>` gom role, `LIMIT 20`. (B) Hai câu: `SELECT ... FROM users ORDER BY id LIMIT 20`, rồi `SELECT ... FROM user_roles WHERE user_id IN (...)`. Chọn cách nào, và (A) sai ở đâu?

::::deep[Lời giải Bài 1]
Chọn B. Ở A, `LIMIT 20` đếm dòng sau khi JOIN. User đầu có 15 role là hết 15 dòng, user thứ hai có 5 role nữa là đủ 20, và trang 1 chỉ hiện 2 người.

B luôn chạy đúng 2 câu và luôn đủ 20 user. Gom role lại trong Java bằng `Collectors.groupingBy(UserRole::getUserId)`. Viết test với một user có 15 role, trang đầu vẫn phải đủ 20 người.
::::

### Bài 2: Cache cấp 2 trả giá cũ khi app chạy 3 instance

App chạy 3 instance. Admin đổi giá một sản phẩm: instance 1 trả giá mới, instance 2 và 3 trả giá cũ suốt 1 giờ. Trong `ProductMapper.xml` có `<cache flushInterval="3600000"/>`. Vì sao, 15 phút đầu bạn làm gì, và sửa gốc thế nào?

::::deep[Lời giải Bài 2]
Mỗi instance có cache cấp 2 của riêng nó. Câu `update` chỉ xoá cache ở instance chạy nó, hai cái kia giữ giá cũ tới hết `flushInterval`, 3.600.000 ms là đúng 1 giờ.

Trong 15 phút đầu, khởi động lại lần lượt instance 2 và 3. Sửa gốc là bỏ thẻ `<cache/>`. Nếu trang sản phẩm vẫn cần cache thì dùng Redis, TTL ngắn, và xoá key mỗi khi đổi giá.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| dynamic SQL | /daɪˈnæmɪk ˌes kjuː ˈel/ | câu SQL ghép theo tham số | "We build the search query with dynamic SQL tags like `<where>` and `<if>`." |
| nested select | /ˈnestɪd sɪˈlekt/ | câu con chạy cho từng dòng cha | "A nested select per row is how N+1 sneaks into MyBatis." |
| nested result | /ˈnestɪd rɪˈzʌlt/ | gom dòng JOIN thành object lồng nhau | "For a single order with its items, one JOIN with a nested result is fine." |
| second-level cache | /ˈsekənd ˈlevl kæʃ/ | cache dùng chung theo namespace | "We keep the second-level cache off because we run several instances." |
| batch executor | /bætʃ ɪɡˈzekjətə/ | bộ chạy gom nhiều câu rồi gửi một lần | "The batch executor sends a thousand inserts in one round trip." |
| keyset pagination | /ˈkiːset ˌpædʒɪˈneɪʃn/ | phân trang bằng `WHERE id > ?` | "Keyset pagination stays fast on page 5,000." |
