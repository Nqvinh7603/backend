---
title: Làm việc với AI agent
goal: Giao một việc cho AI agent sao cho kiểm được, và biết tìm lỗi ở đâu trong code trông rất ổn.
minutes: 40
---

Bạn gõ vào khung chat: "thêm chức năng xoá nhóm chi giúp tôi". Vài phút sau có endpoint, phần chính là hàm này:

```java
public void delete(Long ownerId, Long id) {
    categories.deleteById(id);
}
```

Xoá nhóm rỗng thì được, xoá nhóm còn khoản chi thì nhận mã lỗi 409, dữ liệu còn nguyên. Nhưng code này chưa merge được.

## Lỗi thiếu kiểm tra quyền trong code AI viết

**Code AI viết sai vẫn gọn và đúng phong cách, nên phải kiểm tra những luật bạn chưa nói với nó.**

Hàm nhận `ownerId` nhưng không dùng tới, nên ai đăng nhập cũng xoá được nhóm của người khác. Thử bằng một tài khoản thì không thấy lỗi, test có hai người dùng thì thấy ngay:

```text
CategoryDeleteTest.refusesToDeleteTheCategoryOfSomebodyElse
expected: 404
 but was: 204
```

Sửa thành `categories.delete(find(ownerId, id));`, vì `find` chỉ tìm trong các nhóm của `ownerId`.

Mô hình ngôn ngữ (language model) viết tiếp đoạn chữ sao cho hợp lý nhất, dựa trên rất nhiều chữ nó đã học. Bạn chưa hề nói với nó luật "chỉ chủ mới được xoá".

## Cách AI agent hoạt động: vòng lặp gọi công cụ

**AI agent là mô hình ngôn ngữ được dùng công cụ: đọc file, sửa file, chạy lệnh.**

Nó chạy theo vòng lặp: mô hình chọn hành động, công cụ chạy, kết quả được gửi lại cho mô hình. Chương trình này mô phỏng vòng lặp ấy, câu trả lời của mô hình được viết sẵn:

```java run
import java.util.ArrayList;
import java.util.List;

public class Main {
    static String model(List<String> history) {
        String last = history.get(history.size() - 1);
        if (last.startsWith("việc")) {
            return "sửa code";
        }
        if (last.contains("đỏ")) {
            return "sửa code lần nữa";
        }
        if (last.startsWith("đã sửa")) {
            return "chạy test";
        }
        return "xong";
    }

    static String runTool(String action, int turn) {
        if (action.startsWith("sửa")) {
            return "đã sửa file";
        }
        return turn < 3 ? "test đỏ: mong 404, nhận 204" : "test xanh";
    }

    public static void main(String[] args) {
        List<String> history = new ArrayList<>(List.of("việc: xoá nhóm chi"));
        for (int turn = 1; turn <= 10; turn++) {
            String action = model(history);
            System.out.println(turn + ". " + action);
            if (action.equals("xong")) {
                break;
            }
            String result = runTool(action, turn);
            System.out.println("   " + result);
            history.add(result);
        }
    }
}
```

```output
1. sửa code
   đã sửa file
2. chạy test
   test đỏ: mong 404, nhận 204
3. sửa code lần nữa
   đã sửa file
4. chạy test
   test xanh
5. xong
```

Mô hình chỉ biết những gì nằm trong `history`, không biết luật bạn không viết hay file nó không mở. Ở lượt 3 nó sửa tiếp là nhờ test đỏ, tức là test thất bại. Không có test, nó dừng khi thấy code trông đã xong.

## Cách viết prompt có luật, giới hạn và test

**Prompt phải ghi đủ luật, code mẫu, giới hạn và cách kiểm tra, vì agent chưa biết gì về dự án.**

Prompt là yêu cầu bạn gửi cho AI. Giao lại việc xoá nhóm như sau:

```text
Việc: thêm DELETE /api/categories/{id}.

Luật:
- Xoá được thì trả 204.
- Nhóm không có, hoặc là của người khác: trả 404.
- Nhóm còn khoản chi: trả 409, không xoá gì.

Xem trước: CategoryService, và cách ExpenseService xoá khoản chi. Làm theo cách đó.

Không làm: đừng sửa migration, đừng thêm thư viện, đừng sửa test đang có.

Kiểm tra: viết CategoryDeleteTest cho cả ba luật, theo mẫu ExpenseFlowTest.
Chạy ./mvnw verify và cho tôi xem kết quả.
```

| Phần | Để làm gì |
| --- | --- |
| Luật | Ghi điều kiểm tra được |
| Xem trước | Chỉ code mẫu để làm theo |
| Không làm | Giữ thay đổi đủ nhỏ để bạn đọc hết |
| Kiểm tra | Agent tự thấy lỗi và sửa trước khi bạn đọc |

Luật mà việc nào cũng cần thì ghi vào `AGENTS.md` hoặc `CLAUDE.md` ở thư mục gốc. Nhiều agent tự đọc file này khi bắt đầu.

Đừng dán `.env`, token hay dữ liệu người dùng vào khung chat, đừng cho agent SSH vào server thật, và lệnh xoá dữ liệu thì bạn tự gõ.

## Cách review code AI viết trước khi merge

**Đọc phần test trước, rồi mới đọc code, và chỉ merge khi đã đọc hết.**

Cho agent làm trên nhánh riêng, rồi xem các thay đổi so với `main`:

```bash
git status
git diff main
```

1. Đọc test. Test bị xoá, bị nới lỏng, hay chỉ so với giá trị do mock (object giả trong test) trả về thì test xanh không chứng minh được gì.
2. Đọc code, xem kỹ nhất: ai được làm việc này, tiền, migration, và chuyện gì xảy ra khi lỗi giữa chừng.
3. Tra tên hàm và số phiên bản ở tài liệu chính thức. AI hay viết tên cũ như `@MockBean`, `spring-boot-starter-web`. Với Spring Boot 4 là `@MockitoBean`, `spring-boot-starter-webmvc`.

Đọc như vậy có khi lâu hơn lúc agent viết. Nhưng khi app lỗi, người phải sửa là bạn.

## Tự làm

Không có agent thì tự viết phần code, các bước còn lại giữ nguyên.

1. Tạo nhánh `xoa-nhom`. Thêm `createCategory` vào `ApiClient`, theo mẫu `createExpense`. Viết `CategoryDeleteTest` với ba test trước, rồi chạy. Hai test đỏ. Test 404 đã xanh sẵn, vì đường dẫn chưa có thì cũng ra 404.
2. Giao việc theo mẫu ở trên.
3. Đọc `git diff main`. Với mỗi dòng, tự nói nó làm gì. Dòng nào không nói được thì hỏi agent, rồi kiểm lại câu trả lời.
4. Phá thử: đổi `find(ownerId, id)` thành cách tìm không có chủ. Đúng một test phải đỏ. Trả về.
5. Mở PR, đợi CI xanh, merge.

Bạn đã đúng khi `./mvnw verify` ghi `BUILD SUCCESS`, và bạn giải thích được vì sao nhóm còn khoản chi thì ra 409 dù không có `if` nào.

## Tự kiểm tra

::::deep[Agent báo "xong, mọi test đều xanh". Bạn xem gì đầu tiên?]
Phần diff của test. Test có kiểm tra đúng các luật không, có test cũ nào bị xoá hay đổi không. Sau đó mới đọc code.
::::

::::deep[Vì sao nhóm còn khoản chi thì trả 409 dù service không kiểm tra?]
Khoá ngoại trong PostgreSQL từ chối xoá. Spring đổi lỗi đó thành `DataIntegrityViolationException`, và `ApiExceptionHandler` đã đổi nó thành 409.
::::

::::deep[Vì sao nên chia một việc lớn thành nhiều lần giao nhỏ?]
Bạn chỉ kiểm được thứ bạn đọc hết. Diff nhỏ thì thấy lỗi, và hỏng thì bỏ đúng một commit.
::::

## Khi phỏng vấn hỏi

:::interview[Bạn dùng AI khi viết code thế nào?]{level=junior}
**Em dùng nó để viết nhanh hơn, nhưng em viết luật và test trước, đọc hết diff, và chỉ merge những dòng em giải thích được.**

Code AI viết thường trông đúng, nên em xem kỹ nhất phần quyền truy cập, tiền và migration. Em không đưa bí mật hay dữ liệu người dùng cho nó.
:::
