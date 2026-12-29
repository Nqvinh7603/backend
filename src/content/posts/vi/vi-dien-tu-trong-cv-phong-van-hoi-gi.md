---
title: "Đưa project ví điện tử vào CV thì phỏng vấn hỏi gì?"
description: "CV có project ví điện tử thì người phỏng vấn sẽ hỏi vặn vào chỗ nó hỏng. Bảy câu dễ gặp kèm cách trả lời, câu trả lời nghe là biết chưa làm, và cách viết lại dòng CV từ những thứ bạn làm thật."
date: 2026-12-28
area: work
level: mid
access: free
kind: practice
series: backend-advanced
coverIcon: "lucide:wallet"
tags: [pet-project, e-wallet, cv, interview, spring-boot, postgresql]
---

:::summary
Ví điện tử là project tốt để đưa vào CV, vì sai một đồng là thấy ngay nên có nhiều chuyện thật để kể. Người phỏng vấn sẽ hỏi chỗ nó hỏng, và câu trả lời thuyết phục nhất là một test hoặc một con số bạn tự đo. Phần nào chưa làm thì đừng ghi.
:::

CV của bạn có dòng "Xây ví điện tử với microservices, Kafka, Redis". Người phỏng vấn đọc xong, gật đầu, rồi hỏi: "Ví còn 100 nghìn, em bấm rút 80 nghìn trên hai điện thoại cùng lúc thì sao?" Bạn đáp là có dùng `@Transactional`. Họ hỏi tiếp: "Có nó rồi thì vì sao không rút được hai lần?"

Tên công nghệ thì ai cũng ghi được, nên họ sẽ hỏi hệ thống xử lý lỗi ra sao. Với mỗi dòng trong CV, câu hỏi thường đi theo thứ tự này:

```mermaid
flowchart LR
  C["Dòng trong CV"] --> Q["Hỏi: làm thế nào?"]
  Q --> W["Hỏi vặn: nếu hỏng thì sao?"]
  W --> E["Bằng chứng: test, con số"]
```

## Rút tiền đồng thời, Idempotency-Key và deadlock khi chuyển tiền

Có ba câu về tiền bạn gần như chắc chắn sẽ gặp. Câu đầu là hai lệnh rút tiền cùng lúc. Nếu code đọc số dư lên, trừ trong Java rồi ghi lại, thì hai request cùng đọc được 100, cùng thấy đủ tiền, và cả hai đều rút xong. `@Transactional` không ngăn chuyện này, vì ở [mức cô lập mặc định](https://steelreed.com/interview/transactions/isolation-levels-read-anomalies/) của PostgreSQL, hai transaction vẫn được đọc cùng một số cũ. Hãy để database vừa kiểm tra vừa trừ trong một câu:

```sql
UPDATE account SET balance = balance - :amount
WHERE id = :id AND balance >= :amount;
-- 0 dòng: không đủ tiền
```

Request thứ hai phải chờ request đầu, rồi thấy chỉ còn 20 nên không sửa được dòng nào. Cách khác là khoá dòng đó lại trước khi đọc bằng `SELECT ... FOR UPDATE`.

Câu thứ hai: "Đang chuyển tiền thì mất mạng, app gửi lại, sao không bị trừ hai lần?" App phải gửi kèm một mã riêng cho mỗi lần bấm nút, gọi là `Idempotency-Key`. Server lưu mã này vào một cột không cho trùng, trong cùng transaction với lệnh chuyển. Gặp lại mã cũ thì trả kết quả cũ. Họ hay hỏi thêm: cùng mã mà khác số tiền thì sao? Đó là lỗi của bên gọi, phải từ chối.

Câu thứ ba: "A chuyển cho B, đúng lúc đó B chuyển cho A." Mỗi lệnh khoá tài khoản nguồn trước rồi chờ tài khoản kia, thế là hai bên chờ nhau mãi, gọi là deadlock. PostgreSQL phát hiện được và huỷ một lệnh, nhưng người dùng sẽ thấy lỗi. Tránh từ đầu bằng cách luôn khoá theo một thứ tự, ví dụ tài khoản có id nhỏ trước, dù tiền đi chiều nào.

## Sổ cái (ledger) và cột số dư trong ví điện tử

Câu tiếp theo thường là "đã có cột số dư, thêm sổ cái làm gì?". Số dư cho biết còn bao nhiêu, nhưng khách gọi hỏi "sao tôi mất 50 nghìn" thì nó không trả lời được. Sổ cái (ledger) là bảng ghi từng lần tiền ra vào. Mỗi lần chuyển ghi hai dòng, một dòng trừ, một dòng cộng, cộng lại bằng 0. Ghi nhầm thì thêm một dòng ngược lại, không sửa dòng cũ. Lúc nào cũng cộng sổ lại được để xem số dư có đúng không. Project chưa có bảng này thì thêm nó trước khi nghĩ tới Kafka.

## Kafka, Redis và rollback khi hệ thống gặp lỗi

"Sao cần Kafka?" mà đáp "để chịu tải cao" thì câu tiếp theo sẽ là "tải bao nhiêu?". Lý do thật thường nhỏ hơn: gửi thông báo không được làm chậm hay làm hỏng lệnh chuyển tiền, nên tách nó ra chạy riêng qua Kafka. Sau đó hãy nói luôn nhược điểm. Lưu database xong mà app dừng đột ngột trước khi gửi thì mất message, vì thế mới có bảng outbox: ghi message vào database cùng transaction rồi gửi sau. Bên nhận có lúc nhận hai lần nên phải tự bỏ bản trùng.

"Redis chết thì ví còn chạy không?" Nếu nó chỉ làm cache thì app đọc thẳng database, chậm hơn nhưng vẫn đúng. Số dư dùng để trừ tiền thì lấy từ database, không lấy từ cache.

"Bản mới lỗi thì em làm gì?" Kể bạn biết nó lỗi bằng cách nào, quay về bản cũ ra sao, và code cũ có chạy được với bảng đã sửa không. Mới chạy trên máy mình thì cứ nói là chưa deploy. Nói thật vẫn tốt hơn nhiều so với bịa ra rồi không trả lời được câu hỏi tiếp theo.

## Cách viết project ví điện tử trong CV

Một dòng CV tốt thường nêu một vấn đề, cách bạn xử lý, và thứ chứng minh nó chạy. "Xây ví điện tử với microservices, Kafka, Redis" có thể thành:

> Chuyển tiền không bị trừ hai lần khi client gửi lại: lưu `Idempotency-Key` cùng transaction, có test gửi 20 request song song.

"Hệ thống chịu tải cao" thì đổi thành bạn đã thử tải bằng k6, tìm ra câu SQL nào chậm, số trước và sau khi sửa. Đây chỉ là mẫu, hãy ghi việc bạn đã làm và con số bạn tự đo.

Ghi ít công nghệ thôi. Chạy thử Kubernetes một lần mà ghi vào thì sẽ bị hỏi như người dùng nó hằng ngày. Phần do AI viết vẫn ghi được, miễn là bạn giải thích được từng dòng.

## Kiểm tra project ví điện tử trước khi gửi CV

Hãy tự làm thử bốn việc này:

- [ ] Có test cho nhiều lệnh cùng rút một tài khoản, và test đó báo lỗi khi bạn bỏ khoá hoặc bỏ điều kiện `balance >= :amount`.
- [ ] Gửi lại cùng một request 10 lần, số dư chỉ đổi một lần.
- [ ] Đóng code lại, vẽ đường đi của một lệnh chuyển tiền trong hai phút.
- [ ] Với mỗi công nghệ trong CV, nói được bỏ nó đi thì mất gì.

Chưa có project thì bắt đầu từ phần nhỏ nhất là tài khoản, số dư và ràng buộc trong database. [Chương 1 của khoá Tự viết một ví điện tử](https://steelreed.com/courses/ewallet/1/) đọc miễn phí, có sẵn dự án khởi đầu và bộ test chấm trên máy bạn, các chương sau là phần trả phí. Có project rồi thì tập câu [giới thiệu project gần nhất](https://steelreed.com/interview/behavioral/introduce-your-recent-project/), buổi phỏng vấn thường bắt đầu từ đó.
