---
title: Đọc và ghi file
goal: Lưu dữ liệu ra file để tắt chương trình rồi mở lại vẫn còn.
minutes: 16
---

Bạn nhập 20 khoản chi rồi tắt chương trình. Mở lại, sổ trống trơn. Biến và object nằm trong RAM, bộ nhớ của máy lúc đang chạy. Chương trình dừng thì hệ điều hành (Windows, macOS…) lấy lại phần RAM đó.

## Nói dễ hiểu

**File** là một dãy **byte** (số từ 0 tới 255) nằm trên ổ đĩa. Nó còn đó sau khi chương trình dừng. Ghi file là chép dữ liệu từ RAM xuống đĩa, đọc file là chép ngược lại.

Ổ đĩa chỉ biết byte, không biết chữ. Vì vậy cần một bảng quy ước chữ nào thành byte nào. Bảng dùng phổ biến nhất hiện nay là **UTF-8**, viết được cả tiếng Việt.

## Viết thử

Chương trình này tạo một file tạm để thử rồi xoá đi:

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

- `Path` là đường dẫn tới file. File của riêng bạn thì viết `Path.of("so-chi-tieu.csv")`.
- `writeString` ghi một chuỗi. `\n` là ký tự xuống dòng.
- `StandardOpenOption.APPEND` nghĩa là ghi nối vào cuối.
- `readAllLines` đọc cả file, mỗi dòng thành một phần tử. File rất lớn thì nên đọc từng dòng cho đỡ tốn RAM.
- `throws IOException` cho lỗi đọc ghi đi lên trên. `IOException` là checked exception, vì đĩa đầy hay file bị xoá thì code đúng cũng không tránh được.

Mỗi dòng một bản ghi, các phần cách nhau bằng dấu phẩy: dạng file này gọi là **CSV**.

## Bên trong máy

Các hàm trong `Files` ở bài này dùng UTF-8 nếu bạn không nói gì thêm. Số chữ và số byte có thể khác nhau:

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

`P` và `h` mỗi chữ một byte, `ở` cần ba byte. Đọc năm byte đó bằng bảng khác thì ra chữ lạ.

Chương trình không tự chạm vào đĩa. Nó nhờ hệ điều hành **mở** file, đọc hoặc ghi, rồi **đóng**. Mỗi file đang mở chiếm một chỗ trong danh sách có giới hạn của hệ điều hành. Quên đóng nhiều lần thì tới lúc không mở thêm được nữa.

`readAllLines` và `writeString` tự đóng giúp bạn. Khi tự mở để đọc từng dòng, bạn dùng **try-with-resources**: thứ gì mở trong ngoặc của `try` thì được đóng khi rời khối, kể cả lúc có exception.

```java
try (BufferedReader reader = Files.newBufferedReader(file)) {
    String line = reader.readLine();
    while (line != null) {
        IO.println(line);
        line = reader.readLine();
    }
}
```

`BufferedReader` là object đọc file từng phần. `readLine()` trả về dòng kế tiếp, hết file thì trả về `null`, nên vòng lặp dừng ở đó.

Try-with-resources nhận mọi object thuộc interface `AutoCloseable`, tức là có hàm `close()`. Bấm từng dòng để thấy `close()` chạy **trước** `catch`:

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

## Chỗ hay sai

**Ghi đè mất dữ liệu cũ.** Không có `APPEND` thì `writeString` xoá nội dung cũ rồi mới ghi:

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

**Đọc file chưa có.**

```java fails
void main() throws IOException {
    IO.println(Files.readAllLines(Path.of("chua-co.csv")));
}
```

```output
java.nio.file.NoSuchFileException: chua-co.csv
```

Lần chạy đầu tiên chưa có sổ là chuyện bình thường, nên hỏi trước bằng `Files.exists(file)`. Nếu bạn chắc chắn file có đó, in `file.toAbsolutePath()` để xem Java đang tìm ở thư mục nào. Đường dẫn ngắn được tính từ thư mục nơi bạn chạy chương trình.

## Tự làm

Bài này làm trên máy của bạn, vì cần một file thật.

1. Tạo `Diary.java` với `void main() throws IOException`, và `Path file = Path.of("nhat-ky.txt")`.
2. Hỏi người dùng một câu bằng `IO.readln("Hôm nay thế nào? ")`.
3. Ghi thêm một dòng vào cuối file, gồm `LocalDate.now()` (ngày hôm nay), dấu phẩy, câu vừa nhập, và `\n` ở cuối. Gọi `Files.writeString(file, line, StandardOpenOption.CREATE, StandardOpenOption.APPEND)`, với `line` là dòng đó. `CREATE` tạo file nếu chưa có.
4. Đọc lại file, in số dòng và từng dòng.

**Cách tự biết là đã đúng:** chạy `java Diary.java` ba lần, nhập ba câu có dấu tiếng Việt. Lần thứ ba phải in 3 dòng, đủ dấu. Mở `nhat-ky.txt` bằng phần mềm viết code cũng thấy đúng 3 dòng đó. Xoá file rồi chạy lại thì in 1 dòng và không báo lỗi.

## Tự kiểm tra

::::deep[Vì sao file ghi bằng máy này mở ở máy khác lại thành chữ lạ?]
Hai bên dùng hai bảng quy ước khác nhau. Byte trong file vẫn nguyên, chỉ cách đổi byte thành chữ bị sai. Đọc bằng đúng bảng đã dùng lúc ghi thì chữ trở lại.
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
