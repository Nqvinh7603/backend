---
title: Đọc và ghi file
goal: Lưu dữ liệu ra file để tắt chương trình rồi mở lại vẫn còn.
minutes: 16
---

Tối qua bạn ngồi nhập 20 khoản chi rồi tắt máy. Sáng nay mở lại chương trình, danh sách khoản chi trống trơn.

Biến và object nằm trong RAM, bộ nhớ máy dùng lúc đang chạy. Chương trình dừng thì hệ điều hành (Windows, macOS…) lấy lại phần RAM đó cho việc khác. Muốn sáng mai còn dữ liệu thì phải ghi nó vào một file trên ổ đĩa.

## Ghi và đọc file bằng Files.writeString và Files.readAllLines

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

`Path` là đường dẫn tới file. Chương trình Sổ chi tiêu thật sẽ viết `Path.of("so-chi-tieu.csv")`. `writeString` ghi một chuỗi vào file, với `\n` là ký tự xuống dòng. `readAllLines` đọc cả file lên, mỗi dòng thành một phần tử của danh sách.

Mỗi khoản nằm trên một dòng, các phần cách nhau bằng dấu phẩy. Kiểu file này tên là CSV. Khi đọc lên, `split(",")` cắt dòng ra từng phần.

Phải có `throws IOException` vì việc đọc ghi file có thể thất bại dù code đúng: đĩa có thể đầy, file có thể bị ai đó xoá. `IOException` là checked exception, Java bắt bạn xử lý hoặc khai báo nó.

Lần ghi thứ hai có thêm `StandardOpenOption.APPEND`, nghĩa là ghi nối vào cuối file. Nếu quên nó, kết quả như sau:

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

Dòng phở bò đã mất. Nếu không có `APPEND`, `writeString` xoá nội dung cũ rồi mới ghi, và không cảnh báo gì.

## Xử lý NoSuchFileException khi file chưa tồn tại

Chương trình thật đọc file ngay khi mở lên, nhưng ở lần chạy đầu tiên file chưa tồn tại:

```java fails
void main() throws IOException {
    IO.println(Files.readAllLines(Path.of("chua-co.csv")));
}
```

```output
java.nio.file.NoSuchFileException: chua-co.csv
```

Hãy kiểm tra trước bằng `Files.exists(file)`, nếu file chưa có thì dùng một danh sách rỗng. Nếu file đã có mà vẫn gặp lỗi này, in `file.toAbsolutePath()` để xem Java đang tìm ở đâu. Đường dẫn tương đối như `chua-co.csv` được tính từ thư mục nơi bạn chạy chương trình.

## Lưu chữ tiếng Việt bằng bảng mã UTF-8

Ổ đĩa chỉ giữ được byte, tức là các số từ 0 tới 255. Muốn lưu chữ thì phải có một bảng quy ước chữ nào được ghi thành những byte nào, gọi là bảng mã (encoding). Bảng mã phổ biến nhất bây giờ là UTF-8, và các hàm `Files` trong bài này mặc định dùng nó.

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

`P` và `h` mỗi chữ chiếm một byte, `ở` chiếm ba byte. Nếu file ghi bằng UTF-8 mà chương trình khác đọc bằng bảng mã khác, chữ tiếng Việt sẽ hiện thành ký tự lạ. Các byte trong file vẫn đúng.

## Đóng file bằng try-with-resources

Với file vài trăm dòng, `readAllLines` là đủ. Với file vài gigabyte, đọc hết một lần tốn rất nhiều RAM, nên người ta mở file rồi đọc từng dòng:

```java
try (BufferedReader reader = Files.newBufferedReader(file)) {
    String line = reader.readLine();
    while (line != null) {
        IO.println(line);
        line = reader.readLine();
    }
}
```

`readLine()` trả về dòng kế tiếp. Khi hết file, nó trả về `null` và vòng lặp dừng.

Hệ điều hành giới hạn số file một chương trình được mở cùng lúc. Quên đóng nhiều lần thì chương trình không mở thêm file được nữa. `readAllLines` và `writeString` tự đóng file giúp bạn. Khi tự mở file, hãy đặt lệnh mở vào ngoặc của `try` như trên. Ra khỏi khối `try` là file được đóng, kể cả khi có exception. Cách viết này tên là try-with-resources.

Cách này dùng được cho mọi object thuộc interface `AutoCloseable`, tức là có hàm `close()`. Bấm từng dòng với class `Notebook` tự viết, để ý `close()` chạy trước khối `catch`:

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
