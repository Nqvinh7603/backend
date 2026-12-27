---
title: JSON và REST
goal: Viết một khoản chi thành JSON, và đặt đường dẫn cho API mà người khác đoán được.
minutes: 20
---

HTTP không quy định body viết thế nào. App điện thoại gửi `20/12, phở bò, 45`. Server phải đoán: 45 đồng hay 45 nghìn, ngày nằm ở đâu, năm nào. Hai bên cần một cách viết chung.

## Nói dễ hiểu

**JSON** là cách viết dữ liệu thành chữ sao cho ngôn ngữ nào cũng đọc được. Nó có đủ tên trường và giá trị, nên không bên nào phải đoán.

**REST** là một bộ nguyên tắc thiết kế API. Phần bạn dùng mỗi ngày gói trong một câu: **đường dẫn chỉ thứ gì, method chỉ làm gì với nó**. Thứ được chỉ tới gọi là **resource**, ví dụ "các khoản chi" hay "khoản chi số 1".

## Viết thử

Một khoản chi viết bằng JSON:

```json
{
    "id": 1,
    "spentOn": "2026-12-20",
    "note": "Pho bo",
    "amount": 45000
}
```

| JSON | Ví dụ | Gần với gì trong Java |
| --- | --- | --- |
| Object | `{"id": 1}` | Một object, như record |
| Mảng | `[1, 2]` | `List` |
| Chuỗi | `"Pho bo"` | `String` |
| Số | `45000` | `long`, `BigDecimal` |
| Đúng, sai | `true`, `false` | `boolean` |
| Trống | `null` | `null` |

JSON không có kiểu ngày. Ngày được viết thành chuỗi năm-tháng-ngày, đúng dạng `LocalDate.parse` đọc được.

Giờ đặt đường dẫn cho API Sổ chi tiêu:

| Việc | Request | Ổn thì trả |
| --- | --- | --- |
| Xem mọi khoản | `GET /api/expenses` | 200 và một mảng |
| Xem khoản số 1 | `GET /api/expenses/1` | 200 và một object |
| Thêm một khoản | `POST /api/expenses`, body là JSON | 201: đã tạo |
| Thay khoản số 1 | `PUT /api/expenses/1`, body là JSON | 200 |
| Xoá khoản số 1 | `DELETE /api/expenses/1` | 204: xong, không có body |

Không ổn thì hay gặp 400 khi dữ liệu gửi lên sai, 404 khi không có khoản đó, 500 khi code của server ném lỗi mà không ai bắt.

Đường dẫn là danh từ số nhiều, thêm `/1` là chọn một phần tử. Biết vậy, người khác đoán được luôn đường dẫn của nhóm chi: `/api/categories`.

## Bên trong máy

Object nằm trong bộ nhớ của **một** chương trình, còn qua mạng chỉ có byte. Vì vậy bên gửi đổi object thành chữ (**serialize**), bên nhận đổi chữ thành một object mới (**deserialize**).

Thử tự đổi bằng tay. `\"` là dấu ngoặc kép nằm bên trong một chuỗi:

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

Dòng thứ hai hỏng: bên nhận đọc `"Quán "` là hết chuỗi, rồi gặp chữ `Bà` không hiểu là gì. JSON đúng phải viết `"Quán \"Bà Lan\""`. Còn nhiều trường hợp như vậy, nên người ta dùng thư viện. Spring Boot dùng **Jackson** để đổi cả hai chiều.

Header `Content-Type: application/json` báo cho bên nhận biết body viết bằng gì.

Vì sao tách method khỏi đường dẫn? Vì mỗi method có một lời hứa ai cũng biết. Mạng rớt giữa chừng thì client không biết server đã làm chưa. Gửi lại `PUT` hay `DELETE` thì dữ liệu vẫn như làm một lần, tính chất này gọi là **idempotent**. Gửi lại `POST` thì có thể thành hai tô phở.

## Chỗ hay sai

**Viết JSON theo thói quen.** Hai dòng này đều sai:

```text
{"note": "Pho bo", "amount": 45000,}
{'note': 'Pho bo', 'amount': 45000}
```

Dòng đầu thừa dấu phẩy cuối. Dòng sau dùng ngoặc đơn, trong khi JSON chỉ nhận ngoặc kép, kể cả cho tên trường.

**Đặt động từ vào đường dẫn**, như `GET /api/deleteExpense?id=1`. Trình duyệt tin `GET` là vô hại và có thể tự gửi trước. Hãy viết `DELETE /api/expenses/1`.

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
