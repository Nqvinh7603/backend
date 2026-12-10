import type { Notebook } from "../types";

// Sổ tay Java core: mỗi trang một chủ đề con, Junior → Senior, đúng với Java 21/25. Luật độ dài ở types.ts (test giữ).
export const javaCore: Notebook = {
  id: "java-core",
  title: { vi: "Java core", en: "Java core" },
  summary: {
    vi: "OOP, String và immutable, equals/hashCode, Collections, exception, generics.",
    en: "OOP, Strings and immutability, equals/hashCode, Collections, exceptions, generics.",
  },
  priceVnd: 49_000,
  pages: [
    {
      id: "oop",
      title: { vi: "OOP", en: "OOP" },
      topics: ["oop-design"],
      soon: true,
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
      soon: true,
    },
    {
      id: "generics",
      title: { vi: "Generics", en: "Generics" },
      topics: ["java-core"],
      soon: true,
    },
  ],
};
