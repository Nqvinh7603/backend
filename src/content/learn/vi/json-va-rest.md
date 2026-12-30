---
title: JSON và REST
goal: Viết một khoản chi thành JSON, và đặt đường dẫn cho API mà người khác đoán được.
minutes: 20
---

App điện thoại gửi lên server một dòng: `20/12, phở bò, 45`. Server phải đoán: 45 đồng hay 45 nghìn, đâu là ngày, năm nào? HTTP không quy định body viết theo định dạng nào, nên hai bên phải tự thống nhất.

## Cú pháp JSON

**JSON ghi mỗi giá trị kèm tên của nó, nên bên nhận biết đâu là ngày, đâu là số tiền.**

```json
{
    "id": 1,
    "spentOn": "2026-12-20",
    "note": "Pho bo",
    "amount": 45000
}
```

| Trong JSON | Là gì |
| --- | --- |
| `{ }` | Object, gần giống record trong Java |
| `[ ]` | Mảng, gần với `List` |
| Giá trị | Chuỗi, số, `true`, `false`, `null`, mảng hoặc object khác |
| Ngày | Không có kiểu riêng, viết thành chuỗi năm-tháng-ngày mà `LocalDate.parse` đọc được |

Hai lỗi cú pháp hay gặp:

```text
{"note": "Pho bo", "amount": 45000,}
{'note': 'Pho bo', 'amount': 45000}
```

Dòng đầu thừa dấu phẩy cuối. Dòng sau dùng ngoặc đơn, mà JSON chỉ nhận ngoặc kép, kể cả cho tên trường.

## Chuyển object Java thành JSON với Jackson

**Hãy để thư viện Jackson đổi object thành JSON và ngược lại, vì tự nối chuỗi dễ ra JSON sai.**

Mạng chỉ truyền được byte, nên bên gửi đổi object thành chữ (serialize), bên nhận đổi chữ thành object mới (deserialize). Thử tự nối chuỗi, với `\"` là một dấu ngoặc kép nằm trong chuỗi Java:

```java run
public class Main {
    record Expense(long id, String note, long amount) {
    }

    static String toJson(Expense e) {
        return "{\"id\":" + e.id() + ",\"note\":\"" + e.note() + "\",\"amount\":" + e.amount() + "}";
    }

    public static void main(String[] args) {
        IO.println(toJson(new Expense(1, "Phở bò", 45000)));
        IO.println(toJson(new Expense(2, "Quán \"Bà Lan\"", 30000)));
    }
}
```

```output
{"id":1,"note":"Phở bò","amount":45000}
{"id":2,"note":"Quán "Bà Lan"","amount":30000}
```

Dòng thứ hai là JSON sai: bên nhận đọc tới `"Quán "` thì tưởng chuỗi đã hết. Phải viết là `"Quán \"Bà Lan\""`. Dấu xuống dòng và vài ký tự khác cũng cần xử lý riêng, và Spring Boot dùng Jackson để làm việc đó.

Header `Content-Type: application/json` cho bên nhận biết body là JSON.

## Đặt đường dẫn REST API theo resource

**Đường dẫn chỉ ra dữ liệu nào, method nói cần làm gì với nó.**

Phần lớn API đặt đường dẫn như dưới đây để người khác đoán được, thay vì `/addExpense`, `/removeOne`.

| Việc | Request | Thành công thì trả |
| --- | --- | --- |
| Xem mọi khoản | `GET /api/expenses` | 200 và một mảng |
| Xem khoản số 1 | `GET /api/expenses/1` | 200 và một object |
| Thêm một khoản | `POST /api/expenses`, body là JSON | 201: đã tạo |
| Thay khoản số 1 | `PUT /api/expenses/1`, body là JSON | 200 |
| Xoá khoản số 1 | `DELETE /api/expenses/1` | 204: xong, không có body |

Đường dẫn là danh từ số nhiều, thêm `/1` là chọn một phần tử. Dữ liệu nó chỉ tới gọi là resource (tài nguyên). REST là bộ nguyên tắc thiết kế API, và đây là phần hay dùng nhất.

Mã lỗi hay gặp:

- 400: dữ liệu gửi lên sai.
- 404: không có khoản chi đó.
- 500: code của server ném exception mà không chỗ nào bắt.

## Idempotent: request nào gửi lại được khi mất mạng

**`PUT` và `DELETE` gửi lại được khi mất mạng. `POST` gửi lại có thể tạo ra hai khoản chi giống nhau.**

Điện thoại vừa gửi request xong thì mất sóng, app không biết server đã xử lý hay chưa. Xoá hai lần thì dữ liệu vẫn như xoá một lần. Request có tính chất đó gọi là idempotent.

Theo quy ước, `GET` chỉ đọc, nên trình duyệt có thể tự gửi trước để mở trang nhanh hơn. Vì vậy đừng đặt động từ vào đường dẫn như `GET /api/deleteExpense?id=1`: khoản chi sẽ bị xoá ngoài ý muốn.

## Tự làm

1. Mở `https://api.github.com/users/tenban` trong trình duyệt, thay `tenban` bằng tên GitHub của bạn. Tìm một chuỗi, một số, một `null` hoặc `false`.
2. Đổi thành một tên không có thật. GitHub trả JSON có `"message": "Not Found"` và mã 404.
3. Trong IntelliJ, tạo file `expense.json` và gõ lại khoản chi ở trên. Thêm một dấu phẩy sau `45000`: chỗ sai được gạch đỏ. Bỏ đi thì hết.
4. Viết ra giấy năm request cho nhóm chi: xem hết, xem nhóm số 3, thêm, thay, xoá.

Bạn làm đúng khi `public_repos` ở bước 1 bằng số repo công khai của bạn, và ở bước 4 chỉ có hai đường dẫn: `/api/categories` và `/api/categories/3`.

## Tự kiểm tra

::::deep[Vì sao `GET /api/expenses/1` và `DELETE /api/expenses/1` dùng chung một đường dẫn?]
Cả hai nói về cùng một thứ: khoản chi số 1. Việc cần làm thì nằm ở method.
::::

::::deep[Client gửi `POST`, mạng rớt trước khi có response. Gửi lại ngay thì có rủi ro gì?]
Có thể server đã ghi rồi, chỉ response bị mất. Gửi lại sẽ thành hai khoản chi. Với `DELETE` thì gửi lại vẫn an toàn.
::::

::::deep[Trả mã 200 kèm `{"error": "not found"}` thì hại gì?]
Chương trình gọi API xem mã trạng thái trước. Thấy 200, nó hiểu là thành công và đọc tiếp một khoản chi không có trong body.
::::

## Khi phỏng vấn hỏi

:::interview[Thế nào là một API theo kiểu REST?]{level=junior}
**Đường dẫn chỉ tới resource, method nói cần làm gì, mã trạng thái nói kết quả, và mỗi request tự mang đủ thông tin.**

Ý cuối gọi là stateless: server không dựa vào request trước, nên chạy hai server thì máy nào trả lời cũng được. REST là nguyên tắc thiết kế, không phải thư viện, và không bắt buộc dùng JSON.
:::
