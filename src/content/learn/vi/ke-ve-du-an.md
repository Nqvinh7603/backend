---
title: Kể về dự án của bạn
goal: Kể Sổ chi tiêu trong 60 tới 90 giây, rồi trả lời được những câu hỏi tiếp theo.
minutes: 25
---

"Em giới thiệu dự án gần đây đi." Nhiều người trả lời: "Dạ dự án của em dùng Spring Boot, JPA, Flyway, Docker." Người phỏng vấn mới biết bạn dùng công nghệ nào, chưa biết dự án giúp ai và bạn đã quyết định những gì.

## Mẫu giới thiệu dự án trong 80 giây

**Dành hơn nửa thời gian cho một quyết định kỹ thuật và một lỗi đã sửa, vì hai phần đó cho thấy cách bạn suy nghĩ.**

Đọc thành tiếng mất khoảng 80 giây. Quyết định và lỗi trong đó là ví dụ, hãy thay bằng của bạn.

> Em làm Sổ chi tiêu, một API để ghi khoản chi và xem mỗi tháng tiêu bao nhiêu cho từng nhóm. Em tự làm từ đầu tới cuối.
>
> Người dùng đăng nhập, ghi khoản chi, lọc theo tháng và xem tổng. Em viết bằng Java, Spring Boot và PostgreSQL, đang chạy trên một server có HTTPS.
>
> Phần em nghĩ nhiều nhất là ai được xem khoản chi nào. Số id trên URL thì ai cũng sửa được, nên câu truy vấn của em luôn lọc theo cả id lẫn người đang đăng nhập. Em có test dùng tài khoản thứ hai để thử đọc trộm.
>
> Lỗi em nhớ nhất là trang danh sách gửi 5 câu SQL cho một lần mở. Em bật log SQL và thấy mỗi nhóm chi lại tốn thêm một câu. Em lấy luôn nhóm chi trong câu đầu, đếm lại thì còn 2.
>
> Hiện giờ em chưa giới hạn số lần đăng nhập sai. Nếu làm tiếp, em sẽ làm phần đó trước.

1. Vấn đề cần giải quyết.
2. Chức năng và nơi chạy, công nghệ chỉ chiếm một câu.
3. Một quyết định kỹ thuật, 20 tới 25 giây.
4. Một lỗi đã sửa, 20 tới 25 giây: hiện tượng, tìm ở đâu, nguyên nhân, cách sửa, cách kiểm tra lại.
5. Một điều còn thiếu thật, kèm việc bạn sẽ làm.

Làm một mình thì nói "em", đừng nói "bọn em", kẻo người nghe không biết phần nào của bạn. Làm theo bài học hoặc có AI giúp thì cứ nói thật, rồi kể phần bạn tự quyết định.

## Tìm lại lỗi đã sửa bằng git log

**Không nhớ ra lỗi nào thì tìm trong lịch sử commit, và chọn lỗi mà bạn đã phải đi tìm nguyên nhân.**

Lệnh này liệt kê commit có chữ "fix" hoặc "sửa" trong lời nhắn:

```bash
git log --oneline -i --grep=fix --grep=sửa
```

Lỗi nhỏ kể rõ cách tìm vẫn hay hơn lỗi lớn kể mơ hồ.

## Chuẩn bị câu hỏi phỏng vấn tiếp theo về dự án

**Người phỏng vấn thường hỏi tiếp về những điều bạn vừa nói, nên bạn chuẩn bị trước được.**

| Câu dễ gặp | Ý trả lời |
| --- | --- |
| Server biết ai đang gọi bằng cách nào? | Server tạo token lúc đăng nhập, client gửi kèm mỗi request, server kiểm tra |
| 2 câu SQL còn lại làm gì? | Một câu lấy trang đang xem, một câu đếm tổng số dòng để phân trang |
| Server hỏng thì sao? | Cách sao lưu database và lần thử khôi phục của bạn |

## Tự làm

1. Viết năm phần, mỗi phần nhiều nhất ba câu, bằng dữ kiện của bạn.
2. Cất giấy đi, bấm giờ, nói thành tiếng và ghi âm. Đừng học thuộc từng chữ, vì quên một câu là dễ bị khựng lại. Chỉ cần nhớ ý chính của mỗi phần, câu chữ mỗi lần nói có thể khác nhau.
3. Nghe lại, gạch những câu mà người chưa biết dự án sẽ không hiểu.
4. Nói lại tới khi nằm trong 60 tới 90 giây.
5. Viết ra năm câu người ta có thể hỏi tiếp và tập trả lời.

Sau đó kể cho một người bạn nghe. Nếu họ nói lại đúng dự án dùng để làm gì thì bạn đã trình bày rõ.

## Tự kiểm tra

::::deep[Mới nói 20 giây, người hỏi cắt ngang để hỏi về JWT. Bạn làm gì?]
Trả lời ngay câu đó. Họ đã chọn được phần muốn hỏi, nên bạn không cần quay lại nói nốt phần đã chuẩn bị.
::::

::::deep[Vì sao nên tự nói ra điều dự án còn thiếu?]
Vì điều đó cho thấy bạn biết dự án của mình còn thiếu gì và nên làm gì tiếp.
::::

::::deep[Vì sao việc cần giải quyết phải đứng trước công nghệ?]
Chưa biết dự án làm gì thì người nghe không đánh giá được lựa chọn của bạn hợp hay không. "Em dùng PostgreSQL" chỉ có nghĩa khi họ biết bạn cần lưu gì.
::::

## Khi phỏng vấn hỏi

:::interview[Dự án này đã có người dùng thật chưa?]{level=junior}
**Chưa có thì nói chưa: đây là dự án em làm để học, hiện chỉ có em dùng.**

Rồi nói những việc bạn đã làm như với một dự án thật: có HTTPS, có test, có sao lưu và đã thử khôi phục. Nói thêm điều bạn chưa biết vì chưa có người dùng, như app chịu được bao nhiêu người dùng cùng lúc. Đừng bịa số người dùng, vì khi họ hỏi tiếp "giờ nào đông người dùng nhất" thì bạn không trả lời được.
:::
