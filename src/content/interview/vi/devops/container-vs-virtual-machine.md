---
title: "Container khác máy ảo thế nào?"
level: junior
access: free
order: 40
tags: [docker, container]
posts: [docker-cho-spring-boot]
related: [dockerfile-spring-boot-best-practices, jvm-container-crashloop-oomkilled-debug]
---

## Trả lời ngắn

Máy ảo giả lập cả phần cứng và chạy một kernel hệ điều hành riêng trên hypervisor; container chỉ là process trên host, dùng chung kernel, được cô lập bằng namespace và giới hạn tài nguyên bằng cgroup. Vì vậy container khởi động trong vài trăm mili giây, image chỉ vài chục tới vài trăm MB, nhưng cô lập yếu hơn máy ảo.

## Giải thích sâu

### Cơ chế

- **Namespace** cho process cái nhìn riêng: PID, network, mount, UTS, user. Trong container, ứng dụng thấy mình là PID 1.
- **Cgroup** giới hạn CPU, memory, I/O. Khi vượt memory limit, kernel OOM killer giết process (exit code 137).
- **Image** gồm các layer read-only xếp chồng (union filesystem), container thêm một layer ghi tạm phía trên; xoá container là mất layer này.

### So sánh

| | Máy ảo | Container |
|---|---|---|
| Kernel | Riêng | Dùng chung host |
| Khởi động | Vài chục giây – phút | Mili giây – giây |
| Kích thước | GB | MB |
| Cô lập | Mạnh (biên hypervisor) | Yếu hơn (lỗ hổng kernel ảnh hưởng mọi container) |
| Mật độ | Thấp | Cao |

### Thực tế production

Hai thứ thường kết hợp: cloud cấp VM làm node, Kubernetes chạy nhiều container trên mỗi VM. Khi cần cô lập mạnh cho code không tin cậy (multi-tenant), dùng sandbox như gVisor, Kata Containers hoặc Firecracker microVM.

## Mẹo trả lời / Câu hỏi nối tiếp

- Hỏi tiếp: "Container Linux chạy trên Mac thế nào?" — Docker Desktop chạy một VM Linux nhỏ ở dưới.
- Ý ghi điểm: nhắc JVM phải nhận biết cgroup (Java 10+ có `UseContainerSupport` mặc định bật) để tính heap theo limit của container, không theo RAM host.
- Nói được PID 1 cần xử lý tín hiệu: nếu chạy qua shell, SIGTERM có thể không tới JVM.
- **Hiểu lầm thường gặp:** container là "máy ảo nhẹ"; thực ra nó là process bình thường bị cô lập.
