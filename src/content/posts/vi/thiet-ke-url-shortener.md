---
title: "Thiết kế URL shortener: sinh mã ngắn, Base62, token range và chuyển hướng"
description: "Lấy id tự tăng đổi sang Base62 thì ai cũng đếm được hết kho link của khách. Từ chỗ đó đi tới cách phát số theo khoảng, xáo số cho khó đoán, chọn 302 và xử lý một link bỗng dưng nổi tiếng."
date: 2026-11-18
area: system-design
level: mid
access: pro
kind: practice
series: system-design
tags: [url-shortener, base62, id-generation, case-study, scylladb, caching]
---

:::summary
Phần khó của đề này là lấy một con số không trùng mà người ngoài không đoán được số kế tiếp. Mỗi instance xin trước một khoảng một triệu số, xáo từng số bằng một phép hoán vị có khoá, rồi đổi sang Base62 thành mã 7 ký tự. Lúc mở link thì đọc Redis trước, trả 302 nếu cần đếm click.
:::

::::sheet
### Yêu cầu và ước lượng tải của URL shortener
Dịch vụ đổi long URL thành mã ngắn không trùng và khó đoán, đọc gấp 100 lần ghi. 7 ký tự cho 62⁷ ≈ 3,5 nghìn tỷ mã, dư dùng.

| Đại lượng | Ước lượng |
| --- | --- |
| Ghi | ~116/giây (10M/ngày) |
| Đọc | ~12K/giây, đỉnh ~35K |
| Lưu 4 năm | 14,6 tỷ link, ~22 TB kể cả replica |
| Cache link 1 ngày | ~2,2 GB |

### Đổi long URL thành mã Base62
Bước một sinh một số nguyên duy nhất, bước hai viết số đó bằng **Base62**. Base62 chỉ dùng `0-9a-zA-Z` nên an toàn trong URL, không có `+` `/` như Base64.

```mermaid
flowchart TD
  A["Long URL"] --> B["Token service: số duy nhất"]
  B --> C["Xáo bằng Feistel có khoá"]
  C --> D["Base62"]
  D --> E["Mã 7 ký tự"]
  E --> F[("ScyllaDB, partition theo mã")]
```

### So sánh bốn cách sinh số không trùng
Bài này chọn **token range**. Mỗi instance xin một khoảng 1 triệu số, phát dần trong RAM bằng `AtomicLong`, hết thì xin tiếp.

| Cách | Vấn đề |
| --- | --- |
| Ngẫu nhiên | Có thể trùng, phải ghi có điều kiện |
| Hash cắt ngắn | Có thể trùng, một URL chỉ một mã |
| Snowflake | Không trùng nhưng dài 11 ký tự |
| Token range | Số tăng dần, phải xáo |

### Chuyển hướng 301, 302 và cache-aside
Server đọc Redis trước, không thấy mới xuống ScyllaDB (**cache-aside**). Click được đẩy bất đồng bộ vào Kafka nên không làm chậm chuyển hướng.

- 302 đưa mọi click về server, đếm được và đổi đích được
- 301 được trình duyệt nhớ, nhẹ server nhưng không đếm được
- Mã không tồn tại thì cache kết quả rỗng hoặc dùng Bloom filter
- Link viral thì thêm cache trong tiến trình (Caffeine)

### Mỗi URL một mã khi ghi đồng thời
Tra trước rồi mới ghi thì hai request đồng thời tạo hai mã. Bảng `url_by_hash` dùng **ghi có điều kiện** nên chỉ một request ghi được.

```sql
INSERT INTO url_by_hash
  (long_url_hash, code)
VALUES (?, ?) IF NOT EXISTS;
-- thua: đọc lại code đã có
```

### Ghi nhớ
- Phần khó là sinh số không trùng, Base62 chỉ là cách viết số.
- Token range không cần hỏi database ở mỗi lần ghi.
- PostgreSQL dừng thì vẫn tạo link được tới hết khoảng đang giữ.
- Mã hết hạn không cấp lại cho link khác.
### Điểm phỏng vấn
- Vì sao dùng Base62 thay Base64? → Base64 có `+` `/` phải escape trong URL.
- Mã tuần tự dễ đoán, sửa sao? → Xáo số bằng hoán vị Feistel có khoá, vẫn không trùng.
- Cần thống kê thì dùng 301 hay 302? → 302, để mọi click về server.
### Lỗi thường gặp
- Nói Snowflake dễ trùng, trong khi nó chỉ dài và đoán được.
- Hash long URL rồi cắt khi đề cần một URL nhiều mã.
- Ghi thống kê đồng bộ trong lúc chuyển hướng.
::::

::::lab
**Nhiệm vụ:** "Link nhận tiền" trong `wallet-service` (Phase 4, `/p/**` mở ở gateway): `POST /pay-links` trả mã base62 của id tuần tự, `GET /p/{code}` trả `302` tới form chuyển tiền điền sẵn.

**Tự viết:** `Base62`, hai endpoint, test va chạm · **Được nhờ agent:** Flyway `V3`, route gateway.

1. Tạo bảng `pay_link(id bigserial, code text UNIQUE, recipient_account, amount)`.
2. Viết `Base62.encode(long)`, `decode(String)` (bảng chữ `0-9a-zA-Z`); test `encode(3521614606207)` ra `ZZZZZZZ`.
3. Viết `POST /pay-links`: lấy `nextval`, mã = base62(id), insert, trả `{code, url}`.
4. Viết `GET /p/{code}`: `302` kèm `Location: /transfer?to=…&amount=…`, không có thì `404`.
5. Dùng `curl -i` tạo một link, mở nó và một mã không tồn tại.
6. Tạo ba link rồi đi lần `/p/1` tới `/p/4`.

### Kết quả phải thấy
```text
POST /pay-links -> 201 {"code":"1","url":"/p/1"}
GET /p/1 -> 302 Location: /transfer?to=2&amount=150000.00
GET /p/zzzz -> 404
my link: {"code":"3","url":"/p/3"}
GET /p/1 -> 302 /transfer?to=1&amount=250000.00
GET /p/2 -> 302 /transfer?to=2&amount=90000.00
GET /p/3 -> 302 /transfer?to=2&amount=150000.00
GET /p/4 -> 404
```

### Thử phá
Đổi sang mã ngẫu nhiên 4 ký tự (62⁴ ≈ 14,8 triệu), sinh N mã, insert `ON CONFLICT (code) DO NOTHING`, đếm dòng bị từ chối: N=10.000 ra 1 va chạm (birthday ước 3,4), N=100.000 ra 343 (ước 337,6). Không có `UNIQUE`, ngần ấy link trỏ nhầm người nhận.

### Agent hỏi lại bạn
- Vì sao link nhận tiền dùng `302` chứ không `301`?
- Giữ mã ngắn mà không đi lần được như bước 6 thì làm gì, mất gì?
- Form nhận `amount` từ query string: lúc submit server kiểm lại gì?
::::

Bản đầu của một dịch vụ rút gọn link thường rất gọn: lưu URL vào database, lấy `id` tự tăng, đổi sang Base62 làm mã. Base62 là viết số bằng 62 ký tự gồm chữ số, chữ thường và chữ hoa, nhờ vậy số lớn mà chuỗi vẫn ngắn.

Với 10 triệu link mỗi ngày, sau một tuần `id` tới 70 triệu, mã của nó là `4JIcg`. Link tạo ngay sau là `4JIch`, rồi `4JIci`. Ai nhìn thấy hai mã liền nhau cũng viết được một vòng lặp lấy hết các link đang lưu, trong đó có cả link tới hợp đồng và tài liệu nội bộ của khách.

## Sinh số không trùng bằng token range

Cách sinh mã dễ nghĩ nhất là lấy ngẫu nhiên 8 ký tự. Dùng được, chỉ là lần ghi nào cũng phải kèm điều kiện "mã này chưa có" và chuẩn bị thử lại khi trùng.

Băm URL rồi cắt 7 ký tự thì có vấn đề khác. Hai khách cùng rút gọn một trang sẽ nhận chung một mã, không đếm click riêng được, mà cắt ngắn rồi thì URL khác nhau vẫn có thể trùng. Snowflake thì không trùng, nhiều người trả lời sai điểm này. Nó bị loại vì 64 bit viết ra Base62 dài 11 ký tự, lại tăng theo thời gian nên cũng dễ đoán.

Mình chọn phát số theo khoảng, hay được gọi là token range. Một dòng trong PostgreSQL giữ số kế tiếp, instance nào cần thì chạy:

```sql
UPDATE id_alloc SET next_start = next_start + 1000000 RETURNING next_start;
```

`RETURNING` trả giá trị sau khi cộng, nên khoảng vừa nhận là một triệu số nằm ngay trước nó. Từ đó instance tự phát số trong RAM, hết mới hỏi tiếp. Cả hệ thống ghi khoảng 116 link mỗi giây, một khoảng đủ cho hơn hai tiếng, nên PostgreSQL có chết một lúc thì vẫn tạo link được. Instance chết giữa chừng thì phần số còn lại bỏ phí. Bốn năm chỉ cần 14,6 tỷ số nên phí chừng đó không đáng lo.

```mermaid
flowchart LR
  Z[("Một dòng PostgreSQL<br/>next_start")] -->|"xin khoảng 1M số"| T["Shortener: next++ trong RAM"]
  T --> F["Feistel: xáo số"]
  F --> B["Base62: 7 ký tự"]
  B --> DB[("ScyllaDB: code → long_url")]
  U["GET /code"] --> R[("Redis")] --> DB
```

## Xáo số bằng mạng Feistel để mã khó đoán

Số phát ra vẫn là 1, 2, 3, nên phải xáo trước khi đổi sang Base62. Phép xáo cần một tính chất: hai số khác nhau luôn cho hai kết quả khác nhau, nếu không thì mã lại bị trùng. Mạng Feistel làm được việc này. Nó cắt số thành hai nửa, trộn nửa này vào nửa kia vài vòng với khoá bí mật, vòng nào cũng đi ngược lại được.

```java
final class CodeGenerator {
    private static final String ALPHABET =
        "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
    private static final int HALF = 20;              // 2 nửa × 20 bit = 2⁴⁰ < 62⁷: không bao giờ quá 7 ký tự
    private static final long MASK = (1L << HALF) - 1;

    static long permute(long n, long[] keys) {       // n < 2⁴⁰; mix là một hàm trộn bit như SplitMix64
        long l = n >>> HALF, r = n & MASK;
        for (long k : keys) { long t = r; r = l ^ (mix(r, k) & MASK); l = t; }
        return (l << HALF) | r;
    }
    static String base62(long n) {
        StringBuilder sb = new StringBuilder();
        do { sb.append(ALPHABET.charAt((int) (n % 62))); n /= 62; } while (n > 0);
        return sb.reverse().toString();
    }
}
// chạy thử với 4 khoá: n = 1, 2, 3 ra 6WsH7zf, fAzIf1B, 4pVQ4Ee; một triệu số đầu không trùng số nào
```

Cách này chặn được việc đoán mã kế tiếp bằng cách cộng dần, nhưng ai lấy được khoá thì vẫn tính ra mã. Tài liệu nhạy cảm phải kiểm quyền ở trang đích, đừng dựa vào mã khó đoán.

## Chuyển hướng 302 hay 301 và cache link trong Redis

Trả 301 thì trình duyệt nhớ luôn địa chỉ đích, lần sau nó đi thẳng. Nhẹ cho server, nhưng bạn không đếm được click nữa, và đổi đích cũng không tới được người đã từng mở. Sản phẩm này bán thống kê nên mình chọn 302 kèm `Cache-Control: private, max-age=0`, để click nào cũng đi qua server. Chỉ khi không cần đếm và tải là nỗi lo lớn nhất thì mới dùng 301.

Đọc gấp 100 lần ghi, khoảng 12.000 mỗi giây, đỉnh 35.000. Hầu hết dừng ở Redis: link của một ngày chỉ chiếm chừng 2,2 GB. Không có trong Redis mới xuống ScyllaDB, nơi bảng chỉ có một kiểu truy vấn là tìm theo mã. Click được đẩy vào Kafka mà không chờ xác nhận, vì thống kê có trễ cũng không được làm chậm người đang mở link. Bot hay dò những mã không tồn tại, lần nào cũng lọt xuống database, nên hãy cache cả câu trả lời "không có" trong vài chục giây.

## Mỗi URL một mã với INSERT IF NOT EXISTS

Người phỏng vấn hay đổi đề thành mỗi URL chỉ có một mã. Cách nhiều người nghĩ tới đầu tiên là tra xem URL đã có mã chưa, chưa có thì ghi. Hai request cùng tra một lúc, cùng thấy chưa có, và bạn có hai mã. Hãy để database quyết định: một bảng `url_by_hash` với khoá là hash của URL, ghi bằng `INSERT ... IF NOT EXISTS`. Ai thua thì đọc lại mã của người thắng. Cho khách tự đặt mã cũng làm y như vậy.

## Bài tập

### Bài 1: Chọn MD5, Snowflake hay UUID để sinh mã

Yêu cầu: một URL có thể có nhiều mã, mã không đoán được, dài tối đa 8 ký tự. AI đưa ba cách: (A) `MD5(longUrl)` cắt 7 ký tự; (B) Snowflake rồi Base62; (C) UUID v4 rồi Base62 cắt 8 ký tự, ghi `IF NOT EXISTS`, trùng thì thử lại. Bạn giữ cách nào?

::::deep[Lời giải Bài 1]
Loại A vì cùng URL luôn ra cùng mã, trái yêu cầu, và cắt còn 7 ký tự thì URL khác nhau vẫn trùng được. Loại B vì dài 11 ký tự và đoán được theo thời gian.

C dùng được. 62⁸ là khoảng 2,2 × 10¹⁴ mã, với 14,6 tỷ link thì vẫn có trùng nhưng hiếm, `IF NOT EXISTS` cộng thử lại là đủ. Phát số theo khoảng rồi xáo hơn C khi muốn mã 7 ký tự và không muốn viết đoạn thử lại.
::::

### Bài 2: Hot key Redis khi một link chiếm 30% lượt đọc

Giờ đầu chiến dịch, một link chiếm 30% lượt đọc toàn hệ thống và một node Redis lên 95% CPU. Bạn làm gì?

::::deep[Lời giải Bài 2]
Một key luôn nằm trên một node, nên thêm node không giúp gì cho key đó. Đặt thêm một lớp cache ngay trong tiến trình của service chuyển hướng (Caffeine, sống vài giây). Mỗi instance chỉ còn hỏi Redis vài lần mỗi giây cho link này.

Có thể cho CDN giữ câu trả lời vài giây nữa, khi đó lấy số click từ log của CDN.
::::

Các con số trong bài tính theo [cách ước lượng nhanh](https://steelreed.com/posts/uoc-luong-back-of-the-envelope/).

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| back-of-the-envelope | /ˌbæk əv ði ˈen.və.loʊp/ | ước lượng nhanh | "A quick back-of-the-envelope estimate gives about 116 writes per second." |
| keyspace | /ˈkiː.speɪs/ | không gian mã | "Seven Base62 characters give a keyspace of 3.5 trillion." |
| collision | /kəˈlɪʒ.ən/ | trùng mã | "Random IDs will collide, so every insert must be conditional." |
| token range | /ˈtoʊ.kən reɪndʒ/ | khoảng số được cấp sẵn | "Each instance leases a token range and hands out IDs from memory." |
| predictable | /prɪˈdɪk.tə.bəl/ | đoán được | "Sequential codes are predictable, so I permute them first." |
| permutation | /ˌpɝː.mjəˈteɪ.ʃən/ | hoán vị | "A keyed permutation keeps codes unique but unguessable." |
| redirect | /ˌriː.dəˈrekt/ | chuyển hướng | "I'd use a 302 redirect so every click reaches us." |
| conditional write | /kənˈdɪʃ.ən.əl raɪt/ | ghi có điều kiện | "A conditional write with IF NOT EXISTS prevents duplicates." |
| hot key | /hɑːt kiː/ | key bị truy cập dồn | "A viral link becomes a hot key, so I add an in-process cache." |
| read-heavy | /ˈriːd ˌhev.i/ | đọc nhiều hơn ghi | "The system is read-heavy, a hundred reads per write." |
