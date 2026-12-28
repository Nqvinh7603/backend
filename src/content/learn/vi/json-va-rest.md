---
title: JSON và REST
goal: Viết một khoản chi thành JSON, và đặt đường dẫn cho API mà người khác đoán được.
minutes: 20
---

App điện thoại gửi lên server một dòng: `20/12, phở bò, 45`. Server phải đoán: 45 đồng hay 45 nghìn, đâu là ngày, năm nào? HTTP có chỗ cho body nhưng không quy định bên trong viết ra sao, nên hai bên phải tự thống nhất.

## Viết để không ai phải đoán

Cách viết được dùng nhiều nhất hiện nay là JSON. Mỗi giá trị đi kèm tên của nó:

```json
{
    "id": 1,
    "spentOn": "2026-12-20",
    "note": "Pho bo",
    "amount": 45000
}
```

Cặp `{ }` là một object, gần giống record trong Java, và `[ ]` là một mảng, gần với `List`. Giá trị là chuỗi, số, `true`, `false`, `null` hoặc object khác. JSON không có kiểu ngày. Người ta viết ngày thành chuỗi theo thứ tự năm, tháng, ngày, đúng dạng `LocalDate.parse` đọc được.

Hai dòng này gõ theo thói quen, và đều sai:

```text
{"note": "Pho bo", "amount": 45000,}
{'note': 'Pho bo', 'amount': 45000}
```

Dòng đầu thừa dấu phẩy cuối. Dòng sau dùng ngoặc đơn, mà JSON chỉ nhận ngoặc kép, kể cả cho tên trường.

## Tự nối chuỗi rồi vấp dấu ngoặc

Khoản chi trong chương trình là một object nằm ở bộ nhớ, còn qua mạng chỉ đi được byte. Bên gửi phải đổi object thành chữ (tiếng Anh gọi là serialize), bên nhận đổi chữ thành một object mới (deserialize).

Nghe như chỉ cần nối vài chuỗi. Thử xem, với `\"` là cách viết một dấu ngoặc kép nằm bên trong chuỗi:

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

Dòng thứ hai hỏng. Bên nhận đọc tới `"Quán "` là tưởng hết chuỗi, rồi gặp chữ `Bà` không biết để làm gì. JSON đúng phải là `"Quán \"Bà Lan\""`. Còn nhiều trường hợp như vậy, nên không ai nối tay cả. Spring Boot giao việc này cho thư viện Jackson, đổi cả hai chiều.

Còn bên nhận biết body viết bằng JSON nhờ một header: `Content-Type: application/json`.

## Đặt tên cho đường dẫn

Giờ gửi nó vào đâu? Bạn có thể đặt `/addExpense`, `/removeOne`, và người khác phải mở tài liệu cho từng cái. Phần lớn API chọn cách dễ đoán hơn: đường dẫn chỉ nói tới thứ gì, còn method nói làm gì với nó.

| Việc | Request | Ổn thì trả |
| --- | --- | --- |
| Xem mọi khoản | `GET /api/expenses` | 200 và một mảng |
| Xem khoản số 1 | `GET /api/expenses/1` | 200 và một object |
| Thêm một khoản | `POST /api/expenses`, body là JSON | 201: đã tạo |
| Thay khoản số 1 | `PUT /api/expenses/1`, body là JSON | 200 |
| Xoá khoản số 1 | `DELETE /api/expenses/1` | 204: xong, không có body |

Đường dẫn là danh từ số nhiều, thêm `/1` là chọn một phần tử. Nhờ vậy ai cũng đoán ra đường dẫn của nhóm chi: `/api/categories`. Thứ mà đường dẫn chỉ tới gọi là resource, còn lối thiết kế này là phần hay dùng nhất của REST.

Không ổn thì hay gặp 400 khi dữ liệu gửi lên sai, 404 khi không có khoản đó, 500 khi code của server ném lỗi mà không ai bắt.

## Mạng rớt thì gửi lại được không

Điện thoại vừa gửi xong thì mất sóng. Nó không biết server đã làm hay chưa.

Nếu request đó là `DELETE /api/expenses/1` thì cứ gửi lại: xoá hai lần, dữ liệu vẫn như xoá một lần. `PUT` cũng thế. Tính chất này gọi là idempotent. Còn `POST` gửi lại có thể thành hai tô phở. Nhờ method nằm riêng ở đầu request, client nhìn là biết lúc nào gửi lại được.

Vì vậy đừng nhét động từ vào đường dẫn kiểu `GET /api/deleteExpense?id=1`. Trình duyệt tin rằng `GET` là vô hại và có thể tự gửi trước để mở trang cho nhanh.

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
Chương trình gọi API xem mã trạng thái trước. Thấy 200, nó đọc tiếp một khoản chi không có.
::::

## Khi phỏng vấn hỏi

:::interview[Thế nào là một API theo kiểu REST?]{level=junior}
**Đường dẫn chỉ tới resource, method nói cần làm gì, mã trạng thái nói kết quả, và mỗi request tự mang đủ thông tin.**

Ý cuối gọi là stateless: server không dựa vào request trước, nên chạy hai server thì máy nào trả lời cũng được. REST là nguyên tắc thiết kế, không phải thư viện, và không bắt buộc dùng JSON.
:::
