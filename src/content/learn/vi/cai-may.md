---
title: Cài Java và IntelliJ IDEA
goal: Viết và chạy chương trình Java trên máy của mình, không cần trình duyệt.
minutes: 30
skip: Khi phỏng vấn hỏi
---

Tới giờ bạn viết code ngay trên trang web. Muốn làm một chương trình của riêng mình, bạn cần chạy được Java trên máy.

## Nói dễ hiểu

Bạn cần hai thứ:

- **JDK** (Java Development Kit): gồm trình biên dịch và JVM. Bạn sẽ cài **Temurin 25**, một bản miễn phí và được cập nhật nhiều năm (LTS).
- **IntelliJ IDEA**: phần mềm để viết code (IDE). Nó báo chỗ sai ngay khi bạn gõ và có sẵn debugger. Hết 30 ngày dùng thử bản Ultimate, phần miễn phí vẫn đủ dùng.

## Viết thử

**Bước 1: cài JDK.**

- **Windows**: mở Terminal hoặc PowerShell, chạy lệnh dưới. Không có `winget` thì tải file `.msi` ở [adoptium.net](https://adoptium.net/temurin/releases/?version=25), mở ra và giữ nguyên các lựa chọn có sẵn.

```bash
winget install EclipseAdoptium.Temurin.25.JDK
```

- **macOS**: tải file `.pkg` ở [adoptium.net](https://adoptium.net/temurin/releases/?version=25) rồi mở ra cài. Chip Apple (M1 trở lên) chọn `aarch64`, chip Intel chọn `x64`.
- **Ubuntu, Debian**: chạy lần lượt từng dòng.

```bash
sudo apt install -y wget apt-transport-https gpg
wget -qO - https://packages.adoptium.net/artifactory/api/gpg/key/public | gpg --dearmor | sudo tee /etc/apt/trusted.gpg.d/adoptium.gpg > /dev/null
echo "deb https://packages.adoptium.net/artifactory/deb $(awk -F= '/^VERSION_CODENAME/{print$2}' /etc/os-release) main" | sudo tee /etc/apt/sources.list.d/adoptium.list
sudo apt update
sudo apt install temurin-25-jdk
```

**Bước 2: kiểm tra.** Mở cửa sổ dòng lệnh **mới** (nơi gõ lệnh, như Terminal hay PowerShell) rồi gõ:

```bash
java -version
```

Dòng đầu có `openjdk version "25` là được, mấy số phía sau có thể khác.

**Bước 3: cài IntelliJ IDEA** từ [jetbrains.com/idea/download](https://www.jetbrains.com/idea/download/).

- Windows: chạy file `.exe`.
- macOS: mở file `.dmg` đúng loại chip, kéo biểu tượng vào Applications.
- Ubuntu: chạy `sudo snap install intellij-idea --classic`.

**Bước 4: tạo project**, tức là thư mục chứa một chương trình và phần cài đặt của nó.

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

Bấm tam giác xanh cạnh `void main()`, chọn **Run**. Kết quả hiện ở khung dưới.

**Bước 5: chạy bằng dòng lệnh.** Mở khung **Terminal** trong IntelliJ. Năm lệnh dùng được trên cả ba hệ điều hành:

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

Dòng chữ hiện ra giống lúc bấm nút.

## Bên trong máy

Khi bạn gõ `java Main.java`:

1. Cửa sổ dòng lệnh tìm chương trình tên `java` trong một danh sách thư mục, gọi là **PATH**.
2. `java` thấy đuôi `.java` nên gọi trình biên dịch, dịch file đó sang bytecode.
3. JVM chạy bytecode: tìm hàm `main` rồi gọi nó.

### Dòng main kiểu cũ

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

| Chữ | Nghĩa |
| --- | --- |
| `public class Main` | Class tên `Main`, cái khung bao quanh các hàm. Với file viết gọn, Java tự thêm khung này |
| `public` | Code ở nơi khác cũng được gọi |
| `static` | Gọi được hàm này ngay, chưa cần tạo object nào |
| `void main` | Không trả gì, Java gọi khi bắt đầu |
| `String[] args` | Mảng chuỗi chứa những chữ gõ sau tên file. Gõ `java Main.java Lan` thì `args[0]` là `"Lan"` |
| `System.out.println` | Cách in cũ, kết quả như `IO.println` |

Để IntelliJ tự đổi, đặt con trỏ ở `void main()`, bấm `Alt + Enter` (macOS: `Option + Enter`), chọn **Convert into a regular class**.

## Chỗ hay sai

**`java` không được nhận ra.** Máy báo `not recognized` hoặc `command not found`. Hãy mở cửa sổ mới, vì cửa sổ cũ giữ PATH từ trước khi cài. Vẫn lỗi thì chạy lại bộ cài.

**`java -version` ra số khác 25.** Máy có nhiều bản Java, và bản khác đứng trước trong PATH. Gỡ bản đó nếu không dùng tới.

**Chữ tiếng Việt thành dấu hỏi trên Windows.** Cửa sổ dòng lệnh dùng bảng mã cũ. Gõ `chcp 65001` rồi chạy lại.

## Tự làm

1. Đổi `Main.java` thành chương trình hỏi năm sinh rồi in ra tuổi trong năm nay.
2. Chạy bằng nút tam giác, rồi chạy lại bằng `java Main.java`.
3. Bấm vào lề trái, chỗ số dòng, ở dòng tính tuổi. Chấm đỏ hiện ra là breakpoint.
4. Bấm tam giác xanh, chọn **Debug**, gõ năm sinh. Khi chương trình dừng, bấm `F8` để đi từng dòng và xem biến ở khung dưới.

**Bạn đã làm đúng khi** hai cách chạy ra cùng kết quả, và biến tuổi hiện ra sau khi bạn bấm `F8` qua dòng tính nó.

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
