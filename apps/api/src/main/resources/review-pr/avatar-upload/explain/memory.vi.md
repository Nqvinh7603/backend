# Đọc cả file 50MB vào heap

Tomcat đã ghi part upload ra file tạm trên disk, nhưng `file.getBytes()` đọc lại toàn bộ vào một mảng `byte[]` trên heap. Với giới hạn mới 50MB, 40 người upload cùng lúc (hoặc một script gửi liên tục) là 2GB heap chỉ cho mảng byte, trên một JVM heap 1GB: `OutOfMemoryError` làm chết mọi request khác của service. Ảnh đại diện hiển thị cỡ 256x256, không cần nhận file 50MB.

Sửa: hạ `max-file-size` xuống cỡ 2–5MB cho endpoint này và ghi file theo stream (`file.transferTo(target)` hoặc `Files.copy(file.getInputStream(), target)`) thay vì `getBytes()`. Nếu cần ảnh nhỏ, resize trong một job riêng có giới hạn đồng thời.
