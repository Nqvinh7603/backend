---
title: JSON và REST
goal: Viết một khoản chi thành JSON, và đặt đường dẫn cho API mà người khác đoán được.
minutes: 20
---

App điện thoại gửi lên server một dòng: `20/12, phở bò, 45`. Server phải đoán: 45 đồng hay 45 nghìn, đâu là ngày, năm nào? HTTP cho phép gửi dữ liệu trong body nhưng không quy định body phải viết theo định dạng nào, nên hai bên phải tự thống nhất.

## Cú pháp JSON

Định dạng được dùng nhiều nhất hiện nay là JSON. Trong JSON, mỗi giá trị đi kèm tên của nó, nên bên nhận biết đâu là ngày, đâu là số tiền:

```json
{
    "id": 1,
    "spentOn": "2026-12-20",
    "note": "Pho bo",
    "amount": 45000
}
```

Cặp `{ }` là một object, gần giống record trong Java, và `[ ]` là một mảng, gần với `List`. Giá trị là chuỗi, số, `true`, `false`, `null`, một mảng hoặc một object khác. JSON không có kiểu ngày. Người ta viết ngày thành chuỗi theo thứ tự năm, tháng, ngày, đúng dạng `LocalDate.parse` đọc được.

Hai dòng sau có lỗi cú pháp hay gặp:

```text
{"note": "Pho bo", "amount": 45000,}
{'note': 'Pho bo', 'amount': 45000}
```

Dòng đầu thừa dấu phẩy cuối. Dòng sau dùng ngoặc đơn, mà JSON chỉ nhận ngoặc kép, kể cả cho tên trường.

## Chuyển object Java thành JSON với Jackson

Khoản chi trong chương trình là một object nằm trong bộ nhớ, còn mạng chỉ truyền được byte. Bên gửi phải đổi object thành chữ (tiếng Anh gọi là serialize), bên nhận đổi chữ thành một object mới (deserialize).

Thử tự làm việc này bằng cách nối chuỗi. Trong code Java, `\"` là cách viết một dấu ngoặc kép nằm bên trong chuỗi:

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

Dòng thứ hai là JSON sai. Bên nhận đọc tới `"Quán "` thì hiểu là chuỗi đã hết, rồi gặp chữ `Bà` nên báo lỗi cú pháp. JSON đúng phải là `"Quán \"Bà Lan\""`. Còn những ký tự khác cũng phải xử lý riêng, như dấu xuống dòng, nên dự án thật dùng thư viện. Spring Boot dùng Jackson, thư viện đổi được cả hai chiều.

Bên nhận biết body viết bằng JSON nhờ một header: `Content-Type: application/json`.

## Đặt đường dẫn REST API theo resource

Tiếp theo là chọn đường dẫn để gửi JSON tới. Nếu bạn đặt `/addExpense`, `/removeOne` thì người khác phải tra tài liệu cho từng đường dẫn. Phần lớn API chọn cách dễ đoán hơn: đường dẫn chỉ ra dữ liệu nào, còn method nói cần làm gì với nó.

| Việc | Request | Thành công thì trả |
| --- | --- | --- |
| Xem mọi khoản | `GET /api/expenses` | 200 và một mảng |
| Xem khoản số 1 | `GET /api/expenses/1` | 200 và một object |
| Thêm một khoản | `POST /api/expenses`, body là JSON | 201: đã tạo |
| Thay khoản số 1 | `PUT /api/expenses/1`, body là JSON | 200 |
| Xoá khoản số 1 | `DELETE /api/expenses/1` | 204: xong, không có body |

Đường dẫn là danh từ số nhiều, thêm `/1` là chọn một phần tử. Nhờ vậy ai cũng đoán ra đường dẫn của nhóm chi: `/api/categories`. Dữ liệu mà đường dẫn chỉ tới gọi là resource (tài nguyên). REST là một bộ nguyên tắc thiết kế API, cách đặt đường dẫn này là phần hay dùng nhất.

Các mã lỗi hay gặp là 400 khi dữ liệu gửi lên sai, 404 khi không có khoản chi đó, 500 khi code của server ném exception mà không chỗ nào bắt.

## Idempotent: request nào gửi lại được khi mất mạng

Điện thoại vừa gửi request xong thì mất sóng. App không biết server đã xử lý request đó hay chưa.

Nếu request đó là `DELETE /api/expenses/1` thì cứ gửi lại: xoá hai lần, dữ liệu vẫn như xoá một lần. `PUT` cũng thế. Gửi nhiều lần mà dữ liệu trên server vẫn như gửi một lần thì gọi là idempotent. `POST` không có tính chất này: gửi lại có thể tạo ra hai khoản chi giống nhau. Method nằm ngay đầu request, nên client biết request nào gửi lại được.

Vì vậy đừng đặt động từ vào đường dẫn như `GET /api/deleteExpense?id=1`. Theo quy ước, `GET` chỉ đọc dữ liệu, nên trình duyệt có thể tự gửi trước để mở trang nhanh hơn, và khoản chi sẽ bị xoá ngoài ý muốn.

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
