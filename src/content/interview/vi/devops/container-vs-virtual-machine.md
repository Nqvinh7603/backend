---
title: "Container khác máy ảo thế nào?"
level: junior
access: free
order: 210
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
---

## Trả lời ngắn

**Máy ảo** chạy **kernel riêng** trên hypervisor; **container** chỉ là **process trên host**, **dùng chung kernel**, cô lập bằng **namespace** và giới hạn bằng **cgroup**. Nhẹ và khởi động nhanh hơn nhiều, nhưng **cô lập yếu hơn**.

```mermaid
flowchart TD
  H["Phần cứng"] --> HV["Hypervisor"]
  HV --> VM["VM: kernel riêng + app"]
  H --> K["Kernel host dùng chung"]
  K --> C1["Container = process<br/>namespace + cgroup"]
```

**3 ý phải nói:**

1. **VM**: kernel riêng, cô lập mạnh, nặng (GB, khởi động chục giây); **container**: MB, khởi động mili giây tới giây.
2. Lỗ hổng kernel ảnh hưởng **mọi container** trên host; thực tế container chạy **trên VM**, cần mạnh hơn thì dùng sandbox.
3. JVM vượt **memory limit** của cgroup thì bị **OOM kill, exit 137** (128 + SIGKILL).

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

## Câu hỏi nối tiếp

- **Container Linux chạy trên Mac thế nào?** Docker Desktop chạy một VM Linux nhỏ ở dưới.
- **Vì sao exit code 137?** 128 + 9 (SIGKILL), do OOM killer hoặc bị kill cưỡng bức.
- **Vì sao dùng Docker?** Đóng gói app cùng runtime và thư viện thành **một image có version**: chạy giống nhau ở máy dev, CI và production (hết "máy em chạy được"), khởi động nhanh, dễ nhân bản khi scale.
- **Bẫy:** "Container là máy ảo nhẹ." Thực ra nó là process bình thường bị cô lập.

::::deep[Vì sao chạy qua shell làm mất SIGTERM]
`ENTRYPOINT java -jar app.jar` (dạng shell) chạy `/bin/sh -c "java …"`: shell là PID 1, JVM là process con, và nhiều shell không chuyển SIGTERM cho con. Kubernetes gửi SIGTERM, JVM không nhận, hết grace period thì bị SIGKILL: không graceful shutdown. Dùng dạng exec `ENTRYPOINT ["java","-jar","app.jar"]`, hoặc `exec java …` trong script, hoặc một init nhỏ như `tini`.
::::

::::deep[Luồng tối thiểu: Dockerfile → image → container]
```dockerfile
FROM eclipse-temurin:25-jre
COPY target/app.jar /app/app.jar
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
```

```bash
docker build -t shop/order:1.4.0 .          # tạo image
docker run -d -p 8080:8080 shop/order:1.4.0  # chạy một container từ image
```

Image `openjdk` chính thức đã bị **ngừng cập nhật** từ 2022; dùng bản phân phối đang được bảo trì như **Eclipse Temurin**, Amazon Corretto hoặc image distroless. Bản này cho ý tưởng; Dockerfile production còn cần multi-stage build, user không phải root và layer riêng cho thư viện.
::::
