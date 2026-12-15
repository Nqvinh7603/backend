---
title: "Thiết kế URL shortener: sinh mã ngắn, Base62, token range và chuyển hướng"
description: "Case study system design đầy đủ cho dịch vụ rút gọn link kiểu Bitly: yêu cầu, ước lượng có phép tính, API, data model trên ScyllaDB và PostgreSQL, so sánh bốn cách sinh mã, token range không trùng và không đoán được, 301 hay 302, cache, analytics và cách trình bày trong 45 phút."
date: 2026-11-18
area: system-design
level: mid
access: pro
kind: practice
series: system-design
tags: [url-shortener, base62, id-generation, case-study, scylladb, caching]
---

URL shortener là đề system design "nhập môn" nhưng đủ chỗ thể hiện độ sâu: sinh mã không trùng, không đoán được, đọc gấp trăm lần ghi. Bài này đi đủ các bước như một buổi phỏng vấn, kèm kế hoạch trình bày 45 phút.

:::summary
```mermaid
flowchart LR
  Z[("Một dòng PostgreSQL<br/>next_start")] -->|"xin khoảng 1M số"| T["Shortener: next++ trong RAM"]
  T --> F["Feistel: xáo số"]
  F --> B["Base62: 7 ký tự"]
  B --> DB[("ScyllaDB: code → long_url")]
  U["GET /code"] --> R[("Redis")] --> DB
```

- Luồng chính: long URL → số nguyên duy nhất → **Base62** → mã 7 ký tự; khó nằm ở bước sinh số.
- 10M link/ngày ≈ **116 ghi/giây**, đọc ≈ **12K/giây**, 4 năm ≈ 14,6 tỷ link; 62⁷ ≈ 3,5 nghìn tỷ mã là dư.
- Chọn **token range**: mỗi instance xin một khoảng số, cấp trong RAM.
- Số tuần tự thì đoán được: **xáo** bằng hoán vị có khoá (Feistel) trước khi Base62.
- **302** nếu cần analytics; **301** nếu ưu tiên giảm tải và SEO.

**Đọc tiếp nếu:** bạn sắp gặp đề "thiết kế URL shortener".
:::

::::sheet
### Yêu cầu và con số
Rút gọn long URL thành mã ngắn, **không trùng** và **không đoán được**; đọc gấp 100 lần ghi. 62⁷ ≈ 3,5 nghìn tỷ mã nên 7 ký tự dư dả.

| Đại lượng | Ước lượng |
| --- | --- |
| Ghi | ~116/giây (10M/ngày) |
| Đọc | ~12K/giây, đỉnh ~35K |
| 4 năm | 14,6 tỷ link, ~22 TB kể cả replica |
| Cache link 1 ngày | ~2,2 GB |

### Từ URL tới mã ngắn
Tách làm hai bước: sinh **một số nguyên duy nhất**, rồi mã hoá **Base62** (`a-zA-Z0-9`, an toàn với URL, không có `+` `/` như Base64).

```mermaid
flowchart TD
  A["Long URL"] --> B["Token service: số duy nhất"]
  B --> C["Xáo bằng Feistel có khoá"]
  C --> D["Base62"]
  D --> E["Mã 7 ký tự"]
  E --> F[("ScyllaDB, partition theo mã")]
```

### Bốn cách sinh số
Chọn **token range**: mỗi instance xin một khoảng 1 triệu số, cấp trong RAM bằng `AtomicLong`, hết thì xin tiếp.

| Cách | Vấn đề |
| --- | --- |
| Ngẫu nhiên | Trùng, phải ghi có điều kiện |
| Hash cắt ngắn | Trùng, một URL chỉ một mã |
| Snowflake | Không trùng nhưng dài 11 ký tự |
| Token range | Tuần tự, phải xáo |

### Chuyển hướng và cache
Đường đọc là **cache-aside**: Redis trước, ScyllaDB khi miss. Click đẩy vào Kafka bất đồng bộ, không làm chậm chuyển hướng.

- **302**: mọi click về server, có analytics, đổi đích được
- **301**: trình duyệt nhớ, đỡ tải, mất analytics
- Mã không tồn tại: cache rỗng TTL ngắn hoặc Bloom filter
- Link viral: thêm cache trong tiến trình (Caffeine)

### Một URL một mã và lỗi
Tra index rồi mới ghi thì hai request đồng thời tạo **hai mã**. Dùng bảng `url_by_hash` làm khoá với ghi có điều kiện.

```sql
INSERT INTO url_by_hash
  (long_url_hash, code)
VALUES (?, ?) IF NOT EXISTS;
-- thua: đọc lại code đã có
```

### Ghi nhớ
- Bài toán khó là sinh số, không phải Base62.
- Token range: không trùng, ngắn, không gọi mạng mỗi lần ghi.
- Bộ điều phối chết: vẫn tạo link tới hết khoảng đang giữ.
- Mã hết hạn không tái sử dụng.
### Điểm phỏng vấn
- Vì sao Base62 thay Base64? → Base64 có `+` `/` phải escape trong URL.
- Mã tuần tự đoán được, sửa sao? → Hoán vị Feistel có khoá, vẫn không trùng.
- 301 hay 302 khi cần thống kê? → 302, để mọi click về server.
### Lỗi thường gặp
- Nói Snowflake dễ trùng: nó không trùng, chỉ dài và đoán được.
- Hash long URL rồi cắt: trái yêu cầu một URL nhiều mã.
- Ghi analytics đồng bộ trên đường chuyển hướng.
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

## 1. Vấn đề

Bản đầu dùng `id` tự tăng của DB rồi Base62. Một tuần sau, ai đó viết script tăng mã từ `aB3xK9p` lên `aB3xK9q`... và **quét được mọi link** khách hàng, kể cả link tài liệu nội bộ.

## 2. Ý chính

Bảng URL là key-value thuần hàng chục tỷ dòng, ~22 TB kể cả replica; cache link trong ngày chỉ ~2,2 GB.

| Cách sinh số | Trùng? | Độ dài | Đoán được? | Kết luận |
| --- | --- | --- | --- | --- |
| Ngẫu nhiên trong 62⁸ | có, phải ghi có điều kiện | 8 | không | được |
| Hash long URL, cắt 7 ký tự | có | 7 | cùng URL ra cùng mã | trái "một URL nhiều mã" |
| Snowflake (64 bit) | **không** | 11 | theo thời gian | quá dài |
| Token range + Feistel | không | 7 | không | **chọn** |

**Token range**: bộ điều phối cấp khoảng số không chồng nhau, có thể chỉ là một dòng PostgreSQL: `UPDATE id_alloc SET next_start = next_start + 1000000 RETURNING next_start`. Ở 116 ghi/giây, một khoảng dùng ~2,4 giờ. Bộ điều phối chết vẫn tạo link tới hết khoảng. Cái giá: phí số khi instance chết, mã không liên tục.

### 2.1 Chuyển hướng: 301 hay 302?

| | Dùng khi | Không dùng khi |
| --- | --- | --- |
| 301 Moved Permanently | ưu tiên giảm tải, SEO; trình duyệt nhớ | cần đếm click, đổi hay tắt link |
| 302 Found + `Cache-Control: private, max-age=0` | cần analytics | tải là vấn đề lớn nhất |

Đường đọc: Redis trước, ScyllaDB khi miss. Click đẩy vào Kafka không chờ ack rồi vào ClickHouse: analytics không bao giờ làm chậm chuyển hướng.

### 2.2 Những chỗ hay bị hỏi

- **Snowflake không trùng**; loại nó vì 64 bit cần 11 ký tự và đoán được.
- **Một URL chỉ một mã**: tra index rồi ghi thì hai request đồng thời tạo hai mã. Ghi có điều kiện vào `url_by_hash ... IF NOT EXISTS`; normalize URL trước khi hash.
- **Bot quét mã không tồn tại**: cache kết quả rỗng hoặc Bloom filter của mọi mã đã cấp.

## 3. Trong Java

```java
final class CodeGenerator {
    private static final String ALPHABET =
        "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
    private static final int HALF = 20;                     // 2 nửa × 20 bit = 2⁴⁰ ≈ 1,1 × 10¹² < 62⁷: không bao giờ quá 7 ký tự
    private static final long MASK = (1L << HALF) - 1;

    static long permute(long n, long[] keys) {               // Feistel: luôn khả nghịch, không trùng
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
// base62(permute(n, keys)): n = 1, 2, 3 ra ba mã không liên quan nhau
```

Đây không phải mã hoá, chỉ đủ để không đoán mã bằng cách tăng dần.

::::deep[Ước lượng chi tiết]
| Đại lượng | Phép tính | Kết quả |
| --- | --- | --- |
| Ghi | 10⁷ / 86.400 | ~116/giây, đỉnh ×3 ≈ 350 |
| Đọc | 100 × 116 | ~12K/giây, đỉnh ≈ 35K |
| Bản ghi 4 năm | 10⁷ × 365 × 4 | 1,46 × 10¹⁰ |
| Dung lượng | 1,46 × 10¹⁰ × 500 B | 7,3 TB; ×3 replica ≈ 22 TB |
| Không gian mã | 62⁶ ≈ 5,7 × 10¹⁰; 62⁷ ≈ 3,5 × 10¹² | 6 ký tự vừa đủ; chọn 7 để dư ~240 lần |

Giả định ~500 byte mỗi bản ghi (long URL ~200 byte và metadata). Điều quan trọng là nói rõ giả định, không phải con số tuyệt đối.
::::

## 4. Làm việc với AI

**Giao cho AI:** bảng ước lượng, schema CQL, sơ đồ đường ghi và đọc, test Feistel khả nghịch trên một triệu số.

**Tự kiểm trong thiết kế AI đưa ra:**

- [ ] Mã không suy ra được từ mã trước (có xáo, hoặc ngẫu nhiên).
- [ ] Không có "tra rồi ghi" cho dedupe hay custom alias; dùng `IF NOT EXISTS`.
- [ ] Lựa chọn 301/302 khớp yêu cầu analytics.
- [ ] Analytics bất đồng bộ, không nằm trên đường chuyển hướng.

## 5. Bài tập

### Bài 1: Ba đề xuất sinh mã

AI đưa ba đề xuất: (A) `MD5(longUrl)` cắt 7 ký tự; (B) Snowflake rồi Base62; (C) UUID v4 rồi Base62 cắt 8 ký tự, ghi `IF NOT EXISTS`, trùng thì thử lại. Với yêu cầu "một URL nhiều mã, không đoán được, tối đa 8 ký tự", chọn và loại thế nào?

::::deep[Lời giải Bài 1]
- **A** loại: cùng URL ra cùng mã (trái yêu cầu), cắt 7 ký tự thì trùng giữa URL khác nhau.
- **B** loại: không trùng nhưng 11 ký tự (vượt 8), đoán được theo thời gian.
- **C** được: 62⁸ ≈ 2,2 × 10¹⁴ mã; với 14,6 tỷ link sẽ có trùng nhưng hiếm, `IF NOT EXISTS` + thử lại xử lý được. Token range + Feistel tốt hơn khi muốn 7 ký tự và không bao giờ phải thử lại.
::::

### Bài 2: Link viral

Một link chiếm 30% lượt đọc toàn hệ thống trong giờ đầu chiến dịch. Một node Redis lên 95% CPU. Xử lý thế nào?

::::deep[Lời giải Bài 2]
Hot key: một key luôn nằm trên một node, thêm node không giúp. Thêm cache trong tiến trình (Caffeine, TTL vài giây) ở service chuyển hướng: mỗi instance chỉ hỏi Redis vài lần mỗi giây cho link đó. Có thể cache phản hồi ở CDN vài giây và lấy log click từ CDN cho analytics.
::::

## Tóm tắt

- Long URL → số duy nhất → Base62 → 7 ký tự.
- Token range: mỗi instance một khoảng số, cấp trong RAM.
- Xáo bằng Feistel để mã không đoán được mà vẫn không trùng.
- 302 nếu cần analytics, 301 nếu ưu tiên tải.
- Dedupe và custom alias bằng ghi có điều kiện, không "tra rồi ghi".

Đọc thêm: [Ước lượng back-of-the-envelope](/posts/uoc-luong-back-of-the-envelope).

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
