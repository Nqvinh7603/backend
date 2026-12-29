import type { Notebook } from "../types";

// Sổ tay Java core: mỗi trang một chủ đề con, Junior → Senior, theo Java 25 LTS. Luật độ dài ở types.ts (test giữ).
export const javaCore: Notebook = {
  id: "java-core",
  title: { vi: "Java core", en: "Java core" },
  summary: {
    vi: "OOP, String và immutable, equals/hashCode, Collections, exception, generics, lambda và Stream, Optional, bộ nhớ JVM và garbage collector.",
    en: "OOP, Strings and immutability, equals/hashCode, Collections, exceptions, generics, lambdas and streams, Optional, JVM memory and garbage collection.",
  },
  priceVnd: 25_000,
  pages: [
    {
      id: "oop",
      title: { vi: "OOP trong Java", en: "OOP in Java" },
      topics: ["oop-design"],
      picture: "oop",
      blocks: [
        {
          id: "four-pillars",
          title: { vi: "Bốn tính chất của OOP", en: "The four pillars of OOP" },
          key: {
            vi: "OOP có bốn tính chất: trừu tượng, đa hình, kế thừa và đóng gói.",
            en: "OOP has four pillars: abstraction, polymorphism, inheritance and encapsulation.",
          },
          hook: {
            vi: "Hay nhầm hai cái: đóng gói bảo vệ dữ liệu, trừu tượng giấu cách cài đặt.",
            en: "Two are often mixed up: encapsulation protects data, abstraction hides the implementation.",
          },
          points: [],
          art: {
            kind: "tree",
            root: {
              label: "OOP",
              children: [
                { label: { vi: "Trừu tượng", en: "Abstraction" }, note: { vi: "cho biết làm được gì, giấu cách làm", en: "shows what it does, hides how" } },
                { label: { vi: "Đa hình", en: "Polymorphism" }, note: { vi: "cùng lời gọi, hành vi theo object thật", en: "same call, behaviour of the actual object" } },
                { label: { vi: "Kế thừa", en: "Inheritance" }, note: { vi: "lớp con dùng lại và mở rộng lớp cha", en: "a subclass reuses and extends its parent" } },
                { label: { vi: "Đóng gói", en: "Encapsulation" }, note: { vi: "field private, chỉ đổi qua method", en: "private fields, changed only via methods" } },
              ],
            },
          },
        },
        {
          id: "access-modifiers",
          title: { vi: "Access modifier: private, protected, public", en: "Access modifiers: private, protected, public" },
          key: {
            vi: "Nên để field là private và chỉ mở rộng phạm vi khi thật sự cần.",
            en: "Keep fields private and widen access only when you really need to.",
          },
          points: [
            {
              vi: "Class ngoài cùng chỉ có thể là public hoặc package-private.",
              en: "A top-level class can only be public or package-private.",
            },
            {
              vi: "Method trong interface mặc định là public.",
              en: "Interface methods are public by default.",
            },
          ],
          art: {
            kind: "layers",
            items: [
              { label: "public", note: { vi: "mọi nơi (module phải `exports` package)", en: "everywhere (a module must `exports` the package)" } },
              { label: "protected", note: { vi: "cùng package và lớp con", en: "same package and subclasses" } },
              { label: { vi: "không ghi gì", en: "no keyword" }, note: { vi: "cùng package", en: "same package" } },
              { label: "private", note: { vi: "chỉ trong class", en: "the class only" } },
            ],
          },
        },
        {
          id: "overload-override",
          title: { vi: "Khác nhau giữa overload và override", en: "Overload vs override" },
          key: {
            vi: "Compiler chọn overload theo kiểu khai báo, JVM chọn override theo object thật.",
            en: "The compiler picks overloads by declared type; the JVM picks overrides by the actual object.",
          },
          points: [
            {
              vi: "Overload là cùng tên method nhưng khác danh sách tham số.",
              en: "Overloads share a method name but have different parameter lists.",
            },
            {
              vi: "Hai method chỉ khác kiểu trả về thì lỗi compile.",
              en: "Two methods that differ only in return type do not compile.",
            },
            {
              vi: "Method static, private, final không override được.",
              en: "Static, private and final methods cannot be overridden.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: "Overload",
                items: [
                  { vi: "Cùng tên, khác tham số", en: "Same name, different parameters" },
                  { vi: "Compiler chọn", en: "The compiler picks" },
                  "`print(int)`, `print(String)`",
                ],
              },
              {
                name: "Override",
                items: [
                  { vi: "Lớp con viết lại method của lớp cha", en: "A subclass rewrites a parent method" },
                  { vi: "JVM chọn lúc chạy", en: "The JVM picks at run time" },
                  { vi: "`Animal a = new Dog()` chạy `Dog.speak()`", en: "`Animal a = new Dog()` runs `Dog.speak()`" },
                ],
              },
            ],
          },
          wide: true,
        },
        {
          id: "abstract-vs-interface",
          title: { vi: "Khác nhau giữa abstract class và interface", en: "Abstract class vs interface" },
          key: {
            vi: "Abstract class giữ state chung cho lớp con, interface mô tả khả năng của class.",
            en: "An abstract class holds state shared by its subclasses; an interface describes what a class can do.",
          },
          points: [
            {
              vi: "Hai interface trùng default method thì class phải tự override.",
              en: "If two interfaces share a default method, the class must override it.",
            },
          ],
          art: {
            kind: "table",
            head: ["", "abstract class", "interface"],
            rows: [
              [
                { vi: "Field", en: "Fields" },
                { vi: "có field của từng object", en: "instance fields allowed" },
                { vi: "chỉ có hằng static final", en: "static final constants only" },
              ],
              [
                "Constructor",
                { vi: "có", en: "yes" },
                { vi: "không", en: "no" },
              ],
              [
                { vi: "Kế thừa", en: "Inherit" },
                { vi: "một class", en: "one class" },
                { vi: "nhiều interface", en: "many interfaces" },
              ],
              [
                "Method",
                { vi: "abstract + thường", en: "abstract + concrete" },
                "abstract, default, static, private",
              ],
            ],
          },
        },
        {
          id: "composition",
          title: { vi: "Composition thay cho kế thừa", en: "Composition over inheritance" },
          key: {
            vi: "Nên chứa object khác trong field thay vì kế thừa chỉ để dùng lại code.",
            en: "Hold another object in a field instead of inheriting just to reuse code.",
          },
          hook: {
            vi: "Chỉ nên kế thừa khi lớp con thay được lớp cha ở mọi chỗ.",
            en: "Inherit only when the subclass can stand in for its parent everywhere.",
          },
          points: [
            {
              vi: "`java.util.Stack` kế thừa Vector là ví dụ sai ngay trong JDK.",
              en: "`java.util.Stack` extending Vector is a mistake inside the JDK itself.",
            },
            {
              vi: "Khi test, có thể truyền object giả vào field đó.",
              en: "In a test you can pass a fake object into that field.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: { vi: "Kế thừa", en: "Inheritance" },
                items: [
                  "`class Stack extends Vector`",
                  { vi: "Có luôn `add(0, x)`, chèn được xuống đáy", en: "Also gets `add(0, x)`, which inserts at the bottom" },
                  { vi: "Lớp cha đổi bên trong, lớp con dễ hỏng", en: "Can break when the parent's implementation changes" },
                ],
              },
              {
                name: "Composition",
                items: [
                  { vi: "`class Stack` có field `Deque`", en: "`class Stack` has a `Deque` field" },
                  { vi: "Chỉ mở `push`, `pop`, `peek`", en: "Exposes only `push`, `pop`, `peek`" },
                  { vi: "Thay được object bên trong, kể cả lúc chạy", en: "The inner object can be swapped, even at runtime" },
                ],
              },
            ],
          },
        },
        {
          id: "solid",
          title: { vi: "SOLID: năm nguyên tắc thiết kế class", en: "SOLID: five class design principles" },
          key: {
            vi: "SOLID là năm nguyên tắc thiết kế giúp sửa code ít ảnh hưởng chỗ khác.",
            en: "SOLID is five design principles that keep a change from affecting other code.",
          },
          points: [
            {
              vi: "Nhận một interface qua constructor là cách áp dụng chữ D.",
              en: "Taking an interface through the constructor applies the D.",
            },
          ],
          art: {
            kind: "table",
            head: [
              { vi: "Nguyên tắc", en: "Principle" },
              { vi: "Nghĩa là", en: "Meaning" },
            ],
            rows: [
              ["Single responsibility", { vi: "mỗi class chỉ có một lý do để sửa", en: "a class has one reason to change" }],
              ["Open/closed", { vi: "thêm tính năng bằng class mới, ít sửa code cũ", en: "add features with new classes, not by editing old ones" }],
              ["Liskov substitution", { vi: "lớp con thay được lớp cha mà chương trình vẫn đúng", en: "a subclass can replace its parent and the program stays correct" }],
              ["Interface segregation", { vi: "chia interface nhỏ, không bắt implement method thừa", en: "small interfaces, no unneeded methods to implement" }],
              ["Dependency inversion", { vi: "phụ thuộc vào interface thay vì class cụ thể", en: "depend on interfaces instead of concrete classes" }],
            ],
          },
        },
        {
          id: "sealed",
          title: { vi: "sealed interface, record và switch pattern", en: "Sealed interfaces, records and pattern switch" },
          key: {
            vi: "sealed giới hạn các lớp con, nhờ đó switch đủ case không cần default.",
            en: "sealed limits the subtypes, so a switch that covers them all needs no default.",
          },
          points: [
            {
              vi: "Thêm lớp con mới thì switch thiếu case sẽ lỗi compile.",
              en: "Add a subtype and any switch missing that case fails to compile.",
            },
            {
              vi: "`case Circle c` vừa kiểm tra kiểu vừa gán biến `c`.",
              en: "`case Circle c` checks the type and assigns the variable `c`.",
            },
            {
              vi: "sealed có từ Java 17, switch pattern có từ Java 21.",
              en: "sealed arrived in Java 17, pattern switch in Java 21.",
            },
          ],
          art: {
            kind: "tree",
            root: {
              label: "`sealed interface Shape`",
              note: "`permits Circle, Square, Polygon`",
              children: [
                { label: "`record Circle`", note: { vi: "record vốn đã final", en: "a record is already final" } },
                { label: "`final class Square`", note: { vi: "không ai kế thừa được nữa", en: "nobody can extend it" } },
                {
                  label: "`non-sealed class Polygon`",
                  note: { vi: "mở lại cho kế thừa", en: "open for extension again" },
                  children: [{ label: "`class Hexagon`", note: { vi: "switch xếp vào `case Polygon`", en: "a switch matches it as `Polygon`" } }],
                },
              ],
            },
          },
        },
      ],
      questions: [
        {
          q: { vi: "Bốn tính chất của OOP là gì?", en: "What are the four pillars of OOP?" },
          a: {
            vi: "Trừu tượng, đa hình, kế thừa và đóng gói. Ví dụ đóng gói là để field private rồi kiểm tra dữ liệu trong method; đa hình là gọi `a.speak()` và chạy đúng bản của Dog.",
            en: "Abstraction, polymorphism, inheritance and encapsulation. Encapsulation, for example, is a private field validated in a method; polymorphism is calling `a.speak()` and getting Dog's version.",
          },
          question: { topic: "oop-design", slug: "oop-four-pillars-java" },
        },
        {
          q: { vi: "Abstract class và interface khác nhau thế nào?", en: "Abstract class vs interface?" },
          a: {
            vi: "Abstract class có field riêng cho từng object và constructor, nhưng mỗi class chỉ kế thừa được một. Interface không giữ state, đổi lại một class implement được nhiều interface.",
            en: "An abstract class can have instance fields and a constructor, but a class extends only one. An interface holds no state, but a class can implement many.",
          },
          question: { topic: "oop-design", slug: "abstract-class-vs-interface" },
        },
        {
          q: { vi: "Vì sao ưu tiên composition hơn kế thừa?", en: "Why composition over inheritance?" },
          a: {
            vi: "Vì class không bị phụ thuộc vào cách cài đặt của lớp cha. Muốn đổi hành vi thì thay object bên trong, và khi test có thể truyền object giả vào.",
            en: "Because the class does not depend on a parent's implementation. You change behaviour by swapping the inner object, and tests can pass in a fake one.",
          },
          question: { topic: "oop-design", slug: "composition-over-inheritance" },
        },
      ],
      recall: [
        { vi: "OOP: trừu tượng, đa hình, kế thừa, đóng gói.", en: "OOP: abstraction, polymorphism, inheritance, encapsulation." },
        { vi: "Để field private, chỉ mở khi cần.", en: "Keep fields private; open them only when needed." },
        { vi: "Overload chọn lúc compile, override chọn lúc chạy.", en: "Overloads are chosen at compile time, overrides at runtime." },
        { vi: "Abstract class có state, interface implement được nhiều.", en: "An abstract class has state; a class can implement many interfaces." },
        { vi: "Chỉ dùng lại code thì chọn composition.", en: "To reuse code only, choose composition." },
        { vi: "Switch trên sealed type được compiler kiểm đủ case.", en: "The compiler checks that a switch on a sealed type covers every case." },
      ],
    },
    {
      id: "string-immutability",
      title: { vi: "String và class immutable", en: "Strings and immutable classes" },
      topics: ["java-core"],
      picture: "post",
      blocks: [
        {
          id: "stack-heap",
          wide: true,
          title: { vi: "Khác nhau giữa stack và heap", en: "Stack vs heap" },
          key: {
            vi: "Biến cục bộ nằm trên stack của thread, còn object nằm trên heap dùng chung.",
            en: "Local variables live on the thread's stack, while objects live on the shared heap.",
          },
          points: [
            {
              vi: "Java luôn truyền theo giá trị; với object là chép tham chiếu.",
              en: "Java always passes by value; for objects it copies the reference.",
            },
            {
              vi: "Đệ quy không có điểm dừng gây StackOverflowError.",
              en: "Recursion without a base case causes StackOverflowError.",
            },
            {
              vi: "Heap đầy object còn dùng thì JVM ném OutOfMemoryError.",
              en: "A heap full of objects still in use causes OutOfMemoryError.",
            },
          ],
          art: {
            kind: "slots",
            rows: [
              { label: { vi: "Stack của thread 1", en: "Stack of thread 1" }, items: ["`total = 90`", "`order` → Order 7"] },
              { label: { vi: "Stack của thread 2", en: "Stack of thread 2" }, items: ["`i = 3`", "`order` → Order 7"] },
              { label: { vi: "Heap dùng chung", en: "Shared heap" }, items: ["`Order { id = 7 }`", '`"An"`', "`int[3]`"] },
            ],
          },
        },
        {
          id: "string-pool",
          title: {
            vi: "String pool và so sánh chuỗi bằng equals",
            en: "The String pool and comparing strings with equals",
          },
          key: {
            vi: "Với String, `==` so sánh tham chiếu còn `equals` so sánh nội dung.",
            en: "For Strings, `==` compares references and `equals` compares content.",
          },
          points: [
            {
              vi: "`a == b` là true, còn `a == c` là false.",
              en: "`a == b` is true, but `a == c` is false.",
            },
            {
              vi: "`a.equals(c)` là true vì hai chuỗi cùng nội dung.",
              en: "`a.equals(c)` is true because both hold the same text.",
            },
            {
              vi: '`c.intern()` trả về bản `"hi"` trong pool.',
              en: '`c.intern()` returns the pooled `"hi"`.',
            },
          ],
          art: {
            kind: "tree",
            root: {
              label: "Heap",
              note: { vi: "chứa cả String pool từ Java 7", en: "has held the String pool since Java 7" },
              children: [
                {
                  label: "String pool",
                  note: { vi: "literal giống nhau dùng chung object", en: "identical literals share one object" },
                  children: [{ label: '`"hi"`', note: { vi: '`a = "hi"` và `b = "hi"` cùng trỏ tới', en: '`a = "hi"` and `b = "hi"` both point here' } }],
                },
                { label: '`new String("hi")`', note: { vi: "object riêng, `c` trỏ tới", en: "a separate object, `c` points here" } },
              ],
            },
          },
        },
        {
          id: "why-immutable",
          title: {
            vi: "Lý do String là immutable",
            en: "Why String is immutable",
          },
          key: {
            vi: "String immutable nên dùng chung an toàn và làm key của HashMap ổn định.",
            en: "String is immutable, so it is safe to share and stable as a HashMap key.",
          },
          hook: {
            vi: "Lỗi hay gặp: gọi `s.toUpperCase()` mà quên gán lại vào `s`.",
            en: "Common mistake: calling `s.toUpperCase()` without assigning the result back to `s`.",
          },
          art: {
            kind: "flow",
            steps: [
              '`s = "an"`',
              "`s.toUpperCase()`",
              { vi: 'tạo chuỗi mới `"AN"`', en: 'creates a new `"AN"`' },
              { vi: '`s` vẫn là `"an"`', en: '`s` is still `"an"`' },
            ],
          },
          points: [
            {
              vi: "Nhiều biến dùng chung một chuỗi trong pool vẫn an toàn.",
              en: "Many variables can share one pooled string without affecting each other.",
            },
            {
              vi: "Nhiều thread đọc cùng một String mà không cần khoá.",
              en: "Many threads can read the same String without locking.",
            },
            {
              vi: "String nhớ lại `hashCode` nên tra HashMap nhiều lần nhanh hơn.",
              en: "String caches its `hashCode`, so repeated HashMap lookups are faster.",
            },
          ],
        },
        {
          id: "string-builder",
          title: {
            vi: "Khác nhau giữa String, StringBuilder, StringBuffer",
            en: "String vs StringBuilder vs StringBuffer",
          },
          key: {
            vi: "Khi nối chuỗi trong vòng lặp, nên dùng StringBuilder thay cho dấu `+`.",
            en: "When you concatenate in a loop, use StringBuilder instead of `+`.",
          },
          points: [
            {
              vi: "Dùng `+` trong vòng lặp thì mỗi lượt chép lại cả chuỗi.",
              en: "Using `+` in a loop copies the whole string on every pass.",
            },
            {
              vi: "Nối vài chuỗi trong một câu lệnh thì `+` vẫn ổn.",
              en: "Joining a few strings in one statement with `+` is fine.",
            },
            {
              vi: "StringBuilder không thread-safe; StringBuffer thì có nhưng nay ít dùng.",
              en: "StringBuilder is not thread-safe; StringBuffer is, but it is rarely used now.",
            },
          ],
          hook: {
            vi: "Hình đếm số ký tự phải chép khi thêm 1.000 lần, mỗi lần một ký tự.",
            en: "The bars count characters copied when you append one character 1,000 times.",
          },
          art: {
            kind: "bars",
            bars: [
              { label: { vi: "`s = s + c` trong vòng lặp", en: "`s = s + c` in a loop" }, value: 500_500, show: { vi: "500.500 ký tự", en: "500,500 characters" } },
              { label: { vi: "`sb.append(c)`, tính cả lúc nới mảng", en: "`sb.append(c)`, array growth included" }, value: 2_122, show: { vi: "2.122 ký tự", en: "2,122 characters" } },
            ],
          },
        },
        {
          id: "integer-cache",
          title: { vi: "Integer cache và so sánh Integer bằng equals", en: "The Integer cache and comparing Integers with equals" },
          key: {
            vi: "Integer là object nên phải so sánh giá trị bằng `equals`, đừng dùng `==`.",
            en: "Integer is an object, so compare values with `equals`, not `==`.",
          },
          points: [
            {
              vi: "Java cache sẵn các Integer từ -128 đến 127.",
              en: "Java caches the Integers from -128 to 127.",
            },
            {
              vi: "So sánh Integer với int thì Java so sánh giá trị.",
              en: "Comparing an Integer with an int compares the values.",
            },
            {
              vi: "Gán Integer đang `null` cho biến int ném NullPointerException.",
              en: "Assigning a `null` Integer to an int throws NullPointerException.",
            },
          ],
          hook: {
            vi: "Test với số nhỏ vẫn chạy đúng, tới số từ 128 trở lên mới sai.",
            en: "Tests with small numbers pass; the bug appears from 128 upwards.",
          },
          art: {
            kind: "slots",
            rows: [
              { label: "`a, b = 127`", items: [{ vi: "Integer 127 (chung, từ cache)", en: "Integer 127 (shared, cached)" }] },
              { label: "`c = 128`", items: [{ vi: "Integer 128 (object thứ nhất)", en: "Integer 128 (first object)" }] },
              { label: "`d = 128`", items: [{ vi: "Integer 128 (object thứ hai)", en: "Integer 128 (second object)" }] },
            ],
          },
        },
        {
          id: "immutable-class",
          title: {
            vi: "Cách viết class immutable",
            en: "How to write an immutable class",
          },
          key: {
            vi: "Class immutable là final, mọi field đều private final và không có setter.",
            en: "An immutable class is final, all its fields are private final, and it has no setters.",
          },
          points: [
            {
              vi: "Chép List ngay trong constructor để bên ngoài không sửa được.",
              en: "Copy a List in the constructor so callers cannot change it.",
            },
            {
              vi: "`List.copyOf` trả bản không sửa được, getter khỏi chép lại.",
              en: "`List.copyOf` returns an unmodifiable copy, so the getter need not copy again.",
            },
            {
              vi: "Phần tử trong List cũng phải immutable.",
              en: "The elements inside the List must be immutable too.",
            },
          ],
          hook: {
            vi: "`record` có sẵn field final nhưng không tự chép List.",
            en: "A `record` gives you final fields but does not copy Lists for you.",
          },
          art: {
            kind: "code",
            lines: [
              {
                code: "record Order(List<Item> items) {",
              },
              {
                code: "  Order { items = List.copyOf(items); } }",
                note: { vi: "compact constructor: chép List", en: "compact constructor: copies the List" },
              },
            ],
          },
        },
      ],
      questions: [
        {
          q: {
            vi: "Vì sao String là immutable?",
            en: "Why is String immutable?",
          },
          a: {
            vi: "Để các literal giống nhau dùng chung một object trong pool, nhiều thread đọc mà không cần khoá, và hashCode không đổi khi làm key của HashMap.",
            en: "So identical literals can share one pooled object, threads can read it without locks, and its hashCode never changes when it is a HashMap key.",
          },
          question: {
            topic: "java-core",
            slug: "java-string-immutability-string-pool",
          },
        },
        {
          q: {
            vi: "String, StringBuilder, StringBuffer khác nhau thế nào?",
            en: "String vs StringBuilder vs StringBuffer?",
          },
          a: {
            vi: "String không đổi được. StringBuilder đổi được nhưng không thread-safe, em dùng khi nối chuỗi trong vòng lặp. StringBuffer giống StringBuilder nhưng method là synchronized, nay ít dùng.",
            en: "String is immutable. StringBuilder is mutable but not thread-safe; I use it to build strings in loops. StringBuffer is the same with synchronized methods and is rarely used today.",
          },
          question: {
            topic: "java-core",
            slug: "string-vs-stringbuilder-vs-stringbuffer",
          },
        },
        {
          q: {
            vi: "Thiết kế class immutable thế nào?",
            en: "How do you design an immutable class?",
          },
          a: {
            vi: "Em để class final, field private final, không viết setter. Field kiểu List thì chép bằng `List.copyOf` trong constructor. Với class chỉ chứa dữ liệu, em dùng record.",
            en: "I make the class final with private final fields and no setters. A List field is copied with `List.copyOf` in the constructor. For plain data classes I use a record.",
          },
          question: { topic: "java-core", slug: "java-immutable-class-design" },
        },
      ],
      recall: [
        {
          vi: "Object trên heap, biến cục bộ trên stack.",
          en: "Objects on the heap, locals on the stack.",
        },
        {
          vi: "So sánh nội dung bằng equals, đừng dùng ==.",
          en: "Compare content with equals, not ==.",
        },
        {
          vi: "Literal giống nhau dùng chung object trong pool.",
          en: "Identical literals share one pooled object.",
        },
        {
          vi: "Nối chuỗi trong vòng lặp thì dùng StringBuilder.",
          en: "Use StringBuilder to concatenate in a loop.",
        },
        { vi: "Integer từ -128 đến 127 được cache sẵn.", en: "Integers from -128 to 127 are cached." },
        {
          vi: "Class immutable: field final, không setter, chép List.",
          en: "Immutable class: final fields, no setters, copied Lists.",
        },
      ],
    },
    {
      id: "equals-hashcode",
      title: { vi: "equals và hashCode", en: "equals and hashCode" },
      topics: ["java-core"],
      blocks: [
        {
          id: "contract",
          title: {
            vi: "Quy ước giữa equals và hashCode",
            en: "The equals and hashCode contract",
          },
          key: {
            vi: "Hai object bằng nhau theo `equals` thì bắt buộc phải có cùng `hashCode`.",
            en: "Two objects that are equal by `equals` must have the same `hashCode`.",
          },
          points: [
            {
              vi: "Hai object khác nhau mà trùng hash gọi là hash collision.",
              en: "Two different objects with the same hash are a hash collision.",
            },
            {
              vi: "`equals` phải phản xạ, đối xứng, bắc cầu và nhất quán.",
              en: "`equals` must be reflexive, symmetric, transitive and consistent.",
            },
            {
              vi: "`x.equals(null)` phải trả false, không được ném lỗi.",
              en: "`x.equals(null)` must return false, not throw.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: { vi: "`equals` trả true", en: "`equals` returns true" },
                items: [{ vi: "`hashCode` bắt buộc bằng nhau", en: "`hashCode` must be equal" }, '`"An"`, `new String("An")`'],
              },
              {
                name: { vi: "`hashCode` bằng nhau", en: "Same `hashCode`" },
                items: [
                  { vi: "`equals` chưa chắc trả true", en: "`equals` may still return false" },
                  { vi: '`"Aa"`, `"BB"` cùng hash 2112', en: '`"Aa"`, `"BB"` both hash to 2112' },
                ],
              },
            ],
          },
        },
        {
          id: "how-lookup",
          title: {
            vi: "Cách HashMap dùng hashCode và equals để tìm key",
            en: "How HashMap uses hashCode and equals to find a key",
          },
          key: {
            vi: "HashMap dùng `hashCode` để chọn bucket, rồi dùng `equals` để tìm đúng key.",
            en: "HashMap uses `hashCode` to pick the bucket, then `equals` to find the exact key.",
          },
          points: [
            {
              vi: "Trong bucket, HashMap so hash trước, trùng mới gọi `equals`.",
              en: "Inside a bucket, it compares hashes first and calls `equals` only on a match.",
            },
            {
              vi: "`hashCode` trả hằng số vẫn đúng nhưng tra cứu chậm.",
              en: "A constant `hashCode` is still correct, but lookups get slow.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              '`map.get("Lan")`',
              { vi: "tính `hashCode()`", en: "compute `hashCode()`" },
              { vi: "chọn bucket", en: "pick the bucket" },
              { vi: "so hash từng node", en: "compare each node's hash" },
              { vi: "gọi `equals()`", en: "call `equals()`" },
              { vi: "trả value", en: "return the value" },
            ],
          },
        },
        {
          id: "forget-hashcode",
          title: { vi: "Lỗi override equals mà quên hashCode", en: "Overriding equals but forgetting hashCode" },
          key: {
            vi: "Override `equals` mà quên `hashCode` thì HashSet không tìm thấy object bằng nó.",
            en: "If you override `equals` but not `hashCode`, HashSet cannot find an equal object.",
          },
          hook: {
            vi: "Hash mặc định của hai object thường khác nhau: `add` vào bucket 5, `contains` lại tìm ở bucket 11.",
            en: "Default hashes of two objects usually differ: `add` used bucket 5, `contains` looks in bucket 11.",
          },
          points: [
            {
              vi: "`set.contains(new Point(1, 2))` gần như luôn trả false.",
              en: "`set.contains(new Point(1, 2))` is almost always false.",
            },
            {
              vi: "HashSet còn chứa được hai phần tử bằng nhau theo `equals`.",
              en: "A HashSet can also end up holding two elements that are equal.",
            },
            {
              vi: "`ArrayList.contains` vẫn đúng vì chỉ dùng `equals`.",
              en: "`ArrayList.contains` still works because it only uses `equals`.",
            },
          ],
          art: {
            kind: "slots",
            rows: [
              { label: "bucket 5", items: ["`Point(1, 2)`"] },
              { label: "bucket 11", items: [] },
            ],
          },
        },
        {
          id: "write-it",
          title: { vi: "Cách viết equals và hashCode", en: "How to write equals and hashCode" },
          key: {
            vi: "`equals` so sánh những field nào thì `hashCode` tính từ đúng những field đó.",
            en: "`hashCode` should be computed from the same fields that `equals` compares.",
          },
          points: [
            {
              vi: "Tham số của `equals` phải là Object, viết Point là overload.",
              en: "`equals` must take an Object; taking a Point is an overload.",
            },
            {
              vi: "Thêm `@Override` để compiler báo khi viết sai chữ ký.",
              en: "Add `@Override` so the compiler flags a wrong signature.",
            },
            {
              vi: "`record` sinh sẵn cả hai method từ mọi thành phần.",
              en: "A `record` generates both methods from all its components.",
            },
          ],
          hook: {
            vi: "Field là mảng thì dùng `Arrays.equals` và `Arrays.hashCode`, vì `equals` của mảng chỉ so sánh tham chiếu.",
            en: "For an array field use `Arrays.equals` and `Arrays.hashCode`, because an array's own `equals` only compares references.",
          },
          art: {
            kind: "code",
            lines: [
              { code: "return o instanceof Point p && x == p.x && Objects.equals(name, p.name);" },
              {
                code: "return Objects.hash(x, name);",
                note: {
                  vi: "cùng field với equals",
                  en: "same fields as equals",
                },
              },
            ],
          },
        },
        {
          id: "mutable-key",
          title: { vi: "Lỗi sửa key sau khi đưa vào HashMap, HashSet", en: "Mutating a key inside a HashMap or HashSet" },
          key: {
            vi: "Sửa field dùng để tính hash sau khi thêm key thì không tìm lại được key.",
            en: "If you change a field used in the hash after adding a key, you cannot find it again.",
          },
          points: [
            {
              vi: "Key nên immutable: String, Integer, record có field immutable.",
              en: "Keys should be immutable: String, Integer, a record of immutable fields.",
            },
            {
              vi: "`remove` cũng không xoá được nên entry nằm lại trong bộ nhớ.",
              en: "`remove` fails too, so the entry stays in memory.",
            },
          ],
          art: {
            kind: "lanes",
            lanes: [{ vi: "Code của bạn", en: "Your code" }, "HashSet"],
            steps: [
              { lane: 0, text: { vi: "`set.add(p)`, `p` là Point(1, 2)", en: "`set.add(p)`, `p` is Point(1, 2)" }, to: true },
              { lane: 1, text: { vi: "hash 994, lưu ở bucket 2", en: "hash 994, stored in bucket 2" } },
              { lane: 0, text: { vi: "`p.x = 9`, hash thành 1242", en: "`p.x = 9`, the hash becomes 1242" } },
              { lane: 0, text: "`set.contains(p)`", to: true },
              { lane: 1, text: { vi: "tìm ở bucket 10, trả false", en: "looks in bucket 10, returns false" }, bad: true },
            ],
          },
          wide: true,
        },
      ],
      questions: [
        {
          q: {
            vi: "Vì sao override equals thì phải override hashCode?",
            en: "Why must you override hashCode when you override equals?",
          },
          a: {
            vi: "Vì HashMap và HashSet tìm theo hash trước. Hai object bằng nhau mà khác hash thì HashMap không gọi tới equals, nên tra không ra hoặc lưu trùng.",
            en: "Because HashMap and HashSet search by hash first. If equal objects have different hashes, equals is never called, so lookups miss or duplicates get stored.",
          },
          question: { topic: "java-core", slug: "equals-hashcode-contract" },
        },
        {
          q: { vi: "== và equals khác nhau thế nào?", en: "== vs equals?" },
          a: {
            vi: "`==` so sánh giá trị với kiểu primitive và so sánh tham chiếu với object. `equals` so sánh nội dung nếu class đã override; nếu chưa thì nó giống `==`.",
            en: "`==` compares values for primitives and references for objects. `equals` compares content if the class overrides it; otherwise it behaves like `==`.",
          },
          question: {
            topic: "java-core",
            slug: "java-double-equals-vs-equals",
          },
        },
        {
          q: {
            vi: "Sửa key sau khi đưa vào HashMap thì sao?",
            en: "What if you mutate a key inside a HashMap?",
          },
          a: {
            vi: "Nếu field đó tham gia tính hashCode thì hash mới khác hash đã lưu, nên `get` trả null dù entry vẫn còn trong map. Vì vậy em dùng key immutable.",
            en: "If that field is part of hashCode, the new hash no longer matches the stored one, so `get` returns null although the entry is still there. That is why I use immutable keys.",
          },
          question: {
            topic: "collections-dsa",
            slug: "mutable-key-hashmap-treeset",
          },
        },
      ],
      recall: [
        {
          vi: "Hai object equals nhau phải có cùng hashCode.",
          en: "Equal objects must have the same hashCode.",
        },
        {
          vi: "Cùng hashCode chưa chắc đã equals nhau.",
          en: "The same hashCode does not guarantee equality.",
        },
        {
          vi: "hashCode chọn bucket, equals tìm đúng key.",
          en: "hashCode picks the bucket, equals finds the key.",
        },
        {
          vi: "equals và hashCode dùng cùng các field.",
          en: "equals and hashCode use the same fields.",
        },
        { vi: "Key của HashMap nên là object immutable.", en: "HashMap keys should be immutable objects." },
      ],
    },
    {
      id: "collections",
      title: { vi: "Java Collections", en: "Java Collections" },
      topics: ["collections-dsa"],
      picture: "dsa",
      blocks: [
        {
          id: "pick-one",
          title: { vi: "Cách chọn List, Set, Map và Deque", en: "Choosing between List, Set, Map and Deque" },
          key: {
            vi: "List giữ thứ tự, Set không chứa phần tử trùng, Map lưu cặp key và value.",
            en: "A List keeps order, a Set has no duplicates, and a Map stores key-value pairs.",
          },
          points: [
            {
              vi: "Map không kế thừa interface Collection.",
              en: "Map does not extend the Collection interface.",
            },
            {
              vi: "Từ Java 21, List và Deque có chung `getFirst`, `getLast`, `reversed`.",
              en: "Since Java 21, List and Deque share `getFirst`, `getLast` and `reversed`.",
            },
          ],
          art: {
            kind: "tree",
            root: {
              label: { vi: "Chọn theo việc cần làm", en: "Choose by what you need" },
              children: [
                { label: "ArrayList", note: { vi: "lấy phần tử theo index", en: "access by index" } },
                { label: "HashSet", note: { vi: "không chứa phần tử trùng", en: "no duplicates" } },
                { label: "HashMap", note: { vi: "tra value theo key", en: "look up a value by key" } },
                { label: "TreeMap, TreeSet", note: { vi: "luôn sắp xếp", en: "always sorted" } },
                { label: "ArrayDeque", note: { vi: "stack hoặc hàng đợi", en: "a stack or a queue" } },
              ],
            },
          },
        },
        {
          id: "big-o",
          title: { vi: "Độ phức tạp của các collection", en: "Time complexity of the common collections" },
          key: {
            vi: "HashMap tra key trung bình O(1), TreeMap O(log n), tìm trong List là O(n).",
            en: "HashMap finds a key in O(1) on average, TreeMap in O(log n), searching a List is O(n).",
          },
          points: [
            {
              vi: "* Thỉnh thoảng phải nới mảng, tính trung bình vẫn O(1).",
              en: "* The array sometimes has to grow, but the amortized cost is O(1).",
            },
            {
              vi: "`contains` trên List phải duyệt từng phần tử, tốn O(n).",
              en: "`contains` on a List checks elements one by one: O(n).",
            },
          ],
          art: {
            kind: "table",
            head: ["", { vi: "Đọc", en: "Read" }, { vi: "Thêm", en: "Add" }, { vi: "Xoá", en: "Remove" }],
            rows: [
              ["ArrayList", "get(i) O(1)", { vi: "cuối O(1)*, giữa O(n)", en: "end O(1)*, middle O(n)" }, { vi: "cuối O(1), giữa O(n)", en: "end O(1), middle O(n)" }],
              ["LinkedList", "get(i) O(n)", { vi: "hai đầu O(1), giữa O(n)", en: "ends O(1), middle O(n)" }, { vi: "hai đầu O(1), giữa O(n)", en: "ends O(1), middle O(n)" }],
              ["HashMap", "get(key) O(1)", "O(1)", "O(1)"],
              ["TreeMap", "get(key) O(log n)", "O(log n)", "O(log n)"],
            ],
          },
        },
        {
          id: "arraylist-vs-linkedlist",
          title: {
            vi: "Khác nhau giữa ArrayList và LinkedList",
            en: "ArrayList vs LinkedList",
          },
          key: {
            vi: "Nên mặc định chọn ArrayList vì đọc theo index O(1) và ít tốn bộ nhớ.",
            en: "Default to ArrayList: reading by index is O(1) and it uses less memory.",
          },
          points: [
            {
              vi: "ArrayList đầy thì tạo mảng mới lớn khoảng 1.5 lần.",
              en: "A full ArrayList allocates a new array about 1.5 times larger.",
            },
            {
              vi: "Cần queue hoặc stack thì dùng ArrayDeque.",
              en: "For a queue or a stack, use ArrayDeque.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: "ArrayList",
                items: [
                  { vi: "Tham chiếu nằm liền nhau trong một mảng", en: "References sit side by side in one array" },
                  { vi: "`get(i)` tới thẳng ô thứ i, O(1)", en: "`get(i)` goes straight to slot i, O(1)" },
                  { vi: "Chèn giữa: dời các ô phía sau, O(n)", en: "Middle insert: shifts later slots, O(n)" },
                ],
              },
              {
                name: "LinkedList",
                items: [
                  { vi: "Mỗi node giữ thêm tham chiếu trước, sau", en: "Each node also stores previous and next" },
                  { vi: "`get(i)` đi qua từng node, O(n)", en: "`get(i)` walks node by node, O(n)" },
                  { vi: "Chèn giữa: đi tới vị trí đó, O(n)", en: "Middle insert: walks to the position, O(n)" },
                ],
              },
            ],
          },
        },
        {
          id: "hashmap-inside",
          title: { vi: "Cấu trúc bên trong của HashMap", en: "How HashMap works inside" },
          key: {
            vi: "HashMap là mảng các bucket, mỗi bucket chứa linked list hoặc cây đỏ-đen.",
            en: "A HashMap is an array of buckets, each holding a linked list or a red-black tree.",
          },
          points: [
            {
              vi: "Mặc định 16 bucket; vượt 12 entry (75%) thì gấp đôi mảng.",
              en: "It starts with 16 buckets and doubles past 12 entries (75%).",
            },
            {
              vi: "Bucket vượt 8 node thì chuyển thành cây nếu mảng ≥ 64.",
              en: "A bucket that grows past 8 nodes becomes a tree if the table is ≥ 64.",
            },
            {
              vi: "HashMap cho phép một key `null` và không thread-safe.",
              en: "HashMap allows one `null` key and is not thread-safe.",
            },
          ],
          art: {
            kind: "slots",
            rows: [
              { label: "bucket 7", items: [] },
              { label: "bucket 8", items: ["Lan → 7", "Long → 3", "Ngoc → 9"] },
              { label: "bucket 9", items: [] },
              { label: "bucket 10", items: ["Dung → 5"] },
            ],
          },
          wide: true,
        },
        {
          id: "concurrent",
          title: {
            vi: "ConcurrentHashMap cho nhiều thread",
            en: "ConcurrentHashMap for multiple threads",
          },
          key: {
            vi: "ConcurrentHashMap chỉ khoá một bucket khi ghi, còn đọc thì không cần khoá.",
            en: "ConcurrentHashMap locks only one bucket on writes, and reads take no lock.",
          },
          points: [
            {
              vi: "Bucket rỗng thì ghi bằng CAS, có node thì khoá node đầu.",
              en: "It writes to an empty bucket with CAS, otherwise it locks the head node.",
            },
            {
              vi: "Gọi `get` rồi `put` vẫn race; hãy dùng `computeIfAbsent`, `merge`.",
              en: "`get` followed by `put` can still race; use `computeIfAbsent` or `merge`.",
            },
            {
              vi: "Key và value đều không được là `null`.",
              en: "Neither keys nor values can be `null`.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: "`synchronizedMap`",
                items: [
                  { vi: "Một khoá cho cả map", en: "One lock for the whole map" },
                  { vi: "Đọc cũng phải chờ khoá", en: "Reads wait for the lock too" },
                  { vi: "Mỗi lúc chỉ một thread truy cập", en: "Only one thread gets in at a time" },
                ],
              },
              {
                name: "ConcurrentHashMap",
                items: [
                  { vi: "Khoá riêng một bucket khi ghi", en: "Locks a single bucket on writes" },
                  { vi: "Đọc không cần khoá", en: "Reads take no lock" },
                  { vi: "Ghi hai bucket khác nhau chạy song song", en: "Writes to different buckets run in parallel" },
                ],
              },
            ],
          },
        },
        {
          id: "sets",
          title: { vi: "Khác nhau giữa HashSet, LinkedHashSet, TreeSet", en: "HashSet vs LinkedHashSet vs TreeSet" },
          key: {
            vi: "Ba loại Set khác nhau ở thứ tự duyệt; HashSet không bảo đảm thứ tự nào.",
            en: "The three Sets differ in iteration order; HashSet guarantees none.",
          },
          points: [
            {
              vi: "HashSet bên trong là một HashMap, phần tử làm key.",
              en: "A HashSet is backed by a HashMap whose keys are the elements.",
            },
            {
              vi: "HashSet và LinkedHashSet tìm trung bình O(1), TreeSet O(log n).",
              en: "HashSet and LinkedHashSet find in O(1) on average, TreeSet in O(log n).",
            },
            {
              vi: "TreeSet mặc định không nhận `null`, coi trùng khi `compareTo` trả 0.",
              en: "By default TreeSet rejects `null`; two elements are duplicates when `compareTo` returns 0.",
            },
          ],
          art: {
            kind: "tree",
            root: {
              label: { vi: "Thêm lần lượt Lan, An, Minh", en: "Add Lan, An, Minh in turn" },
              children: [
                { label: "HashSet", note: "Minh, Lan, An" },
                { label: "LinkedHashSet", note: { vi: "Lan, An, Minh (thứ tự thêm)", en: "Lan, An, Minh (insertion)" } },
                { label: "TreeSet", note: { vi: "An, Lan, Minh (sắp xếp)", en: "An, Lan, Minh (sorted)" } },
              ],
            },
          },
        },
        {
          id: "fail-fast",
          title: { vi: "ConcurrentModificationException khi xoá trong vòng lặp", en: "ConcurrentModificationException when removing in a loop" },
          key: {
            vi: "Gọi `list.remove` trong vòng for-each thường ném ConcurrentModificationException, kể cả chỉ một thread.",
            en: "Calling `list.remove` inside a for-each loop usually throws ConcurrentModificationException, even with one thread.",
          },
          points: [
            {
              vi: "Cách đúng: `list.removeIf(x -> x < 0)` hoặc `iterator.remove()`.",
              en: "The right way: `list.removeIf(x -> x < 0)` or `iterator.remove()`.",
            },
            {
              vi: "Duyệt bằng index tăng dần mà xoá thì bỏ sót phần tử.",
              en: "Removing while looping by a rising index skips elements.",
            },
            {
              vi: "Java không bảo đảm luôn ném, đừng viết code dựa vào nó.",
              en: "Java does not guarantee the exception, so never rely on it.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "for-each tạo iterator", en: "for-each creates an iterator" },
              "`list.remove(x)`",
              { vi: "list tăng số lần sửa", en: "the list's change count goes up" },
              { vi: "`next()` thấy số bị lệch", en: "`next()` sees a mismatch" },
              { vi: "ném exception", en: "throws the exception" },
            ],
          },
        },
        {
          id: "lru",
          title: { vi: "LRU cache với LinkedHashMap", en: "LRU cache with LinkedHashMap" },
          key: {
            vi: "LinkedHashMap xếp theo thứ tự truy cập và override `removeEldestEntry` là thành LRU cache.",
            en: "An access-ordered LinkedHashMap with `removeEldestEntry` overridden becomes an LRU cache.",
          },
          points: [
            {
              vi: "`new LinkedHashMap<>(16, 0.75f, true)`: `true` là xếp theo truy cập.",
              en: "`new LinkedHashMap<>(16, 0.75f, true)`: `true` means access order.",
            },
            {
              vi: "`return size() > 3;` sẽ bỏ phần tử lâu chưa dùng nhất.",
              en: "`return size() > 3;` evicts the entry unused the longest.",
            },
            {
              vi: "Không thread-safe: ở chế độ này `get` cũng sửa thứ tự.",
              en: "It is not thread-safe: in this mode even `get` changes the order.",
            },
          ],
          hook: {
            vi: "Dự án thật thường dùng Caffeine vì có TTL và thread-safe.",
            en: "Real projects often use Caffeine, which has TTL and is thread-safe.",
          },
          art: {
            kind: "slots",
            rows: [
              { label: "put A, B, C", items: ["A", "B", "C"] },
              { label: "get A", items: ["B", "C", "A"] },
              { label: { vi: "put D, bỏ B", en: "put D, drop B" }, items: ["C", "A", "D"] },
            ],
          },
        },
      ],
      questions: [
        {
          q: { vi: "HashMap hoạt động thế nào?", en: "How does HashMap work?" },
          a: {
            vi: "HashMap lấy hash của key để chọn bucket, rồi dùng equals tìm đúng key trong đó. Số entry vượt 75% số bucket thì mảng gấp đôi; một bucket quá nhiều node thì chuyển từ linked list sang cây đỏ-đen.",
            en: "It hashes the key to pick a bucket, then uses equals to find the key there. Past 75% of the bucket count the table doubles, and a bucket with too many nodes turns from a linked list into a red-black tree.",
          },
          question: { topic: "collections-dsa", slug: "hashmap-internals" },
        },
        {
          q: {
            vi: "Khi nào chọn ArrayList, khi nào chọn LinkedList?",
            en: "When do you choose ArrayList or LinkedList?",
          },
          a: {
            vi: "Em mặc định dùng ArrayList vì đọc theo index là O(1) và các tham chiếu nằm liền nhau nên duyệt nhanh. LinkedList chỉ nhanh khi thêm, xoá ở hai đầu, mà việc đó em dùng ArrayDeque.",
            en: "I default to ArrayList: reads by index are O(1) and its references sit next to each other, so iteration is fast. LinkedList is only fast at both ends, and for that I use ArrayDeque.",
          },
          question: {
            topic: "collections-dsa",
            slug: "arraylist-vs-linkedlist",
          },
        },
        {
          q: {
            vi: "ConcurrentHashMap thread-safe bằng cách nào?",
            en: "How is ConcurrentHashMap thread-safe?",
          },
          a: {
            vi: "Khi ghi vào bucket rỗng, nó dùng CAS. Bucket đã có node thì nó khoá node đầu của riêng bucket đó, nên các thread ghi vào bucket khác vẫn chạy. Đọc không cần khoá.",
            en: "It writes to an empty bucket with CAS. If the bucket has nodes, it locks only that bucket's head node, so writes to other buckets continue. Reads take no lock.",
          },
          question: {
            topic: "collections-dsa",
            slug: "concurrenthashmap-internals",
          },
        },
      ],
      recall: [
        { vi: "Map không kế thừa Collection.", en: "Map does not extend Collection." },
        { vi: "Cần List thì mặc định chọn ArrayList.", en: "When you need a List, default to ArrayList." },
        {
          vi: "HashMap có 16 bucket, đầy 75% thì gấp đôi.",
          en: "HashMap has 16 buckets and doubles past 75% full.",
        },
        {
          vi: "Bucket quá 8 node, mảng ≥ 64 thì thành cây.",
          en: "A bucket past 8 nodes becomes a tree if the table is ≥ 64.",
        },
        {
          vi: "Xoá phần tử khi đang duyệt thì dùng removeIf.",
          en: "Use removeIf to remove elements while iterating.",
        },
        {
          vi: "ConcurrentHashMap không nhận key hay value null.",
          en: "ConcurrentHashMap rejects null keys and values.",
        },
      ],
    },
    {
      id: "exceptions",
      title: { vi: "Exception trong Java", en: "Exceptions in Java" },
      topics: ["java-core"],
      blocks: [
        {
          id: "hierarchy",
          title: { vi: "Cây kế thừa Throwable, Error và Exception", en: "The Throwable, Error and Exception hierarchy" },
          key: {
            vi: "Throwable có hai nhánh: Error thường không nên bắt, Exception là lỗi ứng dụng xử lý.",
            en: "Throwable has two branches: Error, which you normally don't catch, and Exception, which applications handle.",
          },
          points: [
            {
              vi: "Unchecked gồm Error, RuntimeException và các lớp con của chúng.",
              en: "Unchecked means Error, RuntimeException and their subclasses.",
            },
            {
              vi: "Các Exception còn lại là checked, như IOException.",
              en: "Every other Exception is checked, such as IOException.",
            },
            {
              vi: "`catch (Exception e)` không bắt được OutOfMemoryError vì nó là Error.",
              en: "`catch (Exception e)` does not catch OutOfMemoryError, because it is an Error.",
            },
          ],
          art: {
            kind: "tree",
            root: {
              label: "Throwable",
              children: [
                {
                  label: "Error",
                  note: { vi: "unchecked, sự cố nghiêm trọng của JVM", en: "unchecked, serious JVM problems" },
                  children: [{ label: "OutOfMemoryError" }, { label: "StackOverflowError" }],
                },
                {
                  label: "Exception",
                  note: "checked",
                  children: [
                    { label: "IOException, SQLException", note: "checked" },
                    { label: "RuntimeException", note: { vi: "unchecked, ví dụ NullPointerException", en: "unchecked, e.g. NullPointerException" } },
                  ],
                },
              ],
            },
          },
          wide: true,
        },
        {
          id: "checked-unchecked",
          title: { vi: "Khác nhau giữa checked và unchecked exception", en: "Checked vs unchecked exceptions" },
          key: {
            vi: "Compiler bắt phải catch hoặc khai `throws` với checked exception, còn unchecked thì không.",
            en: "The compiler makes you catch or declare checked exceptions with `throws`, but not unchecked ones.",
          },
          points: [
            {
              vi: "Spring chuyển SQLException thành DataAccessException, một unchecked exception.",
              en: "Spring turns SQLException into DataAccessException, which is unchecked.",
            },
            {
              vi: "Mặc định `@Transactional` không rollback khi gặp checked exception.",
              en: "By default `@Transactional` does not roll back on a checked exception.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: "Checked",
                items: [
                  "`IOException`",
                  { vi: "Phải catch hoặc khai `throws`", en: "Must be caught or declared" },
                  { vi: "Lỗi bên ngoài, có thể phục hồi", en: "Outside failures you can recover from" },
                ],
              },
              {
                name: "Unchecked",
                items: [
                  "`IllegalStateException`",
                  { vi: "Compiler không bắt xử lý", en: "The compiler does not enforce it" },
                  { vi: "Lỗi lập trình, sai điều kiện", en: "Bugs, broken preconditions" },
                ],
              },
            ],
          },
        },
        {
          id: "try-with-resources",
          title: { vi: "Đóng tài nguyên bằng try-with-resources", en: "Closing resources with try-with-resources" },
          key: {
            vi: "try-with-resources tự đóng mọi tài nguyên `AutoCloseable`, kể cả khi có exception.",
            en: "try-with-resources closes every `AutoCloseable` resource for you, even when an exception is thrown.",
          },
          points: [
            {
              vi: "Khai tài nguyên trong ngoặc: `try (var in = Files.newInputStream(path))`.",
              en: "Declare it in the parentheses: `try (var in = Files.newInputStream(path))`.",
            },
            {
              vi: "Tài nguyên mở sau được đóng trước, rồi mới tới `catch`.",
              en: "The last one opened closes first, and only then does `catch` run.",
            },
            {
              vi: "Lỗi khi close được gắn vào lỗi chính, xem bằng `getSuppressed()`.",
              en: "A close failure is attached to the main error; read it with `getSuppressed()`.",
            },
          ],
          art: {
            kind: "flow",
            steps: [
              { vi: "mở A", en: "open A" },
              { vi: "mở B", en: "open B" },
              { vi: "khối try ném lỗi", en: "the try block throws" },
              { vi: "đóng B", en: "close B" },
              { vi: "đóng A", en: "close A" },
              { vi: "chạy `catch`", en: "run `catch`" },
            ],
          },
        },
        {
          id: "finally",
          title: { vi: "Khi nào khối finally chạy", en: "When the finally block runs" },
          key: {
            vi: "Khối finally vẫn chạy khi try đã `return` hoặc ném exception.",
            en: "The finally block still runs when try returns or throws an exception.",
          },
          points: [
            {
              vi: "Đừng `return` trong finally vì exception đang ném sẽ bị mất.",
              en: "Never `return` in finally, because the exception being thrown is lost.",
            },
            {
              vi: "Gán lại biến primitive trong finally không đổi giá trị đã return.",
              en: "Reassigning a primitive in finally does not change the returned value.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: { vi: "finally vẫn chạy", en: "finally runs" },
                items: [
                  { vi: "try đã `return`", en: "try has returned" },
                  { vi: "try ném exception", en: "try threw an exception" },
                  { vi: "`catch` ném exception khác", en: "`catch` threw another exception" },
                ],
              },
              {
                name: { vi: "finally không chạy", en: "finally does not run" },
                items: [
                  { vi: "gọi `System.exit()`", en: "`System.exit()` is called" },
                  { vi: "JVM bị kill", en: "the JVM is killed" },
                  { vi: "máy mất điện", en: "the machine loses power" },
                ],
              },
            ],
          },
        },
        {
          id: "final-finally-finalize",
          title: { vi: "Khác nhau giữa final, finally và finalize", en: "final vs finally vs finalize" },
          key: {
            vi: "`final` chặn thay đổi, `finally` dọn dẹp sau try, còn `finalize()` không nên dùng nữa.",
            en: "`final` prevents change, `finally` cleans up after try, and `finalize()` should no longer be used.",
          },
          points: [
            {
              vi: "Biến `final` trỏ tới List thì vẫn thêm phần tử được.",
              en: "You can still add elements to a List held in a `final` variable.",
            },
          ],
          art: {
            kind: "table",
            head: [
              { vi: "Từ", en: "Word" },
              { vi: "Là gì", en: "What" },
            ],
            rows: [
              ["final", { vi: "biến không gán lại, method không override, class không kế thừa được", en: "variable can't be reassigned, method can't be overridden, class can't be extended" }],
              ["finally", { vi: "khối dọn dẹp chạy sau try và catch", en: "cleanup block that runs after try and catch" }],
              ["finalize()", { vi: "method GC gọi trước khi thu hồi object, Java 18 đánh dấu sẽ xoá; thay bằng try-with-resources hoặc Cleaner", en: "method the GC calls before reclaiming an object, marked for removal in Java 18; use try-with-resources or Cleaner" }],
            ],
          },
        },
        {
          id: "catch-well",
          title: { vi: "Cách catch và bọc lại exception", en: "Catching and wrapping exceptions" },
          key: {
            vi: "Nên catch đúng loại exception, và khi bọc lại phải truyền exception gốc làm cause.",
            en: "Catch the specific exception type, and pass the original as the cause when you wrap it.",
          },
          points: [
            {
              vi: "Khối `catch` rỗng làm mất lỗi, log không có gì để tra.",
              en: "An empty `catch` block hides the error and leaves nothing in the log.",
            },
            {
              vi: "Đừng vừa log vừa ném lại, một lỗi sẽ hiện nhiều lần.",
              en: "Don't log and rethrow, or one error shows up several times.",
            },
            {
              vi: "Phải catch lớp con trước lớp cha, ngược lại lỗi compile.",
              en: "Catch subclasses before their parent, or it does not compile.",
            },
          ],
          hook: {
            vi: "Tầng này không xử lý được lỗi thì đừng catch, để tầng gọi nó xử lý.",
            en: "If this layer cannot handle the error, don't catch it; let the caller deal with it.",
          },
          art: {
            kind: "code",
            lines: [
              {
                code: "catch (IOException | SQLException e) {",
                note: { vi: "bắt hai loại trong một khối", en: "two types in one block" },
              },
              {
                code: '  throw new ImportException("import failed", e); }',
                note: { vi: "truyền e: giữ stack trace gốc", en: "pass e: keeps the original trace" },
              },
            ],
          },
        },
        {
          id: "cost",
          title: { vi: "Chi phí hiệu năng của stack trace", en: "The performance cost of stack traces" },
          key: {
            vi: "Tạo exception tốn nhất ở bước ghi stack trace, nên đừng dùng nó thay `if`.",
            en: "The costly part of creating an exception is filling in the stack trace, so don't use it instead of `if`.",
          },
          points: [
            {
              vi: "Call stack càng sâu thì ghi stack trace càng tốn.",
              en: "The deeper the call stack, the more the trace costs.",
            },
            {
              vi: "Exception nghiệp vụ ném rất nhiều thì có thể tắt stack trace.",
              en: "For business exceptions thrown very often, you can turn the stack trace off.",
            },
            {
              vi: "Cách tắt: gọi `super(msg, null, false, false)` trong constructor của exception.",
              en: "To do so, call `super(msg, null, false, false)` in the exception's constructor.",
            },
          ],
          art: {
            kind: "layers",
            items: [
              { label: "`new NotFoundException()`", note: { vi: "ghi lại mọi frame bên dưới", en: "records every frame below" } },
              { label: "`OrderService.find()`", note: { vi: "nơi ném exception", en: "where it is thrown" } },
              { label: "`OrderController.get()`", note: { vi: "nơi gọi service", en: "calls the service" } },
              { label: "Spring, Tomcat", note: { vi: "nhiều frame của framework", en: "many framework frames" } },
            ],
          },
        },
      ],
      questions: [
        {
          q: { vi: "Checked và unchecked exception khác nhau thế nào?", en: "Checked vs unchecked exceptions?" },
          a: {
            vi: "Checked exception như IOException phải được catch hoặc khai `throws`, nếu không sẽ lỗi compile. Unchecked gồm RuntimeException, Error và các lớp con, compiler không bắt xử lý.",
            en: "A checked exception such as IOException must be caught or declared with `throws`, or the code does not compile. Unchecked means RuntimeException, Error and their subclasses, which the compiler does not enforce.",
          },
          question: { topic: "java-core", slug: "java-checked-vs-unchecked-exceptions" },
        },
        {
          q: { vi: "try-with-resources xử lý lỗi khi close ra sao?", en: "How does try-with-resources handle close errors?" },
          a: {
            vi: "Nếu khối try đã ném lỗi thì lỗi khi close được gắn vào lỗi đó, lấy ra bằng `getSuppressed()`. Nếu chỉ có close lỗi thì lỗi close được ném ra như bình thường.",
            en: "If the try block already threw, the close error is attached to it and available from `getSuppressed()`. If only close fails, that error is thrown as usual.",
          },
          question: { topic: "java-core", slug: "try-with-resources-suppressed-exceptions" },
        },
        {
          q: { vi: "final, finally, finalize khác nhau thế nào?", en: "final vs finally vs finalize?" },
          a: {
            vi: "`final` là từ khoá chặn gán lại, override hoặc kế thừa. `finally` là khối chạy sau try để dọn dẹp. `finalize()` là method GC gọi trước khi thu hồi object, đã deprecated và sẽ bị xoá.",
            en: "`final` is a keyword that stops reassignment, overriding or subclassing. `finally` is a cleanup block that runs after try. `finalize()` is a method the GC calls before reclaiming an object; it is deprecated for removal.",
          },
          question: { topic: "java-core", slug: "java-final-finally-finalize" },
        },
      ],
      recall: [
        { vi: "Không bắt Error, chỉ xử lý Exception.", en: "Don't catch Error; handle Exception." },
        { vi: "Checked exception phải catch hoặc khai throws.", en: "Checked exceptions must be caught or declared with throws." },
        { vi: "Mở file, kết nối bằng try-with-resources.", en: "Open files and connections with try-with-resources." },
        { vi: "return trong finally làm mất exception.", en: "A return in finally loses the exception." },
        { vi: "Bọc exception phải truyền exception gốc làm cause.", en: "When wrapping, pass the original exception as the cause." },
        { vi: "Tạo stack trace tốn, đừng ném exception thay if.", en: "Stack traces are costly; don't throw instead of using if." },
      ],
    },
    {
      id: "generics",
      title: { vi: "Generics trong Java", en: "Generics in Java" },
      topics: ["java-core"],
      blocks: [
        {
          id: "why",
          title: { vi: "Lợi ích của generics", en: "What generics give you" },
          key: {
            vi: "Generics giúp compiler phát hiện sai kiểu sớm và bỏ được việc ép kiểu tay.",
            en: "Generics let the compiler catch type errors early and remove manual casts.",
          },
          points: [
            {
              vi: "Viết `List<T>` một lần, dùng được cho mọi kiểu object.",
              en: "`List<T>` is written once and works for any object type.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: "`List` (raw)",
                items: [
                  { vi: "`list.add(1)` vẫn compile", en: "`list.add(1)` compiles" },
                  { vi: "Lấy ra phải ép kiểu `(String)`", en: "Reading needs a `(String)` cast" },
                  { vi: "ClassCastException lúc chạy", en: "ClassCastException at runtime" },
                ],
              },
              {
                name: "`List<String>`",
                items: [
                  { vi: "`list.add(1)` lỗi compile", en: "`list.add(1)` does not compile" },
                  { vi: "Lấy ra đã là String", en: "Reading gives a String" },
                  { vi: "Sai kiểu lộ ra khi compile", en: "Type errors show up when compiling" },
                ],
              },
            ],
          },
        },
        {
          id: "generic-method",
          title: { vi: "Generic method và giới hạn kiểu với extends", en: "Generic methods and bounds with extends" },
          key: {
            vi: "Generic method khai `<T>` trước kiểu trả về, và `extends` giới hạn T được nhận.",
            en: "A generic method declares `<T>` before its return type, and `extends` limits what T can be.",
          },
          points: [
            {
              vi: "Compiler tự suy ra T từ tham số, ít khi phải ghi.",
              en: "The compiler infers T from the arguments, so you rarely write it.",
            },
            {
              vi: "Nhiều giới hạn nối bằng `&`, class phải đứng trước interface.",
              en: "Join several bounds with `&`; a class must come before interfaces.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "static <T extends Comparable<T>> T max(List<T> xs)",
                note: { vi: "T phải so sánh được", en: "T must be comparable" },
              },
            ],
          },
        },
        {
          id: "erasure",
          title: { vi: "Type erasure và các giới hạn của generics", en: "Type erasure and the limits of generics" },
          key: {
            vi: "Compiler xoá kiểu generic, nên lúc chạy `List<String>` và `List<Integer>` cùng một class.",
            en: "The compiler erases generic types, so at runtime `List<String>` and `List<Integer>` are the same class.",
          },
          points: [
            {
              vi: "Không có `new T()`, `new T[n]` vì lúc chạy không biết T.",
              en: "No `new T()` or `new T[n]`, because T is unknown at runtime.",
            },
            {
              vi: "Không có `List<int>`, phải dùng `List<Integer>`.",
              en: "No `List<int>`; use `List<Integer>`.",
            },
            {
              vi: "Cần biết kiểu lúc chạy thì truyền thêm `Class<T>`.",
              en: "If you need the type at runtime, pass a `Class<T>`.",
            },
          ],
          hook: {
            vi: "Hai method cùng tên chỉ khác `List<String>` và `List<Integer>` thì trùng chữ ký, lỗi compile.",
            en: "Two methods with one name that differ only in `List<String>` and `List<Integer>` clash and do not compile.",
          },
          art: {
            kind: "compare",
            sides: [
              { name: { vi: "Trong code", en: "In your code" }, items: ["`List<String>`", "`List<Integer>`", "`T`", "`T extends Number`"] },
              { name: { vi: "Lúc chạy", en: "At runtime" }, items: ["`List`", "`List`", "`Object`", "`Number`"] },
            ],
          },
        },
        {
          id: "invariance",
          title: { vi: "Invariance: List<Integer> không gán được cho List<Number>", en: "Invariance: List<Integer> cannot be assigned to List<Number>" },
          key: {
            vi: "Integer là lớp con của Number nhưng `List<Integer>` không gán được cho `List<Number>`.",
            en: "Integer is a subclass of Number, but a `List<Integer>` cannot be assigned to a `List<Number>`.",
          },
          points: [
            {
              vi: "Mảng thì gán được, nhưng thêm sai kiểu ném ArrayStoreException.",
              en: "Arrays allow it, but storing the wrong type throws ArrayStoreException.",
            },
            {
              vi: "Method chỉ đọc nên nhận `List<? extends Number>`.",
              en: "A method that only reads should take `List<? extends Number>`.",
            },
          ],
          hook: {
            vi: "Hình giả sử phép gán hợp lệ để thấy hậu quả. Thật ra compiler chặn ngay lúc gán.",
            en: "The drawing pretends the assignment is legal to show what would go wrong. In reality the compiler rejects it.",
          },
          art: {
            kind: "lanes",
            lanes: ["`List<Number> nums`", "`List<Integer> ints`"],
            steps: [
              { lane: 1, text: { vi: "đang chứa 1 và 2", en: "holds 1 and 2" } },
              { lane: 0, text: { vi: "giả sử gán được `nums = ints`", en: "suppose `nums = ints` is allowed" } },
              { lane: 0, text: { vi: "`nums.add(3.14)` hợp lệ", en: "`nums.add(3.14)` is legal" }, to: true },
              { lane: 1, text: { vi: "list Integer lại chứa Double", en: "a list of Integers now holds a Double" }, bad: true },
            ],
          },
        },
        {
          id: "pecs",
          title: { vi: "PECS: khi nào dùng ? extends và ? super", en: "PECS: when to use ? extends and ? super" },
          key: {
            vi: "Tham số chỉ để đọc thì dùng `? extends`, chỉ để ghi thì dùng `? super`.",
            en: "Use `? extends` for a parameter you only read from and `? super` for one you only write to.",
          },
          hook: {
            vi: "PECS là Producer Extends, Consumer Super. Ví dụ trong JDK: `Collections.copy(List<? super T> dest, List<? extends T> src)`.",
            en: "PECS means Producer Extends, Consumer Super. A JDK example: `Collections.copy(List<? super T> dest, List<? extends T> src)`.",
          },
          points: [
            {
              vi: "Từ `? extends Number` đọc ra Number, chỉ thêm được `null`.",
              en: "From `? extends Number` you read a Number and can add only `null`.",
            },
            {
              vi: "Vào `? super Integer` thêm được Integer, đọc ra chỉ là Object.",
              en: "Into `? super Integer` you can add an Integer, but you read back only an Object.",
            },
            {
              vi: "Vừa đọc vừa ghi cùng một list thì dùng `List<T>`.",
              en: "If you both read from and write to a list, use `List<T>`.",
            },
          ],
          art: {
            kind: "slots",
            rows: [
              { label: "`? extends Number`", items: ["`List<Number>`", "`List<Integer>`", "`List<Double>`"] },
              { label: "`? super Integer`", items: ["`List<Integer>`", "`List<Number>`", "`List<Object>`"] },
            ],
          },
          wide: true,
        },
        {
          id: "wildcard-vs-raw",
          title: { vi: "List<?>, List<Object> và raw List", en: "List<?> vs List<Object> vs raw List" },
          key: {
            vi: "`List<?>` nhận mọi List và vẫn kiểm tra kiểu, raw `List` thì bỏ kiểm tra.",
            en: "`List<?>` accepts any List and stays type-checked, while a raw `List` drops the checks.",
          },
          points: [
            {
              vi: "Với `List<?>` vẫn gọi được `remove` và `clear`.",
              en: "You can still call `remove` and `clear` on a `List<?>`.",
            },
            {
              vi: "Raw List chỉ còn để tương thích code trước Java 5.",
              en: "Raw List exists only for compatibility with code from before Java 5.",
            },
          ],
          art: {
            kind: "table",
            head: [
              { vi: "Kiểu", en: "Type" },
              { vi: "Nhận", en: "Accepts" },
              { vi: "Thêm được", en: "Can add" },
            ],
            rows: [
              ["List<Object>", { vi: "chỉ List<Object>", en: "only List<Object>" }, { vi: "mọi object", en: "any object" }],
              ["List<?>", { vi: "mọi List", en: "any List" }, { vi: "chỉ null", en: "only null" }],
              [
                { vi: "List (raw)", en: "List (raw)" },
                { vi: "mọi List", en: "any List" },
                { vi: "mọi thứ, cảnh báo unchecked", en: "anything, unchecked warning" },
              ],
            ],
          },
        },
        {
          id: "type-token",
          title: { vi: "TypeReference giữ kiểu generic lúc chạy", en: "TypeReference keeps generic types at runtime" },
          key: {
            vi: "TypeReference giúp Jackson biết đúng kiểu `List<User>` dù generics bị xoá khi compile.",
            en: "TypeReference tells Jackson the exact type `List<User>` even though generics are erased.",
          },
          points: [
            "Jackson: `new TypeReference<List<User>>() {}`.",
            "Spring RestClient: `new ParameterizedTypeReference<List<User>>() {}`.",
            {
              vi: "Cặp `{}` tạo lớp con ẩn danh, file class lưu kiểu cha.",
              en: "The `{}` creates an anonymous subclass whose class file stores the parent type.",
            },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: "`List.class`",
                items: [
                  { vi: "Jackson chỉ biết là List", en: "Jackson only knows it is a List" },
                  { vi: "Trả về list chứa Map", en: "Returns a list of Maps" },
                ],
              },
              {
                name: "`TypeReference`",
                items: [
                  { vi: "Jackson biết `List<User>`", en: "Jackson knows `List<User>`" },
                  { vi: "Trả về list chứa User", en: "Returns a list of Users" },
                ],
              },
            ],
          },
        },
      ],
      questions: [
        {
          q: { vi: "Generics để làm gì?", en: "What are generics for?" },
          a: {
            vi: "Để compiler báo sai kiểu ngay khi compile thay vì ném ClassCastException lúc chạy. Em không phải ép kiểu tay, và một class hay method dùng được cho nhiều kiểu.",
            en: "They let the compiler report type errors instead of a ClassCastException at runtime. I don't need manual casts, and one class or method works for many types.",
          },
          question: { topic: "java-core", slug: "java-generics-purpose-and-generic-methods" },
        },
        {
          q: { vi: "Type erasure gây ra những giới hạn nào?", en: "What limits does type erasure cause?" },
          a: {
            vi: "Vì lúc chạy không còn T nên không viết được `new T()`, không dùng được `List<int>`, và không overload được hai method chỉ khác nhau ở `List<String>` với `List<Integer>`.",
            en: "Since T is gone at runtime, you cannot write `new T()`, use `List<int>`, or overload two methods that differ only in `List<String>` versus `List<Integer>`.",
          },
          question: { topic: "java-core", slug: "java-type-erasure-limitations" },
        },
        {
          q: { vi: "PECS là gì?", en: "What is PECS?" },
          a: {
            vi: "PECS là Producer Extends, Consumer Super. List để đọc dữ liệu ra thì khai `? extends T`, list để ghi dữ liệu vào thì khai `? super T`, nhờ đó method nhận được nhiều kiểu list hơn.",
            en: "PECS means Producer Extends, Consumer Super. A list you read from is declared `? extends T`, a list you write to is `? super T`, so the method accepts more kinds of list.",
          },
          question: { topic: "java-core", slug: "generics-wildcards-pecs" },
        },
      ],
      recall: [
        { vi: "Generics giúp phát hiện sai kiểu lúc compile.", en: "Generics catch type errors at compile time." },
        { vi: "Kiểu bị xoá lúc chạy nên không new T().", en: "Types are erased at runtime, so no new T()." },
        { vi: "List<Integer> không gán được cho List<Number>.", en: "List<Integer> cannot be assigned to List<Number>." },
        { vi: "PECS: đọc ra dùng extends, ghi vào dùng super.", en: "PECS: extends to read, super to write." },
        { vi: "List<?> không thêm được phần tử, trừ null.", en: "You cannot add to a List<?>, except null." },
        { vi: "TypeReference giữ được kiểu List<User> lúc chạy.", en: "TypeReference keeps List<User> at runtime." },
      ],
    },
    {
      id: "streams-optional",
      title: { vi: "Lambda, Stream và Optional", en: "Lambdas, streams and Optional" },
      topics: ["java-core"],
      blocks: [
        {
          id: "functional-interface",
          title: { vi: "Functional interface và lambda", en: "Functional interfaces and lambdas" },
          key: {
            vi: "Lambda là cách viết ngắn một object của interface có đúng một method abstract.",
            en: "A lambda is a short way to write an object of an interface with exactly one abstract method.",
          },
          points: [
            { vi: "Biến cục bộ dùng trong lambda không được gán lại.", en: "A local variable used in a lambda must never be reassigned." },
            { vi: "`this` trong lambda là object của class bên ngoài.", en: "`this` inside a lambda is the object of the enclosing class." },
          ],
          art: {
            kind: "tree",
            root: {
              label: "`java.util.function`",
              children: [
                { label: "`Function<T, R>`", note: { vi: "nhận T, trả R", en: "takes T, returns R" } },
                { label: "`Predicate<T>`", note: { vi: "nhận T, trả boolean", en: "takes T, returns boolean" } },
                { label: "`Consumer<T>`", note: { vi: "nhận T, không trả gì", en: "takes T, returns nothing" } },
                { label: "`Supplier<T>`", note: { vi: "không nhận gì, trả T", en: "takes nothing, returns T" } },
              ],
            },
          },
        },
        {
          id: "method-reference",
          title: { vi: "Method reference với dấu ::", en: "Method references with ::" },
          key: {
            vi: "Method reference thay cho lambda chỉ gọi đúng một method có sẵn.",
            en: "A method reference replaces a lambda that only calls one existing method.",
          },
          points: [
            { vi: "Bốn loại: static, của tham số, của object có sẵn, constructor.", en: "Four kinds: static, of the argument, of a given object, constructor." },
            { vi: "Lambda còn làm thêm việc khác thì giữ nguyên lambda.", en: "If the lambda does anything else, keep the lambda." },
          ],
          art: {
            kind: "table",
            head: [
              { vi: "Viết", en: "Write" },
              { vi: "Thay cho", en: "Instead of" },
            ],
            rows: [
              ["`Integer::parseInt`", "`s -> Integer.parseInt(s)`"],
              ["`String::length`", "`s -> s.length()`"],
              ["`log::info`", "`s -> log.info(s)`"],
              ["`ArrayList::new`", "`() -> new ArrayList<>()`"],
            ],
          },
        },
        {
          id: "lazy-stream",
          title: { vi: "Stream lười và phép kết thúc", en: "Lazy streams and terminal operations" },
          key: {
            vi: "Stream chỉ chạy khi gặp phép kết thúc, và đưa từng phần tử qua các bước.",
            en: "A stream runs only at a terminal operation and passes elements through the steps one by one.",
          },
          points: [
            {
              vi: "`filter`, `map` chỉ khai báo bước; `findFirst`, `toList`, `forEach` mới chạy.",
              en: "`filter` and `map` only declare steps; `findFirst`, `toList` and `forEach` run them.",
            },
            { vi: "`sorted` phải nhận đủ mọi phần tử rồi mới đưa tiếp.", en: "`sorted` has to receive every element before passing any on." },
            { vi: "Mỗi stream dùng một lần, dùng lại ném IllegalStateException.", en: "A stream is used once; using it again throws IllegalStateException." },
          ],
          hook: {
            vi: "Nguồn trong hình là 1, 2, 3, 4. Số 3 và 4 không được xét tới.",
            en: "The source here is 1, 2, 3, 4. Elements 3 and 4 are never looked at.",
          },
          art: {
            kind: "lanes",
            lanes: ["`filter(x -> x > 1)`", "`map(x -> x * 10)`"],
            steps: [
              { lane: 0, text: { vi: "nhận 1, bỏ", en: "gets 1, drops it" } },
              { lane: 0, text: { vi: "nhận 2, giữ", en: "gets 2, keeps it" }, to: true },
              { lane: 1, text: { vi: "đổi 2 thành 20", en: "turns 2 into 20" } },
              { lane: 1, text: { vi: "`findFirst()` nhận 20, dừng stream", en: "`findFirst()` gets 20 and stops the stream" } },
            ],
          },
          wide: true,
        },
        {
          id: "map-flatmap",
          title: { vi: "Khác nhau giữa map và flatMap", en: "map vs flatMap" },
          key: {
            vi: "`map` đổi mỗi phần tử thành một, `flatMap` đổi thành nhiều rồi gộp phẳng.",
            en: "`map` turns each element into one; `flatMap` turns it into many and flattens them.",
          },
          points: [
            { vi: "Hàm của `flatMap` trả Stream: `o -> o.items().stream()`.", en: "The `flatMap` function returns a Stream: `o -> o.items().stream()`." },
            { vi: "Optional cũng có `flatMap`, tránh ra `Optional<Optional<T>>`.", en: "Optional has `flatMap` too, which avoids `Optional<Optional<T>>`." },
          ],
          art: {
            kind: "slots",
            rows: [
              {
                label: "Stream",
                items: [
                  { vi: "đơn 1", en: "order 1" },
                  { vi: "đơn 2", en: "order 2" },
                ],
              },
              { label: "`map`", items: ["[A, B]", "[C]"] },
              { label: "`flatMap`", items: ["A", "B", "C"] },
            ],
          },
        },
        {
          id: "collect-grouping",
          title: { vi: "collect và groupingBy", en: "collect and groupingBy" },
          key: {
            vi: "`collect` gom phần tử của stream thành List, Map hoặc String.",
            en: "`collect` gathers stream elements into a List, a Map or a String.",
          },
          points: [
            { vi: "`groupingBy(Order::status, counting())` đếm số đơn từng nhóm.", en: "`groupingBy(Order::status, counting())` counts the orders in each group." },
            {
              vi: "`toMap` gặp key trùng ném IllegalStateException nếu thiếu hàm gộp.",
              en: "`toMap` throws IllegalStateException on a duplicate key unless you pass a merge function.",
            },
            { vi: "Chỉ cần List không sửa được thì gọi `toList()`.", en: "If you only need an unmodifiable List, call `toList()`." },
          ],
          art: {
            kind: "tree",
            root: {
              label: "`groupingBy(Order::status)`",
              children: [
                { label: "PAID", note: { vi: "đơn 1, đơn 3", en: "order 1, order 3" } },
                { label: "NEW", note: { vi: "đơn 2", en: "order 2" } },
              ],
            },
          },
        },
        {
          id: "optional-usage",
          title: { vi: "Dùng Optional đúng chỗ", en: "Using Optional in the right place" },
          key: {
            vi: "Optional dùng làm kiểu trả về để báo rằng có thể không có kết quả.",
            en: "Use Optional as a return type to say there may be no result.",
          },
          points: [
            {
              vi: "`Optional.of(null)` ném NullPointerException, nên dùng `ofNullable` khi có thể null.",
              en: "`Optional.of(null)` throws NullPointerException, so use `ofNullable` when the value may be null.",
            },
            { vi: "Optional không implement Serializable.", en: "Optional does not implement Serializable." },
          ],
          hook: {
            vi: 'Lấy email không cần `if`: `user.map(User::email)` rồi `orElse("N/A")`.',
            en: 'Get the email without an `if`: `user.map(User::email)`, then `orElse("N/A")`.',
          },
          art: {
            kind: "compare",
            sides: [
              {
                name: { vi: "Nên", en: "Do" },
                items: [
                  { vi: "Kiểu trả về của `findById`", en: "Return type of `findById`" },
                  "`map`, `ifPresent`, `orElseThrow`",
                  { vi: "Không có phần tử thì trả List rỗng", en: "Return an empty List when nothing matches" },
                ],
              },
              {
                name: { vi: "Không nên", en: "Don't" },
                items: [
                  { vi: "Field của class, tham số method", en: "Class fields, method parameters" },
                  { vi: "`isPresent()` rồi `get()`", en: "`isPresent()` then `get()`" },
                  "`Optional<List<T>>`",
                ],
              },
            ],
          },
        },
        {
          id: "orelse-orelseget",
          title: { vi: "Khác nhau giữa orElse và orElseGet", en: "orElse vs orElseGet" },
          key: {
            vi: "Tham số của `orElse` luôn được tính, hàm trong `orElseGet` chỉ chạy khi rỗng.",
            en: "The `orElse` argument is always evaluated; the `orElseGet` function runs only when empty.",
          },
          points: [
            { vi: 'Giá trị có sẵn như `"N/A"` thì dùng `orElse`.', en: 'For a ready value such as `"N/A"`, use `orElse`.' },
            { vi: "Thiếu dữ liệu là lỗi thì dùng `orElseThrow`.", en: "When missing data is an error, use `orElseThrow`." },
          ],
          hook: {
            vi: "Nếu `create()` ghi database thì `orElse` thêm một dòng dù đã có user.",
            en: "If `create()` writes to the database, `orElse` adds a row even though the user exists.",
          },
          art: {
            kind: "lanes",
            lanes: ["`orElse(create())`", "`orElseGet(() -> create())`"],
            steps: [
              { lane: 0, text: { vi: "chạy `create()` trước", en: "runs `create()` first" }, bad: true },
              { lane: 0, text: { vi: "đã có user, bỏ kết quả", en: "user exists, result discarded" } },
              { lane: 1, text: { vi: "đã có user, trả luôn", en: "user exists, returned at once" } },
              { lane: 1, text: { vi: "`create()` không chạy", en: "`create()` never runs" } },
            ],
          },
        },
        {
          id: "parallel-stream",
          title: { vi: "Khi nào không nên dùng parallel stream", en: "When not to use parallel streams" },
          key: {
            vi: "Chỉ dùng parallel stream khi đã đo và thấy nhanh hơn stream thường.",
            en: "Use a parallel stream only after measuring that it beats a normal one.",
          },
          points: [
            { vi: "Các parallel stream mặc định dùng chung `ForkJoinPool.commonPool()`.", en: "By default, parallel streams share `ForkJoinPool.commonPool()`." },
            { vi: "Một stream chờ I/O giữ thread, làm stream khác chậm theo.", en: "One stream waiting on I/O holds threads and slows the others down." },
            { vi: "Máy nhiều CPU: pool này có số CPU trừ một thread.", en: "On a multi-CPU machine this pool has one thread fewer than the CPU count." },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: { vi: "Có thể hợp", en: "May fit" },
                items: [
                  { vi: "Tính toán nặng CPU, nhiều phần tử", en: "CPU-heavy work, many elements" },
                  { vi: "Mảng, ArrayList, `IntStream.range`", en: "Arrays, ArrayList, `IntStream.range`" },
                  { vi: "Mỗi phần tử xử lý độc lập", en: "Each element is independent" },
                ],
              },
              {
                name: { vi: "Không nên dùng", en: "Avoid" },
                items: [
                  { vi: "Gọi database hoặc HTTP", en: "Database or HTTP calls" },
                  { vi: "LinkedList, `Stream.iterate`: khó chia đều", en: "LinkedList, `Stream.iterate`: hard to split" },
                  { vi: "Nhiều thread cùng ghi vào một ArrayList", en: "Several threads writing to one ArrayList" },
                ],
              },
            ],
          },
          wide: true,
        },
      ],
      questions: [
        {
          q: { vi: "Functional interface là gì, liên quan gì tới lambda?", en: "What is a functional interface and how does it relate to lambdas?" },
          a: {
            vi: "Là interface có đúng một method abstract, như Function hay Predicate. Compiler dựa vào method đó để biết kiểu tham số và kiểu trả về của lambda. Lambda chỉ gọi một method có sẵn thì em viết method reference.",
            en: "It is an interface with exactly one abstract method, such as Function or Predicate. The compiler uses that method to work out the lambda's parameter and return types. If the lambda only calls one existing method, I write a method reference.",
          },
          question: { topic: "java-core", slug: "functional-interface-lambda-method-reference" },
        },
        {
          q: { vi: "Vì sao nói Stream là lười? `map` khác `flatMap` thế nào?", en: "Why are streams called lazy? How do `map` and `flatMap` differ?" },
          a: {
            vi: "`filter` và `map` chỉ khai báo bước, tới phép kết thúc như `toList()` thì stream mới chạy. `map` đổi một phần tử thành một phần tử. `flatMap` đổi một phần tử thành một stream rồi gộp các stream lại.",
            en: "`filter` and `map` only declare steps; the stream runs at a terminal operation such as `toList()`. `map` turns one element into one element. `flatMap` turns one element into a stream and merges those streams.",
          },
          question: { topic: "java-core", slug: "java-stream-pipeline-lazy-map-flatmap" },
        },
        {
          q: { vi: "`orElse` và `orElseGet` khác nhau thế nào?", en: "`orElse` vs `orElseGet`?" },
          a: {
            vi: "Biểu thức trong `orElse` luôn được tính, kể cả khi Optional có giá trị. `orElseGet` nhận một hàm và chỉ gọi khi rỗng. Vì vậy khi giá trị thay thế phải gọi database, em dùng `orElseGet`.",
            en: "The expression in `orElse` is always evaluated, even when the Optional has a value. `orElseGet` takes a function and calls it only when empty. So when the fallback needs a database call, I use `orElseGet`.",
          },
          question: { topic: "java-core", slug: "java-optional-best-practices" },
        },
      ],
      recall: [
        { vi: "Functional interface có đúng một method abstract.", en: "A functional interface has exactly one abstract method." },
        { vi: "Stream chỉ chạy khi có phép kết thúc.", en: "A stream runs only when it has a terminal operation." },
        { vi: "flatMap gộp nhiều stream con thành một stream.", en: "flatMap merges many inner streams into one." },
        { vi: "toMap gặp key trùng thì cần hàm gộp.", en: "toMap needs a merge function for duplicate keys." },
        { vi: "Optional làm kiểu trả về, không làm field.", en: "Optional is a return type, not a field type." },
        { vi: "Giá trị thay thế tốn công thì dùng orElseGet.", en: "If the fallback is expensive, use orElseGet." },
      ],
    },
    {
      id: "jvm-memory",
      title: { vi: "Bộ nhớ JVM và garbage collector", en: "JVM memory and garbage collection" },
      topics: ["jvm"],
      picture: "java",
      blocks: [
        {
          id: "memory-areas",
          title: { vi: "Heap, stack và metaspace", en: "Heap, stack and metaspace" },
          key: {
            vi: "Heap chứa object, stack chứa biến cục bộ, metaspace chứa thông tin class.",
            en: "The heap holds objects, stacks hold local variables, and metaspace holds class data.",
          },
          points: [
            { vi: "Garbage collector dọn object trên heap, không dọn stack.", en: "The garbage collector cleans objects on the heap, not the stacks." },
            { vi: "Method chạy xong thì frame của nó rời khỏi stack.", en: "When a method returns, its frame leaves the stack." },
            { vi: "Metaspace nằm ngoài heap, mặc định không đặt giới hạn.", en: "Metaspace is outside the heap and has no limit set by default." },
          ],
          art: {
            kind: "tree",
            root: {
              label: { vi: "Bộ nhớ của tiến trình JVM", en: "Memory of the JVM process" },
              children: [
                {
                  label: { vi: "Dùng chung mọi thread", en: "Shared by all threads" },
                  children: [
                    { label: "Heap", note: { vi: "object, mảng, String pool", en: "objects, arrays, the String pool" } },
                    { label: "Metaspace", note: { vi: "thông tin class và method", en: "class and method data" } },
                    { label: "Code cache", note: { vi: "mã máy do JIT tạo ra", en: "machine code produced by the JIT" } },
                  ],
                },
                {
                  label: { vi: "Riêng từng thread", en: "One per thread" },
                  children: [{ label: "Stack", note: { vi: "mặc định 1 MB trên Linux x64", en: "1 MB by default on Linux x64" } }],
                },
              ],
            },
          },
          wide: true,
        },
        {
          id: "generations",
          title: { vi: "Eden, Survivor và Old", en: "Eden, Survivor and Old" },
          key: {
            vi: "Object mới vào Eden, sống qua nhiều lần GC thì được chuyển sang Old.",
            en: "New objects go to Eden, and those that survive several GCs move to Old.",
          },
          points: [
            { vi: "Đa số object chết sớm nên GC dọn Eden, Survivor thường xuyên.", en: "Most objects die young, so the GC cleans Eden and Survivor often." },
            { vi: "Tuổi là số lần sống sót, mặc định tối đa 15.", en: "Age is the number of GCs survived, at most 15 by default." },
            { vi: "G1 đưa object lớn từ nửa region thẳng vào Old.", en: "G1 puts objects of half a region or more straight into Old." },
          ],
          hook: {
            vi: "Lần GC chỉ dọn Eden và Survivor gọi là young GC. Full GC dọn cả heap nên thường dừng lâu hơn.",
            en: "A GC that cleans only Eden and Survivor is a young GC. A full GC cleans the whole heap, so it usually pauses longer.",
          },
          art: {
            kind: "slots",
            rows: [
              { label: "Eden", items: ["request DTO", { vi: "chuỗi tạm", en: "temporary string" }] },
              {
                label: "Survivor",
                items: [
                  { vi: "object tuổi 1", en: "object, age 1" },
                  { vi: "object tuổi 2", en: "object, age 2" },
                ],
              },
              { label: "Old", items: [{ vi: "bean của Spring", en: "Spring beans" }, "cache"] },
            ],
          },
        },
        {
          id: "gc-roots",
          title: { vi: "GC root và object bị thu hồi", en: "GC roots and which objects are collected" },
          key: {
            vi: "Object bị thu hồi khi từ GC root không còn tham chiếu nào dẫn tới nó.",
            en: "An object is collected once no chain of references from a GC root reaches it.",
          },
          points: [
            { vi: "Hai object trỏ vào nhau vẫn bị thu hồi như thường.", en: "Two objects that only point at each other are still collected." },
            { vi: "`System.gc()` chỉ là yêu cầu, JVM có thể bỏ qua.", en: "`System.gc()` is only a request; the JVM may ignore it." },
          ],
          art: {
            kind: "tree",
            root: {
              label: "GC root",
              children: [
                { label: { vi: "Biến cục bộ trên stack", en: "Local variable on a stack" }, children: [{ label: "`order`", note: { vi: "và các item của nó", en: "and its items" } }] },
                { label: { vi: "Field static", en: "Static field" }, children: [{ label: "`cache`", note: { vi: "và mọi entry", en: "and every entry" } }] },
                { label: { vi: "Thread đang chạy", en: "Running thread" }, note: { vi: "giữ giá trị ThreadLocal", en: "keeps its ThreadLocal values" } },
              ],
            },
          },
        },
        {
          id: "g1-zgc",
          title: { vi: "Khác nhau giữa G1 và ZGC", en: "G1 vs ZGC" },
          key: {
            vi: "G1 là mặc định và hợp đa số ứng dụng, ZGC dành cho pause rất ngắn.",
            en: "G1 is the default and suits most apps; ZGC is for very short pauses.",
          },
          points: [
            { vi: "Dưới 2 CPU hoặc 1.792 MB RAM, Java 25 chọn Serial GC.", en: "Below 2 CPUs or 1,792 MB of RAM, Java 25 picks Serial GC." },
            { vi: "Bật GC log bằng `-Xlog:gc*` trước khi chỉnh tham số.", en: "Turn on the GC log with `-Xlog:gc*` before tuning anything." },
          ],
          art: {
            kind: "compare",
            sides: [
              {
                name: "G1",
                items: [
                  { vi: "Mặc định từ Java 9", en: "Default since Java 9" },
                  { vi: "Dừng ứng dụng khi chép object", en: "Pauses the app while copying objects" },
                  { vi: "Mục tiêu pause mặc định 200 ms", en: "Default pause goal of 200 ms" },
                ],
              },
              {
                name: "ZGC",
                items: [
                  { vi: "Bật bằng `-XX:+UseZGC`", en: "Enabled with `-XX:+UseZGC`" },
                  { vi: "Chép object khi ứng dụng vẫn chạy", en: "Copies objects while the app runs" },
                  { vi: "Pause thường dưới 1 ms, tốn thêm CPU", en: "Pauses usually under 1 ms, uses more CPU" },
                ],
              },
            ],
          },
        },
        {
          id: "oom-types",
          title: { vi: "Các loại OutOfMemoryError", en: "Types of OutOfMemoryError" },
          key: {
            vi: "Đọc thông báo đi kèm OutOfMemoryError để biết vùng nhớ nào đã hết.",
            en: "Read the message of the OutOfMemoryError to see which memory area ran out.",
          },
          points: [],
          art: {
            kind: "table",
            head: [
              { vi: "Thông báo", en: "Message" },
              { vi: "Nguyên nhân hay gặp", en: "Common cause" },
            ],
            rows: [
              ["Java heap space", { vi: "heap đầy object còn được tham chiếu", en: "the heap is full of objects still referenced" }],
              ["Metaspace", { vi: "nạp quá nhiều class, class cũ không được gỡ", en: "too many classes loaded, old ones never unloaded" }],
              ["unable to create native thread", { vi: "quá nhiều thread, chạm giới hạn hệ điều hành", en: "too many threads, an operating system limit is hit" }],
              ["Cannot reserve ... direct buffer memory", { vi: "buffer ngoài heap vượt giới hạn", en: "off-heap buffers went over the limit" }],
            ],
          },
        },
        {
          id: "memory-leak",
          title: { vi: "Memory leak trong Java", en: "Memory leaks in Java" },
          key: {
            vi: "Memory leak trong Java là object không còn cần nhưng vẫn bị tham chiếu.",
            en: "A Java memory leak is an object you no longer need that is still referenced.",
          },
          points: [
            { vi: "ThreadLocal quên `remove()` và listener không huỷ cũng gây leak.", en: "A ThreadLocal without `remove()` or a listener never unregistered leaks too." },
            { vi: "Dấu hiệu: heap còn lại sau mỗi lần GC tăng dần.", en: "The sign: the heap left after each GC keeps growing." },
          ],
          hook: {
            vi: "Tăng `-Xmx` khi đang leak chỉ làm ứng dụng sập muộn hơn.",
            en: "Raising `-Xmx` on a leaking app only makes it crash later.",
          },
          art: {
            kind: "flow",
            steps: [
              { vi: "request thêm entry vào `static Map`", en: "a request adds to a `static Map`" },
              { vi: "không ai xoá entry", en: "nobody removes it" },
              { vi: "GC không thu hồi được", en: "the GC cannot collect it" },
              "OutOfMemoryError",
            ],
          },
        },
        {
          id: "heap-dump",
          title: { vi: "Tìm memory leak bằng heap dump", en: "Finding a leak with a heap dump" },
          key: {
            vi: "Mở heap dump, tìm object giữ nhiều bộ nhớ nhất rồi lần về GC root.",
            en: "Open the heap dump, find what retains the most memory, then trace it to a GC root.",
          },
          points: [
            {
              vi: "`jcmd <pid> GC.heap_dump /tmp/h.hprof` ghi dump, ứng dụng dừng lúc ghi.",
              en: "`jcmd <pid> GC.heap_dump /tmp/h.hprof` writes a dump and pauses the app meanwhile.",
            },
            { vi: "Bật sẵn `-XX:+HeapDumpOnOutOfMemoryError` để có dump khi hết heap.", en: "Set `-XX:+HeapDumpOnOutOfMemoryError` in advance to get a dump when the heap runs out." },
            { vi: "Dump chứa dữ liệu thật, giữ kín như dữ liệu production.", en: "A dump contains real data, so protect it like production data." },
          ],
          hook: {
            vi: "Eclipse MAT: mở Dominator Tree, rồi chọn Path to GC Roots.",
            en: "In Eclipse MAT, open the Dominator Tree, then choose Path to GC Roots.",
          },
          art: {
            kind: "layers",
            items: [
              { label: "`SessionCache.map`", note: { vi: "field static, chỗ cần sửa", en: "a static field, the place to fix" } },
              { label: "`HashMap`", note: { vi: "giữ mọi entry", en: "holds every entry" } },
              { label: "`UserSession`", note: { vi: "số lượng tăng mãi", en: "the count keeps growing" } },
            ],
          },
        },
        {
          id: "heap-size",
          title: { vi: "Đặt -Xmx và MaxRAMPercentage trong container", en: "Setting -Xmx and MaxRAMPercentage in a container" },
          key: {
            vi: "Không đặt gì thì heap tối đa thường chỉ bằng một phần tư RAM của container.",
            en: "With no flags, the maximum heap is usually only a quarter of the container's RAM.",
          },
          points: [
            { vi: "`-Xmx512m` đặt số cứng; có nó thì `MaxRAMPercentage` bị bỏ qua.", en: "`-Xmx512m` sets a fixed size; with it, `MaxRAMPercentage` is ignored." },
            { vi: "`MaxRAMPercentage` tính theo memory limit, đổi limit thì heap đổi theo.", en: "`MaxRAMPercentage` follows the memory limit, so the heap changes with it." },
            { vi: "Chừa phần còn lại cho metaspace, stack, buffer ngoài heap.", en: "Leave the rest for metaspace, stacks and off-heap buffers." },
          ],
          hook: {
            vi: "Tiến trình vượt limit thì bị kill (OOMKilled), log Java không có OutOfMemoryError.",
            en: "A process over the limit is killed (OOMKilled), with no OutOfMemoryError in the Java log.",
          },
          art: {
            kind: "bars",
            bars: [
              { label: { vi: "Heap tối đa mặc định (25%)", en: "Default maximum heap (25%)" }, value: 256, show: "256 MB" },
              { label: { vi: "Heap tối đa với `-XX:MaxRAMPercentage=75`", en: "Maximum heap with `-XX:MaxRAMPercentage=75`" }, value: 768, show: "768 MB" },
              { label: { vi: "Memory limit của container", en: "Container memory limit" }, value: 1024, show: { vi: "1.024 MB", en: "1,024 MB" } },
            ],
          },
          wide: true,
        },
      ],
      questions: [
        {
          q: { vi: "JVM chia bộ nhớ thành những vùng nào?", en: "What memory areas does the JVM have?" },
          a: {
            vi: "Heap chứa object và dùng chung cho mọi thread. Mỗi thread có một stack riêng chứa biến cục bộ và các lời gọi method. Metaspace chứa thông tin class và nằm ngoài heap, nên tiến trình cần nhiều RAM hơn mức `-Xmx`.",
            en: "The heap holds objects and is shared by all threads. Each thread has its own stack for locals and method calls. Metaspace holds class data outside the heap, so the process needs more RAM than `-Xmx`.",
          },
          question: { topic: "jvm", slug: "jvm-runtime-memory-areas" },
        },
        {
          q: { vi: "Garbage collector biết object nào cần thu hồi bằng cách nào?", en: "How does the garbage collector know what to collect?" },
          a: {
            vi: "Nó đi từ các GC root như biến trên stack, field static, thread đang chạy, rồi theo tham chiếu tới các object khác. Object nào không tới được thì bị thu hồi, kể cả khi chúng trỏ vào nhau.",
            en: "It starts from GC roots such as stack variables, static fields and running threads, and follows references. Anything it cannot reach is collected, even if those objects point at each other.",
          },
          question: { topic: "jvm", slug: "java-gc-reachability-generations-references" },
        },
        {
          q: { vi: "Ứng dụng báo OutOfMemoryError thì bạn làm gì?", en: "What do you do when an app throws OutOfMemoryError?" },
          a: {
            vi: "Em đọc thông báo để biết vùng nào hết. Nếu là `Java heap space`, em xem heap sau GC có tăng dần không, rồi mở heap dump bằng Eclipse MAT để tìm chỗ đang giữ object. Em chỉ tăng `-Xmx` khi chắc không có leak.",
            en: "I read the message to see which area ran out. For `Java heap space` I check whether the heap after GC keeps growing, then open a heap dump in Eclipse MAT to find what holds the objects. I raise `-Xmx` only once I'm sure there is no leak.",
          },
          question: { topic: "jvm", slug: "java-outofmemoryerror-types-memory-leak" },
        },
      ],
      recall: [
        { vi: "Heap dùng chung, mỗi thread một stack riêng.", en: "The heap is shared; each thread has its own stack." },
        { vi: "Object mới vào Eden, sống lâu sang Old.", en: "New objects go to Eden, long-lived ones to Old." },
        { vi: "Không tới được từ GC root thì bị thu hồi.", en: "What no GC root can reach gets collected." },
        { vi: "G1 là mặc định, ZGC cho pause rất ngắn.", en: "G1 is the default; ZGC gives very short pauses." },
        { vi: "Leak: heap sau mỗi lần GC tăng dần.", en: "Leak: the heap after each GC keeps growing." },
        { vi: "Không đặt gì, heap tối đa bằng 1/4 RAM.", en: "With no flags, the maximum heap is 1/4 of RAM." },
      ],
    },
  ],
};
