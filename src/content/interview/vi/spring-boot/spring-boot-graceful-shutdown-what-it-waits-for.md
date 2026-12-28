---
title: "Bật `server.shutdown=graceful` rồi, khi nhận SIGTERM Spring Boot chờ những gì, và việc nào vẫn bị cắt ngang?"
level: mid
access: pro
order: 550
subtopic: jobs-ops
tier: extended
tags: [graceful-shutdown, lifecycle, async, deploy]
posts: [graceful-shutdown-spring-boot-khong-rot-request, spring-boot-auto-configuration-va-vong-doi]
related: [zero-downtime-rolling-update-graceful-shutdown, kubernetes-readiness-liveness-probes, spring-scheduled-pitfalls-thread-pool, executorservice-thread-pool-basics]
quiz:
  question: "Spring Boot 3.2+, cấu hình mặc định. Lúc nhận SIGTERM, pool `@Async` có 1 task đang chạy và 50 task trong hàng đợi. Chuyện gì xảy ra?"
  options:
    - "Spring chờ cả 51 task chạy xong rồi mới tắt"
    - "Task đang chạy được chờ tới timeout của phase; task còn trong hàng đợi lúc huỷ bean bị bỏ"
    - "Cả 51 task bị ngắt ngay, vì graceful chỉ chờ HTTP request"
    - "Spring từ chối tắt cho tới khi hàng đợi `@Async` rỗng"
  answer: 1
  why: "Từ Spring 6.1 executor dừng theo một phase của lifecycle: task đang chạy được chờ tới timeout, sau đó bị ngắt và hàng đợi bị xoá. Muốn chạy nốt hàng đợi: `spring.task.execution.shutdown.await-termination=true` và một khoảng chờ."
  wrong:
    - "Mặc định chỉ task đang chạy được chờ. 50 task trong hàng đợi bị bỏ, trừ khi bật `await-termination`."
    - "Từ Spring 6.1, executor cũng dừng theo phase của lifecycle, nên task đang chạy được chờ chứ không bị ngắt ngay."
    - "Việc tắt luôn có giới hạn: hết `timeout-per-shutdown-phase` là Spring đi tiếp, không chờ hàng đợi rỗng."
---

## Trả lời ngắn

Web server ngừng nhận request mới, chờ request đang chạy tối đa `timeout-per-shutdown-phase` (30 giây). Từ Spring 6.1 (Boot 3.2), task `@Async`, `@Scheduled` đang chạy cũng được chờ, task trong hàng đợi bị bỏ.

```mermaid
flowchart TD
  S["SIGTERM"] --> R["Readiness: REFUSING_TRAFFIC"]
  R --> K["Listener Kafka dừng"]
  K --> W["Web server ngừng nhận,<br/>chờ request cũ ≤ 30 s"]
  W --> L["Executor:<br/>chờ việc đang chạy"]
  L --> B["Huỷ bean: xoá hàng đợi,<br/>đóng pool DB"]
  B --> E["JVM thoát"]
```

**3 ý phải nói:**

1. Request đang chạy được chờ.
2. Quá timeout thì vẫn bị cắt.
3. Task trong hàng đợi bị bỏ.

## 1. Thứ tự dừng: Kafka, web server, executor, rồi pool DB

Lúc SIGTERM tới, app đang xử lý hai request, còn cần 5 giây và 40 giây. Listener Kafka dừng trước, rồi web server ngừng nhận request mới. Request 5 giây trả lời bình thường, request 40 giây vượt mốc 30 giây nên bị cắt.

Tiếp theo, executor chờ task đang chạy. Pool DB đóng sau cùng, để các việc trên còn kết nối.

Từ Spring Boot 3.4, graceful là mặc định; bản cũ hơn phải tự bật.

## 2. Mức chờ mặc định của từng loại việc

| Việc | Mặc định | Cấu hình |
|---|---|---|
| HTTP request | chờ tới timeout | `server.shutdown=graceful` |
| `@Async` | chờ task đang chạy tới timeout; bỏ hàng đợi | `spring.task.execution.shutdown.await-termination=true` và `await-termination-period` để chạy nốt hàng đợi |
| `@Scheduled` | như `@Async` | `spring.task.scheduling.shutdown.await-termination=true` |
| `new Thread()` tự tạo | không được chờ | chuyển sang executor do Spring quản lý |

Việc không được phép mất thì lưu vào DB hoặc message broker.

## 3. Grace period của Kubernetes phải dài hơn tổng thời gian tắt

Kubernetes chờ `terminationGracePeriodSeconds`, mặc định 30 giây và tính cả `preStop`, rồi gửi SIGKILL. `preStop` 10 giây cộng graceful 30 giây là 40 giây, nên pod có thể bị giết giữa chừng (exit code 137). Cần đặt trên 40 giây, cộng thêm phần chờ executor.

## Câu hỏi nối tiếp

- **Request dài hơn timeout, như export 2 phút?** Chuyển sang job nền, client hỏi kết quả sau; đừng tăng timeout lên vài phút.
- **Kiểm chứng thế nào?** Bắn tải liên tục, gửi `kill -TERM`, số request lỗi phải bằng 0.
- **Bẫy:** Gửi email bằng `@Async` thì mỗi lần deploy có thể mất các email còn trong hàng đợi, dù đã bật graceful.
