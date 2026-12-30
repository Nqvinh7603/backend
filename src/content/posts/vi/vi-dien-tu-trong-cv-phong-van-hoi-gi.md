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

CV của bạn có dòng "Xây ví điện tử với microservices, Kafka, Redis". Người phỏng vấn hỏi: "Ví còn 100 nghìn, em bấm rút 80 nghìn trên hai điện thoại cùng lúc thì sao?" Bạn đáp là có dùng `@Transactional`. Họ hỏi tiếp: "Có nó rồi thì vì sao không rút được hai lần?"

Với mỗi dòng trong CV, câu hỏi thường đi theo thứ tự này:

```mermaid
flowchart LR
  C["Dòng trong CV"] --> Q["Hỏi: làm thế nào?"]
  Q --> W["Hỏi vặn: nếu hỏng thì sao?"]
  W --> E["Bằng chứng: test, con số"]
```

## Rút tiền đồng thời, Idempotency-Key và deadlock khi chuyển tiền

**`@Transactional` một mình không chặn được rút tiền hai lần. Hãy để database vừa kiểm tra vừa trừ trong một câu.**

```sql
UPDATE account SET balance = balance - :amount
WHERE id = :id AND balance >= :amount;
-- 0 dòng: không đủ tiền
```

Ở [mức cô lập mặc định](https://steelreed.com/interview/transactions/isolation-levels-read-anomalies/) của PostgreSQL, hai transaction vẫn đọc được cùng số dư 100. Với câu trên, request thứ hai phải chờ, thấy còn 20 nên không sửa dòng nào.

| Câu hỏi | Trả lời |
| --- | --- |
| Hai lệnh rút cùng lúc? | Câu `UPDATE` trên, hoặc khoá dòng trước bằng `SELECT ... FOR UPDATE` |
| App gửi lại, sao không trừ hai lần? | Mỗi lần bấm nút có một `Idempotency-Key`, lưu vào cột không cho trùng, cùng transaction với lệnh chuyển. Gặp mã cũ thì trả kết quả cũ |
| Cùng mã mà khác số tiền? | Lỗi của bên gọi, phải từ chối |
| A và B chuyển cho nhau cùng lúc? | Hai bên chờ nhau mãi (deadlock), PostgreSQL huỷ một lệnh. Tránh bằng cách luôn khoá tài khoản có id nhỏ trước |

## Sổ cái (ledger) và cột số dư trong ví điện tử

**Số dư cho biết còn bao nhiêu, sổ cái cho biết vì sao. Project chưa có sổ cái thì thêm nó trước khi nghĩ tới Kafka.**

- Sổ cái (ledger) ghi từng lần tiền ra vào, nên trả lời được câu "sao tôi mất 50 nghìn".
- Mỗi lần chuyển ghi hai dòng, một trừ một cộng, tổng bằng 0.
- Ghi nhầm thì thêm một dòng ngược lại, không sửa dòng cũ.
- Cộng sổ lại là biết số dư có đúng không.

## Kafka, Redis và rollback khi hệ thống gặp lỗi

**Trả lời "sao cần công nghệ này" bằng lý do thật trong project, rồi tự nói luôn nhược điểm của nó.**

| Câu hỏi | Trả lời |
| --- | --- |
| Sao cần Kafka? | Gửi thông báo không được làm chậm hay làm hỏng lệnh chuyển tiền. Đáp "chịu tải cao" thì họ hỏi "tải bao nhiêu?" |
| App dừng trước khi gửi message? | Ghi message vào bảng outbox cùng transaction rồi gửi sau. Bên nhận tự bỏ bản trùng |
| Redis chết thì ví còn chạy không? | Chỉ làm cache thì chậm hơn nhưng vẫn đúng. Số dư để trừ tiền luôn lấy từ database |
| Bản mới lỗi thì làm gì? | Biết lỗi bằng cách nào, quay về bản cũ ra sao, code cũ có chạy được với bảng đã sửa không |

Chưa deploy thì cứ nói là chưa. Bịa ra thì khó trả lời câu hỏi tiếp theo.

## Cách viết project ví điện tử trong CV

**Một dòng CV tốt nêu một vấn đề, cách bạn xử lý, và thứ chứng minh nó chạy.**

"Xây ví điện tử với microservices, Kafka, Redis" có thể thành:

> Chuyển tiền không bị trừ hai lần khi client gửi lại: lưu `Idempotency-Key` cùng transaction, có test gửi 20 request song song.

- "Chịu tải cao" thì đổi thành kết quả thử tải bằng k6: câu SQL nào chậm, số trước và sau khi sửa.
- Đây chỉ là mẫu, hãy ghi việc bạn đã làm và số bạn tự đo.
- Ghi ít công nghệ. Chạy thử Kubernetes một lần mà ghi vào thì bị hỏi như người dùng hằng ngày.
- Phần AI viết vẫn ghi được, miễn là bạn giải thích được từng dòng.

## Kiểm tra project ví điện tử trước khi gửi CV

**Tự làm thử đủ bốn việc này rồi hãy gửi CV.**

- [ ] Có test cho nhiều lệnh cùng rút một tài khoản, và test đó báo lỗi khi bạn bỏ khoá hoặc bỏ điều kiện `balance >= :amount`.
- [ ] Gửi lại cùng một request 10 lần, số dư chỉ đổi một lần.
- [ ] Đóng code lại, vẽ đường đi của một lệnh chuyển tiền trong hai phút.
- [ ] Với mỗi công nghệ trong CV, nói được bỏ nó đi thì mất gì.

Chưa có project thì bắt đầu từ tài khoản, số dư và ràng buộc trong database. [Chương 1 của khoá Tự viết một ví điện tử](https://steelreed.com/courses/ewallet/1/) miễn phí, có dự án khởi đầu và bộ test chấm trên máy bạn, các chương sau trả phí.

Có rồi thì tập câu [giới thiệu project gần nhất](https://steelreed.com/interview/behavioral/introduce-your-recent-project/), buổi phỏng vấn thường bắt đầu từ đó.
