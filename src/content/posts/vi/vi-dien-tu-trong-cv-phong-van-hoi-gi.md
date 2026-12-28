---
title: "Đưa project ví điện tử vào CV thì phỏng vấn hỏi gì?"
description: "Bảy câu hay bị hỏi vặn khi CV có project ví điện tử: hai lệnh trừ tiền cùng lúc, client gửi lại, deadlock, sổ cái, Kafka, Redis, deploy. Mỗi câu có ý phải nói, câu trả lời yếu, và mẫu dòng CV chỉ ghi thứ bạn làm thật."
date: 2026-12-28
area: system-design
level: mid
access: free
kind: practice
series: backend-advanced
coverIcon: "lucide:wallet"
tags: [pet-project, e-wallet, cv, interview, spring-boot, postgresql]
---

:::summary
```mermaid
flowchart LR
  C["Dòng trong CV"] --> Q["Hỏi: làm thế nào?"]
  Q --> W["Hỏi vặn: nếu hỏng thì sao?"]
  W --> E["Bằng chứng: test, con số"]
```

- Ví điện tử là project tốt cho CV vì sai một đồng là thấy ngay, nên có nhiều thứ thật để nói.
- Nhưng ai cũng ghi được "Kafka, Redis, microservices". Câu hỏi sẽ nhắm vào **chỗ nó hỏng**.
- Mỗi dòng CV nên có sẵn một **bằng chứng**: một test, một con số bạn tự đo, một lần bạn cố tình phá.
- Phần nào chưa làm thì bỏ khỏi CV, hoặc nói thẳng là chưa làm.

**Đọc tiếp nếu:** bạn sắp đưa một project cá nhân có tiền, đơn hàng hay số dư vào CV.
:::

## 1. Bảy câu dễ bị hỏi

### 1.1 Hai lệnh cùng rút từ một tài khoản, chuyện gì xảy ra?

**Phải nói:** đọc số dư, trừ trong Java rồi ghi lại là sai, vì hai lệnh cùng đọc một số dư cũ. Sửa bằng cách khoá dòng (`SELECT ... FOR UPDATE`), hoặc gộp kiểm tra và trừ vào một câu SQL:

```sql
UPDATE account SET balance = balance - :amount
WHERE id = :id AND balance >= :amount;
-- 0 dòng: không đủ tiền
```

**Trả lời yếu:** "Em có dùng `@Transactional`". Ở mức cô lập mặc định của PostgreSQL (Read Committed), transaction không tự chặn lỗi này.

### 1.2 Client mất mạng rồi gửi lại, sao không trừ hai lần?

**Phải nói:** client gửi kèm `Idempotency-Key`. Server lưu key vào cột unique, **cùng transaction** với lệnh chuyển. Gặp lại key cũ thì trả kết quả cũ.

**Hỏi vặn:** "Cùng key nhưng khác số tiền?" Đó là lỗi của client, phải từ chối, không được trả kết quả cũ.

### 1.3 A chuyển cho B, cùng lúc B chuyển cho A. Có deadlock không?

**Phải nói:** có, nếu mỗi lệnh khoá tài khoản nguồn trước. Luôn khoá hai tài khoản theo cùng một thứ tự, ví dụ id nhỏ trước, thì không tạo được vòng chờ.

**Trả lời yếu:** "Database tự xử lý". Đúng là PostgreSQL phát hiện và huỷ một lệnh, nhưng người dùng nhận lỗi, và bạn phải nói được ai thử lại.

### 1.4 Đã có cột số dư, cần sổ cái làm gì?

**Phải nói:** số dư cho biết còn bao nhiêu, sổ cái cho biết **vì sao** còn bấy nhiêu. Mỗi lần chuyển ghi hai dòng, tổng bằng 0. Ghi nhầm thì thêm dòng đảo, không sửa dòng cũ.

### 1.5 Sao cần Kafka ở đây?

**Phải nói:** để việc phụ như gửi thông báo không làm chậm hay làm hỏng lệnh chuyển tiền. Rồi nói luôn cái giá: ghi database xong mà chết trước khi gửi thì mất sự kiện, nên cần outbox. Consumer có thể nhận trùng, nên phải tự lọc.

**Trả lời yếu:** "Để hệ thống chịu tải cao". Câu tiếp theo sẽ là "tải bao nhiêu?".

### 1.6 Redis chết thì ví còn chạy không?

**Phải nói:** từng chỗ đang dùng Redis sẽ ra sao. Cache mất thì đọc từ database, chậm hơn. Số dư dùng để trừ tiền **không** lấy từ cache.

### 1.7 Bản mới bị lỗi, bạn làm gì?

**Phải nói:** biết bản mới lỗi bằng cách nào (health check, tỉ lệ lỗi), quay về bản cũ ra sao, và migration có chạy được với code cũ không. Chỉ chạy trên máy mình thì nói là chưa deploy.

## 2. Viết vào CV thế nào

Dòng CV tốt gồm **vấn đề, cách làm, bằng chứng**. So hai cách viết:

| Dòng dễ bị hỏi khó | Dòng có sẵn câu trả lời |
| --- | --- |
| Xây ví điện tử với microservices, Kafka, Redis | Chuyển tiền không trừ hai lần khi client gửi lại: `Idempotency-Key` lưu cùng transaction, có test gửi 20 request song song |
| Hệ thống chịu tải cao | Load test bằng k6, tìm ra một câu SQL chậm và sửa, ghi số trước và sau |
| Áp dụng CI/CD | Mỗi lần push, GitHub Actions chạy test với PostgreSQL thật qua Testcontainers |

Cột bên phải chỉ là mẫu. **Chỉ ghi dòng nào bạn đã làm**, và thay bằng con số bạn tự đo.

:::pitfall[Ghi thừa một công nghệ là tự mở thêm một mảng câu hỏi]
Ghi "Kubernetes" vì đã chạy thử một lần thì vẫn bị hỏi như người dùng Kubernetes. CV của project cá nhân nên có ít công nghệ, thứ nào cũng nói được chỗ hỏng.
:::

## 3. Tự thử trước khi nộp CV

Làm được cả bốn mục thì hãy đưa project vào CV:

- [ ] Có test cho nhiều lệnh cùng rút một tài khoản, và test đó **đỏ** khi bỏ khoá.
- [ ] Gửi lại cùng một request 10 lần, số dư chỉ đổi một lần.
- [ ] Đóng code, vẽ lại đường đi của một lệnh chuyển tiền trong hai phút.
- [ ] Với mỗi công nghệ trong CV, nói được: bỏ nó đi thì mất gì, nó chết thì sao.

Phần nào do AI viết thì vẫn ghi được, miễn là bạn giải thích được từng dòng và đã tự kiểm nó.

## 4. Làm thật từ đầu

Chưa có project để kể thì bắt đầu từ phần nhỏ nhất: tài khoản, số dư và ràng buộc trong database. [Chương 1 của khoá Tự viết một ví điện tử](https://steelreed.com/courses/ewallet/1/) đọc miễn phí, có sẵn dự án khởi đầu và bộ test chấm trên máy bạn. Các chương sau là phần trả phí, đi tới Kafka, Redis và deploy lên AWS.

Ôn thêm:

- [Giới thiệu project gần nhất của bạn](https://steelreed.com/interview/behavioral/introduce-your-recent-project/)
- [Mức cô lập và các lỗi đọc](https://steelreed.com/interview/transactions/isolation-levels-read-anomalies/)
- [Kiểu dữ liệu cho tiền trong SQL](https://steelreed.com/interview/data-modeling/sql-data-types-money-int-varchar/)

## Tham khảo

- [PostgreSQL: Transaction Isolation](https://www.postgresql.org/docs/current/transaction-iso.html)
- [PostgreSQL: Explicit Locking](https://www.postgresql.org/docs/current/explicit-locking.html)
