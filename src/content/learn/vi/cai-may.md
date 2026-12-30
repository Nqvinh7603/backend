---
title: Cài Java và IntelliJ IDEA
goal: Viết và chạy chương trình Java trên máy của mình, không cần trình duyệt.
minutes: 30
skip: Khi phỏng vấn hỏi
---

Trong mười một bài trước, code của bạn chạy trên máy chủ của SteelReed. Từ bài này, code nằm và chạy trên máy bạn. Dành ra chừng nửa tiếng để cài JDK và IntelliJ IDEA.

## Cài JDK 25 (Temurin)

**JDK (Java Development Kit) gồm trình biên dịch để dịch code và JVM để chạy code đã dịch.**

Bản dùng ở đây là Temurin 25, miễn phí. Java 25 là bản LTS (long-term support), được vá lỗi trong nhiều năm.

Windows: chạy lệnh dưới trong Terminal hoặc PowerShell. Không có `winget` thì tải file `.msi` ở [adoptium.net](https://adoptium.net/temurin/releases/?version=25), mở ra và giữ nguyên các lựa chọn có sẵn.

```bash
winget install EclipseAdoptium.Temurin.25.JDK
```

macOS: tải file `.pkg` ở [adoptium.net](https://adoptium.net/temurin/releases/?version=25) rồi mở ra. Chip Apple (M1 trở lên) chọn `aarch64`, chip Intel chọn `x64`.

Ubuntu và Debian: chạy lần lượt từng dòng.

```bash
sudo apt install -y wget apt-transport-https gpg
wget -qO - https://packages.adoptium.net/artifactory/api/gpg/key/public | gpg --dearmor | sudo tee /etc/apt/trusted.gpg.d/adoptium.gpg > /dev/null
echo "deb https://packages.adoptium.net/artifactory/deb $(awk -F= '/^VERSION_CODENAME/{print$2}' /etc/os-release) main" | sudo tee /etc/apt/sources.list.d/adoptium.list
sudo apt update
sudo apt install temurin-25-jdk
```

Cài xong, mở một cửa sổ dòng lệnh mới (Terminal hay PowerShell) và kiểm tra:

```bash
java -version
```

| Máy in ra | Việc cần làm |
| --- | --- |
| Dòng đầu có `openjdk version "25` | Được rồi, mấy số phía sau có thể khác |
| `not recognized` hoặc `command not found` | Mở cửa sổ mới. Vẫn báo vậy thì chạy lại bộ cài |
| Số khác 25 | Máy đang dùng một bản Java khác. Không cần bản đó nữa thì gỡ đi |

## Cài IntelliJ IDEA và tạo project đầu tiên

**IntelliJ IDEA là phần mềm viết code (gọi chung là IDE), gạch đỏ chỗ sai trước cả khi bạn chạy.**

Tải ở [jetbrains.com/idea/download](https://www.jetbrains.com/idea/download/). Phần trả phí (Ultimate) dùng thử được 30 ngày, sau đó phần miễn phí vẫn đủ cho các bài học.

- Windows: chạy file `.exe`.
- macOS: mở file `.dmg` đúng loại chip, kéo biểu tượng vào Applications.
- Ubuntu: chạy `sudo snap install intellij-idea --classic`.

Giờ tạo project, thư mục chứa một chương trình và phần cài đặt của nó:

1. Chọn **New**, **Project**, rồi **Java**.
2. Đặt tên `hoc-java`. Mục **Build system** chọn **IntelliJ**.
3. Mục **JDK** chọn bản 25 vừa cài. Chưa thấy thì dùng **Add JDK from Disk**.
4. Bỏ chọn **Add sample code**, rồi bấm **Create**.
5. Bấm chuột phải vào thư mục `src`, chọn **New**, **Java Compact File**, đặt tên `Main`.

Viết vào file, bấm tam giác xanh cạnh `void main()`, chọn **Run**:

```java run
void main() {
    IO.println("Chạy trên máy của mình");
}
```

```output
Chạy trên máy của mình
```

Thử xoá dấu `;`, IntelliJ gạch đỏ ngay.

## Chạy file Java bằng dòng lệnh

**Máy chủ thường không có IntelliJ để bấm nút, nên bạn cần biết chạy chương trình bằng lệnh `java Main.java`.**

Mở khung **Terminal** trong IntelliJ. Các lệnh này dùng được trên Windows, macOS và Linux:

| Lệnh | Việc |
| --- | --- |
| `pwd` | Xem đang đứng ở thư mục nào |
| `ls` | Liệt kê file |
| `cd src` | Đi vào thư mục `src` |
| `cd ..` | Lùi ra thư mục ngoài |
| `mkdir nhap` | Tạo thư mục `nhap` |

Gõ `cd src`, rồi:

```bash
java Main.java
```

1. Cửa sổ dòng lệnh tìm chương trình `java` trong một danh sách thư mục, gọi là PATH.
2. `java` dịch file sang bytecode, dạng code mà JVM đọc được.
3. JVM tìm hàm `main` và gọi nó.

Trên Windows, nếu chữ tiếng Việt hiện thành dấu hỏi, gõ `chcp 65001` để chuyển từ bảng mã cũ sang UTF-8 rồi chạy lại.

## Đọc dạng public static void main trong code cũ

**Code Java cũ và Spring Boot đặt `main` trong một class. File chỉ có `void main()` thì Java tự thêm class đó.**

```java run
public class Main {
    public static void main(String[] args) {
        System.out.println("Xin chào");
    }
}
```

```output
Xin chào
```

| Phần | Nghĩa |
| --- | --- |
| `public class Main { ... }` | Khai báo một class, phần bao quanh các hàm |
| `public` | Code ở nơi khác gọi được hàm |
| `static` | Gọi được khi chưa tạo object nào |
| `String[] args` | Mảng chuỗi gõ sau tên file: `java Main.java Lan` thì `args[0]` là `"Lan"` |
| `System.out.println` | Cách in cũ, kết quả như `IO.println` |

Chặng 2 giải thích kỹ `public` và `static`. Muốn IntelliJ đổi giúp file đang có, đặt con trỏ ở `void main()`, bấm `Alt + Enter` (macOS là `Option + Enter`), chọn **Convert into a regular class**.

## Tự làm

1. Đổi `Main.java` thành chương trình hỏi năm sinh rồi in ra tuổi trong năm nay.
2. Chạy bằng nút tam giác, rồi chạy lại bằng `java Main.java`.
3. Bấm vào lề trái, chỗ số dòng, ở dòng tính tuổi. Chấm đỏ hiện ra là breakpoint.
4. Bấm tam giác xanh, chọn **Debug**, gõ năm sinh. Khi chương trình dừng, bấm `F8` để đi từng dòng và xem biến ở khung dưới.

Bạn đã làm đúng khi hai cách chạy ra cùng kết quả, và biến tuổi hiện ra sau khi bạn bấm `F8` qua dòng tính nó.

## Tự kiểm tra

::::deep[Vì sao phải mở cửa sổ dòng lệnh mới sau khi cài JDK?]
Trên Windows, bộ cài thêm thư mục của Java vào PATH. Cửa sổ chỉ đọc PATH lúc được mở, nên cửa sổ cũ chưa biết có `java`.
::::

::::deep[Bạn viết `Main.java` trên macOS rồi gửi cho người dùng Windows. Có chạy được không?]
Được, nếu máy đó có JDK 25. Bytecode giống nhau ở mọi máy, còn JVM của từng hệ điều hành xử lý những chỗ khác nhau.
::::

::::deep[Máy có JDK 17, bạn chạy file chỉ có `void main()`. Chuyện gì xảy ra?]
Trình biên dịch báo lỗi, vì cách viết này chỉ có chính thức từ Java 25. Bản cũ cần `public class Main` và `System.out.println`.
::::
