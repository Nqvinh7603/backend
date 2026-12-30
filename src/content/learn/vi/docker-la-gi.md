---
title: Docker là gì
goal: Hiểu image, container, volume, cổng, và biết container thật ra là gì.
minutes: 35
---

Từ bài nối PostgreSQL tới giờ, ngày nào bạn cũng gõ `docker compose up -d --wait`. Bạn chưa từng cài PostgreSQL lên máy, vậy mà nó vẫn chạy và lưu các khoản chi của bạn. Docker đã tải nó về và chạy nó trong một container.

## Image là gói file, container là một lần chạy của image

**Image là gói file chỉ để đọc, có sẵn chương trình và mọi thứ nó cần. Container là một lần chạy của image đó.**

Mở dòng lệnh ở thư mục dự án (Ubuntu: thêm `sudo` như trước). Nếu báo `failed to connect to the docker API` hoặc `Cannot connect to the Docker daemon` thì Docker chưa chạy, hãy mở Docker Desktop.

```bash
docker compose up -d --wait
docker compose ps
```

```text
NAME            IMAGE         COMMAND                  SERVICE   CREATED         STATUS                   PORTS
expenses-db-1   postgres:19   "docker-entrypoint.s…"   db        5 seconds ago   Up 5 seconds (healthy)   127.0.0.1:5432->5432/tcp
```

- `postgres:19` là image. Lần đầu, Docker tải nó từ Docker Hub, một registry, tức là kho lưu image trên mạng.
- `expenses-db-1` là container chạy từ image đó.

Image so với container giống class so với object: từ một image tạo được nhiều container. Thử tạo thêm một container để in số phiên bản, `--rm` nghĩa là chạy xong thì xoá:

```bash
docker run --rm postgres:19 postgres --version
```

```text
postgres (PostgreSQL) 19.0 (Debian 19.0-2.pgdg13+1)
```

## Container là một tiến trình Linux được cô lập

**Container là một tiến trình (process), tức chương trình đang chạy, được Linux cô lập. Bên trong không có máy ảo nào.**

`exec` chạy lệnh `ps` trong container để liệt kê tiến trình (danh sách đã rút gọn):

```bash
docker compose exec db ps -ef
```

```text
UID          PID    PPID  C STIME TTY          TIME CMD
postgres       1       0  0 14:44 ?        00:00:00 postgres
postgres      70       1  0 14:44 ?        00:00:00 postgres: checkpointer
```

Giờ xem từ bên ngoài. Cùng một tiến trình PostgreSQL, bên trong có số hiệu (`PID`) 1, bên ngoài là 8973:

```bash
docker compose top
```

```text
SERVICE  #   UID      PID   PPID  C   STIME  TTY  TIME      CMD
db       1   dnsmasq  8973  8949  0   21:44  ?    00:00:00  postgres
db       1   dnsmasq  9189  8973  0   21:44  ?    00:00:00  postgres: checkpointer
```

Nhân Linux (kernel, phần lõi của hệ điều hành) cô lập tiến trình bằng hai cơ chế:

| Cơ chế | Tác dụng |
| --- | --- |
| Namespace | Tiến trình chỉ thấy file, mạng và danh sách tiến trình của riêng container |
| Cgroup | Giới hạn mức CPU và bộ nhớ tối đa mà container được dùng |

Bật container chỉ là mở một tiến trình nên rất nhanh. Windows và macOS không có nhân Linux, nên Docker Desktop chạy ngầm một máy ảo Linux, tức máy tính giả lập bằng phần mềm, có nhân riêng. Mọi container chạy trong đó.

## Volume giữ dữ liệu khi xoá container

**Xoá container thì file ghi trong lớp riêng của nó mất theo. Dữ liệu cần giữ phải nằm trong volume.**

Các container chạy từ một image đọc chung image đó, nhưng mỗi container ghi file vào một lớp (layer) riêng. Đoạn Java sau mô phỏng điều này, mỗi "Hộp" là một container:

```java run
import java.util.HashMap;
import java.util.Map;

public class Main {
    static class Container {
        final Map<String, String> image;
        final Map<String, String> ownLayer = new HashMap<>();

        Container(Map<String, String> image) {
            this.image = image;
        }

        void write(String file, String text) {
            ownLayer.put(file, text);
        }

        String read(String file) {
            return ownLayer.containsKey(file) ? ownLayer.get(file) : image.get(file);
        }
    }

    public static void main(String[] args) {
        Map<String, String> image = Map.of("/version", "PostgreSQL 19");
        Container first = new Container(image);
        first.write("/tmp/note", "xin chào");
        Container second = new Container(image);
        IO.println("Hộp 1: " + first.read("/version") + ", " + first.read("/tmp/note"));
        IO.println("Hộp 2: " + second.read("/version") + ", " + second.read("/tmp/note"));
    }
}
```

```output
Hộp 1: PostgreSQL 19, xin chào
Hộp 2: PostgreSQL 19, null
```

Volume là thư mục do Docker quản lý, nằm ngoài container. `compose.yaml` gắn volume `db-data` vào container để chứa các khoản chi:

```mermaid
flowchart LR
    R["Registry"] -->|"tải về"| I["Image postgres:19"]
    I -->|"chạy"| C["Container db"]
    A["App ở localhost"] -->|"cổng 5432"| C
    C -->|"ghi dữ liệu"| V["Volume db-data"]
```

| Lệnh | Container | Volume |
| --- | --- | --- |
| `docker compose down` | Xoá | Giữ |
| `docker compose down -v` | Xoá | Xoá hẳn, Docker không hỏi lại |

## Mục ports mở cổng từ máy bạn vào container

**Mục `ports` trong `compose.yaml` chuyển kết nối từ một cổng trên máy bạn vào một cổng của container.**

Cổng (port) là con số cho biết kết nối đến máy được giao cho chương trình nào. Nhờ `ports`, app chạy ngoài container vẫn nối được với database ở cổng 5432.

| Địa chỉ | Ai kết nối được |
| --- | --- |
| `127.0.0.1:5432->5432/tcp` (ở bảng đầu bài) | Chỉ chính máy này |
| Viết gọn thành `"5432:5432"` | Cổng mở ở mọi địa chỉ mạng, máy khác cùng Wi-Fi có thể kết nối tới |

Trên server Linux, viết gọn còn nguy hiểm hơn: Docker tự thêm luật mạng của nó, nên tường lửa `ufw` không chặn được cổng này.

## Tự làm

Xoá container để kiểm tra dữ liệu nào mất, dữ liệu nào còn.

1. Ghi một file vào trong container, rồi đọc lại:

```bash
docker compose exec db sh -c "echo xin chao > /tmp/ghi-chu.txt"
docker compose exec db cat /tmp/ghi-chu.txt
```

2. Xoá container rồi tạo cái mới. Đừng thêm `-v`:

```bash
docker compose down
docker compose up -d --wait
```

3. Đọc lại file bằng lệnh `cat` ở bước 1. Bạn đã đúng khi nó không còn:

```text
cat: /tmp/ghi-chu.txt: No such file or directory
```

4. Bật app và xem danh sách khoản chi. Chúng vẫn còn, vì nằm trong volume. Gõ `docker volume ls` để thấy tên nó, có đuôi `_db-data`.

## Tự kiểm tra

::::deep[Bật hai container từ `postgres:19`. Máy có phải giữ hai bản image không?]
Không. Hai container cùng đọc một image. Mỗi container chỉ có thêm lớp ghi riêng.
::::

::::deep[Tiến trình chính trong container kết thúc thì container ra sao?]
Container dừng theo, vì nó chính là tiến trình đó. App Java trong container bị lỗi rồi thoát thì container cũng thoát.
::::

::::deep[Container `db` đang chạy nhưng `compose.yaml` không có mục `ports`. App trên máy bạn nối được không?]
Không nối được qua `localhost`. PostgreSQL vẫn nghe ở cổng 5432, nhưng là trong mạng riêng của container. Phải có `ports` thì kết nối từ máy bạn mới được chuyển vào container.
::::

## Khi phỏng vấn hỏi

:::interview[Container khác máy ảo ở điểm nào?]{level=junior}
**Container là một tiến trình được cô lập và giới hạn tài nguyên, dùng chung nhân với máy đang chạy nó. Máy ảo có cả một hệ điều hành với nhân riêng.**

Vì vậy container nhẹ và bật nhanh, còn máy ảo cô lập chặt hơn. Trên Windows và macOS, Docker chạy container Linux bên trong một máy ảo Linux.
:::
