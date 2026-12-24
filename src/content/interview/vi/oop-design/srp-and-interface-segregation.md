---
title: "Trách nhiệm trong SRP là gì, làm sao biết class vi phạm? ISP khác SRP thế nào?"
level: mid
access: pro
order: 220
subtopic: solid
tags: [solid, srp, isp]
posts: [solid-voi-vi-du-java, clean-code-dat-ten-ham-va-luong-dieu-khien]
related: [solid-principles-overview, code-complexity-and-dry]
quiz:
  question: "`Employee` có `calculatePay()` (kế toán dùng) và `reportHours()` (nhân sự dùng). Vì sao class này vi phạm SRP?"
  options:
    - "Vì class có nhiều hơn một method public"
    - "Vì method private không được dùng chung giữa hai method"
    - "Vì thiếu một interface riêng cho từng method"
    - "Vì hai actor khác nhau đều có thể là lý do để sửa class"
  answer: 3
  why: "Trách nhiệm là một lý do thay đổi, gắn với một actor; ở đây kế toán và nhân sự đều kéo class thay đổi. Số method không phải tiêu chí; tách interface theo người gọi là ISP."
  wrong:
    - "SRP không đếm method. Một class nhiều method public vẫn ổn nếu tất cả phục vụ cùng một actor."
    - "Dùng chung method private là chuyện bình thường. Nó chỉ nguy hiểm ở đây vì hai actor khác nhau cùng dựa vào."
    - "Tách interface theo người gọi là ISP. Thêm interface thì class vẫn đổi vì cả kế toán lẫn nhân sự."
---

## Trả lời ngắn

**Trách nhiệm là một lý do thay đổi**, gắn với **một actor** (kế toán, nhân sự). **ISP**: không ép client dùng method nó không cần.

```mermaid
flowchart TD
  K["Kế toán"] -->|"calculatePay"| E["Employee"]
  N["Nhân sự"] -->|"reportHours"| E
  D["DBA"] -->|"save"| E
  E -->|"tách theo actor"| S["Ba class riêng"]
```

**3 ý phải nói:**

1. Trách nhiệm là một actor, không phải một method.
2. SRP chia class theo nguồn thay đổi.
3. ISP chia interface theo người gọi.

## 1. Một class nhiều actor hỏng thế nào?

Giống một nhân viên vừa làm kế toán vừa làm nhân sự: sếp kế toán đổi quy trình thì báo cáo nhân sự cũng lệch theo.

```java
class Employee {
    Money calculatePay() {}     // kế toán
    Duration reportHours() {}   // nhân sự
    void save() {}              // DBA
}
```

Nếu hai method đầu dùng chung `regularHours()`, kế toán đổi cách tính giờ sẽ làm sai báo cáo của nhân sự.

## 2. Dấu hiệu vi phạm SRP?

- Lịch sử commit: file bị sửa bởi các ticket thuộc nhiều nghiệp vụ khác nhau.
- Constructor tiêm 8–10 bean; import vừa JPA, vừa SMTP, vừa PDF.
- Tên mơ hồ: `OrderManager`, `XxxHelper`, `Utils`.
- Test một quy tắc tính giá phải mock cả bộ gửi mail.

## 3. ISP trông thế nào?

```java
interface OrderReader { Optional<Order> find(OrderId id); }
interface OrderWriter { void save(Order o); }
class ReportService { ReportService(OrderReader reader) { ... } }   // chỉ thấy phần đọc
```

Class đúng SRP vẫn có thể lộ interface quá to (repository 40 method, mỗi client dùng 2). Tách ra thì client gọn, mock trong test nhỏ.

## Câu hỏi nối tiếp

- **Mỗi class một method có tốt không?** Không: logic liên quan bị tản mát, khó đọc.
- **Vi phạm ISP lộ ra thế nào?** Method ném `UnsupportedOperationException`.
- **Bẫy:** "SRP là class làm đúng một việc." "Một việc" quá mơ hồ; dùng tiêu chí actor.
