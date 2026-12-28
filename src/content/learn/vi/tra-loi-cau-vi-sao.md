---
title: Trả lời câu "vì sao"
goal: Giải thích được từng lựa chọn trong dự án, và nói bình tĩnh khi chưa biết.
minutes: 25
---

"Vì sao em dùng PostgreSQL?"

"Dạ, vì bài học dùng nó."

Câu trả lời thật thà, và có khi đúng y như vậy. Nhưng nếu dừng ở đó thì người hỏi chưa biết bạn có hiểu thứ mình dùng không.

## Được gì và mất gì

Hỏi "vì sao" là hỏi về sự đánh đổi (trade-off): chọn cái này thì được gì, mất gì. Bạn vẫn cân nhắc như vậy mỗi sáng khi chọn đi xe máy hay xe buýt. Câu trả lời ở trên chỉ cần nói tiếp:

> Lúc đầu em dùng theo bài học. Nhưng dự án của em có nhiều người ghi cùng lúc, và ghi dở thì không được hỏng dữ liệu. Bản đầu tiên em lưu ra file CSV. Em chuyển sang PostgreSQL vì nó có transaction, có khoá ngoại và `CHECK` chặn dữ liệu sai, có index để tìm nhanh. Đổi lại em phải chạy thêm một chương trình, phải sao lưu và nâng cấp nó. Nếu chỉ một người dùng trên một máy thì file là đủ.

Nghe kỹ thì có bốn bước: cần gì, có những cách nào, vì sao chọn cách này, và mất gì. Bước cuối hay bị quên nhất. Thiếu nó, câu trả lời nghe như quảng cáo.

Đừng chê cách còn lại. File vẫn có chỗ dùng đúng, và nói được khi nào bạn sẽ chọn nó thì người nghe càng tin. Cũng đừng nói "vì nó phổ biến" hay "vì nó nhanh" khi bạn chưa đo.

## Ba câu nữa từ Sổ chi tiêu

Sao không trả thẳng entity mà phải viết DTO?

> API chỉ nên nhận và trả đúng những gì em cho phép. Trả thẳng entity thì thêm một cột là lộ thêm một trường, có khi là hash của mật khẩu. Nhận thẳng entity thì người gọi có thể tự gửi luôn người sở hữu khoản chi. Cái giá là em phải viết thêm class và đoạn chép dữ liệu qua lại.

Sao dùng JWT mà không dùng session?

> Với session, server giữ danh sách người đang đăng nhập. Với JWT, thông tin nằm trong token, server chỉ kiểm tra chữ ký. Em chọn JWT vì API được gọi từ nhiều loại chương trình và server không phải lưu gì. Điểm yếu là token đã phát thì khó thu hồi trước hạn, nên em để hạn ngắn. Chỉ có một trang web và một server thì session cũng hợp.

Sao cần Flyway?

> Bảng ở máy em, ở máy chạy test và trên server phải giống nhau. Gõ tay thì sớm muộn cũng quên một nơi. Để Hibernate tự sửa thì nó không biết em đổi tên cột, nó chỉ thêm cột mới. Flyway chạy từng file SQL theo số thứ tự, mỗi file một lần. Hơi phiền ở chỗ file đã chạy thì không được sửa, em sai thì phải viết file tiếp theo.

## Câu có bằng chứng chạy được

Có lựa chọn bạn chứng minh được ngay trước mặt họ. Vì sao không lưu tiền bằng `double`?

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

> Tiền cần đúng tuyệt đối, mà `double` chỉ giữ được số gần đúng của 0,1. Tiền đồng không có phần lẻ nên em dùng `long`: gọn và cộng luôn đúng. Có đô la hay lãi suất thì em dùng `BigDecimal`, và phải chọn cách làm tròn.

## Khi hết biết

Có người cố ý hỏi tới lúc bạn hết biết, để xem bạn làm gì ở đó. Đoán bừa là cách tệ nhất. Hãy nói phần em biết chắc, nói thẳng phần em chưa biết, rồi nói em sẽ tìm ra bằng cách nào.

## Tự làm

1. Liệt kê năm thứ bạn đã chọn trong dự án, như Docker, phân trang, Testcontainers.
2. Viết bốn bước cho từng thứ, mỗi bước một câu. Thứ nào chưa có phần "mất gì" thì chưa xong.
3. Nhờ một người chỉ hỏi "vì sao" ba lần liên tiếp sau mỗi câu bạn trả lời.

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
