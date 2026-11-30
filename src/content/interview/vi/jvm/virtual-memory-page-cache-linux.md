---
title: "Bộ nhớ ảo, page fault và page cache là gì? free báo còn ít RAM có đáng lo không?"
level: junior
access: pro
order: 110
subtopic: os-under-jvm
tags: [virtual-memory, page-cache, linux]
posts: [bo-nho-ao-page-cache-va-jvm, io-model-epoll-va-file-descriptor]
related: [jvm-rss-vs-xmx-kubernetes-memory, file-descriptor-too-many-open-files]
---

## Trả lời ngắn

**Bộ nhớ ảo** cho mỗi process một **không gian địa chỉ riêng, liên tục**; MMU dịch địa chỉ ảo sang trang vật lý (thường 4 KB) qua page table. **Page fault** xảy ra khi chạm trang chưa được ánh xạ: **minor** chỉ gắn trang có sẵn trong RAM, **major** phải đọc đĩa nên chậm hàng nghìn lần. Linux dùng RAM trống làm **page cache** cho file, nên cột `free` thấp là bình thường; **hãy nhìn cột `available`**.

## 1. Bộ nhớ ảo giúp gì?

- **Cô lập process**: process này không đọc được bộ nhớ process kia.
- **Cấp phát lười**: trang chỉ thật sự có khi được chạm lần đầu.
- **Dùng chung trang**: thư viện, file mmap.

## 2. `free` báo còn ít RAM có đáng lo không?

```text
$ free -h
        total   used   free   buff/cache   available
Mem:     31Gi   12Gi  0.6Gi        18Gi        18Gi
```

18 GiB đang làm cache nhưng kernel **thu hồi ngay khi process cần**. Đáng lo khi:
- `available` thấp;
- `si/so` trong `vmstat` khác 0 (đang swap);
- major fault tăng mạnh.

## 3. Vì sao PostgreSQL và Kafka không chiếm hết RAM?

Mọi `read`/`write` file thông thường đi qua page cache.

- **PostgreSQL**: `shared_buffers` khoảng 25% RAM, phần còn lại dựa vào page cache của OS.
- **Kafka**: gần như không cache trong heap; ghi tuần tự vào log, để page cache phục vụ consumer đọc phần mới (thêm `sendfile` zero-copy).
- **Cache trong heap Java** thì bị GC quét, nhân đôi với page cache, và mất khi restart.

## 4. `write()` thành công rồi mất điện thì sao?

`write()` trả về khi dữ liệu **mới vào page cache** (dirty page), chưa xuống đĩa. Mất điện là mất.

- **Muốn bền**: `fsync`/`fdatasync` (Java: `FileChannel.force(true)`).
- **Database** fsync WAL khi commit.
- **Kafka** dựa vào replication thay vì fsync mỗi message.

## 5. Swap ảnh hưởng JVM thế nào?

GC duyệt toàn heap; trang heap bị swap ra đĩa thì mỗi lần GC gây hàng loạt major fault, **pause từ mili giây thành giây**. Server Java nên tắt swap hoặc đặt `vm.swappiness` thấp; Kubernetes mặc định không dùng swap.

## Tóm tắt

- Bộ nhớ ảo: cô lập, cấp phát lười, dùng chung trang.
- Minor fault rẻ; major fault đọc đĩa, rất đắt.
- Xem `available`, không xem `free`.
- `write()` chưa bền tới khi `fsync`.
- JVM và swap không hợp nhau.

## Câu hỏi nối tiếp

- **Vì sao process cấp phát 10 GB mà RSS chỉ 1 GB?** Cấp phát lười: trang chỉ có khi được chạm tới lần đầu.
- **Tránh page fault lúc chạy cho JVM?** `-XX:+AlwaysPreTouch` chạm trước toàn bộ heap lúc khởi động.
- **Theo dõi bằng gì?** `vmstat 1`, `sar -B`, `/proc/<pid>/status`.
- **Bẫy:** "RAM trống là RAM tốt." RAM không dùng làm cache là RAM lãng phí.
