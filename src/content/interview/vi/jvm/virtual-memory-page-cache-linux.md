---
title: "Bộ nhớ ảo, page fault và page cache là gì? free báo còn ít RAM có đáng lo không?"
level: junior
access: pro
order: 10
tags: [virtual-memory, page-cache, linux]
posts: [bo-nho-ao-page-cache-va-jvm, io-model-epoll-va-file-descriptor]
related: [jvm-rss-vs-xmx-kubernetes-memory, file-descriptor-too-many-open-files]
---

## Trả lời ngắn

Bộ nhớ ảo cho mỗi process một không gian địa chỉ riêng, liên tục; MMU dịch địa chỉ ảo sang trang vật lý (thường 4 KB) qua page table. Nó giúp cô lập process, cho phép cấp phát lười và dùng chung trang (thư viện, file mmap). Page fault xảy ra khi truy cập trang chưa được ánh xạ: minor fault chỉ cần gắn trang có sẵn trong RAM, major fault phải đọc từ đĩa nên chậm hàng nghìn lần. Linux dùng RAM trống làm page cache cho file, nên `free` báo cột `free` thấp là bình thường; hãy nhìn cột `available`.

## Giải thích sâu

```text
$ free -h
        total   used   free   buff/cache   available
Mem:     31Gi   12Gi  0.6Gi        18Gi        18Gi
```
18 GiB đang làm cache nhưng kernel thu hồi được ngay khi process cần, nên `available` mới là con số đáng theo dõi. Đáng lo khi `available` thấp, `si/so` trong `vmstat` khác 0 (đang swap) hoặc major fault tăng mạnh.

### Page cache, vì sao PostgreSQL và Kafka không chiếm hết RAM
Mọi `read`/`write` file thông thường đi qua page cache. PostgreSQL chỉ đặt `shared_buffers` khoảng 25% RAM và dựa vào page cache của OS cho phần còn lại; Kafka gần như không cache trong heap, ghi tuần tự vào log và để page cache phục vụ consumer đọc phần mới (thậm chí `sendfile` zero-copy). Cache trong heap Java sẽ bị GC quét, bị nhân đôi với page cache, và mất khi restart.

### write() thành công rồi mất điện
`write()` trả về khi dữ liệu mới vào page cache (dirty page), chưa xuống đĩa. Mất điện là mất. Muốn bền phải `fsync`/`fdatasync` (Java: `FileChannel.force(true)`), đó là lý do database fsync WAL khi commit, còn Kafka dựa vào replication thay vì fsync mỗi message.

### Swap và JVM
GC duyệt toàn heap; nếu trang heap bị swap ra đĩa, mỗi lần GC gây hàng loạt major fault, pause từ mili giây thành giây. Server Java nên tắt swap hoặc đặt `vm.swappiness` thấp, và Kubernetes mặc định không dùng swap.

## Mẹo trả lời / Câu hỏi nối tiếp

- Nối tiếp: "Vì sao process cấp phát 10 GB mà RSS chỉ 1 GB?" → cấp phát lười, trang chỉ có khi được chạm tới lần đầu.
- Ghi điểm: nhắc `-XX:+AlwaysPreTouch` để chạm trước toàn bộ heap, tránh page fault lúc chạy.
- Theo dõi bằng `vmstat 1`, `sar -B`, `/proc/<pid>/status`.
- **Hiểu lầm thường gặp:** RAM trống là RAM tốt. RAM không dùng làm cache là RAM lãng phí.
