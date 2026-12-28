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

Một trách nhiệm là một lý do thay đổi, gắn với một actor như kế toán hay nhân sự. SRP chia class theo actor. ISP chia interface để người gọi chỉ thấy method mình cần.

```mermaid
flowchart TD
  K["Kế toán"] -->|"calculatePay"| E["Employee"]
  N["Nhân sự"] -->|"reportHours"| E
  D["DBA"] -->|"save"| E
  E -->|"tách theo actor"| S["Ba class riêng"]
```

**3 ý phải nói:**

1. Đếm actor, đừng đếm method.
2. SRP chia class theo nguồn thay đổi.
3. ISP chia interface theo người gọi.

## 1. Class phục vụ hai actor thì sửa cho bên này làm sai bên kia

```java
class Employee {
    Money calculatePay() {}     // kế toán
    Duration reportHours() {}   // nhân sự
    void save() {}              // DBA
}
```

Giả sử hai method đầu cùng gọi một method private `regularHours()`. Kế toán yêu cầu bỏ giờ làm thêm khỏi phép tính, bạn sửa `regularHours()` và bảng lương đúng. Nhưng báo cáo của nhân sự cũng đổi: người làm 48 giờ nay chỉ còn 40.

Kế toán và nhân sự là hai actor (nhóm người đưa yêu cầu), tức hai lý do để sửa cùng một class. Tách ra hai class thì yêu cầu bên này không chạm bên kia.

## 2. Tìm class vi phạm SRP bằng `git log`

File bị sửa bởi ticket của nhiều nghiệp vụ là đang phục vụ nhiều actor. Dấu hiệu khác:

- Constructor nhận 8–10 bean, import lẫn JPA, SMTP và PDF.
- Tên không nói được class làm gì: `OrderManager`, `XxxHelper`, `Utils`.
- Test một quy tắc tính giá mà phải mock bộ gửi mail.

## 3. ISP: `ReportService` chỉ nhận interface đọc đơn hàng

```java
interface OrderReader { Optional<Order> find(OrderId id); }
interface OrderWriter { void save(Order o); }
class ReportService { ReportService(OrderReader reader) { ... } }   // chỉ thấy phần đọc
```

Một repository có thể đúng SRP mà vẫn lộ ra 40 method trong khi mỗi nơi gọi dùng 2. ISP xử lý chỗ này: vẫn một class, implement cả hai interface. `ReportService` không gọi nhầm `save()` được, và mock trong test chỉ còn một method.

## Câu hỏi nối tiếp

- **Mỗi class một method có tốt không?** Không, logic liên quan bị rải ra nhiều file.
- **Vi phạm ISP lộ ra thế nào?** Class phải implement method nó không hỗ trợ, rồi ném `UnsupportedOperationException`.
- **Bẫy:** Định nghĩa SRP là "class làm một việc" thì sẽ bị hỏi tiếp một việc là gì. Trả lời bằng actor: ai yêu cầu thì class này phải sửa.
