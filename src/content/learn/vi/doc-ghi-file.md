---
title: Đọc và ghi file
goal: Lưu dữ liệu ra file để tắt chương trình rồi mở lại vẫn còn.
minutes: 16
---

Tối qua bạn ngồi nhập 20 khoản chi rồi tắt máy. Sáng nay mở chương trình lên, sổ trống trơn.

Biến và object nằm trong RAM, bộ nhớ máy dùng lúc đang chạy. Chương trình dừng thì hệ điều hành (Windows, macOS…) lấy lại phần RAM đó cho việc khác. Muốn sáng mai còn dữ liệu thì phải chép nó xuống ổ đĩa, thành một file.

## Ghi hai khoản rồi đọc lại

Chương trình này tạo một file tạm để thử, xong thì xoá:

```java run
void main() throws IOException {
    Path file = Files.createTempFile("so-chi-tieu", ".csv");
    Files.writeString(file, "2026-12-26,Phở bò,45000\n");
    Files.writeString(file, "2026-12-27,Đổ xăng,90000\n", StandardOpenOption.APPEND);

    List<String> lines = Files.readAllLines(file);
    IO.println("Số dòng: " + lines.size());
    for (String line : lines) {
        String[] parts = line.split(",");
        IO.println(parts[1] + ": " + parts[2]);
    }
    Files.delete(file);
}
```

```output
Số dòng: 2
Phở bò: 45000
Đổ xăng: 90000
```

`Path` là đường dẫn tới file, với cuốn sổ thật thì viết `Path.of("so-chi-tieu.csv")`. `writeString` ghi một chuỗi xuống đó, với `\n` là ký tự xuống dòng. `readAllLines` đọc cả file lên, mỗi dòng thành một phần tử của danh sách.

Mỗi dòng một khoản, các phần cách nhau bằng dấu phẩy, kiểu file này tên là CSV. Đọc lên thì `split(",")` cắt ra từng phần.

Chữ `throws IOException` phải có vì đĩa có thể đầy, file có thể bị ai đó xoá. Code đúng cũng gặp, nên Java xếp nó vào loại checked exception.

Lần ghi thứ hai có thêm `StandardOpenOption.APPEND`, nghĩa là nối vào cuối. Quên nó thì sao:

```java run
void main() throws IOException {
    Path file = Files.createTempFile("so-chi-tieu", ".csv");
    Files.writeString(file, "Phở bò,45000\n");
    Files.writeString(file, "Đổ xăng,90000\n");
    IO.println(Files.readAllLines(file));
    Files.delete(file);
}
```

```output
[Đổ xăng,90000]
```

Phở bò biến mất. Không dặn gì thì `writeString` xoá nội dung cũ rồi mới ghi, không hỏi lại câu nào.

## Ngày đầu tiên chưa có sổ

Chương trình thật sẽ đọc sổ ngay khi mở lên. Lần chạy đầu tiên thì sổ đã có đâu:

```java fails
void main() throws IOException {
    IO.println(Files.readAllLines(Path.of("chua-co.csv")));
}
```

```output
java.nio.file.NoSuchFileException: chua-co.csv
```

Hỏi trước bằng `Files.exists(file)`, chưa có thì coi như sổ rỗng. Còn nếu chắc chắn file có đó mà vẫn gặp lỗi này, in `file.toAbsolutePath()` ra xem Java đang tìm ở đâu. Đường dẫn ngắn được tính từ thư mục nơi bạn chạy chương trình.

## Chữ Phở nặng 5 byte

Ổ đĩa chỉ giữ được byte, tức là các số từ 0 tới 255. Muốn cất chữ thì phải có một bảng quy ước chữ nào thành những byte nào. Bảng phổ biến nhất bây giờ là UTF-8, và các hàm `Files` trong bài này dùng nó nếu bạn không nói gì thêm.

```java run
void main() throws IOException {
    Path file = Files.createTempFile("chu", ".txt");
    Files.writeString(file, "Phở");
    IO.println("Phở".length() + " ký tự, " + Files.size(file) + " byte");
    Files.delete(file);
}
```

```output
3 ký tự, 5 byte
```

`P` và `h` mỗi chữ một byte, `ở` tốn ba. File ghi bằng UTF-8 mà đọc bằng bảng khác thì tiếng Việt thành chữ lạ, dù các byte trong file vẫn nguyên.

## Mở ra thì phải đóng lại

Sổ vài trăm dòng thì `readAllLines` là đủ. File vài gigabyte mà đọc một lần thì tốn RAM, nên người ta mở ra rồi đọc từng dòng:

```java
try (BufferedReader reader = Files.newBufferedReader(file)) {
    String line = reader.readLine();
    while (line != null) {
        IO.println(line);
        line = reader.readLine();
    }
}
```

`readLine()` đưa ra dòng kế tiếp, hết file thì trả `null` và vòng lặp dừng.

Hệ điều hành chỉ cho mở một số file có hạn cùng lúc. Quên đóng nhiều lần thì tới lúc không mở thêm được nữa. `readAllLines` với `writeString` tự đóng giúp bạn. Khi tự mở thì đặt vào ngoặc của `try` như trên, rời khối là file được đóng, kể cả khi có exception. Cách viết này tên là try-with-resources.

Nó dùng được cho mọi object thuộc interface `AutoCloseable`, tức là có hàm `close()`. Bấm từng dòng với một cuốn sổ giả, để ý `close()` chạy trước cả `catch`:

```java trace
class Notebook implements AutoCloseable {
    @Override
    public void close() {
        IO.println("Đóng sổ");
    }
}

void main() {
    try (Notebook book = new Notebook()) {
        IO.println("Đang ghi");
        throw new IllegalStateException("đĩa đầy");
    } catch (IllegalStateException e) {
        IO.println("Báo lỗi: " + e.getMessage());
    }
}
```

```output
Đang ghi
Đóng sổ
Báo lỗi: đĩa đầy
```

## Tự làm

Bài này làm trên máy của bạn, vì cần một file thật.

1. Tạo `Diary.java` với `void main() throws IOException`, và `Path file = Path.of("nhat-ky.txt")`.
2. Hỏi người dùng một câu bằng `IO.readln("Hôm nay thế nào? ")`.
3. Ghi thêm một dòng vào cuối file, gồm `LocalDate.now()` (ngày hôm nay), dấu phẩy, câu vừa nhập, và `\n` ở cuối. Gọi `Files.writeString(file, line, StandardOpenOption.CREATE, StandardOpenOption.APPEND)`, với `line` là dòng đó. `CREATE` tạo file nếu chưa có.
4. Đọc lại file, in số dòng và từng dòng.

Để biết mình làm đúng, chạy `java Diary.java` ba lần, nhập ba câu có dấu tiếng Việt. Lần thứ ba phải in 3 dòng, đủ dấu. Mở `nhat-ky.txt` bằng phần mềm viết code cũng thấy đúng 3 dòng đó. Xoá file rồi chạy lại thì in 1 dòng và không báo lỗi.

## Tự kiểm tra

::::deep[Vì sao file ghi bằng máy này mở ở máy khác lại thành chữ lạ?]
Hai bên dùng hai bảng quy ước khác nhau. Dữ liệu chưa hỏng gì, đọc bằng đúng bảng đã dùng lúc ghi thì chữ trở lại.
::::

::::deep[Chỉ viết `reader.close()` ở dòng cuối thì thiếu gì so với try-with-resources?]
Nếu một dòng phía trên ném exception thì dòng `close()` không chạy, file vẫn mở. Try-with-resources đóng trong cả hai trường hợp.
::::

::::deep[Hai chương trình cùng đọc sổ, mỗi bên thêm một khoản rồi ghi lại cả file. Chuyện gì xảy ra?]
Bên ghi sau xoá mất khoản của bên ghi trước. File không tự lo việc nhiều người ghi cùng lúc. Đó là một lý do người ta dùng database (cơ sở dữ liệu), phần bạn học ở chặng sau.
::::

## Khi phỏng vấn hỏi

:::interview[Try-with-resources để làm gì?]{level=junior}
**Để những thứ đã mở, như file hay kết nối, luôn được đóng khi rời khối `try`, kể cả khi có exception.**

Nó nhận mọi object có interface `AutoCloseable` và gọi `close()` giúp bạn. Mở nhiều thứ thì chúng được đóng theo thứ tự ngược lại. So với tự đóng trong `finally`, code ngắn hơn và khó quên hơn.
:::
