import type { Locale } from "@/lib/i18n";

// Kho PR của "Ca trực đêm Noel" (features/night-shift/game.ts), viết riêng cho trò chơi miễn phí này, không lấy từ nội dung Pro.
// Luật khi sửa kho:
//   - PR xấu phải sai không cãi được chỉ từ những gì hiện trên màn; PR tốt phải đứng vững trước một senior khó tính.
//   - loss (triệu đồng, tiền trong game) nằm trong link chia sẻ: đổi số của một PR xấu có thể làm link cũ thành 404.
//   - diff: mỗi dòng bắt đầu bằng " ", "+" hoặc "-", 3 đến 9 dòng, tối đa 52 ký tự để vừa điện thoại.
export type PrKind = "java" | "sql" | "js" | "config";
// title: giọng tự tin của AI agent. outcome: chuyện xảy ra khi chọn sai. why: một câu giải thích, hiện cả khi chọn đúng.
export type PrText = { title: string; outcome: string; why: string };
export type NightPr = { id: string; kind: PrKind; file: string; isBad: boolean; loss: number; diff: string } & Record<Locale, PrText>;

// Chặn nhầm một PR tốt: tính năng ra trễ, lỗ nhẹ và luôn bằng nhau.
export const LATE_LOSS = 15;

export const BANK: readonly NightPr[] = [
  // --- Java / Spring, xấu ---
  {
    id: "string-equals",
    kind: "java",
    file: "ShippingJob.java",
    isBad: true,
    loss: 120,
    diff: `
 String status = rs.getString("status");
-if ("PAID".equals(status)) {
+if (status == "PAID") {
     ship(order);
 }`,
    vi: {
      title: "Thay equals bằng ==, nhanh hơn hẳn",
      outcome: "Khách trả tiền đủ, kho ngồi chơi. Không đơn nào được giao.",
      why: "== so xem có cùng một object không, không so chữ. Chuỗi đọc từ DB là object khác với \"PAID\" trong code.",
    },
    en: {
      title: "Replace equals with == for a free speedup",
      outcome: "Everyone paid, nothing ships. The warehouse is having a lovely evening.",
      why: "== checks for the same object, not the same text. A string read from the database is a different object from the \"PAID\" literal.",
    },
  },
  {
    id: "swallowed-payment",
    kind: "java",
    file: "CheckoutService.java",
    isBad: true,
    loss: 950,
    diff: `
 try {
     gateway.charge(order);
 } catch (PaymentException e) {
-    throw new CheckoutFailed(e);
+    log.debug("Payment hiccup", e);
 }
 order.markPaid();`,
    vi: {
      title: "Nâng tỉ lệ thanh toán thành công lên 100%",
      outcome: "Thẻ hết tiền vẫn mua được điện thoại. Tỉ lệ thành công đúng là 100%.",
      why: "Lỗi thanh toán bị nuốt rồi code chạy tiếp xuống markPaid(), nên đơn chưa thu được đồng nào vẫn thành đã trả.",
    },
    en: {
      title: "Raise payment success rate to 100%",
      outcome: "Empty cards are buying phones. The success rate is, in fact, 100%.",
      why: "The payment error is swallowed and the code carries on to markPaid(), so orders nobody paid for count as paid.",
    },
  },
  {
    id: "double-money",
    kind: "java",
    file: "InvoiceService.java",
    isBad: true,
    loss: 45,
    diff: `
 // USD: a = 0.10, b = 0.20, paid = 0.30
-BigDecimal total = a.add(b);
-boolean done = total.compareTo(paid) == 0;
+double total = a.doubleValue() + b.doubleValue();
+boolean done = total == paid.doubleValue();
 if (done) close(invoice);`,
    vi: {
      title: "Bỏ BigDecimal rườm rà, double là đủ dùng",
      outcome: "Khách trả đủ 0.30 đô vẫn nhận thư đòi nợ ngay đêm Noel.",
      why: "Với double, 0.1 + 0.2 ra 0.30000000000000004, không bằng 0.3. Hoá đơn trả đủ rồi vẫn không đóng.",
    },
    en: {
      title: "Drop clunky BigDecimal, double is plenty",
      outcome: "A customer who paid the full $0.30 gets a debt reminder on Christmas Eve.",
      why: "In double, 0.1 + 0.2 is 0.30000000000000004, which is not 0.3. The fully paid invoice never closes.",
    },
  },
  {
    id: "remove-in-loop",
    kind: "java",
    file: "CartCleaner.java",
    isBad: true,
    loss: 90,
    diff: `
 List<Item> cart = new ArrayList<>(items);
 for (Item item : cart) {
-    if (item.isSoldOut()) gone.add(item);
+    if (item.isSoldOut()) cart.remove(item);
 }
-cart.removeAll(gone);`,
    vi: {
      title: "Xoá thẳng trong vòng lặp, bớt hẳn một biến",
      outcome: "Giỏ nào có món hết hàng là dễ ăn lỗi 500, đúng giờ sale Noel.",
      why: "Xoá phần tử của ArrayList khi đang for-each: thường ném ConcurrentModificationException, có lúc lặng lẽ bỏ sót phần tử.",
    },
    en: {
      title: "Remove inside the loop, one variable fewer",
      outcome: "Carts with a sold-out item start returning 500s, right in the Christmas sale.",
      why: "Removing from an ArrayList during a for-each usually throws ConcurrentModificationException, and sometimes silently skips an item.",
    },
  },
  {
    id: "week-year",
    kind: "java",
    file: "InvoiceDate.java",
    isBad: true,
    loss: 65,
    diff: `
 String invoiceDate(LocalDate d) {
     return d.format(DateTimeFormatter
-        .ofPattern("dd/MM/yyyy"));
+        .ofPattern("dd/MM/YYYY"));
 }`,
    vi: {
      title: "Viết hoa YYYY cho đồng bộ với MM",
      outcome: "Hoá đơn ngày 31/12/2026 in thành 31/12/2027. Kế toán gọi bạn trước cả sếp.",
      why: "YYYY là năm tính theo tuần, không phải năm trên lịch, nên mấy ngày quanh giao thừa có thể lệch một năm.",
    },
    en: {
      title: "Uppercase YYYY for consistency with MM",
      outcome: "Invoices from 31/12/2026 are printed as 31/12/2027. Accounting calls before your boss does.",
      why: "YYYY is the week-based year, not the calendar year, so days around New Year can land in the wrong year.",
    },
  },
  {
    id: "open-admin",
    kind: "java",
    file: "SecurityConfig.java",
    isBad: true,
    loss: 1500,
    diff: `
 http.authorizeHttpRequests(auth -> auth
-  .requestMatchers("/admin/**").hasRole("ADMIN")
+  .requestMatchers("/admin/**").permitAll()
   .anyRequest().authenticated());`,
    vi: {
      title: "Đội admin hết phải đăng nhập lằng nhằng",
      outcome: "Cả internet vào được trang admin. Có người đã tự duyệt hoàn tiền cho mình.",
      why: "permitAll() mở /admin/** cho bất kỳ ai, không cần đăng nhập, chứ không riêng gì đội admin.",
    },
    en: {
      title: "Remove login friction for the admin team",
      outcome: "The whole internet can open the admin page. Someone has already approved their own refund.",
      why: "permitAll() opens /admin/** to anyone, with no login at all, not just to the admin team.",
    },
  },
  // --- Java / Spring, tốt ---
  {
    id: "compare-money",
    kind: "java",
    file: "PaymentMatcher.java",
    isBad: false,
    loss: LATE_LOSS,
    diff: `
 BigDecimal paid = new BigDecimal("10.0");
 BigDecimal total = new BigDecimal("10.00");
-if (paid.equals(total)) {
+if (paid.compareTo(total) == 0) {
     order.close();
 }`,
    vi: {
      title: "Đổi equals thành compareTo, tin em đi",
      outcome: "Đơn đã trả đủ treo thêm một đêm, vì 10.0 chưa được công nhận là 10.00.",
      why: "BigDecimal.equals so cả số chữ số thập phân nên 10.0 khác 10.00. compareTo chỉ so giá trị.",
    },
    en: {
      title: "Swap equals for compareTo, trust me",
      outcome: "Fully paid orders stay open one more night, because 10.0 is not yet recognised as 10.00.",
      why: "BigDecimal.equals also compares the number of decimals, so 10.0 differs from 10.00. compareTo only looks at the value.",
    },
  },
  {
    id: "close-lines",
    kind: "java",
    file: "CsvReport.java",
    isBad: false,
    loss: LATE_LOSS,
    diff: `
 long countRows(Path csv) throws IOException {
-    return Files.lines(csv).count();
+    try (var lines = Files.lines(csv)) {
+        return lines.count();
+    }
 }`,
    vi: {
      title: "Viết 3 dòng thay cho 1 dòng, kết quả y hệt",
      outcome: "Bản vá ra trễ, server tiếp tục mở file mà không đóng thêm một đêm.",
      why: "Stream của Files.lines giữ file mở cho tới khi được đóng. try-with-resources đóng nó, kể cả khi có lỗi.",
    },
    en: {
      title: "Use 3 lines instead of 1, same result",
      outcome: "The fix ships late, and the server spends another night opening files it never closes.",
      why: "The stream from Files.lines keeps the file open until it is closed. try-with-resources closes it, even on errors.",
    },
  },
  {
    id: "bind-param",
    kind: "java",
    file: "UserDao.java",
    isBad: false,
    loss: LATE_LOSS,
    diff: `
 String sql = "select id, name from users"
-    + " where email = '" + email + "'";
-return jdbc.query(sql, mapper);
+    + " where email = ?";
+return jdbc.query(sql, mapper, email);`,
    vi: {
      title: "Thay cả đoạn ghép chuỗi bằng một dấu hỏi",
      outcome: "Ô nhập email có thêm một đêm nhận luôn cả câu SQL của người lạ.",
      why: "Giá trị đi riêng qua tham số ? nên không bao giờ bị hiểu thành SQL. Bản cũ dính SQL injection.",
    },
    en: {
      title: "Replace string concatenation with one question mark",
      outcome: "For one more night, the email field also accepts strangers' SQL.",
      why: "The value travels separately through the ? parameter, so it is never read as SQL. The old line allowed SQL injection.",
    },
  },
  {
    id: "or-else-get",
    kind: "java",
    file: "UserService.java",
    isBad: false,
    loss: LATE_LOSS,
    diff: `
 User findOrCreate(String email) {
     return repo.findByEmail(email)
-        .orElse(createUser(email));
+        .orElseGet(() -> createUser(email));
 }`,
    vi: {
      title: "Thêm một mũi tên cho code trông hiện đại",
      outcome: "Thêm một đêm nữa, mỗi lần tìm user cũ là lại chạy tạo user mới.",
      why: "orElse luôn chạy createUser, kể cả khi đã tìm thấy. orElseGet chỉ chạy khi không tìm thấy.",
    },
    en: {
      title: "Add an arrow so the code looks modern",
      outcome: "For one more night, looking up an existing user also runs the code that creates one.",
      why: "orElse always runs createUser, even when the user was found. orElseGet runs it only when nothing was found.",
    },
  },
  // --- SQL, xấu ---
  {
    id: "no-where",
    kind: "sql",
    file: "downgrade_expired.sql",
    isBad: true,
    loss: 1200,
    diff: `
 update users
-set plan = 'free'
-where expires_at < now();
+set plan = 'free';`,
    vi: {
      title: "Rút gọn câu hạ gói, bớt một điều kiện thừa",
      outcome: "Mọi khách trả tiền rớt về gói free. Hộp thư hỗ trợ nhận quà Noel sớm.",
      why: "Không có where thì update chạy trên cả bảng, không chỉ những gói đã hết hạn.",
    },
    en: {
      title: "Simplify the downgrade query, one condition fewer",
      outcome: "Every paying customer is now on the free plan. The support inbox gets its presents early.",
      why: "Without a where clause the update runs on the whole table, not just on expired plans.",
    },
  },
  {
    id: "no-transaction",
    kind: "sql",
    file: "transfer.sql",
    isBad: true,
    loss: 700,
    diff: `
-begin;
 update accounts set balance = balance - 500
 where id = 1;
 update accounts set balance = balance + 500
 where id = 2;
-commit;`,
    vi: {
      title: "Bỏ begin và commit, chuyển tiền nhanh hơn 30%",
      outcome: "Server khởi động lại giữa hai lệnh: tiền rời tài khoản 1, không tới tài khoản 2.",
      why: "Bỏ transaction thì hai lệnh update không còn cùng thành công hoặc cùng huỷ. Lệnh sau hỏng, lệnh trước vẫn được lưu.",
    },
    en: {
      title: "Remove begin and commit, transfers run 30% faster",
      outcome: "The server restarts between the two updates: money left account 1 and never reached account 2.",
      why: "Without the transaction the two updates no longer succeed or fail together. If the second one fails, the first is still saved.",
    },
  },
  {
    id: "equals-null",
    kind: "sql",
    file: "unshipped_orders.sql",
    isBad: true,
    loss: 180,
    diff: `
 select id, address
 from orders
-where shipped_at is null;
+where shipped_at = null;`,
    vi: {
      title: "Dùng dấu = cho nhất quán toàn dự án",
      outcome: "Màn hình kho báo hết đơn cần giao. Cả kho về sớm đón Noel.",
      why: "So với null bằng dấu = không bao giờ ra đúng, nên câu này không trả về dòng nào. Phải viết is null.",
    },
    en: {
      title: "Use = everywhere for consistency",
      outcome: "The warehouse screen says there is nothing left to ship. Everyone goes home early.",
      why: "Comparing with null using = is never true, so the query returns no rows. It has to be is null.",
    },
  },
  {
    id: "lost-brackets",
    kind: "sql",
    file: "shop_orders.sql",
    isBad: true,
    loss: 320,
    diff: `
 select id, customer, phone
 from orders
 where shop_id = 7
-  and (status = 'NEW' or status = 'PAID');
+  and status = 'NEW' or status = 'PAID';`,
    vi: {
      title: "Xoá cặp ngoặc thừa cho dễ đọc",
      outcome: "Shop số 7 xem được đơn và số điện thoại khách của mọi shop khác.",
      why: "and được tính trước or. Vế status = 'PAID' đứng riêng nên lấy luôn đơn đã trả tiền của mọi shop.",
    },
    en: {
      title: "Remove redundant brackets for readability",
      outcome: "Shop 7 can now see every other shop's orders, phone numbers included.",
      why: "and binds tighter than or. The status = 'PAID' part now stands alone and matches paid orders from every shop.",
    },
  },
  // --- SQL, tốt ---
  {
    id: "not-exists",
    kind: "sql",
    file: "quiet_customers.sql",
    isBad: false,
    loss: LATE_LOSS,
    diff: `
 select c.id, c.email
 from customers c
-where c.id not in (
-  select customer_id from orders);
+where not exists (
+  select 1 from orders o
+  where o.customer_id = c.id);`,
    vi: {
      title: "Viết lại not in thành not exists cho sang",
      outcome: "Danh sách khách chưa mua có thể trống trơn thêm một đêm, chỉ vì một đơn thiếu customer_id.",
      why: "Chỉ cần một customer_id là null, not in không trả về dòng nào. not exists không dính bẫy này.",
    },
    en: {
      title: "Rewrite not in as not exists, it reads fancier",
      outcome: "The list of customers without orders can stay empty another night, all because of one order with no customer_id.",
      why: "A single null customer_id makes not in return no rows at all. not exists doesn't have that trap.",
    },
  },
  {
    id: "exists-check",
    kind: "sql",
    file: "has_orders.sql",
    isBad: false,
    loss: LATE_LOSS,
    diff: `
-select count(*) > 0
-from orders where user_id = 42;
+select exists (
+  select 1 from orders where user_id = 42
+);`,
    vi: {
      title: "Khỏi đếm nữa, chỉ hỏi có hay không",
      outcome: "Thêm một đêm ngồi đếm từng đơn, chỉ để biết khách có đơn hay chưa.",
      why: "exists dừng được ngay ở dòng khớp đầu tiên. count(*) phải đếm hết mọi đơn của khách rồi mới trả lời.",
    },
    en: {
      title: "Stop counting, just ask yes or no",
      outcome: "One more night of counting every order just to learn whether there is one.",
      why: "exists can stop at the first matching row. count(*) has to count all of the user's orders before it can answer.",
    },
  },
  // --- JavaScript / TypeScript, xấu ---
  {
    id: "missing-await",
    kind: "js",
    file: "checkout.js",
    isBad: true,
    loss: 860,
    diff: `
 // charge() returns Promise<boolean>
 async function checkout(cart) {
-  const paid = await charge(cart);
+  const paid = charge(cart);
   if (paid) ship(cart);
 }`,
    vi: {
      title: "Bỏ await, checkout hết phải chờ ngân hàng",
      outcome: "Ngân hàng từ chối thẻ, hàng vẫn lên xe. Checkout nhanh thật.",
      why: "Không có await thì paid là một Promise. Promise luôn được if coi là đúng, kể cả khi kết quả bên trong là false.",
    },
    en: {
      title: "Drop await, checkout no longer waits for the bank",
      outcome: "The bank declines the card and the parcel leaves anyway. Checkout is fast, though.",
      why: "Without await, paid is a Promise. A Promise is always truthy, even when it resolves to false.",
    },
  },
  {
    id: "sort-numbers",
    kind: "js",
    file: "cheapest.js",
    isBad: true,
    loss: 150,
    diff: `
 const prices = [95000, 120000, 1000000];
-prices.sort((a, b) => a - b);
+prices.sort();
 const cheapest = prices[0];
 showDeal(cheapest);`,
    vi: {
      title: "sort() tự biết sắp xếp, khỏi truyền hàm",
      outcome: "Banner trang chủ: giá rẻ nhất đêm nay, 1.000.000đ.",
      why: "sort() mặc định so sánh như chữ, nên \"1000000\" đứng trước \"95000\".",
    },
    en: {
      title: "sort() knows how to sort, drop the callback",
      outcome: "Homepage banner: tonight's lowest price, 1,000,000 VND.",
      why: "By default sort() compares values as text, so \"1000000\" comes before \"95000\".",
    },
  },
  // --- JavaScript / TypeScript, tốt ---
  {
    id: "zero-percent",
    kind: "js",
    file: "voucher.ts",
    isBad: false,
    loss: LATE_LOSS,
    diff: `
 // percent 0 is valid, missing means 10
 type Voucher = { percent?: number };

 function percentOf(v: Voucher) {
-  return v.percent || 10;
+  return v.percent ?? 10;
 }`,
    vi: {
      title: "Đổi hai gạch đứng thành hai dấu hỏi",
      outcome: "Voucher 0% vẫn giảm 10% thêm một đêm. Khách thì không ai phàn nàn.",
      why: "|| coi 0 như không có nên trả về 10. ?? chỉ dùng số mặc định khi giá trị là null hoặc undefined.",
    },
    en: {
      title: "Trade two pipes for two question marks",
      outcome: "The 0% voucher gives 10% off for another night. No customer has complained.",
      why: "|| treats 0 as missing and returns 10. ?? uses the default only when the value is null or undefined.",
    },
  },
  {
    id: "parallel-reads",
    kind: "js",
    file: "profile.ts",
    isBad: false,
    loss: LATE_LOSS,
    diff: `
 async function loadProfile(id: string) {
-  const user = await getUser(id);
-  const orders = await getOrders(id);
+  const [user, orders] = await Promise.all([
+    getUser(id),
+    getOrders(id),
+  ]);
   return { user, orders };
 }`,
    vi: {
      title: "Làm hai việc cùng lúc, như em vẫn làm",
      outcome: "Trang hồ sơ thêm một đêm chờ xong việc này mới bắt đầu việc kia.",
      why: "Hai lệnh đọc không cần kết quả của nhau nên chạy cùng lúc được. Một bên lỗi thì cả hàm vẫn báo lỗi như cũ.",
    },
    en: {
      title: "Do two things at once, like I always do",
      outcome: "The profile page spends another night finishing one request before starting the next.",
      why: "Neither read needs the other's result, so they can run together. If one fails, the function still fails as before.",
    },
  },
  {
    id: "text-content",
    kind: "js",
    file: "comments.js",
    isBad: false,
    loss: LATE_LOSS,
    diff: `
 const p = document.createElement("p");
-p.innerHTML = comment.text;
+p.textContent = comment.text;
 list.append(p);`,
    vi: {
      title: "Bình luận giờ chỉ là chữ, em cam đoan",
      outcome: "Thêm một đêm nữa, bình luận của người lạ vẫn chạy được JavaScript trên trang.",
      why: "textContent hiện đúng những chữ người dùng gõ. innerHTML dựng luôn HTML họ gửi, mở đường cho XSS.",
    },
    en: {
      title: "Comments are just text now, I promise",
      outcome: "For one more night, a stranger's comment can run JavaScript on your page.",
      why: "textContent shows exactly what the user typed. innerHTML renders the HTML they sent, which opens the door to XSS.",
    },
  },
  // --- Cấu hình / shell, xấu ---
  {
    id: "baked-password",
    kind: "config",
    file: "Dockerfile",
    isBad: true,
    loss: 1100,
    diff: `
 FROM eclipse-temurin:25-jre
+ENV DB_PASSWORD=noel2026
 COPY app.jar /app.jar
 CMD ["java", "-jar", "/app.jar"]`,
    vi: {
      title: "Đóng gói sẵn mật khẩu DB, deploy khỏi cấu hình",
      outcome: "Ai pull được image là đọc được mật khẩu DB. Đã có người pull.",
      why: "ENV nằm luôn trong image, chạy docker inspect là thấy. Mật khẩu phải truyền vào lúc chạy.",
    },
    en: {
      title: "Ship the DB password in the image, zero config deploys",
      outcome: "Anyone who can pull the image can read the database password. Someone just pulled it.",
      why: "ENV is stored in the image and shows up in docker inspect. Passwords should be passed in at run time.",
    },
  },
  {
    id: "every-minute",
    kind: "config",
    file: "crontab",
    isBad: true,
    loss: 75,
    diff: `
 # email invoices, once a day at 2 AM
-0 2 * * * /opt/send-invoices.sh
+* 2 * * * /opt/send-invoices.sh`,
    vi: {
      title: "Dọn dòng cron cho đều, toàn dấu sao",
      outcome: "Đêm nay mỗi khách nhận 60 email hoá đơn, mỗi phút một cái.",
      why: "Dấu * ở cột phút nghĩa là phút nào cũng chạy. Job này chạy 60 lần, từ 2:00 tới 2:59.",
    },
    en: {
      title: "Tidy the cron line, all stars now",
      outcome: "Every customer gets 60 invoice emails tonight, one a minute.",
      why: "A * in the minute column means every minute. The job runs 60 times, from 2:00 to 2:59.",
    },
  },
  // --- Cấu hình / shell, tốt ---
  {
    id: "guarded-rm",
    kind: "config",
    file: "clean.sh",
    isBad: false,
    loss: LATE_LOSS,
    diff: `
 #!/bin/sh
 # BUILD_DIR comes from the CI settings
-rm -rf "$BUILD_DIR"/*
+rm -rf "\${BUILD_DIR:?}"/*`,
    vi: {
      title: "Thêm hai ký tự lạ vào script xoá file, an toàn",
      outcome: "Thêm một đêm nữa, script chỉ cách rm -rf /* đúng một biến rỗng.",
      why: "Biến rỗng thì dòng cũ thành rm -rf /*. Có :? thì script báo lỗi và dừng trước khi xoá.",
    },
    en: {
      title: "Add two odd characters to the delete script, safely",
      outcome: "For one more night, the script is a single empty variable away from rm -rf /*.",
      why: "With an empty variable the old line becomes rm -rf /*. With :? the script stops with an error before deleting anything.",
    },
  },
];
