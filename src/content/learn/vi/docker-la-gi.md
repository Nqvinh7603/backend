---
title: Docker là gì
goal: Hiểu image, container, volume, cổng, và biết container thật ra là gì.
minutes: 35
---

Bạn đã gõ `docker compose up -d --wait` và có ngay PostgreSQL 19 mà không cài gì. Trước khi đóng app của mình vào một chiếc hộp như vậy, bạn cần biết trong hộp có gì.

## Nói dễ hiểu

**Docker** gói một chương trình cùng mọi thứ nó cần, như thư viện và file cài đặt, để nó chạy như nhau ở mọi nơi có Docker.

| Từ | Là gì | Trong dự án |
| --- | --- | --- |
| **Image** | Gói file chỉ để đọc: chương trình và mọi thứ đi kèm | `postgres:19` |
| **Container** | Một lần chạy của image | `db` trong `compose.yaml` |
| **Registry** | Kho image trên mạng | Docker Hub, nơi `postgres:19` được tải về |
| **Volume** | Chỗ chứa dữ liệu nằm ngoài container | `db-data` |
| **Port** (cổng) | Lối vào từ máy bạn tới container | `127.0.0.1:5432:5432` |

Image so với container giống như class so với object: từ một image tạo được nhiều container, mỗi cái có trạng thái riêng.

## Viết thử

Mở dòng lệnh ở thư mục dự án (Ubuntu: thêm `sudo` như trước). Bật database:

```bash
docker compose up -d --wait
docker compose ps
```

```text
NAME            IMAGE         COMMAND                  SERVICE   CREATED         STATUS                   PORTS
expenses-db-1   postgres:19   "docker-entrypoint.s…"   db        5 seconds ago   Up 5 seconds (healthy)   127.0.0.1:5432->5432/tcp
```

`127.0.0.1:5432->5432/tcp`: ai gõ cửa cổng 5432 trên máy bạn thì được dẫn vào cổng 5432 của container.

**Tạo một container dùng xong bỏ.** `--rm` là chạy xong thì xoá:

```bash
docker run --rm postgres:19 postgres --version
```

```text
postgres (PostgreSQL) 19.0 (Debian 19.0-2.pgdg13+1)
```

**Nhìn vào trong.** `exec` chạy thêm một lệnh trong container đang chạy, ở đây là `ps`, lệnh liệt kê các tiến trình:

```bash
docker compose exec db ps -ef
```

```text
UID          PID    PPID  C STIME TTY          TIME CMD
postgres       1       0  0 14:44 ?        00:00:00 postgres
postgres      70       1  0 14:44 ?        00:00:00 postgres: checkpointer
```

Trong hộp chỉ có PostgreSQL và lệnh bạn vừa gõ. **Nhìn từ ngoài vào**, vẫn tiến trình đó:

```bash
docker compose top
```

```text
SERVICE  #   UID      PID   PPID  C   STIME  TTY  TIME      CMD
db       1   dnsmasq  8973  8949  0   21:44  ?    00:00:00  postgres
db       1   dnsmasq  9189  8973  0   21:44  ?    00:00:00  postgres: checkpointer
```

Cột `PID` là số của tiến trình. Bên trong nó là số 1, bên ngoài là 8973.

## Bên trong máy

**Container là một tiến trình bình thường** của Linux. Không có chiếc máy nào ở trong. Nó khác ở ba điểm, và cả ba do nhân Linux (kernel, phần lõi của hệ điều hành) làm:

- **Tầm nhìn riêng** (**namespace**): nó thấy file riêng, mạng riêng, danh sách tiến trình riêng. Vì vậy nó tưởng mình là số 1.
- **Giới hạn riêng** (**cgroup**): đặt được mức CPU và bộ nhớ tối đa.
- **Hệ thống file từ image**: đọc thì đọc từ image, ghi thì ghi vào một lớp riêng của container.

Điểm thứ ba giải thích vì sao nhiều container dùng chung một image mà không phá nhau:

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

Xoá container là xoá lớp riêng đó. Dữ liệu cần giữ phải nằm ở **volume**, một thư mục do Docker quản lý và gắn vào container:

```mermaid
flowchart LR
    R["Registry"] -->|"tải về"| I["Image postgres:19"]
    I -->|"chạy"| C["Container db"]
    A["App ở localhost"] -->|"cổng 5432"| C
    C -->|"ghi dữ liệu"| V["Volume db-data"]
```

**Trên Windows và macOS thì sao?** Container Linux cần nhân Linux, mà hai hệ này không có. Docker Desktop chạy ngầm một **máy ảo** Linux: một chiếc máy giả lập, có nhân riêng. Mọi container nằm trong máy ảo đó. Gõ `docker compose exec db uname -s` (hỏi tên nhân), máy nào cũng trả lời `Linux`.

Container bật nhanh vì chỉ là mở một tiến trình. Đổi lại, vách ngăn mỏng hơn máy ảo: các container dùng chung một nhân, nên một lỗ hổng ở nhân có thể ảnh hưởng tất cả.

## Chỗ hay sai

**Docker chưa chạy.** Lệnh nào cũng báo `failed to connect to the docker API` hoặc `Cannot connect to the Docker daemon`. Mở Docker Desktop rồi thử lại.

**Thêm `-v` vào `down`.** `docker compose down` xoá container, giữ volume. `docker compose down -v` xoá luôn volume, và dữ liệu mất hẳn.

**Viết `"5432:5432"`, thiếu `127.0.0.1`.** Khi đó cổng mở ở mọi địa chỉ mạng của máy, ai cùng Wi-Fi cũng có thể gõ cửa. Trên server Linux còn nguy hiểm hơn: Docker tự thêm luật mạng của nó, nên tường lửa `ufw` không chặn được cổng này.

## Tự làm

Thấy tận mắt cái gì mất, cái gì còn.

1. Ghi một file vào trong container, rồi đọc lại:

```bash
docker compose exec db sh -c "echo xin chao > /tmp/ghi-chu.txt"
docker compose exec db cat /tmp/ghi-chu.txt
```

2. Xoá container rồi tạo cái mới:

```bash
docker compose down
docker compose up -d --wait
```

3. Đọc lại file. Bạn đã đúng khi nó **không còn**:

```text
cat: /tmp/ghi-chu.txt: No such file or directory
```

4. Bật app và xem danh sách khoản chi. Chúng **vẫn còn**, vì nằm trong volume. Gõ `docker volume ls` để thấy tên nó, có đuôi `_db-data`.

## Tự kiểm tra

::::deep[Bật hai container từ `postgres:19`. Máy có phải giữ hai bản image không?]
Không. Hai container cùng đọc một image. Mỗi container chỉ có thêm lớp ghi riêng.
::::

::::deep[Tiến trình chính trong container kết thúc thì container ra sao?]
Container dừng theo, vì nó chính là tiến trình đó. App Java trong container bị lỗi rồi thoát thì container cũng thoát.
::::

::::deep[Container `db` đang chạy nhưng `compose.yaml` không có mục `ports`. App trên máy bạn nối được không?]
Không nối được qua `localhost`. PostgreSQL vẫn nghe ở cổng 5432, nhưng là trong mạng riêng của container. `ports` mới mở lối từ máy bạn vào.
::::

## Khi phỏng vấn hỏi

:::interview[Container khác máy ảo ở điểm nào?]{level=junior}
**Container là một tiến trình được tách tầm nhìn và giới hạn tài nguyên, dùng chung nhân với máy chủ. Máy ảo có cả một hệ điều hành với nhân riêng.**

Vì vậy container nhẹ và bật nhanh, còn máy ảo tách biệt chắc hơn. Trên Windows và macOS, Docker chạy container Linux bên trong một máy ảo Linux.
:::
