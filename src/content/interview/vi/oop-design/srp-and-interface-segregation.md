---
title: "Trách nhiệm trong SRP là gì, làm sao biết class vi phạm? ISP khác SRP thế nào?"
level: mid
access: free
order: 110
tags: [solid, srp, isp]
posts: [solid-voi-vi-du-java, clean-code-dat-ten-ham-va-luong-dieu-khien]
related: [solid-principles-overview, code-complexity-and-dry]
---

## Trả lời ngắn

Theo Robert Martin, một "trách nhiệm" là một lý do để thay đổi, gắn với một actor (nhóm người yêu cầu thay đổi): kế toán, vận hành, marketing. Class vi phạm SRP khi các thay đổi từ nhiều actor khác nhau cùng phải sửa nó. ISP nhìn từ phía client: không ép client phụ thuộc vào method nó không dùng. SRP chia class theo nguồn thay đổi, ISP chia interface theo nhu cầu người gọi.

## Giải thích sâu

### Dấu hiệu đo được một class vi phạm SRP
- **Lịch sử git**: file bị sửa bởi các ticket thuộc nhiều nghiệp vụ không liên quan; hay merge conflict.
- **Cohesion thấp**: nhóm method A chỉ dùng field x, y; nhóm B chỉ dùng z — hai class đang dính vào nhau (đo bằng LCOM).
- **Dependency**: constructor tiêm 8–10 bean; import vừa JPA, vừa SMTP, vừa PDF.
- **Tên**: `OrderManager`, `XxxHelper`, `Utils`, hoặc mô tả class phải dùng chữ "và".
- **Test**: test một quy tắc tính giá phải mock cả mail sender.

```java
class Employee {               // vi phạm: 3 actor
    Money calculatePay() {}     // kế toán (CFO)
    Duration reportHours() {}   // nhân sự (COO)
    void save() {}              // DBA
}
```
Nếu `calculatePay` và `reportHours` dùng chung một hàm `regularHours()`, kế toán đổi cách tính giờ sẽ làm sai báo cáo của nhân sự.

### ISP
```java
interface Printer { void print(); }
interface Scanner { void scan(); }
class SimplePrinter implements Printer { ... }   // không bị ép implement scan()
```
Một class có thể đúng SRP nhưng vẫn lộ interface quá to cho client (repository với 40 method, mỗi client dùng 2). Với Spring Data, tách `OrderReader` cho phía đọc và `OrderWriter` cho phía ghi giúp client chỉ thấy cái cần, và mock trong test nhỏ hơn.

## Mẹo trả lời / Câu hỏi nối tiếp

- Đừng chia theo "mỗi class một method": cohesion quá thấp cũng là vấn đề, logic liên quan bị tản mát.
- ISP vi phạm hay lộ ra qua method ném `UnsupportedOperationException` — cũng là dấu hiệu vi phạm LSP.
- Senior: SRP còn áp ở cấp module/service — gom những thứ thay đổi cùng nhau (Common Closure Principle).
- **Hiểu lầm thường gặp:** "SRP = class làm đúng một việc". "Một việc" quá mơ hồ; dùng tiêu chí actor/lý do thay đổi.
