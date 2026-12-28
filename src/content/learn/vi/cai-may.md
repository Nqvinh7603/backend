---
title: Cài Java và IntelliJ IDEA
goal: Viết và chạy chương trình Java trên máy của mình, không cần trình duyệt.
minutes: 30
skip: Khi phỏng vấn hỏi
---

Mười một bài qua, code của bạn chạy ở máy chủ của SteelReed. Từ bài này nó là file thật trong máy bạn, bài sau bạn sẽ viết ở đó một trò chơi.

Cần cài hai thứ. JDK (Java Development Kit) gồm trình biên dịch và JVM. IntelliJ IDEA là phần mềm để viết code, gọi chung là IDE. Dành ra chừng nửa tiếng.

## JDK trước

Bản dùng ở đây là Temurin 25, miễn phí và được cập nhật nhiều năm (LTS).

Trên Windows, mở Terminal hoặc PowerShell rồi chạy lệnh dưới. Máy không có `winget` thì tải file `.msi` ở [adoptium.net](https://adoptium.net/temurin/releases/?version=25), mở ra và giữ nguyên các lựa chọn có sẵn.

```bash
winget install EclipseAdoptium.Temurin.25.JDK
```

Trên macOS, tải file `.pkg` ở [adoptium.net](https://adoptium.net/temurin/releases/?version=25) rồi mở ra. Chip Apple (M1 trở lên) chọn `aarch64`, chip Intel chọn `x64`.

Trên Ubuntu và Debian, chạy lần lượt từng dòng:

```bash
sudo apt install -y wget apt-transport-https gpg
wget -qO - https://packages.adoptium.net/artifactory/api/gpg/key/public | gpg --dearmor | sudo tee /etc/apt/trusted.gpg.d/adoptium.gpg > /dev/null
echo "deb https://packages.adoptium.net/artifactory/deb $(awk -F= '/^VERSION_CODENAME/{print$2}' /etc/os-release) main" | sudo tee /etc/apt/sources.list.d/adoptium.list
sudo apt update
sudo apt install temurin-25-jdk
```

Cài xong, mở một cửa sổ dòng lệnh mới (Terminal hay PowerShell) và hỏi thử:

```bash
java -version
```

Dòng đầu có `openjdk version "25` là được, mấy số phía sau có thể khác.

Nếu máy báo `not recognized` hoặc `command not found`, có lẽ cửa sổ này mở từ trước khi cài. Mở cửa sổ mới, vẫn vậy thì chạy lại bộ cài. Ra số khác 25 là máy còn một bản Java khác đứng trước, không dùng thì gỡ đi.

## IntelliJ IDEA và project đầu tiên

Tải ở [jetbrains.com/idea/download](https://www.jetbrains.com/idea/download/). Windows thì chạy file `.exe`. macOS thì mở file `.dmg` đúng loại chip, kéo biểu tượng vào Applications. Ubuntu thì chạy `sudo snap install intellij-idea --classic`. Hết 30 ngày dùng thử bản Ultimate, phần miễn phí vẫn đủ dùng.

Giờ tạo project, tức là thư mục chứa một chương trình và phần cài đặt của nó:

1. Chọn **New**, **Project**, rồi **Java**.
2. Đặt tên `hoc-java`. Mục **Build system** chọn **IntelliJ**.
3. Mục **JDK** chọn bản 25 vừa cài. Chưa thấy thì dùng **Add JDK from Disk**.
4. Bỏ chọn **Add sample code**, rồi bấm **Create**.
5. Bấm chuột phải vào thư mục `src` ở khung bên trái, chọn **New**, **Java Compact File**, đặt tên `Main`.

Viết vào file:

```java run
void main() {
    IO.println("Chạy trên máy của mình");
}
```

```output
Chạy trên máy của mình
```

Bấm tam giác xanh cạnh `void main()`, chọn **Run**. Kết quả hiện ở khung dưới. Thử xoá dấu `;`, IntelliJ gạch đỏ ngay, chưa cần chạy.

## Chạy bằng dòng lệnh

Máy chủ thường không có nút tam giác để bấm, nên sớm muộn bạn cũng cần cách này. Mở khung **Terminal** trong IntelliJ, máy nào cũng dùng được năm lệnh này:

| Lệnh | Việc |
| --- | --- |
| `pwd` | Xem đang đứng ở thư mục nào |
| `ls` | Liệt kê file trong thư mục |
| `cd src` | Đi vào thư mục `src` |
| `cd ..` | Lùi ra thư mục ngoài |
| `mkdir nhap` | Tạo thư mục tên `nhap` |

Gõ `cd src`, rồi:

```bash
java Main.java
```

Kết quả giống lúc bấm nút. Cửa sổ dòng lệnh tìm chương trình tên `java` trong một danh sách thư mục, gọi là PATH. `java` thấy đuôi `.java` nên cho dịch file sang bytecode trước, rồi JVM tìm hàm `main` và gọi nó.

Chữ tiếng Việt thành dấu hỏi trên Windows là do bảng mã cũ. Gõ `chcp 65001` rồi chạy lại.

## Dòng main dài hơn trong code cũ

Code viết cho Java cũ và code Spring Boot dùng dạng này:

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

`public class Main` là cái khung bao quanh các hàm, gọi là class. File viết gọn thì Java tự thêm khung này. `System.out.println` là cách in cũ, kết quả như `IO.println`.

`public` cho phép code ở nơi khác gọi hàm, `static` cho phép gọi ngay khi chưa tạo object nào. Chặng 2 sẽ giải thích kỹ hai chữ này. `String[] args` là một mảng chuỗi chứa những gì gõ sau tên file: gõ `java Main.java Lan` thì `args[0]` là `"Lan"`.

Muốn IntelliJ đổi giúp file đang có, đặt con trỏ ở `void main()`, bấm `Alt + Enter` (macOS là `Option + Enter`), chọn **Convert into a regular class**.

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
Được, nếu máy đó có JDK 25. Bytecode giống nhau ở mọi máy, phần khác nhau do JVM của từng hệ điều hành lo.
::::

::::deep[Máy có JDK 17, bạn chạy file chỉ có `void main()`. Chuyện gì xảy ra?]
Trình biên dịch báo lỗi, vì cách viết này chỉ có chính thức từ Java 25. Bản cũ cần `public class Main` và `System.out.println`.
::::
