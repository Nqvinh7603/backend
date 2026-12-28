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
### Safe và idempotent
**Safe** = không đổi trạng thái server; **idempotent** = gửi 1 hay N lần thì trạng thái server như nhau. Cả hai nói về server, không nói về response.

| Method | Safe | Idempotent |
| --- | --- | --- |
| GET, HEAD | Có | Có |
| PUT, DELETE | Không | Có |
| POST, PATCH | Không | POST không, PATCH không đảm bảo |

### Vì sao idempotent quan trọng
Client, proxy, thư viện HTTP và service mesh **tự retry** khi timeout. Retry một POST chuyển tiền mà không có idempotency key là tạo giao dịch thứ hai.

- DELETE lần hai trả 404 vẫn idempotent
- JSON Merge Patch idempotent, "tăng thêm 10" thì không
- POST làm idempotent được bằng Idempotency-Key

### URL qua API gateway
URL là danh từ số nhiều, có version, kebab-case. **Tên service** ở đầu path giúp gateway route theo prefix nhưng lộ cấu trúc nội bộ.

| Cách | Hợp với |
| --- | --- |
| `/order-service/v1/orders` | API nội bộ |
| `/v1/orders`, gateway ánh xạ | API công khai, mobile, đối tác |

### Hai vấn đề của OFFSET
`OFFSET 100000` đọc rồi vứt 100.000 dòng, chậm **O(offset)**. Dòng bị xoá giữa hai lần gọi làm dữ liệu trượt qua ranh giới trang: **sót dòng**.

```sql
... ORDER BY id LIMIT 5 OFFSET 0;  -- 1,2,3,4,5
DELETE FROM users WHERE id IN (2, 3);
... ORDER BY id LIMIT 5 OFFSET 5;  -- 8..12, mất 6, 7
... WHERE id > 5 ORDER BY id LIMIT 5; -- 6..10
```

### Cursor và deferred join
**Cursor** lọc các dòng sau dòng cuối trang trước, trang sâu cỡ nào cũng nhanh. Buộc phải "nhảy tới trang 37" thì dùng **deferred join**: rẻ hơn khoảng 10 lần nhưng vẫn O(offset).

```mermaid
flowchart TD
  A{"Cần nhảy tới trang N?"} -->|"Không"| B["Cursor: WHERE (created_at, id) < cuối"]
  B --> C["Khoá sort duy nhất, index khớp, cursor mờ"]
  A -->|"Có"| D["Deferred join: lấy id trên index"]
  D --> E["PostgreSQL cần VACUUM mới nhanh"]
```

### Sort và lọc an toàn
Chỉ cho sort theo field trong **whitelist**, ánh xạ tên field API sang tên cột thật, luôn thêm `id` làm tie-breaker.

- Chống SQL injection qua tên cột
- Chặn sort theo cột không index, gây full scan
- Server luôn áp lại lọc và phân quyền, không tin cursor

### Ghi nhớ
- Ghi rõ `page` bắt đầu từ 0 hay 1.
### Điểm phỏng vấn
- Method idempotent nhưng không safe? → PUT, DELETE.
- Cursor đúng cần gì? → Khoá sort duy nhất, index khớp, cursor mờ.
- Tên service trong URL công khai? → Không, tách service thành breaking change.
### Lỗi thường gặp
- Job đồng bộ lặp theo số trang OFFSET, mất dữ liệu khi có xoá.
- Ép DELETE lần hai trả 204 "cho idempotent".
- Sort theo `updated_at`: dòng nhảy qua lại giữa các trang.
::::

Job đối soát chạy mỗi đêm, gọi `GET /transactions?page=N&size=100` từ trang 0 tới khi hết. Đêm qua, giữa lúc nó đang đọc, có người xoá hai giao dịch ở trang đầu. Mọi dòng phía sau dồn lên hai chỗ. Hai giao dịch đáng lẽ mở đầu trang kế tiếp giờ nằm ở cuối trang vừa đọc xong, và job không quay lại đó nữa.

Không có lỗi nào. Hai giao dịch chỉ đơn giản là chưa từng được đối soát. Trong khi đó trang 1.500 mất 800 ms, vì database phải đọc 150.000 dòng rồi bỏ đi để lấy 100 dòng.

## Nhớ dòng cuối thay cho số trang

```mermaid
flowchart LR
  O["OFFSET 100000"] --> S["đọc rồi vứt 100.000 dòng<br/>sót/lặp khi dữ liệu đổi"]
  C["cursor: (created_at, id) < (...)"] --> F["đọc đúng 10 dòng<br/>không sót"]
```

Số trang là một vị trí, mà vị trí thì xê dịch. Nếu client nhớ dòng cuối đã đọc và lần sau xin những dòng đứng sau nó, thì ai xoá gì ở phía trước cũng không ảnh hưởng. Database nhảy thẳng tới chỗ đó trên index nên trang nào cũng nhanh như trang đầu. Cách này gọi là cursor hoặc keyset pagination.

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

Có mấy chỗ sai là cursor lại sót dòng như cũ. Hai giao dịch có thể cùng `created_at`, nên phải kèm `id` để phân định. Index phải đúng thứ tự với `ORDER BY`. Và đừng đổi thời gian sang mili giây khi đóng gói cursor: PostgreSQL lưu tới micro giây, phần bị cắt đi đủ để vài dòng trong cùng mili giây đó biến mất.

Lấy dư một dòng để biết còn trang sau không, khỏi phải `COUNT(*)`. Trả cursor ra dưới tên `next_cursor` và coi nó là một chuỗi client không cần hiểu, để sau này bạn đổi cách sắp xếp mà không ai hỏng. Nhưng Base64 ai cũng giải mã được, nên mỗi request vẫn phải kiểm quyền và áp lại điều kiện lọc. Đừng nhét `tenant_id` vào cursor rồi tin nó.

## Khi admin vẫn cần nhảy tới trang 37

Cursor chỉ đi tới từng bước. Trang quản trị cần thanh số trang thì vẫn dùng `OFFSET`, và có cách làm nó đỡ đau: phân trang trên index để lấy mười `id` trước, rồi mới lấy đủ cột cho mười dòng đó.

```sql
SELECT u.* FROM (
    SELECT id FROM users ORDER BY created_at DESC, id DESC
    LIMIT 10 OFFSET 150000
) page JOIN users u ON u.id = page.id
ORDER BY u.created_at DESC, u.id DESC;
```

Đo trên bảng 200.000 dòng, cách này đọc ít hơn khoảng 10 lần. Nó vẫn chậm dần theo số trang, và trên PostgreSQL chỉ nhanh khi bảng đã `VACUUM`. Job quét toàn bộ dữ liệu thì đừng dùng.

## Mạng đứt rồi gọi lại

Timeout không cho bạn biết server đã làm hay chưa. Thư viện HTTP, proxy, service mesh nhiều khi tự gọi lại giúp, và gọi lại có an toàn không thì tuỳ method.

Một method gọi là idempotent khi gọi một lần hay năm lần, trạng thái trên server cuối cùng như nhau. PUT ghi đè toàn bộ nên idempotent. DELETE cũng vậy, dù lần thứ hai trả 404, vì điều được nói tới là dữ liệu chứ không phải response. GET thì còn không đổi gì cả. POST tạo ra thứ mới mỗi lần gọi, nên gọi lại một lệnh chuyển tiền là chuyển lần hai, trừ khi có `Idempotency-Key` như ở [phần 2](https://steelreed.com/posts/rest-api-async-job-va-idempotency-key/).

PATCH thì tuỳ nội dung. `{"age": 34}` gửi mấy lần cũng thế. "Cộng thêm 10 vào số dư" thì mỗi lần một khác. Khi thiết kế, cố cho client gửi giá trị cuối cùng họ muốn, đừng gửi phần chênh lệch.

## Những thứ khó đổi khi đã có người dùng

Client nội bộ thì nhắn một câu là họ sửa. Client của đối tác thì có khi cả năm. Vì vậy hãy viết đặc tả OpenAPI và cho người dùng nó xem trước khi code, rồi để CI so bản mới với bản cũ và báo khi có thay đổi làm hỏng client.

URL dùng danh từ số nhiều kèm phiên bản: `/v1/orders`. Hành động không khớp với method nào thì biến nó thành danh từ, như `POST /v1/orders/145/cancellation`. Nhiều team để cả tên service vào đường dẫn, `/order-service/v1/orders`, vì gateway dễ chia đường. Gọi nội bộ thì được. Với API công khai, ngày bạn tách `order-service` làm đôi là ngày mọi đối tác phải sửa code, nên để gateway tự ánh xạ `/v1/orders` tới service bên trong.

Tham số `sort` cũng vậy. Tên cột trong `ORDER BY` không truyền như tham số được, ghép thẳng chuỗi client gửi là mở cửa cho SQL injection. Giữ một bảng tên được phép như `SORTABLE` ở trên, mỗi cột trong đó phải có index, và luôn thêm `id` vào cuối.

## Bài tập

### Bài 1: URL cho lớp học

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

### Bài 2: Đổi sang cursor mà không làm hỏng ai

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
