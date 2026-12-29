import type { Notebook } from "../types";

// Sổ tay Java core: mỗi trang một chủ đề con, Junior → Senior, theo Java 25 LTS. Luật độ dài ở types.ts (test giữ).
export const javaCore: Notebook = {
  id: "java-core",
  title: { vi: "Java core", en: "Java core" },
  summary: {
    vi: "OOP, String và immutable, equals/hashCode, Collections, exception, generics.",
    en: "OOP, Strings and immutability, equals/hashCode, Collections, exceptions, generics.",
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
            kind: "table",
            head: [
              { vi: "Tính chất", en: "Pillar" },
              { vi: "Nghĩa là", en: "Meaning" },
            ],
            rows: [
              [
                { vi: "Trừu tượng", en: "Abstraction" },
                { vi: "cho biết làm được gì, giấu cách làm", en: "shows what it does, hides how" },
              ],
              [
                { vi: "Đa hình", en: "Polymorphism" },
                { vi: "cùng lời gọi, hành vi theo object thật", en: "same call, behaviour of the actual object" },
              ],
              [
                { vi: "Kế thừa", en: "Inheritance" },
                { vi: "lớp con dùng lại và mở rộng lớp cha", en: "a subclass reuses and extends its parent" },
              ],
              [
                { vi: "Đóng gói", en: "Encapsulation" },
                { vi: "field private, chỉ đổi qua method", en: "private fields, changed only via methods" },
              ],
            ],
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
              vi: "Lớp con dễ hỏng khi lớp cha đổi cách cài đặt.",
              en: "A subclass can break when its parent changes its implementation.",
            },
            {
              vi: "Composition cho phép thay object bên trong, kể cả lúc chạy.",
              en: "Composition lets you swap the inner object, even at runtime.",
            },
          ],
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
              vi: "Lớp con phải là final, sealed hoặc non-sealed; record vốn final.",
              en: "Subclasses must be final, sealed or non-sealed; records are already final.",
            },
            {
              vi: "sealed có từ Java 17, switch pattern có từ Java 21.",
              en: "sealed arrived in Java 17, pattern switch in Java 21.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "sealed interface Shape permits Circle, Square {}" },
              { code: "record Circle(double r) implements Shape {}" },
              {
                code: "switch (s) { case Circle c -> ...; case Square q -> ...; }",
                note: { vi: "compiler kiểm đủ case", en: "compiler checks exhaustiveness" },
              },
            ],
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
      blocks: [
        {
          id: "stack-heap",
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
          ],
          art: {
            kind: "table",
            head: ["", "Stack", "Heap"],
            rows: [
              [
                { vi: "Chứa", en: "Holds" },
                { vi: "biến cục bộ (primitive, tham chiếu)", en: "locals (primitives, references)" },
                { vi: "object, mảng và field của chúng", en: "objects, arrays and their fields" },
              ],
              [
                { vi: "Của ai", en: "Owner" },
                { vi: "mỗi thread một cái", en: "one per thread" },
                { vi: "chung mọi thread", en: "shared" },
              ],
              [{ vi: "Lỗi", en: "Error" }, "StackOverflowError", "OutOfMemoryError"],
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
              vi: "Các literal giống nhau dùng chung một object trong pool.",
              en: "Identical literals share one object in the pool.",
            },
            {
              vi: "`intern()` trả về bản trong pool của chuỗi đó.",
              en: "`intern()` returns the pooled copy of that string.",
            },
            {
              vi: "String pool nằm trong heap từ Java 7.",
              en: "The String pool has lived in the heap since Java 7.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: 'String a = "hi", b = "hi"; a == b',
                note: {
                  vi: "true: cùng object trong pool",
                  en: "true: same pooled object",
                },
              },
              {
                code: 'new String("hi") == a',
                note: { vi: "false: object mới", en: "false: new object" },
              },
              { code: 'new String("hi").equals(a)', note: "true" },
            ],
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
            vi: "Lỗi hay gặp: gọi `s.toUpperCase()` mà quên gán lại, `s` vẫn như cũ.",
            en: "Common mistake: calling `s.toUpperCase()` without assigning the result; `s` stays the same.",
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
              vi: "Dùng `+` trong vòng lặp tạo chuỗi mới ở mỗi lượt.",
              en: "Using `+` in a loop creates a new string on every pass.",
            },
            {
              vi: "Nối vài chuỗi trong một câu lệnh thì `+` vẫn ổn.",
              en: "Joining a few strings in one statement with `+` is fine.",
            },
          ],
          art: {
            kind: "table",
            head: ["", { vi: "Đổi được", en: "Mutable" }, "Thread-safe"],
            rows: [
              ["String", { vi: "không", en: "no" }, { vi: "có (immutable)", en: "yes (immutable)" }],
              ["StringBuilder", { vi: "có", en: "yes" }, { vi: "không", en: "no" }],
              ["StringBuffer", { vi: "có", en: "yes" }, { vi: "có, method là synchronized", en: "yes, methods are synchronized" }],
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
              vi: "Gán Integer đang `null` cho biến int ném NullPointerException.",
              en: "Assigning a `null` Integer to an int throws NullPointerException.",
            },
            {
              vi: "So sánh Integer với int thì Java so sánh giá trị.",
              en: "Comparing an Integer with an int compares the values.",
            },
          ],
          hook: {
            vi: "Test với số nhỏ vẫn chạy đúng, tới số từ 128 trở lên mới sai.",
            en: "Tests with small numbers pass; the bug appears from 128 upwards.",
          },
          art: {
            kind: "code",
            lines: [
              {
                code: "Integer a = 127, b = 127; a == b",
                note: {
                  vi: "true: cache -128..127",
                  en: "true: cached -128..127",
                },
              },
              {
                code: "Integer c = 128, d = 128; c == d",
                note: { vi: "false: hai object", en: "false: two objects" },
              },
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
          hook: {
            vi: "Chiều ngược lại không đúng: cùng `hashCode` chưa chắc `equals` trả true.",
            en: "The reverse does not hold: the same `hashCode` does not mean `equals` returns true.",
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
            steps: ["hashCode()", { vi: "chọn bucket", en: "pick bucket" }, "equals()", { vi: "tìm thấy", en: "found" }],
          },
        },
        {
          id: "forget-hashcode",
          title: { vi: "Lỗi override equals mà quên hashCode", en: "Overriding equals but forgetting hashCode" },
          key: {
            vi: "Override `equals` mà quên `hashCode` thì HashSet không tìm thấy object bằng nó.",
            en: "If you override `equals` but not `hashCode`, HashSet cannot find an equal object.",
          },
          points: [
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
            kind: "code",
            lines: [
              { code: "set.add(new Point(1, 2));" },
              {
                code: "set.contains(new Point(1, 2))",
                note: {
                  vi: "gần như luôn false: hash mặc định khác nhau",
                  en: "almost always false: default hashes differ",
                },
              },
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
            kind: "code",
            lines: [
              {
                code: "set.add(p); p.x = 9;",
                note: { vi: "hashCode đổi", en: "hashCode changes" },
              },
              {
                code: "set.contains(p)",
                note: {
                  vi: "false: entry vẫn lưu theo hash cũ",
                  en: "false: the entry is stored under the old hash",
                },
              },
            ],
          },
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
            kind: "table",
            head: [
              { vi: "Cần", en: "Need" },
              { vi: "Dùng", en: "Use" },
            ],
            rows: [
              [{ vi: "lấy theo index", en: "index access" }, "ArrayList"],
              [{ vi: "không trùng", en: "no duplicates" }, "HashSet"],
              [{ vi: "tra theo key", en: "lookup by key" }, "HashMap"],
              [{ vi: "luôn sắp xếp", en: "always sorted" }, "TreeMap / TreeSet"],
              [{ vi: "stack, hàng đợi", en: "stack, queue" }, "ArrayDeque"],
            ],
          },
        },
        {
          id: "big-o",
          title: { vi: "Độ phức tạp Big-O của các collection", en: "Big-O of the common collections" },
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
          hook: {
            vi: "Hay nhầm: LinkedList chèn giữa vẫn O(n) vì phải duyệt tới vị trí đó.",
            en: "Common mistake: inserting in the middle of a LinkedList is still O(n), because it must walk there first.",
          },
          points: [
            {
              vi: "ArrayList đầy thì tạo mảng mới lớn khoảng 1.5 lần.",
              en: "A full ArrayList allocates a new array about 1.5 times larger.",
            },
            {
              vi: "Mỗi node LinkedList giữ thêm hai tham chiếu trước và sau.",
              en: "Each LinkedList node also stores previous and next references.",
            },
            {
              vi: "Cần queue hoặc stack thì dùng ArrayDeque.",
              en: "For a queue or a stack, use ArrayDeque.",
            },
          ],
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
              { label: "bucket 0", items: ["An → 5"] },
              { label: "bucket 1", items: [] },
              { label: "bucket 2", items: ["Lan → 7", "Minh → 3", "Hoa → 9"] },
              { label: "bucket 3", items: [] },
            ],
          },
          wide: true,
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
              vi: "TreeSet coi hai phần tử trùng khi `compareTo` trả về 0.",
              en: "TreeSet treats two elements as duplicates when `compareTo` returns 0.",
            },
          ],
          art: {
            kind: "table",
            head: ["", { vi: "Thứ tự", en: "Order" }, { vi: "Thêm / tìm", en: "Add / find" }],
            rows: [
              ["HashSet", { vi: "không bảo đảm", en: "not guaranteed" }, "O(1)"],
              ["LinkedHashSet", { vi: "thứ tự thêm vào", en: "insertion order" }, "O(1)"],
              ["TreeSet", { vi: "sắp xếp, mặc định không nhận null", en: "sorted, no null by default" }, "O(log n)"],
            ],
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
              vi: "Iterator phát hiện list bị sửa từ bên ngoài thì ném lỗi.",
              en: "The iterator throws when it notices the list was changed elsewhere.",
            },
            {
              vi: "Xoá bằng `iterator.remove()` cũng an toàn như `removeIf`.",
              en: "Removing with `iterator.remove()` is as safe as `removeIf`.",
            },
            {
              vi: "Java không bảo đảm luôn ném, đừng viết code dựa vào nó.",
              en: "Java does not guarantee the exception, so never rely on it.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "for (var x : list) if (x < 0) list.remove(x);",
                note: { vi: "sai: thường ném lỗi", en: "wrong: usually throws" },
              },
              {
                code: "list.removeIf(x -> x < 0);",
                note: { vi: "đúng", en: "correct" },
              },
            ],
          },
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
          hook: {
            vi: "`Collections.synchronizedMap` dùng một khoá cho cả map nên các thread phải chờ nhau.",
            en: "`Collections.synchronizedMap` uses one lock for the whole map, so threads wait for each other.",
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
              vi: "LRU bỏ phần tử lâu nhất chưa được dùng tới.",
              en: "LRU evicts the entry that has gone unused the longest.",
            },
            {
              vi: "Không thread-safe: ở chế độ này `get` cũng sửa thứ tự.",
              en: "It is not thread-safe: in this mode even `get` changes the order.",
            },
            {
              vi: "Dự án thật thường dùng Caffeine vì có TTL và thread-safe.",
              en: "Real projects often use Caffeine, which has TTL and is thread-safe.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "new LinkedHashMap<>(16, 0.75f, true)",
                note: {
                  vi: "true = thứ tự truy cập",
                  en: "true = access order",
                },
              },
              {
                code: "protected boolean removeEldestEntry(Map.Entry<K, V> e) { return size() > cap; }",
                note: {
                  vi: "quá cap thì bỏ phần tử cũ nhất",
                  en: "past cap, drop the eldest entry",
                },
              },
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
              vi: "`catch (Exception e)` không bắt được OutOfMemoryError vì nó là Error.",
              en: "`catch (Exception e)` does not catch OutOfMemoryError, because it is an Error.",
            },
          ],
          art: {
            kind: "table",
            head: [{ vi: "Lớp (con của Throwable)", en: "Class (under Throwable)" }, { vi: "Loại", en: "Kind" }, { vi: "Ví dụ", en: "Example" }],
            rows: [
              ["Error", { vi: "unchecked, sự cố nghiêm trọng của JVM", en: "unchecked, serious JVM problem" }, "OutOfMemoryError"],
              ["Exception", "checked", "IOException, SQLException"],
              [
                { vi: "RuntimeException (con của Exception)", en: "RuntimeException (extends Exception)" },
                "unchecked",
                "NullPointerException",
              ],
            ],
          },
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
            kind: "table",
            head: ["", { vi: "Ví dụ", en: "Example" }, { vi: "Dùng cho", en: "Used for" }],
            rows: [
              ["checked", "IOException", { vi: "lỗi bên ngoài, có thể phục hồi", en: "outside failures you can recover from" }],
              ["unchecked", "IllegalStateException", { vi: "lỗi lập trình, sai điều kiện", en: "bugs, broken preconditions" }],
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
              vi: "Tài nguyên mở sau được đóng trước.",
              en: "The resource opened last is closed first.",
            },
            {
              vi: "Lỗi khi close được gắn vào lỗi chính, xem bằng `getSuppressed()`.",
              en: "A close failure is attached to the main error; read it with `getSuppressed()`.",
            },
            {
              vi: "Khối `catch` chạy sau khi tài nguyên đã đóng.",
              en: "The `catch` block runs after the resources are closed.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "try (var in = Files.newInputStream(path)) {",
                note: { vi: "tự close, kể cả khi lỗi", en: "closed even on error" },
              },
              { code: "} catch (IOException e) { e.getSuppressed(); }" },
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
              vi: "finally không chạy khi gọi `System.exit()` hoặc JVM bị kill.",
              en: "It does not run if you call `System.exit()` or the JVM is killed.",
            },
            {
              vi: "Đừng `return` trong finally vì exception đang ném sẽ bị mất.",
              en: "Never `return` in finally, because the exception being thrown is lost.",
            },
            {
              vi: "Gán lại biến primitive trong finally không đổi giá trị đã return.",
              en: "Reassigning a primitive in finally does not change the returned value.",
            },
          ],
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
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "super(msg, null, false, false);",
                note: { vi: "trong constructor: tắt suppressed và stack trace", en: "in the constructor: no suppression, no stack trace" },
              },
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
            kind: "code",
            lines: [
              {
                code: "List raw = new ArrayList(); raw.add(1); (String) raw.get(0)",
                note: { vi: "ClassCastException lúc chạy", en: "ClassCastException at runtime" },
              },
              {
                code: "List<String> list = new ArrayList<>(); list.add(1);",
                note: { vi: "lỗi compile", en: "compile error" },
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
              vi: "T được thay bằng giới hạn của nó, không có thì Object.",
              en: "T is replaced by its bound, or by Object if it has none.",
            },
            {
              vi: "Cần biết kiểu lúc chạy thì truyền thêm `Class<T>`.",
              en: "If you need the type at runtime, pass a `Class<T>`.",
            },
          ],
          art: {
            kind: "table",
            head: [
              { vi: "Không được", en: "Not allowed" },
              { vi: "Vì", en: "Because" },
            ],
            rows: [
              ["new T(), new T[n]", { vi: "lúc chạy không biết T là gì", en: "T is unknown at runtime" }],
              ["List<int>", { vi: "generics chỉ nhận object, dùng List<Integer>", en: "generics take objects only, use List<Integer>" }],
              ["f(List<String>) + f(List<Integer>)", { vi: "hai method trùng chữ ký sau khi xoá kiểu", en: "both methods have the same signature after erasure" }],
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
              vi: "Nếu gán được thì có thể thêm Double vào list Integer.",
              en: "If it could, you could add a Double to a list of Integers.",
            },
            {
              vi: "Mảng thì gán được, nhưng thêm sai kiểu ném ArrayStoreException.",
              en: "Arrays allow it, but storing the wrong type throws ArrayStoreException.",
            },
            {
              vi: "Method chỉ đọc nên nhận `List<? extends Number>`.",
              en: "A method that only reads should take `List<? extends Number>`.",
            },
          ],
        },
        {
          id: "pecs",
          title: { vi: "PECS: khi nào dùng ? extends và ? super", en: "PECS: when to use ? extends and ? super" },
          key: {
            vi: "Tham số chỉ để đọc thì dùng `? extends`, chỉ để ghi thì dùng `? super`.",
            en: "Use `? extends` for a parameter you only read from and `? super` for one you only write to.",
          },
          hook: {
            vi: "Ví dụ có sẵn trong JDK: `Collections.copy(List<? super T> dest, List<? extends T> src)`.",
            en: "The JDK has a good example: `Collections.copy(List<? super T> dest, List<? extends T> src)`.",
          },
          points: [
            {
              vi: "PECS viết tắt của Producer Extends, Consumer Super.",
              en: "PECS stands for Producer Extends, Consumer Super.",
            },
            {
              vi: "Vừa đọc vừa ghi cùng một list thì dùng `List<T>`.",
              en: "If you both read from and write to a list, use `List<T>`.",
            },
          ],
          art: {
            kind: "table",
            head: ["", { vi: "Đọc ra", en: "Read" }, { vi: "Thêm vào", en: "Add" }],
            rows: [
              ["List<? extends Number>", "Number", { vi: "không (trừ null)", en: "no (except null)" }],
              ["List<? super Integer>", "Object", "Integer"],
            ],
          },
        },
        {
          id: "wildcard-vs-raw",
          title: { vi: "Khác nhau giữa List<?>, List<Object> và raw List", en: "List<?> vs List<Object> vs raw List" },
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
            {
              vi: "Cặp `{}` tạo lớp con ẩn danh, file class lưu kiểu cha.",
              en: "The `{}` creates an anonymous subclass whose class file stores the parent type.",
            },
            {
              vi: "Truyền `List.class` thì Jackson trả về list chứa Map.",
              en: "With `List.class`, Jackson gives you a list of Maps.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "new TypeReference<List<User>>() {}",
                note: { vi: "Jackson: đọc JSON thành List<User>", en: "Jackson: parses JSON into List<User>" },
              },
              {
                code: "new ParameterizedTypeReference<List<User>>() {}",
                note: { vi: "Spring: dùng với RestClient", en: "Spring: used with RestClient" },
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
  ],
};
