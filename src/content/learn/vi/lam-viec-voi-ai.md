---
title: Làm việc với AI agent
goal: Giao một việc cho AI agent sao cho kiểm được, và biết tìm lỗi ở đâu trong code trông rất ổn.
minutes: 40
---

Bạn đã tự tay viết cả API, nên giờ đọc được code của người khác. AI agent viết xong một endpoint trong vài phút. Nhưng người merge là bạn, và khi nó sai lúc nửa đêm, người sửa cũng là bạn.

## Nói dễ hiểu

**Mô hình ngôn ngữ** (language model) là chương trình viết tiếp đoạn chữ sao cho hợp lý nhất, dựa trên rất nhiều chữ nó đã học.

**AI agent** là mô hình đó cộng với quyền dùng công cụ: đọc file, sửa file, chạy lệnh. Nó làm, xem kết quả, rồi làm tiếp cho tới khi thấy xong.

Hãy coi nó như một đồng nghiệp gõ rất nhanh, vừa vào dự án sáng nay. Nó không biết các luật mà bạn chưa nói ra.

## Viết thử

Việc cần làm: cho phép xoá một nhóm chi. Câu "thêm chức năng xoá nhóm giúp tôi" để ngỏ quá nhiều thứ. Viết lại thành năm phần:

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

- **Luật** viết bằng thứ đo được: mã trả về, dữ liệu còn hay mất.
- **Xem trước** chỉ cho nó chỗ có mẫu, để code mới giống code cũ.
- **Không làm** giữ cho thay đổi nhỏ, bạn đọc hết được.
- **Kiểm tra** để nó tự biết mình sai mà sửa, trước khi tới lượt bạn.

Luật nào việc nào cũng cần, như "tiền là số nguyên đồng", thì ghi vào một file ở thư mục gốc. Nhiều agent tự đọc `AGENTS.md` hoặc `CLAUDE.md` khi bắt đầu.

Làm trên nhánh riêng. Xong thì đọc trước khi tin:

```bash
git status
git diff main
```

## Bên trong máy

Một agent là một vòng lặp. Đây là bản thu nhỏ, với câu trả lời của mô hình được viết sẵn:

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

Hai điều rút ra:

- Mô hình chỉ biết những gì nằm trong `history`. Luật bạn không viết, file nó không mở, thì với nó không tồn tại.
- Test là thứ kéo nó về đúng hướng. Không có test, nó dừng khi code **trông** xong.

"Trông xong" là chỗ nguy hiểm. Mô hình chọn đoạn hợp lý nhất, nên code sai của nó cũng gọn, đúng kiểu, có chú thích tử tế.

## Chỗ hay sai

**Đúng với một người, sai với hai người.** Hàm này biên dịch được, xoá được nhóm rỗng, và trả 409 khi nhóm còn khoản chi:

```java
public void delete(Long ownerId, Long id) {
    categories.deleteById(id);
}
```

Nó nhận `ownerId` rồi bỏ quên. Minh xoá được nhóm của Lan. Trong ba test, chỉ một test bắt được:

```text
CategoryDeleteTest.refusesToDeleteTheCategoryOfSomebodyElse
expected: 404
 but was: 204
```

Sửa thành `categories.delete(find(ownerId, id));` thì cả ba xanh. Vì vậy luật "của người khác" phải có trong lời giao việc.

**Để agent sửa test cho xanh.** Đọc phần diff của test trước. Test bị xoá, bị nới lỏng, hay chỉ so với chính thứ mock trả về thì màu xanh không có nghĩa gì.

**Tin tên hàm và phiên bản nó viết.** Nó học từ nhiều code cũ, nên hay viết `@MockBean` hay `spring-boot-starter-web`. Biên dịch, chạy, rồi tra tài liệu chính thức.

**Đưa chìa khoá.** Đừng dán `.env`, token hay dữ liệu người dùng vào khung chat. Đừng cho agent SSH vào server thật. Lệnh xoá dữ liệu thì bạn tự gõ.

Khi đọc diff, xem kỹ nhất bốn chỗ: ai được làm việc này, tiền, migration, và chuyện gì xảy ra khi lỗi giữa chừng.

## Tự làm

Không có agent thì tự viết phần code, các bước còn lại giữ nguyên.

1. Tạo nhánh `xoa-nhom`. Thêm `createCategory` vào `ApiClient`, theo mẫu `createExpense`. Viết `CategoryDeleteTest` với ba test **trước**, rồi chạy. Hai test đỏ. Test 404 đã xanh sẵn, vì đường dẫn chưa có thì cũng ra 404.
2. Giao việc theo mẫu năm phần.
3. Đọc `git diff main`. Với mỗi dòng, tự nói nó làm gì. Dòng nào không nói được thì hỏi agent, rồi kiểm lại câu trả lời.
4. Phá thử: đổi `find(ownerId, id)` thành cách tìm không có chủ. Đúng một test phải đỏ. Trả về.
5. Mở PR, đợi CI xanh, merge.

Bạn đã đúng khi `./mvnw verify` ghi `BUILD SUCCESS`, và bạn giải thích được vì sao nhóm còn khoản chi thì ra 409 dù không có `if` nào.

## Tự kiểm tra

::::deep[Agent báo "xong, mọi test đều xanh". Bạn xem gì đầu tiên?]
Phần diff của test. Test có hỏi đúng các luật không, có test cũ nào bị xoá hay đổi không. Sau đó mới đọc code.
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
