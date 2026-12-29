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

API danh sách user trả về trong 40 ms lúc test, khi database có 10 user. Lên production, mở log SQL ra thì mỗi trang 20 user chạy 21 câu, và ai bấm tới trang 5.000 thì ngồi chờ 3 giây. Dữ liệu trả về vẫn đúng nên không có test nào đỏ.

## Sửa lỗi N+1 của collection select bằng WHERE IN

Mỗi user hiện kèm danh sách role. Trong file mapper, role được khai bằng `<collection select="...">`, nghĩa là cứ lấy được một user thì MyBatis chạy thêm một câu đi tìm role của người đó. Một câu cho trang, hai mươi câu cho role. Đây là lỗi N+1. Người dùng JPA nghe nhắc tới nó thường xuyên, còn ở MyBatis thì nó nằm trong file XML nên ít người để ý.

```mermaid
flowchart TB
  L["Trang 20 user, mỗi user kèm role"] --> Q{"Nạp role thế nào?"}
  Q -->|"nested select"| N["21 câu SQL: N+1"]
  Q -->|"JOIN + LIMIT 20"| J["LIMIT cắt theo dòng role"]
  Q -->|"trang user, rồi role WHERE IN"| T["2 câu, đúng 20 user"]
```

Mình đi theo nhánh cuối: lấy 20 user trước, rồi lấy role của đúng 20 người đó.

```xml
<select id="findRolesOf" resultType="UserRole">
  SELECT user_id, role_name FROM user_roles WHERE user_id IN
  <foreach collection="userIds" item="id" open="(" separator="," close=")">#{id}</foreach>
</select>
```

`<foreach>` nối các id thành `(?, ?, ?)`. Danh sách rỗng thì nó không viết ra gì, câu lệnh kết thúc ngay ở chữ `IN` và database báo sai cú pháp. Vì vậy hãy kiểm tra danh sách rỗng trong Java và trả về luôn, không gọi câu này. Màn tìm kiếm thì dùng `<if>` cho từng ô người dùng có điền, bọc ngoài bằng `<where>` để nó tự bỏ chữ `AND` thừa ở đầu. Còn trang chi tiết một user thì cứ JOIN một câu, nhớ khai `<id>` trong `resultMap` để MyBatis biết những dòng nào là cùng một người.

## Thay OFFSET lớn bằng phân trang keyset

Trang 5.000 được viết là `LIMIT 20 OFFSET 99980`. Câu này bắt database đọc rồi bỏ đi 99.980 dòng mới tới 20 dòng bạn cần, càng vào sâu càng chậm. Thay vì đếm lại từ đầu, để client gửi kèm id của dòng cuối trang trước, rồi viết `WHERE id > #{lastId} ORDER BY id LIMIT 20`. Có index trên `id` thì trang nào cũng nhanh như trang đầu. Cách này tên là keyset.

Đổi lại, người dùng chỉ bấm được "trang sau" chứ không nhảy thẳng tới trang 5.000. Màn quản trị mà người dùng chỉ xem vài trang đầu thì `OFFSET` vẫn ổn. Dùng cách nào cũng phải `ORDER BY` một cột không trùng, nếu không cùng một user có thể hiện ở hai trang.

## Nhập 10.000 dòng theo lô bằng ExecutorType.BATCH

Cần nhập 10.000 user mà gọi `insert` 10.000 lần thì app phải gửi tới database 10.000 lượt. Nối tất cả thành một câu `INSERT` bằng `<foreach>` thì vướng giới hạn của database: PostgreSQL nhận tối đa 65.535 tham số mỗi câu, 50.000 user với hai cột đã là 100.000. MyBatis có sẵn chế độ gom lô:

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

Đừng bỏ `@Transactional`. Session tự mở này mượn connection của Spring. Ngoài transaction thì connection đó tự commit những gì đã gửi, nên `session.commit()` không gộp các lô vào một transaction được. Mình thử nhập 3.000 user với một dòng hỏng ở lô thứ ba: không có `@Transactional` thì hai lô đầu nằm lại trong bảng, có thì bảng sạch. Khối `try` cũng phải giữ, vì Spring không đóng hộ session này.

## Dùng cache cấp 1 và cache cấp 2 của MyBatis đúng chỗ

Trong một transaction, gọi `findById(7)` hai lần thì log chỉ có một câu. Lần sau MyBatis lấy từ cache cấp 1 của session. Cache này thường có lợi, nhưng nếu service khác vừa sửa dòng đó thì bạn đọc lại vẫn ra giá trị cũ. Hai lần gọi còn trả về cùng một object, nên bạn `setStatus` trên kết quả đầu mà chưa lưu thì lần đọc sau cũng thấy status mới, tưởng database đã đổi. Câu nào cần hỏi lại database thì đặt `flushCache="true"`.

Cache cấp 2, bật bằng thẻ `<cache/>`, giữ kết quả qua nhiều request nhưng nằm trong bộ nhớ của từng instance. Chỉ hợp với bảng tra cứu ít đổi trên app chạy một máy. Từ hai instance trở lên, mình để nó tắt và dùng Redis với `@Cacheable`.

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
