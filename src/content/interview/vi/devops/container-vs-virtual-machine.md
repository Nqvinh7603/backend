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

Máy ảo chạy kernel riêng. Container là process trên máy chủ, dùng chung kernel, nên nhẹ và khởi động nhanh nhưng cô lập yếu hơn.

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
3. Lỗi kernel host ảnh hưởng mọi container.

## 1. Container là process dùng namespace và cgroup

Gõ `ps aux` trên host Linux sẽ thấy `java -jar app.jar` cạnh các process khác. Gõ lại trong container thì app là PID 1 và gần như đứng một mình. Namespace tạo ra góc nhìn riêng đó về process, mạng, ổ đĩa.

Cgroup lo phần giới hạn: quá CPU thì process chạy chậm lại, quá RAM thì kernel giết nó.

File của app nằm trong image, gồm các lớp chỉ đọc. Container thêm một lớp ghi tạm, xoá container là mất, nên dữ liệu cần giữ để ở volume.

## 2. Máy ảo nặng hơn vì phải boot cả hệ điều hành

Máy ảo thường mất chục giây tới vài phút mới sẵn sàng, đĩa tính bằng GB. Container chỉ mở thêm process nên thường lên trong chưa tới một giây, chưa kể lúc JVM khởi động.

Đổi lại, kẻ tấn công chiếm được kernel host là chạm tới mọi container. Với máy ảo, họ còn phải vượt qua hypervisor.

## 3. Production chạy container trên máy ảo

Cloud cấp máy ảo làm node, Kubernetes chạy nhiều container trên mỗi node. Chạy code người lạ thì dùng gVisor (chặn syscall trước kernel host) hoặc Firecracker (mỗi việc một máy ảo rất nhỏ).

## Câu hỏi nối tiếp

- **Vì sao exit code 137?** 128 + 9 (SIGKILL), thường do vượt memory limit.
- **JVM trong container cần nhớ gì?** Java 10+ (và 8u191+) tính heap theo limit của container, mặc định chỉ 25%; chỉnh bằng `-XX:MaxRAMPercentage`.
- **Docker trên Mac, Windows chạy thế nào?** Trong một máy ảo Linux ẩn, vì container Linux cần kernel Linux.
- **Bẫy:** Gọi container là "máy ảo nhẹ" thì dễ bị hỏi vặn: trong container không có kernel nào.
