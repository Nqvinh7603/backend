---
status: hidden
title: "Container khác máy ảo thế nào?"
level: junior
access: pro
order: 310
subtopic: docker
tags: [docker, container]
posts: [docker-cho-spring-boot]
related: [dockerfile-spring-boot-best-practices, jvm-container-crashloop-oomkilled-debug]
quiz:
  question: "Một lỗ hổng trong kernel Linux của host bị khai thác. Vì sao điều này nguy hiểm với container hơn với máy ảo?"
  options:
    - "Container chạy kernel riêng nhưng kernel đó cũ hơn của máy ảo"
    - "Mọi container dùng chung kernel host; máy ảo có kernel riêng"
    - "Container không có namespace nên process nhìn thấy nhau hết"
    - "Máy ảo không chạy trên kernel nào nên không bị ảnh hưởng"
  answer: 1
  why: "Container chỉ là process trên host, cô lập bằng namespace và cgroup, nên lỗi kernel ảnh hưởng mọi container. Máy ảo chạy kernel riêng trên hypervisor nên cô lập mạnh hơn."
  wrong:
    - "Container không có kernel riêng; mọi syscall của nó đi thẳng vào kernel của host."
    - "Container có namespace để che process của nhau. Điểm yếu là kernel dùng chung nằm bên dưới."
    - "Máy ảo có kernel khách của riêng nó; lỗi ở kernel host còn phải vượt qua hypervisor mới tới."
---

## Trả lời ngắn

**Máy ảo** chạy **kernel riêng**. **Container** chỉ là **process trên máy chủ**, **dùng chung kernel**, cô lập bằng **namespace**, giới hạn bằng **cgroup**: nhẹ, khởi động nhanh, nhưng **cô lập yếu hơn**.

```mermaid
flowchart TD
  H["Phần cứng"] --> HV["Hypervisor"]
  HV --> VM["VM: kernel riêng + app"]
  H --> K["Kernel host dùng chung"]
  K --> C1["Container = process<br/>namespace + cgroup"]
```



**3 ý phải nói:**

1. VM kernel riêng, container chung kernel host.
2. Namespace cô lập, cgroup giới hạn.
3. Nhẹ, nhanh, nhưng cô lập yếu hơn.

## 1. Container được tạo từ đâu?

Giống chung cư và nhà riêng: máy ảo là nhà riêng có móng riêng (kernel); container là căn hộ chung móng, có cửa riêng nhưng móng hỏng thì cả toà ảnh hưởng.

- **Namespace**: cho process cái nhìn riêng về process, mạng, ổ đĩa; app thấy mình là PID 1.
- **Cgroup**: giới hạn CPU, RAM; vượt RAM thì kernel giết process (**exit code 137**).
- **Image**: các lớp chỉ đọc chồng lên nhau; container thêm một lớp ghi tạm, xoá container là mất.

## 2. So sánh

| | Máy ảo | Container |
|---|---|---|
| Kernel | riêng | dùng chung |
| Khởi động | chục giây – phút | mili giây – giây |
| Kích thước | GB | MB |
| Cô lập | mạnh | yếu hơn |

## 3. Production dùng thế nào?

Kết hợp: cloud cấp máy ảo làm node, Kubernetes chạy nhiều container trên mỗi máy. Chạy code không tin cậy thì dùng sandbox như **gVisor** hoặc **Firecracker**.

## Câu hỏi nối tiếp

- **Vì sao exit code 137?** 128 + 9 (SIGKILL), thường do vượt memory limit.
- **JVM trong container cần nhớ gì?** Java 10+ (và 8u191+) tính heap theo limit của container, nhưng mặc định chỉ 25%; đặt `-XX:MaxRAMPercentage`.
- **Docker trên Mac, Windows chạy thế nào?** Trong một máy ảo Linux ẩn, vì container cần kernel Linux.
- **Bẫy:** "Container là máy ảo nhẹ." Thực ra nó là process bình thường bị cô lập.
