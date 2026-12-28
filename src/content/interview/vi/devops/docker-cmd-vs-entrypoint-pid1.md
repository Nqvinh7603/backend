---
title: "CMD và ENTRYPOINT khác nhau thế nào? Vì sao dạng shell làm Spring Boot không tắt êm?"
level: junior
access: free
order: 350
subtopic: docker
tier: extended
tags: [docker, dockerfile, entrypoint, graceful-shutdown]
posts: [docker-cho-spring-boot]
related: [dockerfile-basics-instructions, dockerfile-spring-boot-best-practices, zero-downtime-rolling-update-graceful-shutdown]
quiz:
  question: "Dockerfile có `ENTRYPOINT java -jar app.jar` (không có ngoặc vuông). Chạy `docker stop` thì sao?"
  options:
    - "JVM nhận SIGTERM ngay và tắt êm như bình thường"
    - "Docker tự đổi sang dạng exec nên không có khác biệt gì"
    - "Shell là PID 1, không chuyển SIGTERM; sau 10 giây JVM bị SIGKILL"
    - "Container không start được vì dạng shell bị cấm với ENTRYPOINT"
  answer: 2
  why: "Dạng shell chạy qua `/bin/sh -c`, nên shell là PID 1 và không chuyển tín hiệu cho JVM. Hết thời gian chờ, Docker giết bằng SIGKILL, request đang chạy bị cắt."
  wrong:
    - "SIGTERM tới PID 1, mà PID 1 ở đây là `/bin/sh`. Shell không chuyển tiếp nên JVM không nhận được."
    - "Docker giữ nguyên cách viết: không có ngoặc vuông thì lệnh chạy qua `/bin/sh -c`."
    - "Dạng shell hợp lệ với ENTRYPOINT và container vẫn start bình thường. Vấn đề chỉ lộ ra lúc tắt."
---

## Trả lời ngắn

ENTRYPOINT là chương trình chính, CMD là tham số mặc định. Viết dạng exec (mảng JSON) để JVM là PID 1 và nhận tín hiệu tắt.

| | `docker run img` | `docker run img --debug` |
| --- | --- | --- |
| Chỉ `CMD ["java","-jar","app.jar"]` | chạy app | thay cả lệnh bằng `--debug`, lỗi |
| `ENTRYPOINT ["java","-jar","app.jar"]` | chạy app | app nhận thêm `--debug` |

**3 ý phải nói:**

1. ENTRYPOINT là lệnh, CMD là tham số.
2. Dạng shell: JVM không nhận SIGTERM.
3. Script khởi động gọi `exec java`.

## 1. Dạng shell đặt `/bin/sh` làm PID 1

Gõ `docker stop` mà phải đợi đúng 10 giây container mới tắt, log không có dòng nào về shutdown: hãy mở Dockerfile xem ENTRYPOINT có ngoặc vuông không.

```dockerfile
# dạng shell: /bin/sh -c ..., sh là PID 1
ENTRYPOINT java -jar app.jar
# dạng exec: java là PID 1 (viết comment cùng dòng là thành dạng shell)
ENTRYPOINT ["java", "-jar", "app.jar"]
```

Docker gửi tín hiệu tắt SIGTERM cho PID 1. Ở dạng shell, PID 1 là `sh`, và nó không chuyển tín hiệu cho tiến trình java.

## 2. Hết thời gian chờ, SIGKILL cắt request đang chạy

JVM không biết mình sắp bị tắt nên Spring Boot không chạy graceful shutdown. Docker chờ 10 giây, Kubernetes mặc định 30 giây, rồi gửi SIGKILL. Request đang xử lý bị cắt giữa chừng, container kết thúc với exit code 137, và lần deploy nào cũng mất đủ thời gian chờ đó.

## 3. Script khởi động cần `exec java` ở dòng cuối

Có lúc phải đọc biến môi trường trước khi chạy app nên cần script. Khi đó `exec` cho java thay chỗ shell, giữ nguyên PID 1:

```sh
#!/bin/sh
export JAVA_OPTS="-XX:MaxRAMPercentage=75"
exec java $JAVA_OPTS -jar /app/app.jar   # exec: java thành PID 1
```

Trong Dockerfile vẫn gọi script bằng dạng exec: `ENTRYPOINT ["/app/start.sh"]`.

## Câu hỏi nối tiếp

- **Ghi đè ENTRYPOINT lúc chạy thế nào?** `docker run --entrypoint sh img`. Còn ENTRYPOINT dạng shell thì bỏ qua cả `CMD` lẫn tham số của `docker run`.
- **Image nào cũng bị vậy sao?** Tuỳ shell trong image. Thử với `eclipse-temurin:25-jre` thì `sh` vẫn là PID 1, còn bản `-alpine` thì shell tự nhường chỗ.
- **Bẫy:** Đặt `server.shutdown=graceful` rồi yên tâm. Tín hiệu không tới JVM thì cấu hình đó không bao giờ chạy.
