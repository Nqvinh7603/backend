// Thư viện Java cho gợi ý trong editor: những lớp và phương thức hay dùng trong bài tập, không phải cả JDK.
// Mỗi lớp một dòng "# gói Lớp<Tham số> : Lớp cha | loại | mô tả vi | mô tả en" (loại: c = new được, a = không new, i = interface, e = enum),
// rồi mỗi phương thức một dòng "[static] tên(tham số) Kiểu trả về | vi | en". Mô tả có thể để trống.
// Đối chiếu với JDK 25: node scripts/check-java-library.mjs (mọi lớp, tên và số tham số đều phải có thật).
export const JAVA_LIBRARY = `
# java.lang Object | c | |
equals(other) boolean | so sánh nội dung | compare by value
hashCode() int | |
toString() String | đổi sang chuỗi | turn into text

# java.lang String | c | chuỗi, không đổi được sau khi tạo | text, never changes once created
length() int | số ký tự | number of characters
charAt(index) char | ký tự ở vị trí index | character at an index
isEmpty() boolean | dài 0 ký tự | has no characters
isBlank() boolean | rỗng hoặc toàn khoảng trắng | empty or only spaces
substring(begin) String | từ begin tới hết | from begin to the end
substring(begin, end) String | từ begin tới trước end | from begin up to, not including, end
indexOf(text) int | vị trí đầu tiên, -1 nếu không có | first position, -1 when missing
lastIndexOf(text) int | vị trí cuối cùng, -1 nếu không có | last position, -1 when missing
contains(text) boolean | có chứa text không | whether it contains the text
startsWith(prefix) boolean | |
endsWith(suffix) boolean | |
equals(other) boolean | so nội dung, đừng dùng == cho chuỗi | compare by value, never use == on strings
equalsIgnoreCase(other) boolean | so nội dung, bỏ qua hoa thường | compare and ignore case
compareTo(other) int | âm, 0 hoặc dương theo thứ tự từ điển | negative, 0 or positive in dictionary order
replace(old, new) String | thay mọi chỗ, trả về chuỗi mới | replace every match, returns a new string
replaceAll(regex, with) String | thay theo biểu thức chính quy | replace by regular expression
split(regex) String[] | cắt thành mảng | cut into an array
strip() String | bỏ khoảng trắng hai đầu | remove spaces at both ends
trim() String | bỏ khoảng trắng hai đầu | remove spaces at both ends
toUpperCase() String | |
toLowerCase() String | |
toCharArray() char[] | thành mảng ký tự | turn into a char array
chars() IntStream | luồng mã ký tự | stream of character codes
repeat(count) String | lặp lại count lần | repeat count times
matches(regex) boolean | cả chuỗi khớp biểu thức | whether the whole text matches
lines() Stream<String> | từng dòng | one line at a time
formatted(args) String | điền vào %s, %d | fill in %s, %d
static valueOf(value) String | đổi giá trị bất kỳ sang chuỗi | turn any value into text
static format(pattern, args) String | điền vào %s, %d, %.2f | fill in %s, %d, %.2f
static join(separator, parts) String | nối bằng dấu ngăn cách | join with a separator

# java.lang StringBuilder | c | nối chuỗi trong vòng lặp | build text inside a loop
append(value) StringBuilder | thêm vào cuối | add at the end
insert(index, value) StringBuilder | chèn vào vị trí index | insert at an index
reverse() StringBuilder | đảo ngược | reverse
deleteCharAt(index) StringBuilder | xoá một ký tự | delete one character
setCharAt(index, c) void | đổi một ký tự | change one character
setLength(length) void | cắt ngắn, 0 là xoá hết | cut to a length, 0 clears it
charAt(index) char | |
length() int | |
isEmpty() boolean | |
toString() String | ra chuỗi hoàn chỉnh | get the finished text

# java.lang Integer | a | số nguyên dạng object | an int as an object
static parseInt(text) int | chuỗi sang số, sai dạng thì ném NumberFormatException | text to int, throws NumberFormatException
static valueOf(value) Integer | |
static compare(a, b) int | so sánh an toàn, không tràn số | compare safely, no overflow
static toString(value) String | |
static toBinaryString(value) String | dạng nhị phân | as binary
static bitCount(value) int | số bit 1 | number of 1 bits
static max(a, b) int | |
static min(a, b) int | |
static sum(a, b) int | |
intValue() int | |
equals(other) boolean | so giá trị, đừng dùng == cho Integer | compare values, never use == on Integer
compareTo(other) int | |

# java.lang Long | a | số long dạng object | a long as an object
static parseLong(text) long | chuỗi sang long | text to long
static valueOf(value) Long | |
static compare(a, b) int | |
static sum(a, b) long | |
longValue() long | |
equals(other) boolean | |
compareTo(other) int | |

# java.lang Double | a | số double dạng object | a double as an object
static parseDouble(text) double | chuỗi sang double | text to double
static compare(a, b) int | |
static isNaN(value) boolean | có phải NaN không | whether it is NaN
doubleValue() double | |

# java.lang Boolean | a | |
static parseBoolean(text) boolean | |

# java.lang Character | a | hàm kiểm tra ký tự | checks on characters
static isDigit(c) boolean | là chữ số | is a digit
static isLetter(c) boolean | là chữ cái | is a letter
static isLetterOrDigit(c) boolean | là chữ cái hoặc chữ số | is a letter or a digit
static isWhitespace(c) boolean | là khoảng trắng | is a space
static isUpperCase(c) boolean | |
static isLowerCase(c) boolean | |
static toUpperCase(c) char | |
static toLowerCase(c) char | |
static getNumericValue(c) int | '7' thành 7 | '7' becomes 7

# java.lang Math | a | hàm toán | math functions
static max(a, b) int | số lớn hơn | the larger one
static min(a, b) int | số nhỏ hơn | the smaller one
static abs(value) int | giá trị tuyệt đối | absolute value
static pow(base, exponent) double | luỹ thừa | power
static sqrt(value) double | căn bậc hai | square root
static round(value) long | làm tròn tới số nguyên gần nhất | round to the nearest whole number
static ceil(value) double | làm tròn lên | round up
static floor(value) double | làm tròn xuống | round down
static floorMod(a, b) int | chia lấy dư, không bao giờ âm khi b dương | remainder, never negative when b is positive
static addExact(a, b) int | cộng, tràn số thì ném lỗi | add, throws on overflow
static multiplyExact(a, b) int | nhân, tràn số thì ném lỗi | multiply, throws on overflow
static random() double | số ngẫu nhiên từ 0 tới dưới 1 | random number from 0 up to 1

# java.lang System | a | |
static currentTimeMillis() long | giờ hiện tại, mili giây | current time in milliseconds
static nanoTime() long | đo thời gian chạy | measure elapsed time
static arraycopy(from, fromIndex, to, toIndex, length) void | chép một đoạn mảng | copy part of an array
static lineSeparator() String | |

# java.lang IO | a | đọc và in ra màn hình, có từ Java 25 | console input and output, since Java 25
static println(value) void | in rồi xuống dòng | print, then a new line
static print(value) void | in, không xuống dòng | print without a new line
static readln() String | đọc một dòng | read one line

# java.lang Thread | c | |
static sleep(millis) void | tạm dừng thread hiện tại | pause the current thread
static ofVirtual() Object | tạo virtual thread | build a virtual thread
static startVirtualThread(task) Thread | chạy task trên virtual thread | run a task on a virtual thread
static currentThread() Thread | |
start() void | bắt đầu chạy | start running
join() void | chờ thread chạy xong | wait until it finishes
interrupt() void | yêu cầu dừng | ask it to stop
isInterrupted() boolean | |
getName() String | |

# java.lang Runnable | i | việc không trả kết quả | a task with no result
run() void | |

# java.lang Comparable<T> | i | tự so sánh được với nhau | can be compared with its own kind
compareTo(other) int | |

# java.lang Exception | c | lỗi bắt buộc phải xử lý | an error you must handle
getMessage() String | |
getCause() Exception | |
printStackTrace() void | |

# java.lang RuntimeException : Exception | c | lỗi không bắt buộc phải catch | an error you may leave uncaught
# java.lang IllegalArgumentException : RuntimeException | c | tham số truyền vào sai | a wrong argument
# java.lang IllegalStateException : RuntimeException | c | gọi sai thời điểm | called at the wrong time
# java.lang NullPointerException : RuntimeException | c | |
# java.lang NumberFormatException : RuntimeException | c | chuỗi không phải số | the text is not a number
# java.lang UnsupportedOperationException : RuntimeException | c | |
# java.lang ArithmeticException : RuntimeException | c | chia cho 0, tràn số | division by zero, overflow
# java.lang InterruptedException : Exception | c | |
# java.lang IndexOutOfBoundsException : RuntimeException | c | |

# java.lang Iterable<E> | i | |
forEach(action) void | chạy action cho từng phần tử | run an action for each element
iterator() Iterator<E> | |

# java.util Iterator<E> | i | |
hasNext() boolean | còn phần tử không | whether there is another element
next() E | lấy phần tử tiếp | get the next element
remove() void | xoá phần tử vừa lấy, an toàn khi đang duyệt | remove the last element, safe while looping

# java.util Collection<E> : Iterable | i | |
size() int | số phần tử | number of elements
isEmpty() boolean | |
add(e) boolean | thêm một phần tử | add one element
addAll(items) boolean | thêm cả nhóm | add a whole group
contains(e) boolean | có phần tử e không | whether e is in it
remove(e) boolean | xoá phần tử e | remove e
removeIf(condition) boolean | xoá mọi phần tử thoả điều kiện | remove every match
clear() void | xoá hết | remove everything
stream() Stream<E> | mở stream để lọc, đổi, gom | open a stream to filter, map, collect

# java.util List<E> : Collection | i | danh sách có thứ tự | an ordered list
add(e) boolean | thêm vào cuối | add at the end
get(index) E | phần tử ở vị trí index | element at an index
size() int | số phần tử | number of elements
stream() Stream<E> | mở stream để lọc, đổi, gom | open a stream to filter, map, collect
set(index, e) E | thay phần tử ở index | replace the element at an index
add(index, e) void | chèn vào vị trí index | insert at an index
remove(index) E | xoá theo vị trí | remove by index
indexOf(e) int | vị trí đầu tiên, -1 nếu không có | first position, -1 when missing
sort(comparator) void | sắp xếp tại chỗ | sort in place
subList(from, to) List<E> | một đoạn của danh sách | part of the list
getFirst() E | |
getLast() E | |
removeFirst() E | |
removeLast() E | |
reversed() List<E> | danh sách theo thứ tự ngược | the list in reverse order
replaceAll(function) void | |
static of(items) List<E> | danh sách không sửa được | a list you cannot change
static copyOf(items) List<E> | bản sao không sửa được | a copy you cannot change

# java.util ArrayList<E> : List | c | danh sách thêm bớt được | a list that grows and shrinks
# java.util LinkedList<E> : List | c | |

# java.util Set<E> : Collection | i | tập không có phần tử trùng | no duplicates
add(e) boolean | đã có thì trả về false | returns false when already there
contains(e) boolean | có phần tử e không | whether e is in it
static of(items) Set<E> | |
static copyOf(items) Set<E> | |

# java.util HashSet<E> : Set | c | tập không trùng, không giữ thứ tự | no duplicates, no order
# java.util LinkedHashSet<E> : Set | c | tập không trùng, giữ thứ tự thêm vào | no duplicates, keeps insertion order
# java.util TreeSet<E> : Set | c | tập không trùng, luôn sắp xếp | no duplicates, always sorted
first() E | phần tử nhỏ nhất | the smallest element
last() E | phần tử lớn nhất | the largest element
floor(e) E | lớn nhất mà không vượt e | largest one not above e
ceiling(e) E | nhỏ nhất mà không dưới e | smallest one not below e
pollFirst() E | |

# java.util Map<K, V> | i | cặp khoá và giá trị | keys and values
get(key) V | giá trị của key, null nếu không có | value of a key, null when missing
getOrDefault(key, fallback) V | giá trị của key, không có thì lấy fallback | value of a key, or the fallback
put(key, value) V | ghi hoặc thay giá trị | write or replace a value
putIfAbsent(key, value) V | chỉ ghi khi chưa có | write only when missing
merge(key, value, function) V | cộng dồn: map.merge(k, 1, Integer::sum) | add up: map.merge(k, 1, Integer::sum)
computeIfAbsent(key, function) V | chưa có thì tạo rồi trả về | create it when missing, then return it
computeIfPresent(key, function) V | |
compute(key, function) V | |
containsKey(key) boolean | |
containsValue(value) boolean | |
remove(key) V | |
size() int | |
isEmpty() boolean | |
clear() void | |
putAll(map) void | |
keySet() Set<K> | mọi khoá | all the keys
values() Collection<V> | mọi giá trị | all the values
entrySet() Set<Map.Entry<K, V>> | mọi cặp, để duyệt | all the pairs, for looping
forEach(action) void | (key, value) -> ... | (key, value) -> ...
static of(key, value) Map<K, V> | map không sửa được | a map you cannot change
static entry(key, value) Map.Entry<K, V> | |

# java.util HashMap<K, V> : Map | c | map nhanh, không giữ thứ tự | fast map, no order
# java.util LinkedHashMap<K, V> : Map | c | map giữ thứ tự thêm vào | map that keeps insertion order
# java.util TreeMap<K, V> : Map | c | map sắp theo khoá | map sorted by key
firstKey() K | |
lastKey() K | |
firstEntry() Map.Entry<K, V> | |
lastEntry() Map.Entry<K, V> | |
floorKey(key) K | khoá lớn nhất không vượt key | largest key not above
ceilingKey(key) K | khoá nhỏ nhất không dưới key | smallest key not below
floorEntry(key) Map.Entry<K, V> | |
ceilingEntry(key) Map.Entry<K, V> | |
headMap(to) Map<K, V> | |
tailMap(from) Map<K, V> | |

# java.util Map.Entry<K, V> | i | một cặp trong map | one pair in a map
getKey() K | |
getValue() V | |
static comparingByKey() Comparator<Map.Entry<K, V>> | |
static comparingByValue() Comparator<Map.Entry<K, V>> | |

# java.util Queue<E> : Collection | i | hàng đợi, vào trước ra trước | first in, first out
offer(e) boolean | thêm vào cuối hàng | add at the tail
poll() E | lấy ra ở đầu hàng, rỗng thì null | take from the head, null when empty
peek() E | xem đầu hàng, không lấy ra | look at the head without taking it

# java.util Deque<E> : Queue | i | thêm và lấy ở cả hai đầu | add and take at both ends
push(e) void | thêm vào đầu (dùng như stack) | add at the front (as a stack)
pop() E | lấy ở đầu, rỗng thì ném lỗi | take from the front, throws when empty
addFirst(e) void | |
addLast(e) void | |
pollFirst() E | |
pollLast() E | |
peekFirst() E | |
peekLast() E | |

# java.util ArrayDeque<E> : Deque | c | dùng làm stack hoặc hàng đợi | use it as a stack or a queue
# java.util PriorityQueue<E> : Queue | c | luôn lấy ra phần tử nhỏ nhất trước | always gives the smallest element first

# java.util Optional<T> | a | có thể có giá trị hoặc không | a value that may be missing
static of(value) Optional<T> | |
static ofNullable(value) Optional<T> | |
static empty() Optional<T> | |
isPresent() boolean | |
isEmpty() boolean | |
get() T | |
orElse(fallback) T | lấy giá trị, không có thì fallback | the value, or the fallback
orElseGet(supplier) T | |
orElseThrow() T | không có thì ném lỗi | throws when missing
ifPresent(action) void | |
map(function) Optional<R> | |
filter(condition) Optional<T> | |

# java.util Arrays | a | hàm cho mảng | helpers for arrays
static sort(array) void | sắp xếp tại chỗ | sort in place
static fill(array, value) void | gán mọi ô | set every cell
static toString(array) String | in mảng ra cho dễ đọc | print an array readably
static deepToString(array) String | cho mảng nhiều chiều | for nested arrays
static asList(items) List<T> | |
static stream(array) Stream<T> | |
static copyOf(array, length) T[] | |
static copyOfRange(array, from, to) T[] | |
static equals(a, b) boolean | so từng phần tử | compare element by element
static hashCode(array) int | |
static binarySearch(array, key) int | mảng phải sắp xếp trước | the array must be sorted

# java.util Collections | a | hàm cho List, Set, Map | helpers for collections
static sort(list) void | |
static reverse(list) void | |
static shuffle(list) void | |
static max(items) T | |
static min(items) T | |
static swap(list, i, j) void | |
static frequency(items, e) int | e xuất hiện mấy lần | how many times e appears
static unmodifiableList(list) List<T> | chỉ cho đọc | read only view
static emptyList() List<T> | |
static reverseOrder() Comparator<T> | |

# java.util Comparator<T> | i | quy tắc so sánh | a rule for ordering
static comparing(key) Comparator<T> | so theo một thuộc tính: comparing(Order::date) | order by a property: comparing(Order::date)
static comparingInt(key) Comparator<T> | |
static comparingLong(key) Comparator<T> | |
static naturalOrder() Comparator<T> | |
static reverseOrder() Comparator<T> | |
thenComparing(key) Comparator<T> | bằng nhau thì so tiếp theo key | break ties with another key
reversed() Comparator<T> | đảo thứ tự | reverse the order
compare(a, b) int | |

# java.util Objects | a | hàm xử lý null | helpers for null
static equals(a, b) boolean | so được cả khi null | works when either is null
static hash(values) int | dùng trong hashCode() | use it in hashCode()
static requireNonNull(value) T | null thì ném lỗi | throws when null
static requireNonNullElse(value, fallback) T | |
static isNull(value) boolean | |
static nonNull(value) boolean | |

# java.util Scanner | c | đọc dữ liệu nhập | read input
nextInt() int | |
nextLong() long | |
nextDouble() double | |
next() String | một từ | one word
nextLine() String | cả dòng | a whole line
hasNext() boolean | |
hasNextInt() boolean | |
hasNextLine() boolean | |

# java.util StringTokenizer | c | tách từ theo khoảng trắng | split text by spaces
nextToken() String | |
hasMoreTokens() boolean | |

# java.util Random | c | số ngẫu nhiên | random numbers
nextInt(bound) int | từ 0 tới dưới bound | from 0 up to bound
nextDouble() double | |

# java.util UUID | a | |
static randomUUID() UUID | |
toString() String | |

# java.util StringJoiner | c | nối chuỗi có dấu ngăn cách | join text with a separator
add(text) StringJoiner | |
toString() String | |

# java.util NoSuchElementException : RuntimeException | c | |
# java.util ConcurrentModificationException : RuntimeException | c | sửa danh sách khi đang duyệt | a collection changed while looping
# java.util Locale | a | |

# java.util.stream Stream<T> | i | xử lý lần lượt: lọc, đổi, gom | filter, map, collect
filter(condition) Stream<T> | giữ phần tử thoả điều kiện | keep the matches
map(function) Stream<R> | đổi từng phần tử | turn each element into another
mapToInt(function) IntStream | đổi sang int, để sum(), max() | to int, for sum(), max()
mapToLong(function) LongStream | |
mapToDouble(function) DoubleStream | |
flatMap(function) Stream<R> | trải các danh sách con thành một | flatten nested lists into one
distinct() Stream<T> | bỏ trùng | remove duplicates
sorted() Stream<T> | |
sorted(comparator) Stream<T> | |
limit(count) Stream<T> | lấy count phần tử đầu | take the first count
skip(count) Stream<T> | bỏ count phần tử đầu | skip the first count
peek(action) Stream<T> | |
forEach(action) void | |
toList() List<T> | gom thành danh sách không sửa được | collect into an unmodifiable list
collect(collector) R | gom theo Collectors | collect with Collectors
count() long | |
reduce(start, function) T | gộp thành một giá trị | combine into one value
anyMatch(condition) boolean | có ít nhất một | at least one matches
allMatch(condition) boolean | tất cả đều thoả | all of them match
noneMatch(condition) boolean | |
findFirst() Optional<T> | |
findAny() Optional<T> | |
max(comparator) Optional<T> | |
min(comparator) Optional<T> | |
static of(items) Stream<T> | |
static iterate(first, next) Stream<T> | |

# java.util.stream IntStream | i | stream số int | a stream of ints
sum() int | |
average() OptionalDouble | |
max() OptionalInt | |
min() OptionalInt | |
count() long | |
filter(condition) IntStream | |
map(function) IntStream | |
mapToObj(function) Stream<R> | |
boxed() Stream<Integer> | |
sorted() IntStream | |
toArray() int[] | |
forEach(action) void | |
anyMatch(condition) boolean | |
static range(from, to) IntStream | từ from tới trước to | from up to, not including, to
static rangeClosed(from, to) IntStream | từ from tới hết to | from up to and including to

# java.util.stream LongStream | i | |
sum() long | |
max() OptionalLong | |
min() OptionalLong | |
boxed() Stream<Long> | |
filter(condition) LongStream | |

# java.util.stream DoubleStream | i | |
sum() double | |
average() OptionalDouble | |
max() OptionalDouble | |
min() OptionalDouble | |
boxed() Stream<Double> | |

# java.util OptionalInt | a | |
getAsInt() int | |
orElse(fallback) int | |
isPresent() boolean | |
# java.util OptionalLong | a | |
getAsLong() long | |
orElse(fallback) long | |
isPresent() boolean | |
# java.util OptionalDouble | a | |
getAsDouble() double | |
orElse(fallback) double | |
isPresent() boolean | |

# java.util.stream Collectors | a | cách gom của collect() | how collect() gathers
static toList() Object | |
static toSet() Object | |
static toMap(key, value) Object | key trùng thì ném lỗi | throws on duplicate keys
static toMap(key, value, merge) Object | key trùng thì gộp | merges duplicate keys
static groupingBy(key) Object | nhóm theo key | group by a key
static groupingBy(key, collector) Object | nhóm rồi gom từng nhóm | group, then collect each group
static partitioningBy(condition) Object | chia hai nhóm đúng và sai | split into true and false
static counting() Object | |
static summingInt(function) Object | |
static summingLong(function) Object | |
static averagingInt(function) Object | |
static mapping(function, collector) Object | |
static joining(separator) Object | nối thành chuỗi | join into text

# java.util.function Function<T, R> | i | nhận T, trả R | takes T, returns R
apply(value) R | |
andThen(next) Function<T, R> | |
static identity() Function<T, T> | |
# java.util.function BiFunction<T, U, R> | i | nhận hai giá trị, trả R | takes two values, returns R
apply(a, b) R | |
# java.util.function Predicate<T> | i | nhận T, trả đúng hoặc sai | takes T, returns true or false
test(value) boolean | |
and(other) Predicate<T> | |
or(other) Predicate<T> | |
negate() Predicate<T> | |
# java.util.function Consumer<T> | i | nhận T, không trả gì | takes T, returns nothing
accept(value) void | |
# java.util.function Supplier<T> | i | không nhận gì, trả T | takes nothing, returns T
get() T | |
# java.util.function UnaryOperator<T> | i | |
apply(value) T | |
# java.util.function BinaryOperator<T> | i | |
apply(a, b) T | |

# java.util.concurrent ConcurrentHashMap<K, V> : Map | c | map cho nhiều thread | a map for many threads
# java.util.concurrent CopyOnWriteArrayList<E> : List | c | |
# java.util.concurrent BlockingQueue<E> : Queue | i | hàng đợi có chờ | a queue that waits
put(e) void | đầy thì chờ | waits when full
take() E | rỗng thì chờ | waits when empty
# java.util.concurrent LinkedBlockingQueue<E> : BlockingQueue | c | |
# java.util.concurrent ArrayBlockingQueue<E> : BlockingQueue | c | |
# java.util.concurrent Executors | a | tạo thread pool | creates thread pools
static newFixedThreadPool(threads) ExecutorService | |
static newVirtualThreadPerTaskExecutor() ExecutorService | mỗi việc một virtual thread | one virtual thread per task
static newSingleThreadExecutor() ExecutorService | |
static newWorkStealingPool() ExecutorService | |
# java.util.concurrent ExecutorService | i | |
submit(task) Future<T> | giao việc, trả về Future | hand over a task, returns a Future
execute(task) void | |
invokeAll(tasks) List<Future<T>> | |
shutdown() void | không nhận việc mới | take no new tasks
shutdownNow() List<Runnable> | |
awaitTermination(timeout, unit) boolean | chờ việc đang chạy xong | wait for running tasks
close() void | |
# java.util.concurrent Callable<V> | i | việc có trả kết quả | a task with a result
call() V | |
# java.util.concurrent Future<V> | i | kết quả sẽ có sau | a result that comes later
get() V | chờ tới khi có kết quả | wait for the result
get(timeout, unit) V | |
isDone() boolean | |
cancel(mayInterrupt) boolean | |
# java.util.concurrent CompletableFuture<T> : Future | c | |
static supplyAsync(supplier) CompletableFuture<T> | |
static runAsync(task) CompletableFuture<T> | |
static allOf(futures) CompletableFuture<T> | |
thenApply(function) CompletableFuture<R> | |
thenAccept(action) CompletableFuture<R> | |
thenCompose(function) CompletableFuture<R> | |
thenCombine(other, function) CompletableFuture<R> | |
exceptionally(function) CompletableFuture<T> | |
join() T | |
# java.util.concurrent CountDownLatch | c | chờ đủ số lần đếm lùi | wait for a number of countdowns
countDown() void | |
await() void | |
await(timeout, unit) boolean | |
getCount() long | |
# java.util.concurrent Semaphore | c | giới hạn số thread cùng vào | limit how many threads enter
acquire() void | |
tryAcquire() boolean | |
release() void | |
# java.util.concurrent TimeUnit | e | |
sleep(time) void | |
toMillis(time) long | |
# java.util.concurrent ExecutionException : Exception | c | |
# java.util.concurrent TimeoutException : Exception | c | |
# java.util.concurrent ThreadLocalRandom | a | |
static current() ThreadLocalRandom | |
nextInt(bound) int | |
nextInt(from, to) int | |
# java.util.concurrent.atomic AtomicInteger | c | số int an toàn khi nhiều thread | an int safe for many threads
get() int | |
set(value) void | |
incrementAndGet() int | tăng 1 rồi trả về | add 1, then return
getAndIncrement() int | trả về rồi tăng 1 | return, then add 1
decrementAndGet() int | |
addAndGet(delta) int | |
compareAndSet(expected, value) boolean | chỉ ghi khi đang đúng bằng expected | write only when it still equals expected
updateAndGet(function) int | |
# java.util.concurrent.atomic AtomicLong | c | |
get() long | |
set(value) void | |
incrementAndGet() long | |
getAndIncrement() long | |
addAndGet(delta) long | |
compareAndSet(expected, value) boolean | |
# java.util.concurrent.atomic AtomicBoolean | c | |
get() boolean | |
set(value) void | |
compareAndSet(expected, value) boolean | |
# java.util.concurrent.atomic AtomicReference<V> | c | |
get() V | |
set(value) void | |
compareAndSet(expected, value) boolean | |
updateAndGet(function) V | |
# java.util.concurrent.locks ReentrantLock | c | khoá tự mở bằng tay | a lock you open yourself
lock() void | |
unlock() void | luôn gọi trong finally | always call it in finally
tryLock() boolean | |
tryLock(timeout, unit) boolean | |
newCondition() Object | |
# java.util.concurrent.locks ReentrantReadWriteLock | c | |
readLock() ReentrantLock | |
writeLock() ReentrantLock | |

# java.math BigDecimal | c | số thập phân chính xác, dùng cho tiền | exact decimals, use it for money
add(other) BigDecimal | trả về số mới | returns a new number
subtract(other) BigDecimal | |
multiply(other) BigDecimal | |
divide(other, scale, rounding) BigDecimal | chia, nhớ nói rõ cách làm tròn | divide, always say how to round
setScale(scale, rounding) BigDecimal | làm tròn tới scale chữ số | round to scale digits
compareTo(other) int | so giá trị, 1.0 bằng 1.00 | compare values, 1.0 equals 1.00
equals(other) boolean | so cả số chữ số thập phân: 1.0 khác 1.00 | also compares the scale: 1.0 differs from 1.00
negate() BigDecimal | |
abs() BigDecimal | |
signum() int | -1, 0 hoặc 1 | -1, 0 or 1
max(other) BigDecimal | |
min(other) BigDecimal | |
toPlainString() String | |
longValueExact() long | |
static valueOf(value) BigDecimal | |
# java.math BigInteger | c | số nguyên lớn tuỳ ý | whole numbers of any size
add(other) BigInteger | |
subtract(other) BigInteger | |
multiply(other) BigInteger | |
mod(other) BigInteger | |
pow(exponent) BigInteger | |
compareTo(other) int | |
static valueOf(value) BigInteger | |
# java.math RoundingMode | e | cách làm tròn | how to round

# java.time LocalDate | a | ngày, không có giờ | a date without a time
static now() LocalDate | |
static of(year, month, day) LocalDate | |
static parse(text) LocalDate | "2026-12-31" | "2026-12-31"
plusDays(days) LocalDate | trả về ngày mới | returns a new date
minusDays(days) LocalDate | |
plusMonths(months) LocalDate | |
withDayOfMonth(day) LocalDate | |
isBefore(other) boolean | |
isAfter(other) boolean | |
getYear() int | |
getMonthValue() int | |
getDayOfMonth() int | |
getDayOfWeek() DayOfWeek | |
lengthOfMonth() int | |
atStartOfDay() LocalDateTime | |
# java.time DayOfWeek | e | |
# java.time LocalTime | a | |
static of(hour, minute) LocalTime | |
static parse(text) LocalTime | |
isBefore(other) boolean | |
isAfter(other) boolean | |
# java.time LocalDateTime | a | ngày và giờ, không có múi giờ | date and time without a zone
static now() LocalDateTime | |
static of(year, month, day, hour, minute) LocalDateTime | |
static parse(text) LocalDateTime | |
plusHours(hours) LocalDateTime | |
plusDays(days) LocalDateTime | |
minusDays(days) LocalDateTime | |
toLocalDate() LocalDate | |
isBefore(other) boolean | |
isAfter(other) boolean | |
# java.time Instant | a | một thời điểm, theo UTC | a moment, in UTC
static now() Instant | |
static ofEpochMilli(millis) Instant | |
static parse(text) Instant | |
plus(duration) Instant | |
plusSeconds(seconds) Instant | |
minusSeconds(seconds) Instant | |
isBefore(other) boolean | |
isAfter(other) boolean | |
toEpochMilli() long | |
# java.time Duration | a | khoảng thời gian | an amount of time
static ofSeconds(seconds) Duration | |
static ofMillis(millis) Duration | |
static ofMinutes(minutes) Duration | |
static ofDays(days) Duration | |
static between(start, end) Duration | |
toMillis() long | |
toSeconds() long | |
compareTo(other) int | |
# java.time ZoneId | a | |
static of(id) ZoneId | "Asia/Ho_Chi_Minh" | "Asia/Ho_Chi_Minh"
# java.time ZoneOffset : ZoneId | a | |
# java.time.temporal ChronoUnit | e | |
between(start, end) long | số ngày, giờ… giữa hai mốc | days, hours and so on between two points
# java.time.format DateTimeFormatter | a | |
static ofPattern(pattern) DateTimeFormatter | "dd/MM/yyyy" | "dd/MM/yyyy"
format(value) String | |

# java.io BufferedReader | c | đọc nhanh từng dòng | fast line reading
readLine() String | hết dữ liệu thì null | null at the end of input
read() int | |
lines() Stream<String> | |
close() void | |
# java.io InputStreamReader | c | |
# java.io PrintWriter | c | in nhanh nhiều dòng | fast output
println(value) void | |
print(value) void | |
printf(pattern, args) PrintWriter | |
flush() void | |
# java.io IOException : Exception | c | |
# java.io UncheckedIOException : RuntimeException | c | |
# java.nio.file Path | i | đường dẫn file | a file path
static of(first) Path | |
resolve(other) Path | |
normalize() Path | bỏ các đoạn .. | removes the .. parts
startsWith(other) boolean | |
toAbsolutePath() Path | |
getFileName() Path | |
# java.nio.file Files | a | đọc ghi file | read and write files
static readString(path) String | |
static readAllLines(path) List<String> | |
static writeString(path, text) Path | |
static exists(path) boolean | |
# java.nio.charset StandardCharsets | a | |
`;
