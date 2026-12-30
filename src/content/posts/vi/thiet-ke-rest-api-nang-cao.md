---
title: "REST API nâng cao: method idempotent, URL qua gateway, phân trang và sắp xếp"
description: "Job đối soát đi hết từng trang mà vẫn sót hai giao dịch, vì có dòng bị xoá giữa hai lần gọi. Từ đó đi tới cursor, chỗ nào vẫn dùng số trang được, method nào gọi lại an toàn, và những gì khó đổi khi API đã công khai."
date: 2026-11-18
area: api-web
level: senior
access: pro
kind: concept
series: backend-advanced
tags: [idempotent-method, cursor-pagination, deferred-join, api-gateway, sorting]
---

> Cụm bài **REST API nâng cao**: **1. Method idempotent, URL và phân trang** · [2. Async job, Idempotency-Key và tài liệu API](/posts/rest-api-async-job-va-idempotency-key)

:::summary
Phân trang bằng số trang vừa chậm dần vừa bỏ sót dòng khi dữ liệu thay đổi giữa hai lần gọi. API công khai và job đồng bộ nên nhớ dòng cuối cùng đã đọc, gọi là cursor. Khi mạng đứt, chỉ GET, PUT, DELETE là gọi lại được mà không phải nghĩ. Tên service trong URL và danh sách cột cho sắp xếp cũng nên quyết từ đầu, vì sửa sau là làm hỏng client.
:::

::::sheet
### Method safe và method idempotent
Method **safe** không đổi trạng thái server. Method **idempotent** gửi một hay nhiều lần thì trạng thái server vẫn như nhau, dù response có thể khác.

| Method | Safe | Idempotent |
| --- | --- | --- |
| GET, HEAD | Có | Có |
| PUT, DELETE | Không | Có |
| POST, PATCH | Không | POST không, PATCH tuỳ nội dung |

### Retry khi timeout và Idempotency-Key
Client, proxy, thư viện HTTP và service mesh có thể tự gọi lại khi timeout. Gọi lại một POST chuyển tiền không có Idempotency-Key sẽ tạo giao dịch thứ hai.

- DELETE lần hai trả 404 vẫn idempotent
- PATCH gửi giá trị cuối thì idempotent, "cộng thêm 10" thì không
- POST có Idempotency-Key thì gọi lại an toàn

### Đặt URL cho API đi qua gateway
URL dùng danh từ số nhiều, kebab-case và có version. Tên service ở đầu path giúp gateway dễ chia đường nhưng làm lộ cấu trúc nội bộ.

| Cách | Hợp với |
| --- | --- |
| `/order-service/v1/orders` | API nội bộ |
| `/v1/orders`, gateway ánh xạ | API công khai, mobile, đối tác |

### OFFSET làm phân trang chậm và sót dòng
`OFFSET 100000` phải đọc rồi bỏ 100.000 dòng nên trang sâu rất chậm. Khi có dòng bị xoá giữa hai lần gọi, các dòng sau dồn lên trang đã đọc và bị sót.

```sql
... ORDER BY id LIMIT 5 OFFSET 0;  -- 1,2,3,4,5
DELETE FROM users WHERE id IN (2, 3);
... ORDER BY id LIMIT 5 OFFSET 5;  -- 8..12, mất 6, 7
... WHERE id > 5 ORDER BY id LIMIT 5; -- 6..10
```

### Cursor pagination và deferred join
**Cursor** lấy các dòng đứng sau dòng cuối của trang trước, nên trang sâu vẫn nhanh. Cần nhảy tới trang 37 thì dùng **deferred join**, đọc ít hơn khoảng 10 lần nhưng vẫn chậm dần.

```mermaid
flowchart TD
  A{"Cần nhảy tới trang N?"} -->|"Không"| B["Cursor: WHERE (created_at, id) < cuối"]
  B --> C["Khoá sort duy nhất, index khớp, cursor mờ"]
  A -->|"Có"| D["Deferred join: lấy id trên index"]
  D --> E["PostgreSQL cần VACUUM mới nhanh"]
```

### Whitelist cột cho tham số sort
Server chỉ sắp xếp theo field trong whitelist, đổi tên field sang tên cột thật và luôn thêm `id` để phân định các dòng bằng nhau.

- Whitelist chặn SQL injection qua tên cột
- Cột được phép phải có index để tránh full scan
- Mỗi request phải lọc và kiểm quyền lại, không tin cursor

### Ghi nhớ
- Tài liệu phải ghi rõ `page` bắt đầu từ 0 hay 1.
### Điểm phỏng vấn
- Method nào idempotent nhưng không safe? → PUT và DELETE.
- Cursor đúng cần gì? → Khoá sort duy nhất, index khớp, client không cần hiểu cursor.
- Có để tên service trong URL công khai? → Không, tách service sẽ làm hỏng client.
### Lỗi thường gặp
- Job đồng bộ dùng OFFSET, sót dữ liệu khi có dòng bị xoá.
- Ép DELETE lần hai trả 204 vì tưởng response phải giống nhau.
- Sắp xếp theo `updated_at`, dòng nhảy qua lại giữa các trang.
::::

Job đối soát chạy mỗi đêm, gọi `GET /transactions?page=N&size=100` tới khi hết. Đêm qua có người xoá hai giao dịch ở trang đầu lúc job đang đọc, mọi dòng phía sau dồn lên hai chỗ. Hai giao dịch rơi vào trang đã đọc nên không được đối soát, mà job không báo lỗi. Trang 1.500 còn mất 800 ms, vì database đọc 150.000 dòng rồi bỏ đi để lấy 100 dòng.

## Cursor pagination: nhớ dòng cuối thay cho số trang

**Nhớ dòng cuối đã đọc rồi xin các dòng đứng sau nó, thì xoá dữ liệu phía trước không làm sót dòng nào.**

```mermaid
flowchart LR
  O["OFFSET 100000"] --> S["đọc rồi vứt 100.000 dòng<br/>sót/lặp khi dữ liệu đổi"]
  C["cursor: (created_at, id) < (...)"] --> F["đọc đúng 10 dòng<br/>không sót"]
```

```java
record Cursor(Instant createdAt, long id) {
    String encode() {
        return Base64.getUrlEncoder().withoutPadding()
                .encodeToString((createdAt + "|" + id).getBytes(UTF_8));   // giữ đủ micro giây
    }
}
static final Map<String, String> SORTABLE = Map.of("price", "p.price", "created_at", "p.created_at");

// index: (account_id, created_at DESC, id DESC)
String sql = """
    SELECT id, amount, created_at FROM transactions
    WHERE account_id = :accountId
      AND (created_at, id) < (:lastCreatedAt, :lastId)   -- MySQL: viết dạng OR khai triển
    ORDER BY created_at DESC, id DESC
    LIMIT :limitPlusOne""";
// trang 1 hay trang 10.000 đều ~0,02 ms; dòng bị xoá giữa hai lần gọi không làm sót dòng khác
```

Cách này gọi là cursor hoặc keyset pagination. Database nhảy thẳng tới chỗ đó trên index nên trang nào cũng nhanh như trang đầu. Làm sai một trong ba điểm sau thì vẫn sót dòng:

- Kèm `id`, vì hai giao dịch có thể cùng `created_at`.
- Index đúng thứ tự với `ORDER BY`.
- Giữ đủ micro giây khi đóng gói cursor. Cắt xuống mili giây là mất vài dòng trong cùng mili giây đó.

Lấy dư một dòng để biết còn trang sau không, khỏi `COUNT(*)`. Client coi `next_cursor` là chuỗi không cần hiểu, để sau này bạn đổi được cách sắp xếp.

Base64 ai cũng giải mã được, nên mỗi request vẫn phải kiểm quyền và lọc lại. Đừng tin `tenant_id` lấy từ cursor.

## Deferred join: giảm chi phí OFFSET khi cần số trang

**Cần nhảy tới một số trang thì vẫn phải dùng `OFFSET`, nhưng chỉ chạy nó trên index rồi mới lấy đủ cột.**

```sql
SELECT u.* FROM (
    SELECT id FROM users ORDER BY created_at DESC, id DESC
    LIMIT 10 OFFSET 150000
) page JOIN users u ON u.id = page.id
ORDER BY u.created_at DESC, u.id DESC;
```

| | Cursor | Deferred join |
| --- | --- | --- |
| Nhảy tới trang 37 | Không | Được |
| Trang càng sâu | Vẫn nhanh | Chậm dần, dù đọc ít hơn khoảng 10 lần (bảng 200.000 dòng) |
| Dùng cho | Job quét toàn bộ, danh sách xem tiếp | Trang quản trị có thanh số trang |

Trên PostgreSQL, deferred join chỉ nhanh khi bảng đã `VACUUM`.

## Method idempotent: gọi lại an toàn khi timeout

**Timeout không cho biết server đã làm hay chưa, nên chỉ gọi lại khi gọi nhiều lần cũng ra cùng một trạng thái.**

| Method | Gọi lại được không | Vì sao |
| --- | --- | --- |
| GET | Được | Không đổi gì |
| PUT | Được | Ghi đè toàn bộ |
| DELETE | Được | Lần hai trả 404, nhưng dữ liệu vẫn như nhau |
| PATCH | Tuỳ nội dung | `{"age": 34}` thì được, "cộng thêm 10 vào số dư" thì không |
| POST | Không | Chuyển tiền lần hai, trừ khi có `Idempotency-Key` như ở [phần 2](https://steelreed.com/posts/rest-api-async-job-va-idempotency-key/) |

Thư viện HTTP, proxy, service mesh nhiều khi tự gọi lại. Vì vậy PATCH nên nhận giá trị cuối cùng, đừng nhận phần chênh lệch.

## Đặt URL, version và tham số sort cho API công khai

**Client của đối tác có khi mất cả năm mới sửa được, nên hãy chốt URL, version và `sort` từ đầu.**

| Việc | Nên làm |
| --- | --- |
| Đặc tả | Viết OpenAPI cho người dùng xem trước khi code, CI báo khi có thay đổi làm hỏng client |
| URL | Danh từ số nhiều kèm phiên bản: `/v1/orders` |
| Hành động không khớp method nào | Biến thành danh từ: `POST /v1/orders/145/cancellation` |
| Tên service trong URL, `/order-service/v1/orders` | Chỉ dùng nội bộ. API công khai thì gateway ánh xạ, nếu không tách service là mọi đối tác phải sửa code |
| `sort` | Bảng tên được phép như `SORTABLE`, mỗi cột có index, luôn thêm `id` vào cuối |

Tên cột trong `ORDER BY` không truyền như tham số được. Ghép thẳng chuỗi client gửi là tạo lỗ hổng SQL injection.

## Bài tập

### Bài 1: Đặt URL REST cho lớp học và học viên

`course-service` quản lý lớp và học viên, chỉ các service nội bộ gọi. AI đề xuất `POST /course-service/v1/addStudentToClass?classId=7&studentId=s9`. Viết lại cho bốn việc: xem học viên lớp 7, thêm s9, thêm nhiều người một lần, gỡ s9.

::::deep[Lời giải Bài 1]
```text
GET    /course-service/v1/classes/7/students?limit=20&cursor=...
PUT    /course-service/v1/classes/7/students/s9     # idempotent, 204 dù đã có hay chưa
POST   /course-service/v1/classes/7/students        # {"student_ids": ["s1","s2"]}, tối đa 100
DELETE /course-service/v1/classes/7/students/s9     # 204; gọi lại 404 vẫn idempotent
```

Thêm một người dùng PUT vì client đã biết trước địa chỉ của nó, và mạng đứt thì cứ gọi lại.

Thêm nhiều người thì phải quyết một điều: một id sai thì bỏ cả lô, hay thêm những người còn lại rồi báo từng kết quả. Lô nhỏ thì bỏ cả lô cho dễ hiểu. Chọn cách nào cũng ghi vào tài liệu.
::::

### Bài 2: Chuyển từ OFFSET sang cursor mà không hỏng client cũ

Thiết kế lại `GET /v1/transactions` ở đầu bài để job không sót giao dịch và trang sâu vẫn nhanh. Vài client cũ còn dùng `?page=`.

::::deep[Lời giải Bài 2]
Thêm `GET /v1/transactions?limit=50&cursor=<chuỗi mờ>`, sắp theo `created_at DESC, id DESC`, với index `(account_id, created_at DESC, id DESC)` vì lúc nào cũng lọc theo tài khoản. Trả về `next_cursor` và `has_next`, lấy 51 dòng để biết.

Job đối soát thì đi theo `id > :last_id`, tăng dần. Chừa lại vài phút cuối cho lượt sau: `id` được cấp trước khi commit, nên một giao dịch có id nhỏ hơn vẫn có thể hiện ra muộn hơn.

`?page=` giữ thêm một thời gian, gắn header `Deprecation`, ghi log xem ai còn gọi. Tắt khi không còn ai, sau khi đã nhắn riêng những người cuối cùng.
::::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
| --- | --- | --- | --- |
| keyset pagination | /ˈkiː.set ˌpædʒ.əˈneɪ.ʃən/ | phân trang theo khoá | "Keyset pagination keeps deep pages as fast as the first one." |
| tie-breaker | /ˈtaɪ ˌbreɪ.kər/ | cột phụ để phá thế hoà khi sắp xếp | "We add the id as a tie-breaker so the order is deterministic." |
| opaque cursor | /oʊˈpeɪk ˈkɜːr.sər/ | con trỏ mờ, client không hiểu nội dung | "The cursor is opaque, so we can change the sort key later." |
| resource skipping | /ˈriː.sɔːrs ˈskɪp.ɪŋ/ | sót bản ghi khi phân trang | "Deletes between page loads caused resource skipping in the sync job." |
| deferred join | /dɪˈfɜːrd dʒɔɪn/ | join trì hoãn | "A deferred join pages over the index first and fetches full rows later." |
| design-first | /dɪˈzaɪn fɜːrst/ | thiết kế hợp đồng trước khi code | "We work design-first, so the OpenAPI spec is reviewed before any code is written." |
| API gateway | /ˌeɪ.piːˈaɪ ˈɡeɪt.weɪ/ | cổng API đứng trước các service | "The API gateway routes requests by path prefix." |
| bulk endpoint | /bʌlk ˈend.pɔɪnt/ | endpoint xử lý nhiều phần tử | "The bulk endpoint returns a result per item instead of failing the whole batch." |
