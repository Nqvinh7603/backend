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

**Máy ảo** giả lập cả phần cứng, chạy **kernel riêng** trên hypervisor; **container** chỉ là **process trên host**, **dùng chung kernel**, cô lập bằng **namespace** và giới hạn tài nguyên bằng **cgroup**. Vì vậy container khởi động trong vài trăm mili giây, image vài chục tới vài trăm MB, nhưng **cô lập yếu hơn** máy ảo.

## 1. Container được tạo từ cơ chế nào?

- **Namespace**: cho process cái nhìn riêng về PID, network, mount, UTS, user; trong container ứng dụng thấy mình là **PID 1**.
- **Cgroup**: giới hạn CPU, memory, I/O; vượt memory limit thì kernel **OOM killer** giết process (**exit code 137**).
- **Image**: các layer read-only xếp chồng (union filesystem); container thêm **một layer ghi tạm** phía trên, xoá container là mất layer này.

## 2. So sánh

| | Máy ảo | Container |
|---|---|---|
| Kernel | Riêng | Dùng chung host |
| Khởi động | Vài chục giây – phút | Mili giây – giây |
| Kích thước | GB | MB |
| Cô lập | Mạnh (biên hypervisor) | Yếu hơn (lỗ hổng kernel ảnh hưởng mọi container) |
| Mật độ | Thấp | Cao |

## 3. Production thường dùng thế nào?

- **Kết hợp**: cloud cấp VM làm node, Kubernetes chạy nhiều container trên mỗi VM.
- Cần cô lập mạnh cho code không tin cậy (multi-tenant): sandbox như **gVisor, Kata Containers, Firecracker microVM**.

## 4. Điều gì cần nhớ khi chạy JVM trong container?

- JVM phải **nhận biết cgroup**: từ Java 10, `UseContainerSupport` bật mặc định, heap tính theo **limit của container**, không theo RAM host.
- **PID 1 phải nhận tín hiệu**: chạy qua shell thì SIGTERM có thể không tới JVM.

## Tóm tắt

- VM: kernel riêng, cô lập mạnh, nặng.
- Container: process dùng chung kernel, namespace + cgroup, nhẹ.
- Vượt memory limit → OOM kill, exit 137.
- Thực tế: container chạy trên VM; cần mạnh hơn thì sandbox.

## Câu hỏi nối tiếp

- **Container Linux chạy trên Mac thế nào?** Docker Desktop chạy một VM Linux nhỏ ở dưới.
- **Vì sao exit code 137?** 128 + 9 (SIGKILL), do OOM killer hoặc bị kill cưỡng bức.
- **Bẫy:** "Container là máy ảo nhẹ." Thực ra nó là process bình thường bị cô lập.

::::deep[Vì sao chạy qua shell làm mất SIGTERM]
`ENTRYPOINT java -jar app.jar` (dạng shell) chạy `/bin/sh -c "java …"`: shell là PID 1, JVM là process con, và nhiều shell không chuyển SIGTERM cho con. Kubernetes gửi SIGTERM, JVM không nhận, hết grace period thì bị SIGKILL: không graceful shutdown. Dùng dạng exec `ENTRYPOINT ["java","-jar","app.jar"]`, hoặc `exec java …` trong script, hoặc một init nhỏ như `tini`.
::::
