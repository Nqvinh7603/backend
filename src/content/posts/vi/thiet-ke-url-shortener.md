---
title: "Thiết kế URL shortener: sinh mã ngắn, Base62, token range và chuyển hướng"
description: "Case study system design đầy đủ cho dịch vụ rút gọn link kiểu Bitly: yêu cầu, ước lượng có phép tính, API, data model trên ScyllaDB và PostgreSQL, so sánh bốn cách sinh mã, token range không trùng và không đoán được, 301 hay 302, cache, analytics và cách trình bày trong 45 phút."
date: 2026-11-18
area: system-design
level: mid
kind: practice
series: system-design
tags: [url-shortener, base62, id-generation, case-study, scylladb, caching]
---

URL shortener là đề system design "nhập môn" nhưng đủ chỗ thể hiện độ sâu: sinh mã không trùng, không đoán được, đọc gấp trăm lần ghi. Bài này đi đủ các bước như một buổi phỏng vấn, kèm kế hoạch trình bày 45 phút.

:::summary
- Luồng chính: long URL → số nguyên duy nhất → **Base62** → mã 7 ký tự; khó nằm ở bước sinh số.
- 10M link/ngày ≈ 116 ghi/giây, đọc ≈ 12K/giây (đỉnh ~35K), 4 năm ≈ 14,6 tỷ link; 62⁷ ≈ 3,5 nghìn tỷ mã là dư.
- Chọn **token range**: mỗi instance xin một khoảng số (ZooKeeper hoặc một dòng PostgreSQL), cấp trong RAM.
- Số tuần tự thì đoán được: **xáo** bằng hoán vị có khoá (Feistel) trước khi Base62.
- **302** nếu cần analytics; **301** nếu ưu tiên tải và SEO.
- Bẫy số 1: tin Snowflake "dễ trùng". Nó không trùng; vấn đề là dài 11 ký tự và đoán được theo thời gian.

**Hình dung:** token range như mỗi quầy vé được phát sẵn một cuộn vé đánh số riêng; hết cuộn mới gọi về trung tâm xin cuộn mới.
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
- ZooKeeper chết: vẫn tạo link tới hết khoảng đang giữ.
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

## 1. Hỏi yêu cầu

**Ý chính:** chốt chức năng cốt lõi (rút gọn, chuyển hướng) và bốn con số: ghi mỗi ngày, tỉ lệ đọc/ghi, độ dài mã, thời gian lưu.

| Câu hỏi | Trả lời |
| --- | --- |
| Bao nhiêu link mới mỗi ngày? | 10 triệu |
| Tỉ lệ đọc : ghi? | 100 : 1 |
| Mã dài tối đa? | 8 ký tự |
| Lưu bao lâu? | 4 năm |

Hai yêu cầu quyết định thiết kế: một long URL có thể nhận **nhiều** short URL, và mã **không đoán được**. Phi chức năng: availability cao, chuyển hướng p99 dưới ~50 ms phía server.

::::deep[Chức năng và phi chức năng đầy đủ]
- Rút gọn một long URL thành short URL, như Bitly hay TinyURL. Mỗi chiến dịch một link riêng để đo.
- Mã không trùng (collision-free) và không đoán được (không lần ra link của người khác bằng cách tăng mã).
- Người dùng tự chọn mã (custom alias), link thân thiện với SEO, có thống kê click.
- Availability cao vì link chết là hỏng chiến dịch của khách; latency thấp; mở rộng được, bền dữ liệu.
::::

## 2. Ước lượng

**Ý chính:** ghi ~116/giây, đọc ~12K/giây, 14,6 tỷ bản ghi trong 4 năm, vài chục TB kể cả replica; cache link nóng chỉ vài GB.

| Đại lượng | Phép tính | Kết quả |
| --- | --- | --- |
| Ghi | 10⁷ / 10⁵ | **100/giây** (chính xác ~116), đỉnh ×3 ≈ 350/giây |
| Đọc | 100 × 116 | **12K/giây**, đỉnh ≈ **35K/giây** |
| Bản ghi 4 năm | 10⁷ × 365 × 4 | **1,46 × 10¹⁰** |
| Dung lượng | 1,46 × 10¹⁰ × 500 B | **7,3 TB**; replication factor 3 → **~22 TB** |
| Cache link trong ngày | 10⁷ × ~220 B | **2,2 GB**, một node Redis |
| Không gian mã | 62⁶ ≈ 5,7 × 10¹⁰, 62⁷ ≈ 3,5 × 10¹², 62⁸ ≈ 2,2 × 10¹⁴ | 6 ký tự đủ; chọn 7 để dư ~240 lần |

::::deep[Giả định của phép tính]
- Một ngày có 86.400 giây, làm tròn **10⁵** cho nhẩm nhanh. Các con số cần thuộc và mẹo nhân lũy thừa 10 ở [Ước lượng back-of-the-envelope](/posts/uoc-luong-back-of-the-envelope).
- Một bản ghi ~500 byte: mã, long URL trung bình ~200 byte, user, thời điểm tạo và hết hạn, overhead. Nhiều bản ước lượng ra 17,6 TB và 52,8 TB, tức ngầm giả định ~1,2 KB mỗi bản ghi; điều quan trọng là nói rõ giả định.
- Cache giữ link tạo trong một ngày vì link mới được click nhiều nhất.
::::

## 3. API

**Ý chính:** hai đường chính là tạo link (`POST`, ghi) và chuyển hướng (`GET /{code}`, đọc nóng).

```http
POST /api/v1/urls
{ "longUrl": "https://shop.example/sale?utm=fb", "customAlias": "sale-tet", "expiresAt": "2027-02-01T00:00:00Z" }
→ 201 { "code": "sale-tet", "shortUrl": "https://sho.rt/sale-tet" }

GET /{code}
→ 302 Location: https://shop.example/sale?utm=fb      (404 nếu không có, 410 nếu đã hết hạn)

GET /api/v1/urls/{code}/stats?from=2026-11-01&to=2026-11-18
→ 200 { "clicks": 18234, "byCountry": { ... } }
```

`POST` cần idempotency key nếu client có thể retry ([idempotency](/posts/idempotency-trong-he-thong-phan-tan)); rate limit theo API key và IP để chặn spam.

## 4. Sinh mã: bốn cách và lựa chọn

**Ý chính:** sinh một số nguyên duy nhất rồi Base62; token range thắng nhờ không trùng, ngắn và không cần phối hợp mỗi lần ghi.

| Cách | Trùng? | Độ dài | Đoán được? | Kết luận |
| --- | --- | --- | --- | --- |
| Ngẫu nhiên (UUID, CSPRNG) trong 62⁸ | có, phải kiểm khi ghi | 8 | không | được nếu chấp nhận ghi có điều kiện |
| Hash long URL, cắt 7 ký tự | có | 7 | cùng URL ra cùng mã | trái "một URL nhiều mã" |
| Snowflake (64 bit) | **không** | 11 | có, theo thời gian | quá dài |
| Token range | không | 7 | có, nếu không xáo | **chọn**, kèm xáo |

:::pitfall[Hiểu lầm hay gặp về Snowflake và ID ngẫu nhiên]{level=mid}
**Snowflake không trùng** (41 bit thời gian, 10 bit máy, 12 bit sequence); loại nó vì 64 bit cần 11 ký tự (62¹¹ ≈ 5,2 × 10¹⁹ ≥ 2⁶⁴) và đoán được. **ID ngẫu nhiên** thì sẽ trùng (~490 nghìn lần), nhưng chỉ cần `INSERT ... IF NOT EXISTS` và thử lại.
:::

### Token range hoạt động thế nào

Bộ điều phối cấp khoảng số không chồng nhau; mỗi instance cấp số trong RAM bằng `AtomicLong`, hết khoảng mới xin tiếp.

```mermaid
flowchart LR
  C[(ZooKeeper hoặc PostgreSQL: next_start)] -->|xin khoảng 1M số| T1["Token service 1: 1 - 1M"]
  C --> T2["Token service 2: 1M - 2M"]
  T1 -->|next++ trong RAM| S[Shortener]
  T2 --> S
  S -->|xáo + Base62| K[mã 7 ký tự]
```

Bộ điều phối có thể chỉ là một dòng PostgreSQL: `UPDATE id_alloc SET next_start = next_start + 1000000 RETURNING next_start` (tự khoá dòng nên không cấp trùng). Ở 116 ghi/giây, một khoảng 1 triệu số dùng ~2,4 giờ.

:::tradeoff[Token range đổi tính liên tục lấy tính sẵn sàng]{level=mid}
Được: không trùng, ngắn, không gọi mạng mỗi lần ghi, bộ điều phối chết vẫn chạy tới hết khoảng. Mất: mã không liên tục theo thời gian, phí số khi instance chết, thêm ZooKeeper phải vận hành (hoặc dùng một dòng PostgreSQL).
:::

### Không đoán được: xáo số trước khi mã hoá

Số tuần tự cho `aB3xK9p` và mã kế tiếp chỉ khác chữ cuối: ai đó quét được hết link. Đưa số qua **phép hoán vị có khoá bí mật** (mạng Feistel 42 bit) trước khi Base62: vẫn không trùng, nhưng không suy ra mã kế tiếp.

::::deep[Code Java: Feistel 42 bit và Base62]
```java
final class CodeGenerator {
    private static final String ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
    private static final int HALF = 21;                       // 2 nửa × 21 bit = 42 bit
    private static final long MASK = (1L << HALF) - 1;
    private final long[] roundKeys;                           // khoá bí mật, nạp từ secret store

    CodeGenerator(long[] roundKeys) { this.roundKeys = roundKeys; }

    String encode(long counter) {                             // counter < 2^42 ≈ 4,4 nghìn tỷ
        long l = (counter >>> HALF) & MASK, r = counter & MASK;
        for (long k : roundKeys) {                            // 4 vòng là đủ để xáo
            long f = (mix(r ^ k)) & MASK;
            long next = l ^ f;
            l = r; r = next;
        }
        return base62((l << HALF) | r);
    }

    private static long mix(long x) {                         // hàm trộn bất kỳ, không cần khả nghịch
        x *= 0x9E3779B97F4A7C15L; x ^= (x >>> 29); return x;
    }

    private static String base62(long n) {
        StringBuilder sb = new StringBuilder();
        do { sb.append(ALPHABET.charAt((int) (n % 62))); n /= 62; } while (n > 0);
        return sb.reverse().toString();
    }
}
```

Feistel luôn khả nghịch dù hàm `mix` không khả nghịch, nên đây là hoán vị trên [0, 2⁴²). Kết quả < 2⁴² ≈ 4,4 × 10¹² nên vừa 8 ký tự Base62 (thường 7). Muốn ép đúng 7 ký tự thì dùng cycle-walking: nếu kết quả ≥ 62⁷ thì mã hoá tiếp tới khi lọt vào miền.

Đây không phải mã hoá chống người có tài nguyên lớn, chỉ đủ để mã không đoán được bằng cách tăng dần. Thư viện Sqids (trước là Hashids) làm việc tương tự.

- Ý tưởng từng cách: ngẫu nhiên là chọn trong 62⁸ rồi Base62, trùng theo nghịch lý ngày sinh; hash là MD5/SHA của long URL rồi cắt, cắt càng ngắn càng dễ trùng; Snowflake là ID phân tán thời gian + máy + sequence; token range là bộ đếm chia khoảng, mỗi instance giữ một khoảng số.
- Base62 (`a-zA-Z0-9`) là bảng chữ lớn nhất an toàn với URL: Base36 (`a-z0-9`) cho mã dài hơn, Base64 có `+` và `/` phải escape. Câu `UPDATE` tự khoá dòng nên hai instance không nhận trùng khoảng.
- Snowflake không trùng nếu mỗi máy có worker id riêng và đồng hồ không chạy lùi. 64 bit vượt giới hạn 8 ký tự; mã tăng theo thời gian.
- ID ngẫu nhiên: rải 1,46 × 10¹⁰ mã vào 62⁸ chỗ, kỳ vọng ~n²/2N trùng. Không cần "phối hợp giữa các server": một ràng buộc duy nhất ở DB là đủ. Cái giá là mỗi lần ghi phải là ghi có điều kiện, ở ScyllaDB là lightweight transaction (Paxos, ~4 lượt mạng).
- Một số 7 chữ số Base62 chứa tối đa 3,5 nghìn tỷ giá trị. ZooKeeper là cách hay gặp; bộ điều phối gần như không bị gọi. Instance chết thì phần còn lại của khoảng bị bỏ phí: 3,5 nghìn tỷ mã, phí vài triệu không đáng kể.
- Mã không liên tục: instance A cấp 5, instance B cấp 1.000.007 cùng lúc. Không muốn thêm ZooKeeper thì một dòng PostgreSQL là đủ ở tải này.
- Nhiều thiết kế liệt kê "đoán được" là nhược điểm nhưng vẫn chọn, trái yêu cầu "không đoán được". Hoán vị nghĩa là hai số khác nhau luôn ra hai số khác nhau.
::::

## 5. Lưu trữ và data model

**Ý chính:** bảng URL là key-value thuần, hàng chục tỷ dòng: wide-column (ScyllaDB/Cassandra), partition key là chính mã; user và gói cước cần ACID thì PostgreSQL.

```sql
-- ScyllaDB (CQL)
CREATE TABLE urls (
  code        text PRIMARY KEY,      -- partition key, phân tán bằng hash
  long_url    text,
  user_id     bigint,
  created_at  timestamp,
  expires_at  timestamp
);  -- ghi với USING TTL nếu link có hạn

CREATE TABLE url_by_hash (           -- chỉ cần khi có yêu cầu "một long URL một mã"
  long_url_hash blob PRIMARY KEY,    -- SHA-256(long_url chuẩn hoá)
  code          text
);
```

PostgreSQL làm được 14,6 tỷ dòng, 22 TB nhưng phải tự shard (Citus hoặc hash ở app); ScyllaDB có sẵn phân vùng, replication, thêm node trực tuyến ([partition và sharding](/posts/join-algorithm-va-partition)).

### Yêu cầu thêm: một long URL chỉ một mã

Index `hash(long_url)` thay vì cả chuỗi, và ghi có điều kiện để hai request đồng thời không tạo hai mã.

Bloom filter phải đồng bộ giữa instance và không xoá được; global secondary index trên `hash(long_url)` ở ScyllaDB là materialized view, cập nhật **bất đồng bộ**.

:::pitfall[Tra secondary index rồi mới ghi: hai request cùng URL tạo hai mã]{level=senior}
Hai request cùng URL cùng lúc: cả hai tra thấy chưa có, cả hai tạo mã. Dùng `url_by_hash` làm khoá: `INSERT INTO url_by_hash (long_url_hash, code) VALUES (?, ?) IF NOT EXISTS`; bên thua đọc lại `code`. Chuẩn hoá URL trước khi băm.
:::

::::deep[Thêm về lưu trữ và dedupe]
- Tra theo mã, không join. Partition key phân tán bằng hash.
- Bloom filter: "chắc chắn chưa có" rất rẻ; false positive chỉ tốn thêm một lần đọc; vẫn cần DB để biết mã cũ. GSI trong suốt với app. "Có thể có" thì phải hỏi DB. Nhiều người loại nó vì false positive, nhưng vấn đề thật là đồng bộ và không xoá được.
- Index cập nhật bất đồng bộ càng làm khoảng hở rộng. Bên thắng ghi tiếp bảng `urls`.
- Chuẩn hoá: chữ thường host, bỏ `/` cuối, sắp query param, để hai cách viết cùng một trang ra cùng hash.
::::

## 6. Chuyển hướng, cache và analytics

**Ý chính:** đọc theo cache-aside (Redis trước, ScyllaDB khi miss); click đẩy vào Kafka bất đồng bộ, analytics không bao giờ làm chậm chuyển hướng.

```mermaid
flowchart LR
  U[Người dùng] --> CDN[CDN]
  CDN --> GW[API gateway + rate limit]
  GW -->|POST| SH[Shortener]
  GW -->|GET code| TR[URL translator]
  SH --> TS[Token service]
  SH --> DB[(ScyllaDB)]
  SH --> RC[(Redis)]
  TR --> RC
  TR -->|miss| DB
  TR -.->|click event| K[Kafka]
  K -.-> AN[(Analytics: ClickHouse)]
```

:::tradeoff[301 hay 302 khi chuyển hướng]{level=mid}
| | 301 Moved Permanently | 302 Found (hoặc 307) |
| --- | --- | --- |
| Được | Trình duyệt nhớ, giảm tải, link equity SEO sang trang đích | Mọi click về server: analytics, đổi hay tắt link được |
| Mất | Analytics, không đổi đích được | Tốn tải hơn |

Yêu cầu có analytics: 302 kèm `Cache-Control: private, max-age=0`.
:::

| Tình huống | Cách xử lý |
| --- | --- |
| Link thường | TTL 1 ngày ([cache-aside và invalidation](/posts/cache-aside-va-invalidation)) |
| Bot quét mã không tồn tại | Cache kết quả rỗng hoặc Bloom filter ([cache penetration](/posts/su-co-cache-avalanche-breakdown-penetration)) |
| Link viral (30% lượt đọc) | Cache trong tiến trình (Caffeine, TTL vài giây) |
| Analytics | `{code, ts, ip, ua, referer}` vào Kafka không chờ ack, rồi ClickHouse |

::::deep[Thêm về chuyển hướng]
- Mỗi click về server là lý do chọn 302. 301 thì trình duyệt và proxy được phép nhớ, server không biết lần click sau.
- Cách lai: 301 kèm `Cache-Control: private, max-age=90` để trình duyệt chỉ nhớ ngắn (Bitly từng làm vậy). Muốn đỡ tải ở CDN thì cache phản hồi ở edge vài giây và ghi log click từ CDN.
- Link sắp hết hạn thì TTL cache = thời gian còn lại. Mã không tồn tại xuyên qua cache vào DB; Bloom filter rất hợp ở đây. Link viral làm nóng một node Redis.
- Cache kết quả rỗng với TTL ngắn; Bloom filter của mọi mã đã cấp. Cache trong tiến trình đặt ở translator.
- Consumer analytics tổng hợp theo phút vào ClickHouse; mất một vài click khi sự cố là chấp nhận được.
::::

## 7. Lỗi, mở rộng và các chỗ hay bị hỏi

**Ý chính:** ZooKeeper chết vẫn tạo link tới hết khoảng; Redis chết thì đọc thẳng ScyllaDB (12K/giây vẫn chịu được); một node ScyllaDB chết thì replica khác phục vụ.

| Chủ đề | Cách làm |
| --- | --- |
| Custom alias | `IF NOT EXISTS`; alias dài ≥ 8 ký tự hoặc chứa `-`, mã tự sinh luôn 7 ký tự Base62 |
| Hết hạn | TTL của ScyllaDB tự xoá; mã hết hạn **không tái sử dụng** |
| Lạm dụng | Quét mã độc trước khi kích hoạt, chặn domain xấu, rate limit theo user |
| Nhiều vùng | ScyllaDB multi-DC, `LOCAL_ONE` cho đọc, mỗi vùng một token range |

::::deep[Lý do của từng cách]
- Quy tắc độ dài alias để tránh đụng mã tự sinh tương lai.
- Không tái sử dụng mã vì người cũ vẫn có link in trên giấy.
- Mỗi vùng có token range riêng nên ghi không cần phối hợp liên vùng; đọc ở vùng gần nhất.
::::

## 8. Trình bày trong 45 phút

**Ý chính:** đi từ trên xuống (vấn đề → ý tưởng → tổng thể → chi tiết → edge case → lỗi) và chốt lại ở cuối; dành nhiều thời gian nhất cho sinh mã.

| Phút | Việc |
| --- | --- |
| 0–5 | Yêu cầu: 4 con số, "không đoán được", "một URL nhiều mã" |
| 5–10 | Ước lượng: 116 ghi/giây, 12K đọc/giây, 14,6 tỷ bản ghi |
| 10–20 | API, bảng `urls`, sơ đồ tổng thể |
| 20–35 | Đào sâu: sinh mã, token range, Feistel, 301/302, dedupe |
| 35–42 | Lỗi và mở rộng |
| 42–45 | Tóm tắt ba quyết định chính |

::::deep[Quy ước vẽ sơ đồ và mẹo trình bày]
**Vẽ sơ đồ** (dùng UML sequence/activity, C4 hay tự do đều được, miễn nhất quán):

- Mọi hộp và mũi tên đều có nhãn. Mũi tên từ bên gọi tới bên được gọi.
- Đồng bộ là nét liền, bất đồng bộ là nét đứt.
- Hình: service là chữ nhật, database là hình trụ đứng, message queue là hình trụ nằm.
- Màu có nghĩa và không quá 5 màu: đỏ cho thành phần chính hoặc chỗ dễ vỡ, xanh lá cho đã an toàn/xong, vàng cho cảnh báo, xám cho thứ đã tắt.
- Thuộc phím tắt của công cụ, nhóm các phần tử liên quan, dùng lớp nền để khoanh vùng (ví dụ "đường ghi", "đường đọc").

**Trình bày**:

- **Từ trên xuống**: trừu tượng → chi tiết → trừu tượng. Mỗi lần đi sâu, nói rõ mình đang ở đâu trên sơ đồ.
- **Quy tắc ba**: gom thành ba ý chính ("ba quyết định của tôi là…"), nhắc lại ý quan trọng ba lần.
- **Hai kênh**: lời nói và hình vẽ. Đừng nhồi chữ lên bảng; vẽ ít, nói nhiều.
- Mở đầu bằng vấn đề hoặc nỗi đau của người dùng, kết bằng phần tóm tắt.

**Chi tiết bảng phút:**

- Phút 10–15 là API + data model (`POST`, `GET /{code}`, bảng `urls` partition theo mã), 15–20 là sơ đồ (gateway, shortener, translator, cache, DB). Ước lượng chốt "7 ký tự đủ". Phần lỗi nói thành phần nào chết thì sao, link viral, multi-region; tóm tắt kèm điều sẽ làm tiếp.
::::

## Ghi nhớ

- [ ] Tính nhanh ghi/đọc mỗi giây, số bản ghi 4 năm, vì sao 7 ký tự Base62 là đủ.
- [ ] So sánh bốn cách sinh mã; hiểu lầm hay gặp về Snowflake và ID ngẫu nhiên.
- [ ] Token range và cách làm mã không đoán được mà vẫn không trùng.
- [ ] Khi nào 301, khi nào 302; analytics đi đường nào.
- [ ] Vì sao "tra index rồi ghi" tạo trùng; sửa bằng ghi có điều kiện.
- [ ] Mỗi thành phần chết thì hệ thống còn làm được gì.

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
