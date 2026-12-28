---
title: Làm việc với AI agent
goal: Giao một việc cho AI agent sao cho kiểm được, và biết tìm lỗi ở đâu trong code trông rất ổn.
minutes: 40
---

Bạn gõ vào khung chat: "thêm chức năng xoá nhóm chi giúp tôi". Vài phút sau có endpoint, và phần chính của nó là hàm này:

```java
public void delete(Long ownerId, Long id) {
    categories.deleteById(id);
}
```

Nó biên dịch được. Bạn thử xoá một nhóm rỗng, xoá được. Thử một nhóm còn khoản chi, nhận 409, dữ liệu còn nguyên. Hàm gọn, đúng kiểu các hàm bên cạnh. Merge chưa?

## Minh xoá được nhóm của Lan

Nhìn lại tham số đầu tiên. Hàm nhận `ownerId` rồi bỏ quên, nên ai đăng nhập cũng xoá được nhóm của người khác. Bạn thử một mình thì không bao giờ thấy. Một test có hai người thì thấy ngay:

```text
CategoryDeleteTest.refusesToDeleteTheCategoryOfSomebodyElse
expected: 404
 but was: 204
```

Sửa thành `categories.delete(find(ownerId, id));` là xong. Đáng để ý hơn là vì sao code sai mà trông đẹp vậy. Mô hình ngôn ngữ (language model) viết tiếp đoạn chữ sao cho hợp lý nhất, dựa trên rất nhiều chữ nó đã học. Code sai của nó vì thế cũng gọn và đúng kiểu. Còn luật "chỉ chủ mới được xoá" thì bạn chưa hề nói với nó.

## Nó dừng lại khi nào

AI agent là mô hình đó cộng với quyền dùng công cụ: đọc file, sửa file, chạy lệnh. Bên trong là một vòng lặp. Bản thu nhỏ dưới đây viết sẵn câu trả lời của mô hình:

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

Mô hình chỉ biết những gì nằm trong `history`. Luật bạn không viết, file nó không mở, thì với nó không tồn tại. Và thứ kéo nó về đúng hướng ở lượt 3 là một test đỏ. Không có test, nó dừng khi thấy code trông đã xong.

## Giao lại việc đó, có luật

Giờ giao lại việc xoá nhóm, và coi agent như một đồng nghiệp gõ rất nhanh, vừa vào dự án sáng nay:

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

Phần luật viết bằng thứ đo được, là mã trả về và dữ liệu còn hay mất. "Xem trước" chỉ cho nó chỗ có mẫu để làm theo. "Không làm" giữ cho thay đổi nhỏ, bạn đọc hết được. Phần kiểm tra để nó tự thấy mình sai mà sửa, trước khi tới lượt bạn.

Luật mà việc nào cũng cần, như "tiền là số nguyên đồng", thì ghi vào một file ở thư mục gốc. Nhiều agent tự đọc `AGENTS.md` hoặc `CLAUDE.md` khi bắt đầu.

Có những thứ không giao. Đừng dán `.env`, token hay dữ liệu người dùng vào khung chat, đừng cho agent SSH vào server thật, và lệnh xoá dữ liệu thì bạn tự gõ.

## Đọc trước khi merge

Cho nó làm trên nhánh riêng. Nó báo xong thì:

```bash
git status
git diff main
```

Đọc phần test trước. Test bị xoá, bị nới lỏng, hay chỉ so với chính thứ mock trả về thì màu xanh không nói lên gì. Rồi mới tới code, xem kỹ nhất bốn chỗ: ai được làm việc này, tiền, migration, và chuyện gì xảy ra khi lỗi giữa chừng.

Nó học từ nhiều code cũ nên hay viết `@MockBean` hay `spring-boot-starter-web`. Tên hàm và số phiên bản thì tra lại ở tài liệu chính thức.

Đọc như vậy mất thời gian, có khi lâu hơn lúc agent viết. Nhưng nửa đêm app hỏng thì người mở máy ra sửa là bạn.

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
