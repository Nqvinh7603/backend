---
title: "Trách nhiệm trong SRP là gì, làm sao biết class vi phạm? ISP khác SRP thế nào?"
level: mid
access: free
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
---

## Trả lời ngắn

**Một trách nhiệm là một lý do để thay đổi**, gắn với **một actor** (kế toán, nhân sự, DBA); class vi phạm SRP khi **nhiều actor cùng phải sửa nó**. **ISP**: **không ép client phụ thuộc vào method nó không dùng**.

```mermaid
flowchart TD
  K["Kế toán"] -->|"calculatePay"| E["Employee"]
  N["Nhân sự"] -->|"reportHours"| E
  D["DBA"] -->|"save"| E
  E -->|"tách theo actor"| S["Ba class riêng"]
```

**3 ý phải nói:**

1. **Trách nhiệm = lý do thay đổi = một actor**; dùng chung hàm giữa hai actor thì sửa cho người này làm sai cho người kia.
2. Dấu hiệu vi phạm: **git history** sửa vì nhiều lý do, cohesion thấp, nhiều dependency, tên mơ hồ.
3. **SRP chia class theo nguồn thay đổi**; **ISP chia interface theo nhu cầu người gọi**.

## 1. Một class nhiều actor trông thế nào?

```java
class Employee {                // vi phạm: 3 actor
    Money calculatePay() {}     // kế toán (CFO)
    Duration reportHours() {}   // nhân sự (COO)
    void save() {}              // DBA
}
```

Nếu `calculatePay` và `reportHours` dùng chung hàm `regularHours()`, kế toán đổi cách tính giờ sẽ **làm sai báo cáo của nhân sự**.

## 2. Đo vi phạm SRP bằng dấu hiệu nào?

- **Lịch sử git**: file bị sửa bởi ticket thuộc nhiều nghiệp vụ không liên quan; hay merge conflict.
- **Cohesion thấp**: nhóm method A chỉ dùng field x, y; nhóm B chỉ dùng z (đo bằng LCOM).
- **Dependency**: constructor tiêm 8–10 bean; import vừa JPA, vừa SMTP, vừa PDF.
- **Tên**: `OrderManager`, `XxxHelper`, `Utils`, hoặc mô tả class phải dùng chữ "và".
- **Test**: test một quy tắc tính giá phải mock cả mail sender.

## 3. ISP trông thế nào?

```java
interface Printer { void print(); }
interface Scanner { void scan(); }
class SimplePrinter implements Printer { ... }   // không bị ép implement scan()
```

Class có thể đúng SRP mà vẫn **lộ interface quá to** (repository 40 method, mỗi client dùng 2). Với Spring Data, tách **`OrderReader`** cho phía đọc và **`OrderWriter`** cho phía ghi: client chỉ thấy cái cần, mock trong test nhỏ hơn.

## 4. SRP và ISP khác nhau thế nào?

| Tiêu chí | SRP | ISP |
|---|---|---|
| Nhìn từ | người viết class | người gọi |
| Chia theo | nguồn thay đổi (actor) | nhu cầu của client |
| Đơn vị | class/module | interface |

## Câu hỏi nối tiếp

- **Chia mỗi class một method có tốt không?** Không: cohesion quá thấp cũng là vấn đề, logic liên quan bị tản mát.
- **ISP vi phạm lộ ra thế nào?** Method ném `UnsupportedOperationException`, cũng là dấu hiệu vi phạm LSP.
- **SRP ở cấp module?** Gom những thứ thay đổi cùng nhau (Common Closure Principle).
- **Bẫy:** "SRP = class làm đúng một việc." "Một việc" quá mơ hồ; dùng tiêu chí actor/lý do thay đổi.
