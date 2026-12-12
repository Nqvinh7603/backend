import type { Notebook } from "../types";

// Sổ tay Java core: mỗi trang một chủ đề con, Junior → Senior, đúng với Java 21/25. Luật độ dài ở types.ts (test giữ).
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
      title: { vi: "OOP", en: "OOP" },
      topics: ["oop-design"],
      blocks: [
        {
          id: "four-pillars",
          title: { vi: "Bốn trụ cột", en: "The four pillars" },
          key: {
            vi: "OOP có bốn trụ: trừu tượng, đa hình, kế thừa, đóng gói.",
            en: "OOP has four pillars: abstraction, polymorphism, inheritance, encapsulation.",
          },
          hook: {
            vi: "Nhớ chữ A PIE: Abstraction, Polymorphism, Inheritance, Encapsulation.",
            en: "Remember A PIE: Abstraction, Polymorphism, Inheritance, Encapsulation.",
          },
          points: [],
          art: {
            kind: "table",
            head: [
              { vi: "Trụ", en: "Pillar" },
              { vi: "Một dòng", en: "In one line" },
            ],
            rows: [
              [
                { vi: "Trừu tượng", en: "Abstraction" },
                { vi: "lộ làm gì, giấu làm thế nào", en: "show what, hide how" },
              ],
              [
                { vi: "Đa hình", en: "Polymorphism" },
                { vi: "cùng lời gọi, hành vi theo object thật", en: "same call, behaviour of the real object" },
              ],
              [
                { vi: "Kế thừa", en: "Inheritance" },
                { vi: "lớp con dùng lại lớp cha", en: "a subclass reuses its parent" },
              ],
              [
                { vi: "Đóng gói", en: "Encapsulation" },
                { vi: "field private, đổi qua method", en: "private fields, changed via methods" },
              ],
            ],
          },
        },
        {
          id: "access-modifiers",
          title: { vi: "Phạm vi truy cập", en: "Access modifiers" },
          key: {
            vi: "Mở càng ít càng tốt: field mặc định để private.",
            en: "Open as little as possible: fields start private.",
          },
          points: [],
          art: {
            kind: "table",
            head: [
              { vi: "Từ khoá", en: "Keyword" },
              { vi: "Ai thấy", en: "Visible to" },
            ],
            rows: [
              ["private", { vi: "chỉ trong class", en: "the class only" }],
              [
                { vi: "(không ghi)", en: "(none)" },
                { vi: "cùng package", en: "same package" },
              ],
              ["protected", { vi: "cùng package + lớp con", en: "same package + subclasses" }],
              ["public", { vi: "mọi nơi", en: "everyone" }],
            ],
          },
        },
        {
          id: "overload-override",
          title: { vi: "Overload và override", en: "Overload vs override" },
          key: {
            vi: "Overload chọn lúc compile, override chọn lúc chạy.",
            en: "Overloads are chosen at compile time, overrides at runtime.",
          },
          points: [
            {
              vi: "Overload: cùng tên, khác tham số, chọn theo kiểu khai báo.",
              en: "Overload: same name, different parameters, picked by declared type.",
            },
            {
              vi: "Method static, private, final không override được.",
              en: "Static, private and final methods cannot be overridden.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "Animal a = new Dog();" },
              {
                code: "a.speak();",
                note: { vi: "chạy Dog.speak(): theo object thật", en: "runs Dog.speak(): the real object" },
              },
            ],
          },
        },
        {
          id: "abstract-vs-interface",
          title: { vi: "Abstract class hay interface", en: "Abstract class or interface" },
          key: {
            vi: "Interface là năng lực (can-do), abstract class là khung chung (is-a).",
            en: "An interface is a capability (can-do), an abstract class a shared base (is-a).",
          },
          points: [],
          art: {
            kind: "table",
            head: ["", "abstract class", "interface"],
            rows: [
              [
                { vi: "Field", en: "Fields" },
                { vi: "có state", en: "instance state" },
                { vi: "chỉ hằng static final", en: "static final constants only" },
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
          title: { vi: "Composition hơn kế thừa", en: "Composition over inheritance" },
          key: {
            vi: "Ưu tiên has-a (chứa object) hơn is-a (kế thừa).",
            en: "Prefer has-a (hold an object) over is-a (inherit).",
          },
          hook: {
            vi: "Xe có động cơ, xe không phải là động cơ.",
            en: "A car has an engine; a car is not an engine.",
          },
          points: [
            {
              vi: "Kế thừa buộc chặt lớp con vào chi tiết lớp cha.",
              en: "Inheritance ties a subclass to its parent's internals.",
            },
            {
              vi: "Composition đổi hành vi bằng cách thay object bên trong.",
              en: "Composition changes behaviour by swapping the inner object.",
            },
          ],
        },
        {
          id: "solid",
          title: "SOLID",
          key: {
            vi: "SOLID là năm luật giúp code dễ đổi mà không vỡ.",
            en: "SOLID is five rules for code that changes without breaking.",
          },
          points: [],
          art: {
            kind: "table",
            head: [
              { vi: "Chữ", en: "Letter" },
              { vi: "Ý chính", en: "Idea" },
            ],
            rows: [
              ["S", { vi: "một class, một lý do để đổi", en: "one class, one reason to change" }],
              ["O", { vi: "thêm tính năng bằng code mới, không sửa cũ", en: "extend with new code, don't edit old" }],
              ["L", { vi: "lớp con thay được lớp cha, không sai", en: "a subclass can replace its parent safely" }],
              ["I", { vi: "interface nhỏ, đúng nhu cầu", en: "small, focused interfaces" }],
              ["D", { vi: "phụ thuộc abstraction, không vào class cụ thể", en: "depend on abstractions, not concrete classes" }],
            ],
          },
        },
        {
          id: "sealed",
          title: { vi: "Java 21: sealed + record", en: "Java 21: sealed + record" },
          key: {
            vi: "sealed giới hạn lớp con; switch biết đủ case, không cần default.",
            en: "sealed limits the subtypes; switch knows every case, no default needed.",
          },
          points: [
            {
              vi: "Thêm lớp con mới: switch thiếu case báo lỗi compile.",
              en: "Add a new subtype: an incomplete switch fails to compile.",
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
            vi: "Trừu tượng, đa hình, kế thừa, đóng gói; mỗi cái kèm ví dụ Java.",
            en: "Abstraction, polymorphism, inheritance, encapsulation, each with a Java example.",
          },
          question: { topic: "oop-design", slug: "oop-four-pillars-java" },
        },
        {
          q: { vi: "Abstract class và interface khác nhau thế nào?", en: "Abstract class vs interface?" },
          a: {
            vi: "Abstract class giữ state, kế thừa một; interface là năng lực, implement nhiều.",
            en: "An abstract class holds state, single inheritance; an interface is a capability, implement many.",
          },
          question: { topic: "oop-design", slug: "abstract-class-vs-interface" },
        },
        {
          q: { vi: "Vì sao ưu tiên composition hơn kế thừa?", en: "Why composition over inheritance?" },
          a: {
            vi: "Ít buộc chặt, đổi hành vi bằng cách thay object, dễ test.",
            en: "Looser coupling, swap behaviour by swapping objects, easier to test.",
          },
          question: { topic: "oop-design", slug: "composition-over-inheritance" },
        },
      ],
      recall: [
        { vi: "Bốn trụ: A PIE.", en: "Four pillars: A PIE." },
        { vi: "Field mặc định private.", en: "Fields start private." },
        { vi: "Overload lúc compile, override lúc chạy.", en: "Overload at compile time, override at runtime." },
        { vi: "Interface: năng lực. Abstract class: khung chung.", en: "Interface: capability. Abstract class: shared base." },
        { vi: "Ưu tiên composition hơn kế thừa.", en: "Prefer composition over inheritance." },
        { vi: "sealed + switch: compiler kiểm đủ case.", en: "sealed + switch: compiler checks every case." },
      ],
    },
    {
      id: "string-immutability",
      title: { vi: "String và immutable", en: "Strings and immutability" },
      topics: ["java-core"],
      blocks: [
        {
          id: "stack-heap",
          title: { vi: "Stack và heap", en: "Stack vs heap" },
          key: {
            vi: "Biến cục bộ nằm trên stack, object nằm trên heap.",
            en: "Local variables live on the stack, objects on the heap.",
          },
          points: [],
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
            vi: "String pool, == và equals",
            en: "String pool, == and equals",
          },
          key: {
            vi: "Với object, `==` so tham chiếu, `equals` so nội dung.",
            en: "For objects, `==` compares references, `equals` compares content.",
          },
          points: [
            {
              vi: "Literal giống nhau dùng chung một bản trong pool.",
              en: "Equal literals share one copy in the pool.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: 'String a = "hi", b = "hi"; a == b',
                note: {
                  vi: "true: cùng bản pool",
                  en: "true: same pooled copy",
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
            vi: "Vì sao String immutable",
            en: "Why String is immutable",
          },
          key: {
            vi: "Không đổi được nên chia sẻ an toàn và làm key tốt.",
            en: "It cannot change, so it is safe to share and a good key.",
          },
          hook: {
            vi: "Như con dấu khắc sẵn: ai cầm cũng in ra cùng chữ.",
            en: "Like a carved stamp: whoever holds it prints the same text.",
          },
          points: [
            {
              vi: "Dùng chung trong pool không sợ ai sửa.",
              en: "Pooled safely: nobody can edit it.",
            },
            {
              vi: "An toàn giữa các thread, không cần khoá.",
              en: "Thread-safe without locks.",
            },
            {
              vi: "`hashCode` tính một lần rồi nhớ.",
              en: "`hashCode` is computed once and cached.",
            },
          ],
        },
        {
          id: "string-builder",
          title: {
            vi: "String, StringBuilder, StringBuffer",
            en: "String, StringBuilder, StringBuffer",
          },
          key: {
            vi: "Nối chuỗi trong vòng lặp: dùng StringBuilder.",
            en: "Concatenating in a loop: use StringBuilder.",
          },
          points: [],
          art: {
            kind: "table",
            head: ["", { vi: "Đổi được", en: "Mutable" }, "Thread-safe"],
            rows: [
              ["String", { vi: "không", en: "no" }, { vi: "có (immutable)", en: "yes (immutable)" }],
              ["StringBuilder", { vi: "có", en: "yes" }, { vi: "không, nhanh", en: "no, fast" }],
              ["StringBuffer", { vi: "có", en: "yes" }, { vi: "có, chậm hơn", en: "yes, slower" }],
            ],
          },
        },
        {
          id: "integer-cache",
          title: { vi: "Bẫy == với wrapper", en: "The == trap with wrappers" },
          key: {
            vi: "Wrapper là object: so bằng `equals`, đừng dùng `==`.",
            en: "Wrappers are objects: compare with `equals`, not `==`.",
          },
          points: [
            {
              vi: "Unboxing `null` ném NullPointerException.",
              en: "Unboxing `null` throws NullPointerException.",
            },
          ],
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
            vi: "Viết class immutable",
            en: "Writing an immutable class",
          },
          key: {
            vi: "final class, field private final, không setter.",
            en: "final class, private final fields, no setters.",
          },
          points: [
            {
              vi: "Field mutable (List): chép khi nhận và khi trả.",
              en: "Mutable fields (List): copy on the way in and out.",
            },
            {
              vi: "`record` lo phần lớn, List vẫn tự chép.",
              en: "A `record` does most of it; copy Lists yourself.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "record Order(List<Item> items) {",
                note: { vi: "constructor gọn", en: "compact constructor" },
              },
              { code: "  Order { items = List.copyOf(items); } }" },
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
            vi: "Để dùng chung trong pool, an toàn đa luồng, làm key ổn định.",
            en: "To pool it, share it across threads and use it as a stable key.",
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
            vi: "String không đổi; Builder đổi được, nhanh; Buffer đổi được, synchronized.",
            en: "String is immutable; Builder is mutable and fast; Buffer is mutable and synchronized.",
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
            vi: "final, field private final, không setter, chép phòng thủ field mutable.",
            en: "final, private final fields, no setters, defensive copies of mutable fields.",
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
          vi: "So nội dung dùng equals, không dùng ==.",
          en: "Compare content with equals, not ==.",
        },
        {
          vi: "Literal giống nhau dùng chung pool.",
          en: "Equal literals share the pool.",
        },
        {
          vi: "Nối chuỗi trong vòng lặp: StringBuilder.",
          en: "Loop concatenation: StringBuilder.",
        },
        { vi: "Integer cache -128..127.", en: "Integer cache: -128..127." },
        {
          vi: "Immutable: final, private final, chép List.",
          en: "Immutable: final, private final, copy Lists.",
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
            vi: "Hợp đồng equals / hashCode",
            en: "The equals / hashCode contract",
          },
          key: {
            vi: "equals bằng nhau thì hashCode phải bằng nhau.",
            en: "Equal by equals means equal hashCode.",
          },
          hook: {
            vi: "Cùng người thì cùng số nhà; cùng số nhà chưa chắc cùng người.",
            en: "Same person, same address; same address, not always same person.",
          },
          points: [
            {
              vi: "Hash trùng mà equals khác: được, gọi là va chạm.",
              en: "Same hash, different equals: allowed, a collision.",
            },
          ],
        },
        {
          id: "how-lookup",
          title: {
            vi: "HashMap tìm key thế nào",
            en: "How HashMap finds a key",
          },
          key: {
            vi: "hashCode chọn ngăn, equals tìm đúng key trong ngăn.",
            en: "hashCode picks the bucket, equals finds the key in it.",
          },
          points: [],
          art: {
            kind: "flow",
            steps: ["hashCode()", { vi: "chọn bucket", en: "pick bucket" }, "equals()", { vi: "tìm thấy", en: "found" }],
          },
        },
        {
          id: "forget-hashcode",
          title: { vi: "Quên override hashCode", en: "Forgetting hashCode" },
          key: {
            vi: "Override equals mà quên hashCode: HashSet tìm không thấy.",
            en: "Override equals, forget hashCode: HashSet cannot find it.",
          },
          points: [],
          art: {
            kind: "code",
            lines: [
              { code: "set.add(new Point(1, 2));" },
              {
                code: "set.contains(new Point(1, 2))",
                note: {
                  vi: "false: hash mặc định khác nhau",
                  en: "false: default hashes differ",
                },
              },
            ],
          },
        },
        {
          id: "write-it",
          title: { vi: "Viết cho đúng", en: "Writing them right" },
          key: {
            vi: "So cùng các field, băm cùng các field.",
            en: "Compare the same fields you hash.",
          },
          points: [
            {
              vi: "Hoặc dùng `record`: sinh sẵn cả hai.",
              en: "Or use a `record`: both are generated.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              { code: "return x == p.x && Objects.equals(name, p.name);" },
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
          title: { vi: "Bẫy key đổi được", en: "The mutable key trap" },
          key: {
            vi: "Key đổi field sau khi put thì không tìm lại được.",
            en: "Change a key's field after put and it is lost.",
          },
          points: [
            {
              vi: "Key nên immutable: String, Integer, record có field immutable.",
              en: "Keys should be immutable: String, Integer, a record of immutable fields.",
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
                  vi: "false: nằm ở bucket cũ",
                  en: "false: stuck in the old bucket",
                },
              },
            ],
          },
        },
      ],
      questions: [
        {
          q: {
            vi: "Override equals sao phải override hashCode?",
            en: "Why override hashCode with equals?",
          },
          a: {
            vi: "HashMap chọn bucket theo hash trước; hash lệch thì không tới equals.",
            en: "HashMap picks the bucket by hash first; a wrong hash never reaches equals.",
          },
          question: { topic: "java-core", slug: "equals-hashcode-contract" },
        },
        {
          q: { vi: "== và equals khác nhau thế nào?", en: "== vs equals?" },
          a: {
            vi: "`==` so tham chiếu; `equals` so nội dung khi class override.",
            en: "`==` compares references; `equals` compares content when overridden.",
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
            vi: "Hash đổi, entry kẹt ở bucket cũ: get trả null.",
            en: "The hash changes, the entry is stuck in the old bucket: get returns null.",
          },
          question: {
            topic: "collections-dsa",
            slug: "mutable-key-hashmap-treeset",
          },
        },
      ],
      recall: [
        {
          vi: "equals bằng thì hashCode bằng.",
          en: "Equal objects, equal hashCodes.",
        },
        {
          vi: "Hash trùng chưa chắc equals.",
          en: "Same hash, not always equal.",
        },
        {
          vi: "hashCode chọn ngăn, equals tìm key.",
          en: "hashCode picks, equals finds.",
        },
        {
          vi: "Dùng chung field cho equals và hash.",
          en: "Same fields for equals and hash.",
        },
        { vi: "Key nên immutable.", en: "Keys should be immutable." },
      ],
    },
    {
      id: "collections",
      title: { vi: "Collections", en: "Collections" },
      topics: ["collections-dsa"],
      blocks: [
        {
          id: "pick-one",
          title: { vi: "Cần gì, dùng gì", en: "Need → use" },
          key: {
            vi: "List có thứ tự, Set không trùng, Map là key → value.",
            en: "List is ordered, Set has no duplicates, Map is key → value.",
          },
          points: [
            {
              vi: "Map không kế thừa Collection.",
              en: "Map does not extend Collection.",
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
          title: { vi: "Bảng Big-O", en: "Big-O table" },
          key: {
            vi: "Hash O(1), cây O(log n), quét danh sách O(n).",
            en: "Hash O(1), tree O(log n), scanning a list O(n).",
          },
          points: [
            {
              vi: "* khấu hao: thỉnh thoảng nới mảng, trung bình O(1).",
              en: "* amortized: the array grows sometimes, O(1) on average.",
            },
          ],
          art: {
            kind: "table",
            head: ["", { vi: "tìm", en: "find" }, { vi: "thêm", en: "add" }, { vi: "xoá", en: "remove" }],
            rows: [
              ["ArrayList", "get(i) O(1)", { vi: "cuối O(1)*", en: "end O(1)*" }, { vi: "giữa O(n)", en: "middle O(n)" }],
              ["LinkedList", "O(n)", { vi: "hai đầu O(1)", en: "ends O(1)" }, "O(n)"],
              ["HashMap", "O(1)", "O(1)", "O(1)"],
              ["TreeMap", "O(log n)", "O(log n)", "O(log n)"],
            ],
          },
        },
        {
          id: "arraylist-vs-linkedlist",
          title: {
            vi: "ArrayList hay LinkedList",
            en: "ArrayList or LinkedList",
          },
          key: {
            vi: "Gần như luôn chọn ArrayList: mảng tự nới ~1.5 lần.",
            en: "Pick ArrayList almost always: an array that grows ~1.5x.",
          },
          hook: {
            vi: "Mảng = dãy nhà liền kề; LinkedList = nhà rải rác.",
            en: "Array = houses in a row; LinkedList = scattered houses.",
          },
          points: [
            {
              vi: "LinkedList tốn 2 con trỏ mỗi node, cache kém.",
              en: "LinkedList costs two pointers per node, poor cache use.",
            },
            {
              vi: "Cần hàng đợi: ArrayDeque.",
              en: "Need a queue: ArrayDeque.",
            },
          ],
        },
        {
          id: "hashmap-inside",
          title: { vi: "HashMap bên trong", en: "Inside HashMap" },
          key: {
            vi: "HashMap = mảng bucket + list/tree, O(1) trung bình.",
            en: "HashMap = bucket array + list/tree, O(1) on average.",
          },
          points: [
            {
              vi: "16 bucket, load factor 0.75: vượt 75% thì gấp đôi.",
              en: "16 buckets, load factor 0.75: past 75% full, it doubles.",
            },
            {
              vi: "Bucket ≥ 8 node (mảng ≥ 64) thành cây đỏ-đen.",
              en: "Bucket ≥ 8 nodes (table ≥ 64) becomes a red-black tree.",
            },
            {
              vi: "Một key `null` được; không thread-safe.",
              en: "One `null` key allowed; not thread-safe.",
            },
          ],
          art: {
            kind: "flow",
            steps: ["hashCode()", "(n - 1) & hash", "bucket", "equals()"],
          },
        },
        {
          id: "sets",
          title: { vi: "Ba loại Set", en: "Three kinds of Set" },
          key: {
            vi: "HashSet là HashMap chỉ dùng key.",
            en: "HashSet is a HashMap that only uses keys.",
          },
          points: [],
          art: {
            kind: "table",
            head: ["", { vi: "Thứ tự", en: "Order" }, { vi: "Thêm / tìm", en: "Add / find" }],
            rows: [
              ["HashSet", { vi: "không", en: "none" }, "O(1)"],
              ["LinkedHashSet", { vi: "thứ tự chèn", en: "insertion" }, "O(1)"],
              ["TreeSet", { vi: "sắp xếp, cấm null", en: "sorted, no null" }, "O(log n)"],
            ],
          },
        },
        {
          id: "fail-fast",
          title: { vi: "Iterator fail-fast", en: "Fail-fast iterators" },
          key: {
            vi: "Sửa list khi đang duyệt (không qua iterator): thường ném ConcurrentModificationException.",
            en: "Changing a list mid-loop (not via the iterator) usually throws ConcurrentModificationException.",
          },
          points: [],
          art: {
            kind: "code",
            lines: [
              {
                code: "for (var x : list) list.remove(x);",
                note: { vi: "sai: thường CME", en: "wrong: usually CME" },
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
            vi: "Nhiều thread: ConcurrentHashMap",
            en: "Many threads: ConcurrentHashMap",
          },
          key: {
            vi: "Khoá từng bucket, đọc không khoá, cấm `null`.",
            en: "Locks per bucket, lock-free reads, no `null`.",
          },
          points: [
            {
              vi: "Bucket rỗng ghi bằng CAS, có sẵn thì khoá node đầu.",
              en: "Empty bucket: CAS write; busy bucket: lock its head node.",
            },
            {
              vi: "Kiểm rồi ghi: `computeIfAbsent`, `merge`.",
              en: "Check-then-write: `computeIfAbsent`, `merge`.",
            },
          ],
          hook: {
            vi: "synchronizedMap khoá cả nhà; ConcurrentHashMap khoá từng phòng.",
            en: "synchronizedMap locks the house; ConcurrentHashMap locks one room.",
          },
        },
        {
          id: "lru",
          title: { vi: "LinkedHashMap và LRU", en: "LinkedHashMap and LRU" },
          key: {
            vi: "LinkedHashMap thứ tự truy cập = LRU cache có sẵn.",
            en: "An access-ordered LinkedHashMap is a ready-made LRU cache.",
          },
          points: [],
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
                code: "removeEldestEntry(e) { return size() > cap; }",
                note: {
                  vi: "bỏ cái lâu không dùng",
                  en: "evict least recently used",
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
            vi: "Hash chọn bucket, equals tìm key; đông thì resize hoặc thành cây.",
            en: "Hash picks the bucket, equals finds the key; crowded means resize or treeify.",
          },
          question: { topic: "collections-dsa", slug: "hashmap-internals" },
        },
        {
          q: {
            vi: "ArrayList hay LinkedList?",
            en: "ArrayList or LinkedList?",
          },
          a: {
            vi: "ArrayList: get O(1), cache tốt; LinkedList hiếm khi thắng.",
            en: "ArrayList: O(1) get, cache-friendly; LinkedList rarely wins.",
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
            vi: "CAS cho bucket rỗng, khoá node đầu từng bucket, đọc không khoá.",
            en: "CAS on empty buckets, a lock per bucket head, lock-free reads.",
          },
          question: {
            topic: "collections-dsa",
            slug: "concurrenthashmap-internals",
          },
        },
      ],
      recall: [
        { vi: "Map không phải Collection.", en: "Map is not a Collection." },
        { vi: "Mặc định chọn ArrayList.", en: "Default to ArrayList." },
        {
          vi: "HashMap: 16 bucket, 0.75, gấp đôi.",
          en: "HashMap: 16 buckets, 0.75, doubles.",
        },
        {
          vi: "≥ 8 node, mảng ≥ 64 thì thành cây.",
          en: "≥ 8 nodes, table ≥ 64: treeify.",
        },
        {
          vi: "Xoá khi duyệt: removeIf.",
          en: "Remove while iterating: removeIf.",
        },
        {
          vi: "ConcurrentHashMap cấm null.",
          en: "ConcurrentHashMap rejects null.",
        },
      ],
    },
    {
      id: "exceptions",
      title: { vi: "Exception", en: "Exceptions" },
      topics: ["java-core"],
      blocks: [
        {
          id: "hierarchy",
          title: { vi: "Cây exception", en: "The exception tree" },
          key: {
            vi: "Mọi lỗi là Throwable: Error thì đừng bắt, Exception thì xử lý.",
            en: "Every error is a Throwable: don't catch Error, handle Exception.",
          },
          points: [],
          art: {
            kind: "table",
            head: [{ vi: "Lớp (con của Throwable)", en: "Class (under Throwable)" }, { vi: "Loại", en: "Kind" }, { vi: "Ví dụ", en: "Example" }],
            rows: [
              ["Error", { vi: "unchecked, JVM hỏng: đừng bắt", en: "unchecked, JVM trouble: don't catch" }, "OutOfMemoryError"],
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
          title: { vi: "Checked và unchecked", en: "Checked vs unchecked" },
          key: {
            vi: "Checked phải catch hoặc khai `throws`; unchecked thì compiler không ép.",
            en: "Checked must be caught or declared with `throws`; unchecked is not enforced.",
          },
          points: [
            {
              vi: "Spring bọc lỗi JDBC thành DataAccessException (unchecked).",
              en: "Spring wraps JDBC errors in DataAccessException (unchecked).",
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
          title: "try-with-resources",
          key: {
            vi: "Thứ gì `AutoCloseable` thì mở trong try-with-resources, đừng tự close.",
            en: "Open anything `AutoCloseable` in try-with-resources; don't close it by hand.",
          },
          points: [
            {
              vi: "Đóng theo thứ tự ngược lúc mở.",
              en: "Closed in reverse order of opening.",
            },
            {
              vi: "Lỗi khi close thành suppressed, không che lỗi chính.",
              en: "A close failure becomes suppressed; the main error survives.",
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
          title: "finally",
          key: {
            vi: "finally chạy cả khi try `return` hay ném lỗi.",
            en: "finally runs even when try returns or throws.",
          },
          points: [
            {
              vi: "Không chạy nếu `System.exit()` hoặc JVM chết.",
              en: "It does not run on `System.exit()` or a JVM crash.",
            },
            {
              vi: "Đừng `return` trong finally: nó nuốt mất exception.",
              en: "Never `return` in finally: it swallows the exception.",
            },
          ],
        },
        {
          id: "final-finally-finalize",
          title: "final, finally, finalize",
          key: {
            vi: "Ba từ giống nhau, ba việc khác hẳn nhau.",
            en: "Three similar words, three unrelated things.",
          },
          points: [],
          art: {
            kind: "table",
            head: [
              { vi: "Từ", en: "Word" },
              { vi: "Là gì", en: "What" },
            ],
            rows: [
              ["final", { vi: "biến không gán lại, method không override, class không kế thừa", en: "no reassign, no override, no subclass" }],
              ["finally", { vi: "khối dọn dẹp luôn chạy sau try", en: "cleanup block that runs after try" }],
              ["finalize()", { vi: "deprecated để xoá (Java 18); dùng try-with-resources, Cleaner", en: "deprecated for removal (Java 18); use try-with-resources, Cleaner" }],
            ],
          },
        },
        {
          id: "catch-well",
          title: { vi: "Bắt cho đúng", en: "Catching well" },
          key: {
            vi: "Bắt lỗi cụ thể, bọc lại thì giữ cause, đừng nuốt.",
            en: "Catch specific errors, keep the cause when wrapping, never swallow.",
          },
          points: [
            {
              vi: "`catch (Exception e) {}` rỗng: lỗi biến mất không dấu vết.",
              en: "An empty `catch (Exception e) {}`: the error vanishes without trace.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "catch (IOException | SQLException e) {",
                note: { vi: "multi-catch", en: "multi-catch" },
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
          title: { vi: "Giá của exception", en: "The cost of exceptions" },
          key: {
            vi: "Đắt nhất là chụp stack trace; đừng dùng exception cho luồng thường.",
            en: "Capturing the stack trace costs most; don't use exceptions for normal flow.",
          },
          points: [
            {
              vi: "Lỗi nghiệp vụ ném nhiều: có thể tắt stack trace.",
              en: "Business errors thrown often: you can disable the stack trace.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "super(msg, null, false, false);",
                note: { vi: "không suppressed, không stack trace", en: "no suppression, no stack trace" },
              },
            ],
          },
        },
      ],
      questions: [
        {
          q: { vi: "Checked và unchecked exception khác nhau thế nào?", en: "Checked vs unchecked exceptions?" },
          a: {
            vi: "Checked bị compiler ép xử lý; unchecked (RuntimeException) thì không.",
            en: "The compiler forces you to handle checked ones; unchecked (RuntimeException) are not forced.",
          },
          question: { topic: "java-core", slug: "java-checked-vs-unchecked-exceptions" },
        },
        {
          q: { vi: "try-with-resources xử lý lỗi khi close ra sao?", en: "How does try-with-resources handle close errors?" },
          a: {
            vi: "Lỗi close gắn vào lỗi chính dạng suppressed, không ghi đè nó.",
            en: "The close error is attached to the main one as suppressed, not replacing it.",
          },
          question: { topic: "java-core", slug: "try-with-resources-suppressed-exceptions" },
        },
        {
          q: { vi: "final, finally, finalize khác nhau thế nào?", en: "final vs finally vs finalize?" },
          a: {
            vi: "final khoá thay đổi, finally luôn chạy, finalize đã deprecated.",
            en: "final locks changes, finally always runs, finalize is deprecated.",
          },
          question: { topic: "java-core", slug: "java-final-finally-finalize" },
        },
      ],
      recall: [
        { vi: "Error đừng bắt, Exception thì xử lý.", en: "Don't catch Error; handle Exception." },
        { vi: "Checked: catch hoặc throws.", en: "Checked: catch or throws." },
        { vi: "Tài nguyên mở bằng try-with-resources.", en: "Open resources with try-with-resources." },
        { vi: "Đừng return trong finally.", en: "Never return in finally." },
        { vi: "Bọc lỗi nhớ truyền cause.", en: "When wrapping, pass the cause." },
        { vi: "Stack trace đắt: không điều khiển luồng.", en: "Stack traces are costly: not for flow control." },
      ],
    },
    {
      id: "generics",
      title: { vi: "Generics", en: "Generics" },
      topics: ["java-core"],
      blocks: [
        {
          id: "why",
          title: { vi: "Generics để làm gì", en: "Why generics" },
          key: {
            vi: "Generics bắt sai kiểu lúc compile, khỏi ép kiểu tay.",
            en: "Generics catch type errors at compile time, no manual casts.",
          },
          points: [],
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
          title: { vi: "Method generic và bound", en: "Generic methods and bounds" },
          key: {
            vi: "Khai `<T>` trước kiểu trả về; `extends` đặt giới hạn cho T.",
            en: "Declare `<T>` before the return type; `extends` bounds T.",
          },
          points: [],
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
          title: "Type erasure",
          key: {
            vi: "Kiểu generic bị xoá khi compile: runtime chỉ thấy bound (thường là Object).",
            en: "Generic types are erased at compile time: runtime sees the bound (usually Object).",
          },
          points: [
            {
              vi: "Cần kiểu lúc chạy: truyền `Class<T>` vào.",
              en: "Need the type at runtime: pass a `Class<T>`.",
            },
          ],
          art: {
            kind: "table",
            head: [
              { vi: "Không được", en: "Not allowed" },
              { vi: "Vì", en: "Because" },
            ],
            rows: [
              ["new T(), new T[n]", { vi: "runtime không biết T", en: "runtime does not know T" }],
              ["List<int>", { vi: "chỉ nhận object: List<Integer>", en: "objects only: List<Integer>" }],
              ["f(List<String>) + f(List<Integer>)", { vi: "xoá xong trùng chữ ký", en: "same signature after erasure" }],
            ],
          },
        },
        {
          id: "invariance",
          title: { vi: "List<Integer> không phải List<Number>", en: "List<Integer> is not a List<Number>" },
          key: {
            vi: "Generics bất biến: Integer là Number, nhưng List<Integer> không là List<Number>.",
            en: "Generics are invariant: Integer is a Number, List<Integer> is not a List<Number>.",
          },
          points: [
            {
              vi: "Nếu được, ai đó sẽ add Double vào list Integer.",
              en: "Otherwise someone could add a Double to an Integer list.",
            },
            {
              vi: "Mảng thì covariant: lỗi dời sang runtime (ArrayStoreException).",
              en: "Arrays are covariant: the error moves to runtime (ArrayStoreException).",
            },
          ],
        },
        {
          id: "pecs",
          title: "PECS: extends / super",
          key: {
            vi: "PECS: Producer `extends`, Consumer `super`.",
            en: "PECS: Producer `extends`, Consumer `super`.",
          },
          hook: {
            vi: "Đọc ra dùng extends, ghi vào dùng super.",
            en: "Reading out: extends. Writing in: super.",
          },
          points: [],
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
          title: { vi: "List<?>, List<Object>, List", en: "List<?>, List<Object>, List" },
          key: {
            vi: "`List<?>` an toàn nhưng chỉ đọc; raw `List` tắt kiểm tra kiểu.",
            en: "`List<?>` is safe but read-only; raw `List` turns type checks off.",
          },
          points: [],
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
          title: { vi: "Giữ kiểu qua erasure", en: "Keeping types past erasure" },
          key: {
            vi: "Erasure xoá kiểu ở object, chữ ký class và field vẫn giữ.",
            en: "Erasure strips types from objects; class and field signatures keep them.",
          },
          points: [
            {
              vi: "Lớp con ẩn danh `{}` ghi lại kiểu cha đầy đủ.",
              en: "An anonymous subclass `{}` records the full parent type.",
            },
          ],
          art: {
            kind: "code",
            lines: [
              {
                code: "new TypeReference<List<User>>() {}",
                note: { vi: "Jackson đọc ra List<User>", en: "Jackson sees List<User>" },
              },
              {
                code: "new ParameterizedTypeReference<List<User>>() {}",
                note: { vi: "bản của Spring", en: "Spring's version" },
              },
            ],
          },
        },
      ],
      questions: [
        {
          q: { vi: "Generics để làm gì?", en: "What are generics for?" },
          a: {
            vi: "Bắt sai kiểu lúc compile, bỏ ép kiểu, viết code dùng lại cho nhiều kiểu.",
            en: "Catch type errors at compile time, drop casts, reuse code across types.",
          },
          question: { topic: "java-core", slug: "java-generics-purpose-and-generic-methods" },
        },
        {
          q: { vi: "Type erasure giới hạn gì?", en: "What does type erasure limit?" },
          a: {
            vi: "Không `new T()`, không `List<int>`, không overload chỉ khác tham số kiểu.",
            en: "No `new T()`, no `List<int>`, no overloads that differ only by type argument.",
          },
          question: { topic: "java-core", slug: "java-type-erasure-limitations" },
        },
        {
          q: { vi: "PECS là gì?", en: "What is PECS?" },
          a: {
            vi: "Nguồn đọc ra dùng `? extends`, đích ghi vào dùng `? super`.",
            en: "A source you read from uses `? extends`; a sink you write to uses `? super`.",
          },
          question: { topic: "java-core", slug: "generics-wildcards-pecs" },
        },
      ],
      recall: [
        { vi: "Generics bắt sai kiểu lúc compile.", en: "Generics catch type errors at compile time." },
        { vi: "Runtime đã xoá kiểu: không new T().", en: "Types are erased: no new T()." },
        { vi: "List<Integer> không phải List<Number>.", en: "List<Integer> is not a List<Number>." },
        { vi: "PECS: đọc extends, ghi super.", en: "PECS: read extends, write super." },
        { vi: "List<?> chỉ đọc; tránh raw List.", en: "List<?> is read-only; avoid raw List." },
        { vi: "TypeReference giữ kiểu qua erasure.", en: "TypeReference keeps types past erasure." },
      ],
    },
  ],
};
