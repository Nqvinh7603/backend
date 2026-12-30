---
title: Đọc và ghi file
goal: Lưu dữ liệu ra file để tắt chương trình rồi mở lại vẫn còn.
minutes: 16
---

Tối qua bạn nhập 20 khoản chi rồi tắt máy, sáng nay mở lại chương trình thì danh sách trống trơn. Biến và object nằm trong RAM, bộ nhớ máy lấy lại khi chương trình dừng.

## Ghi và đọc file bằng Files.writeString và Files.readAllLines

**Muốn tắt chương trình mà dữ liệu vẫn còn thì phải ghi nó vào một file trên ổ đĩa.**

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

| Viết | Nghĩa |
| --- | --- |
| `Path` | Đường dẫn tới file, như `Path.of("so-chi-tieu.csv")` |
| `writeString` | Ghi một chuỗi, `\n` là ký tự xuống dòng |
| `APPEND` | Ghi nối vào cuối file |
| `readAllLines` | Đọc cả file, mỗi dòng thành một phần tử |
| `split(",")` | Cắt một dòng theo dấu phẩy. Kiểu file này tên là CSV |

Phải có `throws IOException` vì đọc ghi file có thể thất bại dù code đúng, ví dụ đĩa đầy. Đây là checked exception, Java bắt bạn xử lý hoặc khai báo.

Nếu quên `APPEND`:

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

`writeString` xoá nội dung cũ rồi mới ghi, và không cảnh báo gì.

## Xử lý NoSuchFileException khi file chưa tồn tại

**Ở lần chạy đầu tiên file chưa tồn tại, nên hãy kiểm tra bằng `Files.exists(file)` trước khi đọc.**

```java fails
void main() throws IOException {
    IO.println(Files.readAllLines(Path.of("chua-co.csv")));
}
```

```output
java.nio.file.NoSuchFileException: chua-co.csv
```

- File chưa có: dùng một danh sách rỗng.
- File đã có mà vẫn gặp lỗi: in `file.toAbsolutePath()` để xem Java đang tìm ở đâu. Đường dẫn như `chua-co.csv` được tính từ thư mục nơi bạn chạy chương trình.

## Lưu chữ tiếng Việt bằng bảng mã UTF-8

**Đọc file bằng đúng bảng mã đã dùng lúc ghi thì chữ tiếng Việt mới hiện đúng.**

Ổ đĩa chỉ giữ được byte, tức là các số từ 0 tới 255. Bảng mã (encoding) quy ước chữ nào ghi thành byte nào. Phổ biến nhất là UTF-8, các hàm `Files` ở đây mặc định dùng nó.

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

`ở` chiếm ba byte. Chương trình khác đọc file này bằng bảng mã khác thì chữ hiện thành ký tự lạ, dù các byte vẫn đúng.

## Đóng file bằng try-with-resources

**Mở file trong ngoặc của `try` thì ra khỏi khối là file được đóng, kể cả khi có exception.**

Cách viết này tên là try-with-resources. Dùng nó khi file nặng vài gigabyte, vì đọc hết một lần tốn rất nhiều RAM:

```java
try (BufferedReader reader = Files.newBufferedReader(file)) {
    String line = reader.readLine();
    while (line != null) {
        IO.println(line);
        line = reader.readLine();
    }
}
```

`readLine()` trả về dòng kế tiếp, hết file thì trả về `null`. Quên đóng file nhiều lần thì chương trình không mở thêm được nữa, vì hệ điều hành giới hạn số file mở cùng lúc. `readAllLines` và `writeString` tự đóng file.

Cách này dùng được cho mọi object thuộc interface `AutoCloseable`, tức là có hàm `close()`. Bấm từng dòng, để ý `close()` chạy trước khối `catch`:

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
Hai bên dùng hai bảng mã khác nhau. Dữ liệu chưa hỏng, đọc lại bằng đúng bảng mã đã dùng lúc ghi thì chữ hiện đúng.
::::

::::deep[Chỉ viết `reader.close()` ở dòng cuối thì thiếu gì so với try-with-resources?]
Nếu một dòng phía trên ném exception thì dòng `close()` không chạy, file vẫn mở. Try-with-resources đóng trong cả hai trường hợp.
::::

::::deep[Hai chương trình cùng đọc sổ, mỗi bên thêm một khoản rồi ghi lại cả file. Chuyện gì xảy ra?]
Bên ghi sau xoá mất khoản của bên ghi trước. Bản thân file không có cơ chế sắp xếp khi nhiều chương trình cùng ghi. Đó là một lý do người ta dùng database (cơ sở dữ liệu), phần bạn học ở chặng sau.
::::

## Khi phỏng vấn hỏi

:::interview[Try-with-resources để làm gì?]{level=junior}
**Để những thứ đã mở, như file hay kết nối, luôn được đóng khi rời khối `try`, kể cả khi có exception.**

Nó nhận mọi object có interface `AutoCloseable` và tự gọi `close()`. Nếu mở nhiều object trong cùng một `try`, chúng được đóng theo thứ tự ngược với lúc mở. So với tự đóng trong `finally`, code ngắn hơn và khó quên hơn.
:::
