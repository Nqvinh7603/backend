---
title: Kể về dự án của bạn
goal: Kể Sổ chi tiêu trong 60 tới 90 giây, rồi trả lời được những câu hỏi tiếp theo.
minutes: 25
---

"Em giới thiệu dự án gần đây đi." Câu này gần như buổi nào cũng gặp, và nhiều người trả lời: "Dạ dự án của em dùng Spring Boot, JPA, Flyway, Docker." Người nghe biết bạn đã cài những gì. Còn nó giúp ai, bạn đã nghĩ gì khi làm, họ vẫn chưa biết.

## Nghe thử một lượt

Đọc đoạn này thành tiếng, mất khoảng 80 giây. Quyết định và lỗi trong đó là ví dụ, sau này bạn thay bằng của mình.

> Em làm Sổ chi tiêu, một API để ghi khoản chi và xem mỗi tháng tiêu bao nhiêu cho từng nhóm. Em tự làm từ đầu tới cuối.
>
> Người dùng đăng nhập, ghi khoản chi, lọc theo tháng và xem tổng. Em viết bằng Java, Spring Boot và PostgreSQL, đang chạy trên một server có HTTPS.
>
> Phần em nghĩ nhiều nhất là ai được xem khoản chi nào. Số id trên URL thì ai cũng sửa được, nên câu truy vấn của em luôn lọc theo cả id lẫn người đang đăng nhập. Em có test dùng tài khoản thứ hai để thử đọc trộm.
>
> Lỗi em nhớ nhất là trang danh sách gửi 5 câu SQL cho một lần mở. Em bật log SQL và thấy mỗi nhóm chi lại tốn thêm một câu. Em lấy luôn nhóm chi trong câu đầu, đếm lại thì còn 2.
>
> Hiện giờ em chưa giới hạn số lần đăng nhập sai. Nếu làm tiếp, em sẽ làm phần đó trước.

Có năm phần nối nhau: việc cần giải quyết, nó là gì và chạy ở đâu, một quyết định, một lỗi, rồi điều còn thiếu. Quyết định và lỗi chiếm hơn nửa thời gian, mỗi thứ từ 20 tới 25 giây, vì ở đó người nghe thấy bạn suy nghĩ. Công nghệ chỉ chiếm một câu.

Mỗi thứ chỉ kể một. Bạn đang đưa cho họ một tấm bản đồ nhỏ để họ chọn chỗ hỏi sâu, chưa cần dẫn đi hết.

Lỗi được kể theo thứ tự bạn đã trải qua: thấy gì, xem ở đâu, nguyên nhân là gì, sửa xong kiểm tra ra sao. Còn câu cuối nói thẳng một chỗ thiếu có thật, kèm việc sẽ làm.

Nếu bạn làm một mình thì nói "em", đừng nói "bọn em", kẻo người nghe không biết phần nào của bạn. Làm theo bài học hay có AI giúp cũng cứ nói, rồi kể phần bạn tự quyết định.

## Tìm lại lỗi bạn đã sửa

Ngồi nhớ thì thường không ra lỗi nào đáng kể. Git nhớ giúp bạn. Lệnh này tìm các commit có chữ "fix" hoặc "sửa":

```bash
git log --oneline -i --grep=fix --grep=sửa
```

Chọn lỗi mà bạn đã phải đi tìm nguyên nhân. Lỗi nhỏ mà kể rõ cách tìm vẫn hay hơn lỗi lớn kể mơ hồ.

## Họ sẽ hỏi tiếp

Mỗi câu bạn nói gợi ra một câu hỏi, nên đoán trước được. Nói "lọc theo người đăng nhập" thì sẽ có câu "server biết ai đang gọi bằng cách nào", bạn chuẩn bị đường đi của token từ lúc đăng nhập. Nói "từ 5 câu còn 2" thì họ hỏi hai câu đó là gì: một câu lấy trang, một câu đếm tổng số dòng. Nói "đang chạy trên server" thì họ hỏi server hỏng thì sao, bạn kể bản sao lưu và lần đã thử khôi phục.

## Tự làm

1. Viết năm phần, mỗi phần nhiều nhất ba câu, bằng dữ kiện của bạn.
2. Cất giấy đi, bấm giờ, nói thành tiếng và ghi âm. Đừng học thuộc từng chữ, quên một câu là đứng hình. Nhớ mỗi phần một ý, lời thì mỗi lần một khác.
3. Nghe lại, gạch những câu mà người chưa biết dự án sẽ không hiểu.
4. Nói lại tới khi nằm trong 60 tới 90 giây.
5. Viết ra năm câu người ta có thể hỏi tiếp và tập trả lời.

Kể cho một người bạn nghe. Họ nói lại đúng dự án để làm gì là bạn đã kể được.

## Tự kiểm tra

::::deep[Mới nói 20 giây, người hỏi cắt ngang để hỏi về JWT. Bạn làm gì?]
Trả lời ngay câu đó. Họ đã chọn được chỗ muốn nghe, nên không cần quay lại nói nốt bài đã chuẩn bị.
::::

::::deep[Vì sao nên tự nói ra điều dự án còn thiếu?]
Vì nó cho thấy bạn nhìn được giới hạn của việc mình làm.
::::

::::deep[Vì sao việc cần giải quyết phải đứng trước công nghệ?]
Chưa biết dự án làm gì thì người nghe không đánh giá được lựa chọn của bạn hợp hay không. "Em dùng PostgreSQL" chỉ có nghĩa khi họ biết bạn cần lưu gì.
::::

## Khi phỏng vấn hỏi

:::interview[Dự án này đã có người dùng thật chưa?]{level=junior}
**Chưa có thì nói chưa: đây là dự án em làm để học, hiện chỉ có em dùng.**

Rồi nói điều bạn đã làm để nó giống thật: có HTTPS, có test, có sao lưu và đã thử khôi phục. Nói thêm điều bạn chưa biết vì chưa có người dùng, như nó chịu được bao nhiêu người cùng lúc. Bịa ra số người dùng thì câu hỏi tiếp theo sẽ là "đông nhất lúc mấy giờ".
:::
