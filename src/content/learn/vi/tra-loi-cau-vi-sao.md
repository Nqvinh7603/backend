---
title: Trả lời câu "vì sao"
goal: Giải thích được từng lựa chọn trong dự án, và nói bình tĩnh khi chưa biết.
minutes: 25
skip: Bên trong máy
---

"Vì sao em dùng PostgreSQL?" Có khi câu trả lời thật là "vì bài học dùng nó". Dừng ở đó thì người hỏi chưa biết bạn có hiểu thứ mình dùng không.

## Nói dễ hiểu

Câu "vì sao" hỏi về một **sự đánh đổi** (trade-off): chọn cái này thì được gì, mất gì. Bạn vẫn làm vậy khi chọn đi xe máy hay xe buýt.

Bốn bước, mỗi bước một hai câu:

1. **Cần gì**: việc cụ thể trong dự án.
2. **Có những cách nào**: ít nhất hai.
3. **Vì sao cách này**: nó hợp với cái cần ở bước 1.
4. **Mất gì**: cách nào cũng có giá. Thiếu bước này, câu trả lời nghe như quảng cáo.

Mở đầu bằng "Lúc đầu em dùng theo bài học" cũng được, miễn là có đủ bốn bước.

## Viết thử

**Vì sao PostgreSQL mà không lưu ra file?**

| Bước | Trả lời |
| --- | --- |
| Cần gì | Nhiều người ghi cùng lúc, lọc theo tháng, ghi dở thì không được hỏng dữ liệu |
| Có những cách nào | File CSV như bản đầu tiên của em, hoặc một database |
| Vì sao cách này | Có transaction, có khoá ngoại và `CHECK` chặn dữ liệu sai, có index để tìm nhanh |
| Mất gì | Thêm một chương trình phải chạy, phải sao lưu, phải nâng cấp. Một người dùng trên một máy thì file là đủ |

Bốn câu dưới đây dùng cùng bốn bước, viết thành lời nói.

### Vì sao DTO mà không trả entity ra ngoài?

"API chỉ nên nhận và trả đúng những gì em cho phép. Trả thẳng entity thì thêm một cột là lộ thêm một trường, có khi là hash của mật khẩu. Nhận thẳng entity thì người gọi có thể tự gửi luôn người sở hữu khoản chi. Đổi lại, em phải viết thêm class và đoạn chép dữ liệu qua lại."

### Vì sao JWT mà không dùng session?

"Server cần biết ai đang gọi ở mỗi request. Với session, server giữ danh sách người đang đăng nhập. Với JWT, thông tin nằm trong token, server chỉ kiểm tra chữ ký. Em chọn JWT vì API được gọi từ nhiều loại chương trình và server không phải lưu gì. Đổi lại, token đã phát thì khó thu hồi trước hạn, nên em để hạn ngắn. Chỉ có một trang web và một server thì session cũng hợp."

### Vì sao Flyway?

"Bảng ở máy em, ở máy chạy test và trên server phải giống nhau. Gõ tay thì sớm muộn cũng quên một nơi. Để Hibernate tự sửa bảng thì nó không biết em đổi tên cột, nó chỉ thêm cột mới. Flyway chạy từng file SQL theo số thứ tự, mỗi file một lần, và file nằm trong Git. Đổi lại, file đã chạy thì không được sửa nữa. Em sai thì phải viết file tiếp theo."

### Vì sao không lưu tiền bằng double?

Câu này có bằng chứng chạy được:

```java run
public class Main {
    public static void main(String[] args) {
        double total = 0;
        for (int i = 0; i < 10; i++) {
            total = total + 0.1;
        }
        System.out.println(total);
        System.out.println(total == 1.0);
    }
}
```

```output
0.9999999999999999
false
```

"Tiền cần đúng tuyệt đối, mà `double` chỉ giữ được số gần đúng của 0,1. Tiền đồng không có phần lẻ nên em dùng `long`: gọn và cộng luôn đúng. Có đô la hay lãi suất thì em dùng `BigDecimal`, và phải chọn cách làm tròn."

## Chỗ hay sai

**"Vì nó phổ biến" hoặc "vì nó nhanh".** Chưa đo thì đừng nói nhanh.

**Chê cách còn lại.** File, session hay `double` đều có chỗ dùng đúng. Hãy nói được khi nào bạn sẽ chọn nó.

**Đoán bừa khi không biết.** Có người cố ý hỏi tới lúc bạn hết biết, để xem bạn làm gì ở đó. Một câu trả lời ổn có ba phần:

1. Phần em biết chắc.
2. Phần em chưa biết, nói thẳng.
3. Em sẽ tìm ra bằng cách nào.

## Tự làm

1. Liệt kê năm thứ bạn đã chọn trong dự án, như Docker, phân trang, Testcontainers.
2. Viết bốn bước cho từng thứ, mỗi bước một câu.
3. Nhờ một người chỉ hỏi "vì sao" ba lần liên tiếp sau mỗi câu bạn trả lời.

Bạn đã xong khi cả năm thứ đều có phần "mất gì".

## Tự kiểm tra

::::deep[Người hỏi nói: "Dự án nhỏ vậy dùng file cũng được mà?" Bạn trả lời sao?]
Đồng ý phần đúng: một mình bạn dùng thì file là đủ. Rồi nói ranh giới: nhiều người cùng ghi thì bạn phải tự lo khoá, tìm kiếm và chống ghi dở, tức là viết lại một phần database.
::::

::::deep[Vì sao bước "mất gì" làm câu trả lời đáng tin hơn?]
Ai cũng chép được danh sách ưu điểm. Biết cái giá thì phải dùng thật hoặc nghĩ kỹ.
::::

::::deep[Bạn nhận ra một lựa chọn cũ của mình là dở. Có nên bảo vệ nó không?]
Không cần. Nói lúc đó bạn dựa vào điều gì, giờ biết thêm điều gì, và sẽ đổi thế nào.
::::

## Khi phỏng vấn hỏi

:::interview[Vì sao bạn không dùng MongoDB? (và bạn chưa từng dùng nó)]{level=junior}
**"Em chưa dùng MongoDB nên không so sánh chắc được. Em chọn PostgreSQL vì dữ liệu của em có quan hệ rõ ràng."**

Khoản chi thuộc một nhóm và một người dùng, em cần cộng theo nhóm và cần khoá ngoại giữ cho đúng. Nếu phải chọn thật, em sẽ viết ra các câu truy vấn hay dùng nhất, làm thử bằng cả hai rồi so.
:::
