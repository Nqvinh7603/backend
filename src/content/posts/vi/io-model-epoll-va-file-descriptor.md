---
title: "I/O model: blocking, non-blocking, epoll và file descriptor"
description: "I/O chạy thế nào từ system call tới DMA và interrupt, bốn nhóm nút thắt và cách đo, năm mô hình I/O của Unix, select/poll/epoll, Java NIO, Tomcat, Netty, virtual thread, I/O tuần tự và ngẫu nhiên, fsync, và lỗi Too many open files."
date: 2026-11-18
area: system-design
level: senior
kind: concept
series: backend-advanced
tags: [io-model, epoll, file-descriptor, java-nio, page-cache, c10k]
---

> Cụm bài **Hệ điều hành cho backend**: [1. Kernel, process và thread](/posts/he-dieu-hanh-kernel-process-thread) · [2. Bộ nhớ ảo và page cache](/posts/bo-nho-ao-page-cache-va-jvm) · **3. I/O model và epoll** · [4. File system và shell](/posts/linux-file-system-va-shell)

Phần lớn thời gian của một request backend là chờ: chờ database, Redis, API khác, đĩa. Cách chương trình chờ quyết định server chịu được 200 hay 50.000 kết nối. Bài này đi từ một thao tác I/O, các nhóm nút thắt, năm mô hình I/O của Unix, `epoll` dưới Tomcat, Netty và virtual thread, tới đĩa và file descriptor. Nên đọc trước [phần 1](/posts/he-dieu-hanh-kernel-process-thread) (system call, context switch) và [phần 2](/posts/bo-nho-ao-page-cache-va-jvm) (page cache).

## 1. I/O đi qua những tầng nào

**I/O** là chuyển dữ liệu giữa máy và bên ngoài: đĩa, mạng, thiết bị ngoại vi. Đọc ghi RAM **không** phải I/O: CPU truy cập RAM trực tiếp, không cần nhờ kernel. Một lệnh đọc đi qua sáu bước:

1. Ứng dụng cần dữ liệu, ví dụ `in.read(buf)`.
2. Thư viện gọi system call (`read`, `recv`), CPU chuyển sang kernel mode.
3. Kernel ra lệnh cho thiết bị qua driver.
4. Dữ liệu được chuyển vào RAM. Với **DMA** (Direct Memory Access), bộ điều khiển thiết bị tự chép, CPU không phải chép từng byte.
5. Xong việc, thiết bị báo CPU bằng **interrupt**; kernel đánh thức thread đang chờ.
6. Kernel chép dữ liệu từ buffer kernel sang buffer ứng dụng, system call trả về.

```mermaid
sequenceDiagram
    participant App as Thread ứng dụng
    participant K as Kernel
    participant D as Thiết bị
    App->>K: read() - vào kernel mode
    K->>D: ra lệnh qua driver
    Note over App,K: thread chờ, CPU chạy việc khác
    D-->>K: DMA chép vào RAM rồi gửi interrupt
    K-->>App: chép sang buffer app, read() trả về
```

Hai chi phí lộ ra ngay: chuyển user/kernel (dưới một tới vài microsecond mỗi system call) và **thời gian chờ thiết bị**, lớn hơn hàng nghìn lần: đọc ngẫu nhiên HDD 5–10 ms, round-trip trong datacenter 0,1–0,5 ms. Câu hỏi của cả bài: **trong lúc chờ, thread của bạn làm gì?**

## 2. Bốn nhóm nút thắt và cách đo

| Nhóm | Nguyên nhân hay gặp | Đo bằng (Linux) |
|---|---|---|
| CPU | tính toán nặng, GC, quá nhiều context switch | `top`, `vmstat 1` (cột `r`, `cs`), `pidstat -w 1` |
| Memory | thiếu RAM, swap | `free -m`, `vmstat 1` (`si`, `so`), `dmesg` tìm OOM killer |
| Disk | IOPS, I/O ngẫu nhiên, phân mảnh | `iostat -x 1` (`r_await`, `w_await`, `aqu-sz`) |
| Network | băng thông, mô hình I/O, kết nối | `ss -s`, `ss -tan`, `sar -n DEV 1`, `nstat` (retransmit) |

:::pitfall[`%wa` (iowait) cao không có nghĩa CPU đang bận]{level=mid}
Trong `top`/`vmstat`, `wa` là phần trăm thời gian CPU **rảnh** trong khi có I/O đang chờ. Nó nói "có ai đó chờ đĩa", không nói CPU đã hết. Tương tự, `%util` của `iostat` gần 100% trên SSD/NVMe chưa chắc là bão hoà vì thiết bị xử lý nhiều request song song; hãy nhìn `await` và `aqu-sz`.
:::

Với JVM thêm thread dump (`jcmd <pid> Thread.print`): 180/200 thread đứng ở `NioSocketImpl.read` là đang chờ dependency.

## 3. Năm mô hình I/O của Unix

Một lần đọc mạng có **hai pha**: (1) chờ dữ liệu tới buffer socket trong kernel, (2) chép dữ liệu sang buffer ứng dụng.

| Mô hình | Pha 1: chờ dữ liệu | Pha 2: chép | Ví dụ |
|---|---|---|---|
| Blocking | chặn | chặn | `InputStream.read()`, JDBC |
| Non-blocking | trả về ngay `EAGAIN`, tự hỏi lại | chặn (ngắn) | socket `O_NONBLOCK` |
| Multiplexing | chặn ở `select`/`poll`/`epoll_wait` cho **nhiều** fd | chặn (ngắn) | Java NIO, Netty, Nginx, Redis |
| Signal-driven | kernel gửi `SIGIO` | chặn (ngắn) | hiếm dùng |
| Asynchronous | không chặn | không chặn, kernel chép xong mới báo | `io_uring`, Windows IOCP |

Bốn mô hình đầu đều là **synchronous** theo POSIX: lúc chép dữ liệu thread vẫn đứng chờ. Slide vẽ "synchronous non-blocking" và "asynchronous"; cần tách bạch: **non-blocking** là call trả về ngay, có thể với "chưa có gì"; **asynchronous** là kết quả tới sau qua callback hoặc completion queue.

:::tradeoff[Blocking, event loop, async I/O hay virtual thread]{level=senior}
- **Blocking, một thread một kết nối**: code tuần tự, dễ debug, stack trace có nghĩa; mỗi kết nối đang chờ giữ một platform thread (~1 MB stack ảo, context switch), vài nghìn là trần.
- **Non-blocking + multiplexing (event loop)**: vài thread phục vụ hàng chục nghìn kết nối; đổi lại code callback/reactive khó đọc, và một lệnh chặn lỡ tay làm đứng cả loop.
- **Async thật (io_uring, IOCP)**: ít system call nhất, hợp storage engine và proxy; JDK chưa dùng io_uring.
- **Virtual thread (Java 21)**: code blocking, runtime chạy trên multiplexing. Với service CRUD gọi DB và HTTP, thường là lựa chọn cân bằng nhất hiện nay.
:::

## 4. Hai đoạn code Java trong slide

Slide minh hoạ blocking I/O bằng vòng đọc `FileInputStream`:

```java
while ((content = fis.read()) != -1) {
    System.out.print((char) content);
}
```

Đúng là blocking, nhưng còn một lỗi lớn hơn: `FileInputStream.read()` không có buffer, **mỗi byte là một system call**. Thêm nữa: ép byte sang `char` sai với UTF-8, và không dùng try-with-resources. Bài tập 1 đo con số cụ thể.

:::pitfall[`InputStream.read()` không buffer là một system call cho mỗi byte]{level=mid}
`FileInputStream.read()` và `read()` trên socket stream không có buffer phía Java: mỗi lần gọi là một lần vào kernel. Đọc file 20 MB kiểu này mất khoảng 7 giây dù file đã nằm trong page cache, đọc theo khối 64 KB mất khoảng 10 ms. Luôn bọc bằng `BufferedInputStream`/`BufferedReader`, hoặc dùng `Files.readAllBytes`, `Files.newBufferedReader`, `transferTo`. Ghi cũng vậy: `OutputStream.write(int)` không buffer.
:::

Slide minh hoạ non-blocking I/O bằng `AsynchronousFileChannel`:

```java
Future<Integer> result = fileChannel.read(buffer, 0);
while (!result.isDone()) {
    System.out.println("Doing something else while reading...");
}
```

Ba điều cần sửa. Đây là **async API trả về `Future`**, không phải non-blocking. Vòng `while` là **busy-wait**: đốt trọn một core và in hàng nghìn dòng (mỗi dòng lại một system call); có việc thì làm việc đó rồi gọi `result.get()`, hoặc dùng `CompletionHandler`. Và trên Linux, macOS, `AsynchronousFileChannel` được **giả lập** bằng thread pool chạy `pread` blocking; chỉ Windows dùng I/O overlapped thật.

:::pitfall[File thường không có non-blocking I/O trên Linux]{level=senior}
`O_NONBLOCK` không có tác dụng với file thường: `read()` vẫn chặn nếu dữ liệu chưa có trong page cache. `select`/`poll` luôn báo file thường là sẵn sàng, còn `epoll_ctl` từ chối nó với `EPERM`; vì thế Java NIO `Selector` không nhận `FileChannel`. Non-blocking I/O là chuyện của **mạng**.
:::

## 5. Một server phục vụ được bao nhiêu kết nối?

**File descriptor.** Mỗi socket là một fd. Soft limit `ulimit -n` hay là 1024 trong shell; service systemd lấy theo `LimitNOFILE`; container theo cấu hình runtime, thường rất cao; toàn hệ thống có `fs.file-max`, `fs.nr_open`. HotSpot mặc định nâng soft limit lên bằng hard limit khi khởi động (`-XX:+MaxFDLimit`), nên với JVM con số đáng nhìn thường là hard limit.

**Bộ nhớ.** Mỗi kết nối TCP có buffer trong kernel (`tcp_rmem`/`tcp_wmem`, tự co giãn) cộng buffer ứng dụng; kết nối rảnh tốn vài tới vài chục KB. C10K (mười nghìn kết nối) đã là chuyện cũ.

**Mô hình threading** mới là trần thật của Java truyền thống. "Một kết nối, một thread" bắt thread vừa chờ I/O, vừa parse, vừa chạy logic; tạo huỷ thread liên tục thì tốn, nên dùng pool; nhưng pool 200 thread nghĩa là tối đa 200 request chờ cùng lúc, request thứ 201 xếp hàng dù CPU rảnh.

:::pitfall[Ephemeral port giới hạn phía client, không giới hạn server]{level=senior}
Kết nối TCP định danh bằng bộ bốn (IP nguồn, port nguồn, IP đích, port đích), nên server nghe ở 8080 nhận được hàng triệu kết nối từ các client khác nhau. Giới hạn port chỉ cắn **phía gọi ra**: kết nối tới **cùng một** IP:port đích chỉ có khoảng 28.000 port nguồn (`ip_local_port_range` mặc định 32768–60999), và mỗi kết nối đóng chủ động giữ port ở TIME_WAIT 60 giây. Triệu chứng: `Cannot assign requested address`; chữa bằng keep-alive và pool.
:::

## 6. select, poll và epoll

Ý tưởng multiplexing: **một thread hỏi kernel "trong N socket này, cái nào có dữ liệu?"** rồi chỉ xử lý những cái sẵn sàng.

- **`select`**: bitmap fd (`FD_SETSIZE` = 1024), mỗi lần gọi chép cả tập vào kernel, kernel và ứng dụng đều duyệt N fd: O(N).
- **`poll`**: bỏ giới hạn 1024, vẫn O(N) mỗi lần.
- **`epoll`** tách đăng ký khỏi chờ. `epoll_create1` tạo đối tượng epoll (cũng là một fd). `epoll_ctl` thêm/bỏ socket khỏi **tập quan tâm**, lưu trong cây đỏ đen, một lần cho mỗi kết nối. Khi có dữ liệu, callback của kernel đưa socket vào **ready list**. `epoll_wait` chỉ chép ready list ra: chi phí theo số fd **sẵn sàng**, không theo tổng số fd.

```mermaid
flowchart LR
    B[epoll_ctl ADD socket] --> T[Interest set - cây đỏ đen]
    N[NIC nhận gói tin] -->|callback| R[Ready list]
    T -.-> R
    R -->|epoll_wait| L[Event loop xử lý fd sẵn sàng]
```

macOS/BSD có `kqueue` tương đương; Windows có IOCP (mô hình completion).

:::til[Java NIO `Selector` chính là epoll trên Linux]{level=mid}
`Selector.open()` chọn implementation theo hệ điều hành: `EPollSelectorImpl` trên Linux, `KQueueSelectorImpl` trên macOS (bài tập 2 in đúng tên lớp này), `WEPollSelectorImpl` trên Windows. `register(selector, OP_READ)` tương ứng `epoll_ctl(ADD)`, `select()` tương ứng `epoll_wait`. NIO dùng chế độ level-triggered; Netty có transport native `EpollEventLoopGroup` dùng edge-triggered.
:::

:::tradeoff[epoll level-triggered hay edge-triggered]{level=senior}
- **Level-triggered (LT, mặc định)**: báo fd chừng nào còn dữ liệu chưa đọc, đọc thiếu thì lần sau được báo lại; đổi lại có thể bị báo nhiều lần, thêm system call khi tải cao.
- **Edge-triggered (ET, `EPOLLET`)**: chỉ báo khi có dữ liệu mới, ít đánh thức hơn, hợp event loop tối ưu kỹ (Nginx, Netty native); bắt buộc socket non-blocking và đọc/ghi tới `EAGAIN`, nếu không phần còn lại nằm im và kết nối "treo" mà không có lỗi nào được log.
- Nếu không tự viết event loop: dùng thư viện và để nó chọn.
:::

## 7. Từ epoll tới Tomcat, Netty và virtual thread

**Tomcat NIO connector** (mặc định của Spring Boot): thread **Acceptor** nhận kết nối, thread **Poller** giữ `Selector` cho mọi kết nối mở (kể cả keep-alive đang rảnh), và khi có request thì giao cho **worker pool** (`server.tomcat.threads.max`, mặc định 200) chạy servlet kiểu blocking. Tomcat giữ được 8.192 kết nối (`max-connections`) nhưng chỉ xử lý 200 request **đồng thời**.

**Netty** (nền của WebFlux, gRPC Java): vài **event loop**, mỗi cái một thread với một Selector, phục vụ hàng nghìn channel. Handler chạy trên thread event loop, nên luật số một là không bao giờ chặn nó.

:::pitfall[Một lệnh chặn trong event loop làm đứng hàng nghìn kết nối]{level=senior}
Trong Netty hay WebFlux, mỗi event loop thread phục vụ rất nhiều kết nối. Gọi JDBC, `Thread.sleep`, `block()` của Reactor hay đọc file lớn trong handler sẽ chặn thread đó và **mọi** kết nối gắn với loop đứng theo. Triệu chứng: p99 tăng vọt trong khi CPU thấp. Sửa bằng cách đẩy việc chặn sang `Schedulers.boundedElastic()` hoặc dùng driver non-blocking (R2DBC); BlockHound bắt lỗi này trong test.
:::

**Virtual thread** (Java 21) giữ code blocking, để runtime lo multiplexing. Khi virtual thread đọc socket chưa có dữ liệu, JDK đặt socket non-blocking, đăng ký fd với một **poller** nội bộ (trên Linux là epoll), **park** virtual thread và trả carrier thread cho scheduler. Khi epoll báo sẵn sàng, poller unpark và virtual thread chạy tiếp trên carrier bất kỳ. Chi tiết pinning ở bài [ExecutorService và virtual thread](/posts/executorservice-va-virtual-thread). Hai ngoại lệ: file I/O không non-blocking nên chiếm carrier (scheduler bù bằng carrier tạm), và ở Java 21 I/O bên trong `synchronized` gây pinning (sửa ở Java 24, JEP 491).

```properties
# Spring Boot 3.2+: worker của Tomcat chạy trên virtual thread
spring.threads.virtual.enabled=true
```

Trần 200 worker biến mất nhưng dời sang connection pool (HikariCP mặc định 10): back-pressure đúng chỗ, miễn là có timeout khi lấy kết nối.

## 8. Đĩa: tuần tự, ngẫu nhiên, page cache và fsync

Slide nói "đĩa chậm" là hiểu lầm và tuần tự nhanh hơn ngẫu nhiên khoảng 3–4 lần. Ý đầu đúng một nửa, con số sau sai khá xa.

| Thiết bị | Đọc ngẫu nhiên 4 KB | Đọc tuần tự |
|---|---|---|
| HDD 7.200 rpm | ~100–200 IOPS (~0,5–1 MB/s) | ~150–250 MB/s |
| SATA SSD | ~50–100 nghìn IOPS (queue sâu) | ~500 MB/s |
| NVMe SSD | hàng trăm nghìn IOPS (queue sâu); ~10–20 nghìn ở queue depth 1 | 3–7 GB/s |

Tuần tự vẫn thắng cả trên SSD (ít request hơn, có readahead), nên Kafka, WAL của PostgreSQL, redo log InnoDB và LSM-tree đều chỉ append (xem [Vì sao Kafka nhanh](/posts/kafka-vi-sao-nhanh-va-ben)).

:::pitfall[Sequential nhanh hơn random "3–4 lần" là con số sai]{level=mid}
Trên HDD, đọc ngẫu nhiên 4 KB chỉ được khoảng 100–200 IOPS (vài trăm KB/s), đọc tuần tự được 150–250 MB/s: chênh hàng trăm lần, vì mỗi lần ngẫu nhiên phải chờ đầu đọc di chuyển và đĩa quay. Trên NVMe chênh lệch nhỏ hơn khi có nhiều request song song, nhưng đọc ngẫu nhiên từng cái một vẫn chậm hơn tuần tự hàng chục lần. Kết luận: ghi nhiều thì append tuần tự.
:::

**Đường đọc** đi qua page cache: trúng thì chỉ là chép bộ nhớ. **Đường ghi**: `write()` chỉ chép vào page cache, đánh dấu dirty và trả về; kernel flush sau (khoảng 30 giây, hoặc khi tỉ lệ trang dirty vượt `vm.dirty_background_ratio`). Mất điện trước lúc đó là mất dữ liệu "đã ghi thành công". Muốn bền phải **`fsync`** (Java: `FileChannel.force(true)`, hoặc mở với `StandardOpenOption.DSYNC`), tốn từ dưới 1 ms (NVMe có tụ bảo vệ) tới hàng chục ms (HDD), nên database gom nhiều transaction vào một lần fsync (**group commit**).

:::tradeoff[fsync mỗi lần ghi hay để kernel tự flush]{level=senior}
- **fsync mỗi commit** (InnoDB `innodb_flush_log_at_trx_commit=1`): không mất transaction đã commit; throughput bị độ trễ fsync giới hạn, gỡ bằng group commit.
- **fsync mỗi giây** (InnoDB `=2`, Redis `appendfsync everysec`): nhanh hơn nhiều, có thể mất khoảng một giây dữ liệu.
- **Không fsync, dựa vào replication** (Kafka mặc định): bền nhờ nhiều máy, chỉ an toàn khi các replica không sập cùng lúc.
:::

:::pitfall[fsync báo lỗi một lần, lần thử lại có thể "thành công" giả]{level=senior}
Năm 2018 PostgreSQL phát hiện ("fsyncgate"): khi `fsync` lỗi vì thiết bị, Linux có thể đánh dấu các trang dirty là sạch và xoá trạng thái lỗi, nên lần `fsync` thử lại trả về thành công dù dữ liệu chưa xuống đĩa. PostgreSQL từ đó chuyển sang PANIC rồi phục hồi từ WAL thay vì thử lại. Với dữ liệu quan trọng, đừng retry fsync rồi coi như xong.
:::

## 9. File descriptor và "Too many open files"

Trong Linux mọi thứ là file: file thường, socket, pipe, thiết bị, cả đối tượng epoll. Mở một thứ như vậy, kernel trả về **file descriptor**, một số nguyên là chỉ số trong bảng fd của process (0, 1, 2 là stdin, stdout, stderr). Xem fd đang mở ở `/proc/<pid>/fd` hoặc `lsof -p <pid>`; inode và link ở [phần 4](/posts/linux-file-system-va-shell). `Too many open files` (`EMFILE`) có hai nguyên nhân rất khác nhau: limit quá thấp so với tải thật, hoặc **rò rỉ fd**.

:::pitfall[Tăng ulimit không chữa được rò rỉ file descriptor]{level=mid}
Nếu số fd của process (`ls /proc/<pid>/fd | wc -l`) tăng đều dù tải không đổi thì đó là rò rỉ, và tăng limit từ 1.024 lên 65.536 chỉ dời ngày sập. Tìm nguồn bằng `lsof -p <pid>` nhóm theo loại và đường dẫn; thủ phạm hay gặp là stream ngoài try-with-resources, `Files.lines()`/`Files.list()` không đóng (chúng giữ fd tới khi stream được close), và HTTP response body không đóng. Theo dõi metric `process.files.open` của Micrometer, cảnh báo khi vượt 80% `process.files.max`.
:::

## Bài tập

Chạy bằng JDK 21 trên macOS, trong thư mục tạm ngoài repo.

### Bài 1: Đọc file có buffer và không buffer

Đề: tạo file ~20 MB, đọc theo ba cách (từng byte không buffer, từng byte qua `BufferedInputStream`, theo khối 64 KB), so thời gian và giải thích.

```java
static long unbuffered(Path file) throws IOException {
    long sum = 0;
    try (InputStream in = new FileInputStream(file.toFile())) {
        int b;
        while ((b = in.read()) != -1) sum += b;          // 1 system call mỗi byte
    }
    return sum;
}

static long chunked(Path file) throws IOException {
    long sum = 0;
    byte[] chunk = new byte[64 * 1024];
    try (InputStream in = Files.newInputStream(file)) {
        for (int n; (n = in.read(chunk)) != -1; )
            for (int i = 0; i < n; i++) sum += chunk[i] & 0xff;
    }
    return sum;
}
```

Bản thứ hai giống `unbuffered` nhưng bọc `new BufferedInputStream(..., 64 * 1024)`. `main` tạo file bằng `new Random(42).nextBytes(...)`, chạy mỗi cách hai vòng, đo bằng `System.nanoTime()`. Kết quả (checksum giống nhau): không buffer 7.244 và 7.523 ms; `BufferedInputStream` 104 và 102 ms; đọc khối 9 và 8 ms. Chênh lệch đến từ số system call (20 triệu so với ~320), không phải đĩa. Bản `BufferedInputStream` vẫn chậm hơn bản đọc khối vì mỗi byte vẫn qua một lời gọi method có khoá bên trong. Benchmark nghiêm túc nên dùng JMH; ở đây chênh lệch đủ lớn để không cần.

### Bài 2: Echo server một thread bằng NIO Selector

Đề: server echo dùng **một** thread phục vụ nhiều kết nối, thử với 200 client đồng thời.

```java
public class EchoServer {
    public static void main(String[] args) throws IOException {
        try (Selector selector = Selector.open();
             ServerSocketChannel server = ServerSocketChannel.open()) {
            server.bind(new InetSocketAddress("127.0.0.1", 9090));
            server.configureBlocking(false);                 // bắt buộc trước khi register
            server.register(selector, SelectionKey.OP_ACCEPT);
            System.out.println("selector = " + selector.getClass().getSimpleName());
            while (true) {
                selector.select();                           // epoll_wait hoặc kevent
                Iterator<SelectionKey> it = selector.selectedKeys().iterator();
                while (it.hasNext()) {
                    SelectionKey key = it.next();
                    it.remove();                             // quên dòng này thì key cũ bị xử lý lại
                    if (key.isAcceptable()) {
                        SocketChannel c = server.accept();
                        c.configureBlocking(false);
                        c.register(selector, SelectionKey.OP_READ, ByteBuffer.allocate(1024));
                    } else if (key.isReadable()) {
                        echo(key);                           // bản đầy đủ: catch IOException, cancel key, đóng channel
                    }
                }
            }
        }
    }

    static void echo(SelectionKey key) throws IOException {
        SocketChannel c = (SocketChannel) key.channel();
        ByteBuffer buf = (ByteBuffer) key.attachment();
        if (c.read(buf) == -1) { key.cancel(); c.close(); return; }   // client đã đóng
        buf.flip();
        c.write(buf);                                        // demo: giả sử ghi hết một lần
        buf.compact();
    }
}
```

Client mở 200 socket cùng lúc, gửi `hello-i` trên từng cái và đọc lại: `200/200 echoed correctly by one server thread`; `printf 'ping\n' | nc -w 1 127.0.0.1 9090` trả về `ping`. Trên macOS chương trình in `KQueueSelectorImpl`, trên Linux sẽ là `EPollSelectorImpl`.

Chỗ đã đơn giản hoá: `write` có thể không ghi hết khi buffer gửi đầy (phải giữ phần dư và đăng ký `OP_WRITE`), và xử lý nặng phải ra khỏi thread selector. Netty làm hộ những thứ này.

### Bài 3: Tạo và chẩn đoán rò rỉ file descriptor

Đề: viết code rò fd, chạy với limit thấp, chẩn đoán bằng công cụ hệ điều hành.

```java
static final List<Object> keepAlive = new ArrayList<>();    // giả lập reader bị giữ, không bao giờ close

static String readFirstLineLeaky(Path p) throws IOException {
    BufferedReader r = Files.newBufferedReader(p);          // BUG: không có try-with-resources
    keepAlive.add(r);
    return r.readLine();
}
// main: gọi readFirstLineLeaky trong vòng lặp vô hạn, bắt IOException, in số lần đọc rồi sleep 10 giây
```

Chạy với `ulimit -n 1024` và `java -XX:-MaxFDLimit` (để JVM không tự nâng soft limit):

```text
failed after 1020 reads: java.nio.file.FileSystemException: config.txt: Too many open files
$ lsof -p <pid> | awk 'NR>1 {print $5, $NF}' | sort | uniq -c | sort -rn | head -2
1020 REG /.../config.txt
   2 REG /.../leak.log
```

Lần chạy đầu không có `-XX:-MaxFDLimit`, chương trình mở hơn 61.000 reader mới hỏng, vì JVM đã nâng soft limit lên hard limit như mục 5. Trên Linux dùng thêm `ls -l /proc/<pid>/fd` và `cat /proc/<pid>/limits`. Cách sửa: `try (BufferedReader r = Files.newBufferedReader(p)) { return r.readLine(); }` và cảnh báo trên metric số fd. Ngoài đời, reader không đóng thường nằm chờ GC (JDK đóng fd qua `Cleaner` khi thu hồi), nên số fd lên xuống theo chu kỳ GC; đừng dựa vào GC để đóng tài nguyên.

## Câu hỏi phỏng vấn

### Junior

:::interview[Đọc RAM có phải là I/O không? DMA là gì?]{level=junior}
Không: I/O là trao đổi với bên ngoài (đĩa, mạng, ngoại vi) qua kernel và driver, còn RAM được CPU truy cập trực tiếp. DMA cho thiết bị tự chép dữ liệu vào RAM không cần CPU, xong thì báo bằng interrupt.
:::

:::interview[File descriptor là gì? "Too many open files" nghĩa là gì?]{level=junior}
Số nguyên kernel trả về khi process mở file, socket, pipe hay thiết bị. Mỗi process có giới hạn (`ulimit -n`, `LimitNOFILE`); lỗi nghĩa là đã chạm nó, do limit thấp hoặc do rò fd. Số fd tăng mãi theo thời gian là rò rỉ.
:::

:::interview[Vì sao phải bọc `FileInputStream` bằng `BufferedInputStream`?]{level=junior}
`FileInputStream.read()` không có buffer, mỗi lần gọi là một system call: đọc 20 MB từng byte mất vài giây, có buffer 64 KB còn khoảng 100 ms. Kèm try-with-resources để chắc chắn đóng stream.
:::

### Mid

:::interview[Phân biệt blocking, non-blocking, multiplexing và asynchronous I/O.]{level=mid}
Hai pha: chờ dữ liệu, rồi chép từ kernel sang user. Blocking chặn cả hai. Non-blocking trả `EAGAIN` nếu chưa có dữ liệu. Multiplexing cho một thread chờ nhiều fd. Asynchronous (io_uring, IOCP) không chặn pha nào. Ba cái đầu vẫn synchronous vì thread đứng chờ lúc chép.
:::

:::interview[Vì sao epoll scale tốt hơn select và poll?]{level=mid}
`select`/`poll` nhận cả tập fd mỗi lần, kernel và ứng dụng đều duyệt N fd: O(N), `select` còn giới hạn 1.024. `epoll` đăng ký một lần bằng `epoll_ctl` (cây đỏ đen), kernel đưa fd vào ready list bằng callback khi có dữ liệu, nên `epoll_wait` chỉ tốn theo số fd sẵn sàng.
:::

:::interview[Server lắng nghe port 8080 có bị giới hạn 65.535 kết nối không?]{level=mid}
Không. Kết nối định danh bằng bộ bốn IP/port nguồn và đích; giới hạn thật là fd, bộ nhớ và mô hình thread. Giới hạn port chỉ ảnh hưởng phía gọi ra cùng một đích (~28.000 port nguồn, TIME_WAIT 60 giây), nên cần connection pool và keep-alive.
:::

### Senior

:::interview[Tomcat mặc định 200 thread. Request thứ 201 và kết nối thứ 9.000 gặp chuyện gì?]{level=senior}
NIO connector tách giữ kết nối khỏi xử lý: Poller giữ tới `max-connections` (8.192) kết nối, worker pool (200) chạy servlet. Request thứ 201 được nhận nhưng chờ worker rảnh. Quá 8.192 kết nối thì kết nối mới nằm trong backlog `accept-count` (100), đầy nữa thì client timeout hoặc bị từ chối. Virtual thread bỏ trần 200 nhưng trần dời sang connection pool, cần timeout ở đó.
:::

:::interview[Virtual thread chạy code blocking trên epoll như thế nào?]{level=senior}
Khi virtual thread đọc socket chưa có dữ liệu, JDK chuyển socket sang non-blocking, đăng ký fd với poller nội bộ (epoll trên Linux), park virtual thread và tháo nó khỏi carrier. Epoll báo sẵn sàng thì poller unpark, virtual thread chạy tiếp trên carrier bất kỳ, stack nằm trong heap. Ngoại lệ: file I/O chiếm carrier (scheduler bù bằng carrier tạm), và ở Java 21 I/O trong `synchronized` gây pinning (sửa ở Java 24).
:::

:::interview[`write()` trả về thành công rồi máy mất điện. Dữ liệu còn không?]{level=senior}
Có thể không: `write()` chỉ chép vào page cache, kernel flush sau. Muốn bền phải `fsync` (`FileChannel.force(true)`). Database fsync mỗi commit kèm group commit, hoặc nới ra mỗi giây và chấp nhận mất tối đa một giây; Kafka dựa vào replication.
:::

:::interview[Service báo "Too many open files" lúc 3 giờ sáng. Điều tra thế nào?]{level=senior}
Xem limit (`cat /proc/<pid>/limits`) và số fd đang mở (`ls /proc/<pid>/fd | wc -l`), rồi lịch sử metric số fd: tăng theo tải rồi giảm là limit thấp, tăng đều không giảm là rò rỉ. Nhóm fd bằng `lsof -p <pid>` và `ss -tanp`: nhiều file cùng đường dẫn là stream không đóng; nhiều socket CLOSE_WAIT tới một host là response body không đóng. Sửa gốc trong code, thêm cảnh báo khi fd vượt 80% limit.
:::

## Từ vựng tiếng Anh

| Term | Phát âm | Nghĩa | Ví dụ câu tiếng Anh dùng trong phỏng vấn |
|---|---|---|---|
| system call | /ˈsɪstəm kɔːl/ | lời gọi vào kernel | "Every unbuffered `read()` is a system call, so reading byte by byte is painfully slow." |
| file descriptor | /faɪl dɪˈskrɪptə/ | số định danh file/socket đã mở | "Each socket consumes a file descriptor, so the fd limit caps open connections." |
| non-blocking | /nɒn ˈblɒkɪŋ/ | không chặn, trả về ngay | "A non-blocking read returns `EAGAIN` when no data is available yet." |
| I/O multiplexing | /ˈmʌltɪplɛksɪŋ/ | một thread chờ nhiều fd | "I/O multiplexing lets one thread watch tens of thousands of sockets." |
| event loop | /ɪˈvɛnt luːp/ | vòng lặp xử lý sự kiện | "Never block the event loop, or every connection on it stalls." |
| edge-triggered | /ɛdʒ ˈtrɪɡəd/ | chỉ báo khi trạng thái đổi | "With edge-triggered epoll you must drain the socket until `EAGAIN`." |
| back-pressure | /bæk ˈprɛʃə/ | chặn bớt khi quá tải | "The connection pool acts as back-pressure for virtual threads." |
| page cache | /peɪdʒ kæʃ/ | cache file trong RAM của kernel | "A successful `write()` only means the data reached the page cache." |
| durability | /ˌdjʊərəˈbɪləti/ | tính bền dữ liệu | "Durability needs an fsync, or replication to independent machines." |
| ephemeral port | /ɪˈfɛmərəl pɔːt/ | port nguồn tạm phía client | "Ephemeral port exhaustion hits the client side, not the server." |

---

*Ghi chép dựa trên khoá Advanced Backend (Ronin Engineer), viết lại theo cách hiểu của mình.*
