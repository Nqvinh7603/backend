---
title: Kể về dự án của bạn
goal: Kể Sổ chi tiêu trong 60 tới 90 giây, rồi trả lời được những câu hỏi tiếp theo.
minutes: 25
skip: Bên trong máy
---

"Em giới thiệu dự án gần đây đi." Câu này rất hay gặp. Trả lời bằng một danh sách công nghệ thì người nghe biết bạn cài những gì, nhưng chưa biết bạn đã nghĩ gì.

## Nói dễ hiểu

Kể về dự án là đưa cho người nghe một tấm bản đồ nhỏ. Nhìn vào đó, họ chọn một chỗ để hỏi sâu.

Năm phần, theo đúng thứ tự:

| Phần | Trả lời câu | Khoảng |
| --- | --- | --- |
| Việc cần giải quyết | Ai cần, cần gì? | 10 giây |
| Nó là gì | Làm được gì, bằng gì, đang chạy ở đâu? | 15 giây |
| Một quyết định | Bạn đã chọn gì, vì sao? | 20 giây |
| Một lỗi | Triệu chứng, cách tìm, cách sửa? | 25 giây |
| Điều sẽ cải thiện | Nó còn thiếu gì? | 10 giây |

Chỉ kể **một** quyết định và **một** lỗi.

## Viết thử

Đây là một ví dụ. Lỗi và quyết định trong đó phải thay bằng của bạn.

> Em làm Sổ chi tiêu, một API để ghi khoản chi và xem mỗi tháng tiêu bao nhiêu cho từng nhóm. Em tự làm từ đầu tới cuối.
>
> Người dùng đăng nhập, ghi khoản chi, lọc theo tháng và xem tổng. Em viết bằng Java, Spring Boot và PostgreSQL, đang chạy trên một server có HTTPS.
>
> Phần em nghĩ nhiều nhất là ai được xem khoản chi nào. Số id trên URL thì ai cũng sửa được, nên câu truy vấn của em luôn lọc theo cả id lẫn người đang đăng nhập. Em có test dùng tài khoản thứ hai để thử đọc trộm.
>
> Lỗi em nhớ nhất là trang danh sách gửi 8 câu SQL cho một lần mở. Em bật log SQL và thấy mỗi nhóm chi lại tốn thêm một câu. Em lấy luôn nhóm chi trong câu đầu, đếm lại thì còn 2.
>
> Hiện giờ em chưa giới hạn số lần đăng nhập sai. Nếu làm tiếp, em sẽ làm phần đó trước.

Hãy để ý ba điều:

- Công nghệ chỉ chiếm một câu.
- Lỗi được kể theo thứ tự: thấy gì, xem ở đâu, nguyên nhân là gì, sửa xong kiểm tra ra sao.
- Điều còn thiếu là thật, và bạn đã nghĩ tới cách làm.

### Tìm lại lỗi bạn đã sửa

Lệnh này tìm các commit có chữ "fix" hoặc "sửa":

```bash
git log --oneline -i --grep=fix --grep=sửa
```

Chọn lỗi mà bạn đã phải **đi tìm** nguyên nhân. Lỗi nhỏ mà kể rõ cách tìm vẫn hay hơn lỗi lớn mà kể mơ hồ.

### Họ sẽ hỏi gì tiếp

| Bạn vừa nói | Họ có thể hỏi | Hãy chuẩn bị |
| --- | --- | --- |
| Lọc theo người đăng nhập | Server biết ai đang gọi bằng cách nào? | Đường đi của token từ lúc đăng nhập |
| Từ 8 câu SQL còn 2 | Hai câu đó là gì? | Một câu lấy trang, một câu đếm tổng số dòng |
| Đang chạy có HTTPS | Server hỏng thì sao? | Bản sao lưu, và lần bạn đã thử khôi phục |

## Chỗ hay sai

**Đọc danh sách công nghệ.** "Dự án của em dùng Spring Boot, JPA, Flyway, Docker" chưa nói nó giúp được ai.

**Nói "bọn em" khi làm một mình.** Người nghe không biết phần nào là của bạn. Có làm theo bài học hay có AI giúp thì nói thẳng, rồi kể phần bạn tự quyết định.

**Học thuộc từng chữ.** Quên một câu là đứng hình. Hãy nhớ năm phần, mỗi phần một ý, còn lời thì mỗi lần nói một khác.

## Tự làm

1. Viết năm phần, mỗi phần nhiều nhất ba câu, bằng dữ kiện của bạn.
2. Cất giấy đi, bấm giờ và nói thành tiếng. Ghi âm lại.
3. Nghe lại. Gạch những câu mà người chưa biết dự án sẽ không hiểu.
4. Nói lại tới khi nằm trong 60 tới 90 giây.
5. Viết ra năm câu người ta có thể hỏi tiếp và tập trả lời từng câu.

Bạn đã xong khi nói được ba lần liền không nhìn giấy, và một người bạn nghe xong nói lại đúng dự án để làm gì.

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
