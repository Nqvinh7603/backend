package com.vinhnq.tracer;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.TreeSet;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/**
 * Bộ ghi "Chạy từng dòng" trên chương trình thật, trong JVM con có cờ như sandbox: mỗi test là một kiểu code người học
 * hay viết (vòng lặp, mảng, object, đệ quy, lỗi, nhập liệu) hoặc một cách chương trình kết thúc bất thường.
 */
class TracerTest {

	@Test
	void aLoopOnOneLineGetsAStepForEachPartOfIt() throws Exception {
		JsonNode trace = TraceRun.run("""
				public class Main {
				  public static void main(String[] args) {
				    int tong = 0;
				    for (int i = 1; i <= 3; i++) tong += i;
				    System.out.println(tong);
				  }
				}
				""");
		assertThat(trace.get("status").asString()).isEqualTo("done");
		// Dòng 4 có bốn phần chạy vào những lúc khác nhau; mỗi phần là một bước, kèm cột để tô đúng phần đó.
		Set<String> parts = new TreeSet<>();
		for (JsonNode step : trace.get("steps")) {
			if (step.get("l").asInt() == 4) {
				parts.add(step.get("c").toString());
			}
		}
		assertThat(parts).containsExactly("[10,19]", "[21,27]", "[29,32]", "[34,44]");
		assertThat(TraceRun.last(trace, "tong")).isEqualTo("6");
		// Điều kiện được kiểm lần cuối với i = 4, rồi vòng lặp mới kết thúc.
		assertThat(TraceRun.last(trace, "i")).isEqualTo("4");
		assertThat(TraceRun.output(trace)).isEqualTo("6\n");
		// args của main không hiện; bước cuối là dấu kết thúc.
		assertThat(TraceRun.last(trace, "args")).isNull();
		JsonNode steps = trace.get("steps");
		assertThat(steps.get(steps.size() - 1).get("k").asString()).isEqualTo("e");
		assertThat(steps.get(0).get("m").asString()).isEqualTo("main()");
	}

	@Test
	void onlyVariablesThatChangeAreWrittenAgain() throws Exception {
		JsonNode trace = TraceRun.run("""
				public class Main {
				  public static void main(String[] args) {
				    int a = 1;
				    int b = 2;
				    a = a + b;
				    {
				      int c = a;
				      b = c;
				    }
				    System.out.println(a + b);
				  }
				}
				""");
		JsonNode steps = trace.get("steps");
		assertThat(steps.get(0).toString()).isEqualTo("{\"l\":3,\"c\":[5,15],\"d\":1,\"m\":\"main()\",\"v\":[]}");
		assertThat(steps.get(1).toString()).isEqualTo("{\"l\":4,\"c\":[5,15],\"d\":1,\"n\":[\"a\"],\"u\":[[\"a\",\"1\"]]}");
		assertThat(steps.get(2).toString()).isEqualTo("{\"l\":5,\"c\":[5,15],\"d\":1,\"n\":[\"a\",\"b\"],\"u\":[[\"b\",\"2\"]]}");
		// Giá trị đổi mà danh sách biến không đổi: chỉ có "u".
		assertThat(steps.get(3).toString()).isEqualTo("{\"l\":7,\"c\":[7,17],\"d\":1,\"u\":[[\"a\",\"3\"]]}");
		assertThat(steps.get(4).toString()).isEqualTo("{\"l\":8,\"c\":[7,13],\"d\":1,\"n\":[\"a\",\"b\",\"c\"],\"u\":[[\"c\",\"3\"]]}");
		// Biến c hết phạm vi: danh sách tên ngắn lại, và b vừa đổi.
		assertThat(steps.get(5).toString()).isEqualTo("{\"l\":10,\"c\":[5,31],\"d\":1,\"n\":[\"a\",\"b\"],\"u\":[[\"b\",\"3\"]]}");
	}

	@Test
	void twoVariablesPointingAtOneObjectShareItsId() throws Exception {
		JsonNode trace = TraceRun.run("""
				public class SinhVien {
				  String ten;
				  int diem;
				  SinhVien(String ten, int diem) { this.ten = ten; this.diem = diem; }
				  public static void main(String[] args) {
				    SinhVien an = new SinhVien("An", 8);
				    SinhVien binh = an;
				    binh.diem = 9;
				    int[] so = {3, 1, 2};
				    so[0] = 7;
				    System.out.println(an.diem);
				  }
				}
				""");
		assertThat(trace.get("status").asString()).isEqualTo("done");
		assertThat(trace.get("file").asString()).isEqualTo("SinhVien.java");
		assertThat(TraceRun.last(trace, "an")).startsWith("#").isEqualTo(TraceRun.last(trace, "binh"));
		JsonNode student = TraceRun.object(trace, id(trace, "an"));
		assertThat(student.get("t").asString()).isEqualTo("SinhVien");
		assertThat(student.get("f").toString()).isEqualTo("[[\"ten\",\"\\\"An\\\"\"],[\"diem\",\"9\"]]");
		JsonNode array = TraceRun.object(trace, id(trace, "so"));
		assertThat(array.get("k").asString()).isEqualTo("a");
		assertThat(array.get("e").toString()).isEqualTo("[\"7\",\"1\",\"2\"]");
		assertThat(TraceRun.calls(trace, "SinhVien()")).hasSize(1);
		assertThat(TraceRun.output(trace)).isEqualTo("9\n");
	}

	@Test
	void recursionShowsDepthAndReturnValues() throws Exception {
		JsonNode trace = TraceRun.run("""
				public class Main {
				  static int giaiThua(int n) {
				    if (n <= 1) return 1;
				    return n * giaiThua(n - 1);
				  }
				  public static void main(String[] args) {
				    System.out.println(giaiThua(4));
				  }
				}
				""");
		int deepest = 0;
		List<String> returned = new ArrayList<>();
		for (JsonNode step : trace.get("steps")) {
			deepest = Math.max(deepest, step.get("d").asInt());
			if (step.path("k").asString("").equals("r")) {
				returned.add(step.get("r").asString());
			}
		}
		assertThat(deepest).isEqualTo(5);
		assertThat(returned).containsExactly("1", "2", "6", "24");
		assertThat(TraceRun.calls(trace, "giaiThua()")).hasSize(4);
		assertThat(TraceRun.output(trace)).isEqualTo("24\n");
	}

	@Test
	void collectionsRecordsAndStaticsAreReadable() throws Exception {
		JsonNode trace = TraceRun.run("""
				import java.util.*;

				public class Main {
				  record Diem(int x, int y) {}
				  enum Mau { DO, XANH }
				  static int dem;
				  public static void main(String[] args) {
				    List<String> ten = new ArrayList<>();
				    ten.add("an");
				    Map<String, Integer> tuoi = new HashMap<>();
				    tuoi.put("an", 20);
				    Diem d = new Diem(1, 2);
				    Mau m = Mau.XANH;
				    StringBuilder sb = new StringBuilder("x").append("y");
				    dem = d.x() + d.y();
				    String chu = "xin chào\\n";
				    char ky = '\\t';
				    double thuc = 1.5;
				    Object rong = null;
				    Runnable viec = () -> dem++;
				    Comparator<String> soSanh = new Comparator<>() {
				      public int compare(String a, String b) { return a.length() - b.length(); }
				    };
				    System.out.println(dem);
				  }
				}
				""");
		assertThat(trace.get("status").asString()).isEqualTo("done");
		assertThat(TraceRun.object(trace, id(trace, "ten")).toString()).contains("\"k\":\"l\"", "\"t\":\"ArrayList\"", "\"n\":1");
		assertThat(TraceRun.object(trace, id(trace, "tuoi")).get("e").toString()).isEqualTo("[[\"\\\"an\\\"\",\"20\"]]");
		assertThat(TraceRun.object(trace, id(trace, "d")).get("f").toString()).isEqualTo("[[\"x\",\"1\"],[\"y\",\"2\"]]");
		assertThat(TraceRun.object(trace, id(trace, "sb")).get("x").asString()).isEqualTo("xy");
		// Lambda và lớp ẩn danh không có tên: hiện theo interface mà nó cài đặt.
		assertThat(TraceRun.object(trace, id(trace, "viec")).toString()).contains("\"t\":\"Runnable\"", "\"x\":\"lambda\"");
		assertThat(TraceRun.object(trace, id(trace, "soSanh")).get("t").asString()).isEqualTo("Comparator");
		assertThat(TraceRun.last(trace, "m")).isEqualTo("XANH");
		// Xuống dòng và tab trong giá trị hiện như trong code, không làm vỡ dòng.
		assertThat(TraceRun.last(trace, "chu")).isEqualTo("\"xin chào\\n\"");
		assertThat(TraceRun.last(trace, "ky")).isEqualTo("'\\t'");
		assertThat(TraceRun.last(trace, "thuc")).isEqualTo("1.5");
		assertThat(TraceRun.last(trace, "rong")).isEqualTo("null");
		assertThat(TraceRun.lastStatic(trace, "dem")).isEqualTo("3");
		// Hàm javac tự sinh (getter của record, khởi tạo enum) không thành bước; hằng của enum không phải biến static.
		for (JsonNode step : trace.get("steps")) {
			assertThat(step.path("m").asString("")).isNotIn("x()", "y()", "static Mau", "Mau()");
			assertThat(step.path("s").toString()).doesNotContain("Mau.");
		}
	}

	private static int id(JsonNode trace, String name) {
		return Integer.parseInt(TraceRun.last(trace, name).substring(1));
	}

	@Test
	void framesOfCompilerGeneratedMethodsNeverLeaveGhostsOnTheStack() throws Exception {
		JsonNode trace = TraceRun.run("""
				import java.util.*;

				public class Main {
				  static class Cha { int a; Cha() { a = 1; } }
				  static class Con extends Cha { }
				  static class Chau extends Con { int c = 3; }
				  static int f(int x) { return x + 1; }
				  public static void main(String[] args) {
				    Comparator<String> ngan = new Comparator<>() {
				      public int compare(String a, String b) { return a.length() - b.length(); }
				    };
				    int a = f(1) + ngan.compare("a", "bb");
				    Chau c = new Chau();
				    int b = f(2);
				    System.out.println(a + b + c.a + c.c);
				  }
				}
				""");
		assertThat(trace.get("status").asString()).isEqualTo("done");
		// f() rồi compare() qua một hàm bridge, trong cùng một câu lệnh: compare() nằm ngay trên main(), không trên f() đã thoát.
		assertThat(TraceRun.calls(trace, "compare()").getFirst().get("d").asInt()).isEqualTo(2);
		// Chau() gọi constructor mặc định của Con (không hiện) rồi tới Cha().
		assertThat(TraceRun.calls(trace, "Chau()").getFirst().get("d").asInt()).isEqualTo(2);
		assertThat(TraceRun.calls(trace, "Cha()").getFirst().get("d").asInt()).isEqualTo(3);
		assertThat(TraceRun.calls(trace, "Con()")).isEmpty();
		assertThat(TraceRun.calls(trace, "f()")).hasSize(2).allSatisfy(call -> assertThat(call.get("d").asInt()).isEqualTo(2));
		assertThat(TraceRun.output(trace)).isEqualTo("8\n");
	}

	@Test
	void anUncaughtExceptionEndsTheTraceWithItsLine() throws Exception {
		JsonNode trace = TraceRun.run("""
				public class Main {
				  static int chia(int a, int b) {
				    return a / b;
				  }
				  public static void main(String[] args) {
				    System.out.println(chia(10, 2));
				    System.out.println(chia(10, 0));
				  }
				}
				""");
		assertThat(trace.get("status").asString()).isEqualTo("error");
		assertThat(trace.get("error").get("type").asString()).isEqualTo("ArithmeticException");
		assertThat(trace.get("error").get("message").asString()).isEqualTo("/ by zero");
		assertThat(trace.get("error").get("line").asInt()).isEqualTo(3);
		assertThat(TraceRun.output(trace)).isEqualTo("5\n");
	}

	@Test
	void anExceptionIsNamedOnlyWhereACatchBlockTheLearnerWroteCatchesIt() throws Exception {
		JsonNode trace = TraceRun.run("""
				import java.util.Scanner;

				public class Main {
				  static void doc() {
				    try (Scanner sc = new Scanner("x")) {
				      Object o = null;
				      o.toString();
				    } finally {
				      System.out.println("don");
				    }
				  }
				  public static void main(String[] args) {
				    try {
				      doc();
				    } catch (NullPointerException e) {
				      System.out.println("bat duoc");
				    }
				  }
				}
				""");
		assertThat(trace.get("status").asString()).isEqualTo("done");
		// Khối đóng tài nguyên của try-with-resources và khối finally đều là khối bắt do javac sinh: ở đó chưa ai bắt gì.
		List<Integer> caughtAt = new ArrayList<>();
		for (JsonNode step : trace.get("steps")) {
			if (step.has("x")) {
				assertThat(step.get("x").asString()).startsWith("NullPointerException");
				caughtAt.add(step.get("l").asInt());
			}
		}
		assertThat(caughtAt).containsExactly(15);
		assertThat(TraceRun.output(trace)).isEqualTo("don\nbat duoc\n");
	}

	@Test
	void anEndlessLoopStopsAtTheStepLimit() throws Exception {
		JsonNode trace = TraceRun.run("""
				public class Main {
				  public static void main(String[] args) {
				    int i = 0;
				    while (true) {
				      i++;
				    }
				  }
				}
				""");
		assertThat(trace.get("status").asString()).isEqualTo("limit");
		assertThat(trace.get("steps").size()).isEqualTo(Probe.MAX_STEPS + 1);
	}

	@Test
	void aLoopThatSwallowsEveryErrorStillEndsAtOnce() throws Exception {
		long started = System.nanoTime();
		JsonNode trace = TraceRun.run("""
				public class Main {
				  public static void main(String[] args) {
				    int i = 0;
				    while (true) {
				      try {
				        i++;
				      } catch (Throwable t) {
				        // bắt cả lệnh dừng của máy
				      }
				    }
				  }
				}
				""");
		assertThat(trace.get("status").asString()).isEqualTo("limit");
		assertThat(trace.get("steps").size()).isEqualTo(Probe.MAX_STEPS + 1);
		// Không phải chờ đồng hồ 8 giây.
		assertThat((System.nanoTime() - started) / 1_000_000).isLessThan(6_000);
	}

	@Test
	void aLoopThatChangesNothingStopsOnTheClock() throws Exception {
		JsonNode trace = TraceRun.run("""
				public class Main {
				  public static void main(String[] args) {
				    System.out.println("truoc");
				    while (true) { }
				  }
				}
				""", "", 1_500);
		assertThat(trace.get("status").asString()).isEqualTo("time");
		assertThat(TraceRun.output(trace)).isEqualTo("truoc\n");
	}

	@Test
	void aProgramWithTooMuchDataStopsWellBelowTheSandboxOutputCap() throws Exception {
		String raw = TraceRun.raw("""
				public class Main {
				  public static void main(String[] args) {
				    String[][] bang = new String[140][50];
				    for (String[] hang : bang) java.util.Arrays.fill(hang, "ô".repeat(70));
				    System.out.println(bang.length);
				  }
				}
				""", "", 8_000);
		JsonNode trace = TraceRun.JSON.readTree(raw);
		assertThat(trace.get("status").asString()).isEqualTo("limit");
		assertThat(trace.get("steps").size()).isLessThan(Probe.MAX_STEPS);
		assertThat(raw.getBytes(StandardCharsets.UTF_8).length).isLessThan(230_000);
	}

	@Test
	void systemExitStillPrintsWhatWasRecorded() throws Exception {
		JsonNode trace = TraceRun.run("""
				public class Main {
				  public static void main(String[] args) {
				    System.out.println("truoc");
				    System.exit(3);
				  }
				}
				""");
		assertThat(trace.get("status").asString()).isEqualTo("exit");
		assertThat(TraceRun.output(trace)).isEqualTo("truoc\n");
	}

	@Test
	void stdinReachesTheProgramAndCompactSourceFilesRun() throws Exception {
		JsonNode trace = TraceRun.run("""
				import java.util.Scanner;

				record Diem(int x, int y) {}

				int dem = 0;

				void main() {
				  Scanner sc = new Scanner(System.in);
				  int n = sc.nextInt();
				  String ten = sc.next();
				  Diem d = new Diem(n, 2);
				  dem = d.x() + d.y();
				  IO.println(ten + " " + dem);
				}
				""", "21 Vĩnh\n", 8_000);
		assertThat(trace.get("status").asString()).isEqualTo("done");
		assertThat(TraceRun.output(trace)).isEqualTo("Vĩnh 23\n");
		assertThat(TraceRun.last(trace, "ten")).isEqualTo("\"Vĩnh\"");
		// Người học không viết lớp nào: không hiện this, không có bước tạo object của lớp ngầm, và biến khai báo ngoài hàm
		// nằm cùng chỗ với biến static.
		assertThat(TraceRun.last(trace, "this")).isNull();
		assertThat(TraceRun.calls(trace, "Main()")).isEmpty();
		assertThat(trace.get("steps").get(0).get("m").asString()).isEqualTo("main()");
		assertThat(TraceRun.lastStatic(trace, "dem")).isEqualTo("23");
	}

	@Test
	void bareStatementsAreWrappedWithoutShiftingLinesOrColumns() throws Exception {
		JsonNode trace = TraceRun.run("""
				import java.util.*; // dùng List
				/* public class Sai { void main() {} } */
				List<Integer> so = new ArrayList<>(List.of(1, 2));
				String chu = "class A { }";
				int tong = 0;
				for (int x : so) {
				  tong += x;
				}
				System.out.println(tong + chu.length());
				""");
		assertThat(trace.get("status").asString()).isEqualTo("done");
		assertThat(TraceRun.output(trace)).isEqualTo("14\n");
		assertThat(TraceRun.lines(trace)).startsWith(3, 4, 5, 6, 7);
		assertThat(trace.get("steps").get(0).get("c").toString()).isEqualTo("[1,51]");
		// Dấu đóng ngoặc được thêm ở sau dòng cuối: không phải dòng của người học, nên là dòng 0.
		JsonNode steps = trace.get("steps");
		assertThat(steps.get(steps.size() - 2).get("l").asInt()).isZero();

		// Không có lệnh import: hàm được mở ngay đầu dòng 1, cột của dòng đó vẫn là cột người học thấy.
		JsonNode first = TraceRun.run("int a = 5;\nSystem.out.println(a);\n").get("steps").get(0);
		assertThat(first.toString()).isEqualTo("{\"l\":1,\"c\":[1,11],\"d\":1,\"m\":\"main()\",\"v\":[]}");
	}

	@Test
	void compileErrorsComeBackWithTheirLine() throws Exception {
		JsonNode trace = TraceRun.run("""
				public class Main {
				  public static void main(String[] args) {
				    int x = "a";
				  }
				}
				""");
		assertThat(trace.get("status").asString()).isEqualTo("compile");
		assertThat(trace.get("errors").get(0).get("line").asInt()).isEqualTo(3);
		assertThat(trace.get("errors").get(0).get("message").asString()).contains("incompatible types");
		assertThat(trace.get("steps").size()).isZero();
	}

	@Test
	void theClassToRunIsTheOneAJavaLauncherWouldPick() throws Exception {
		assertThat(TraceRun.run("class A { int x; }").get("status").asString()).isEqualTo("nomain");
		// Không lớp nào trùng tên file: lớp có main được khai báo trước.
		JsonNode first = TraceRun.run("""
				class Phu {
				  public static void main(String[] args) { System.out.println("phu"); }
				}
				class Chinh {
				  public static void main(String[] args) { System.out.println("chinh"); }
				}
				""");
		assertThat(TraceRun.output(first)).isEqualTo("phu\n");
		// Có lớp public: file mang tên lớp đó và lớp đó chạy, dù khai báo sau.
		JsonNode named = TraceRun.run("""
				class Phu {
				  public static void main(String[] args) { System.out.println("phu"); }
				}
				public class Chinh {
				  public static void main(String[] args) { System.out.println("chinh"); }
				}
				""");
		assertThat(named.get("file").asString()).isEqualTo("Chinh.java");
		assertThat(TraceRun.output(named)).isEqualTo("chinh\n");
	}

	@Test
	void otherThreadsAreRecordedUnderTheirName() throws Exception {
		JsonNode trace = TraceRun.run("""
				public class Main {
				  static int dem = 0;
				  public static void main(String[] args) throws Exception {
				    Thread t = new Thread(() -> {
				      dem++;
				    }, "tho");
				    t.start();
				    t.join();
				    System.out.println(dem);
				  }
				}
				""");
		assertThat(trace.get("status").asString()).isEqualTo("done");
		boolean named = false;
		for (JsonNode step : trace.get("steps")) {
			named |= step.path("t").asString("").equals("tho");
		}
		assertThat(named).isTrue();
		assertThat(TraceRun.output(trace)).isEqualTo("1\n");
	}

	@Test
	void constructorsThatCallThisOrSuperStillVerify() throws Exception {
		JsonNode trace = TraceRun.run("""
				public class Main {
				  static class Cha { int a; Cha(int a) { this.a = a; } }
				  static class Con extends Cha {
				    int b;
				    Con(int b) {
				      if (b < 0) throw new IllegalArgumentException("am");
				      super(new int[] {b}[0] + 1);
				      this.b = b;
				    }
				    Con() { this(5); }
				  }
				  String ten(int a) { String kq; if (a > 1) kq = "lon"; else kq = "nho"; return kq; }
				  public static void main(String[] args) {
				    Con c = new Con();
				    System.out.println(c.a + c.b + new Main().ten(2));
				  }
				}
				""");
		assertThat(trace.get("status").asString()).isEqualTo("done");
		assertThat(TraceRun.output(trace)).isEqualTo("11lon\n");
		assertThat(TraceRun.object(trace, id(trace, "c")).get("f").toString()).isEqualTo("[[\"b\",\"5\"],[\"a\",\"6\"]]");
		// Biến chỉ được gán trong hai nhánh vẫn đọc được sau đó.
		assertThat(TraceRun.last(trace, "kq")).isEqualTo("\"lon\"");
	}

	@Test
	void longTextAndBigArraysAreCut() throws Exception {
		JsonNode trace = TraceRun.run("""
				public class Main {
				  public static void main(String[] args) {
				    String dai = "ab".repeat(100);
				    int[] nhieu = new int[500];
				    System.out.println(dai.length() + nhieu.length);
				  }
				}
				""");
		assertThat(TraceRun.last(trace, "dai")).hasSize(Probe.MAX_TEXT + 3).endsWith("…\"");
		JsonNode array = TraceRun.object(trace, id(trace, "nhieu"));
		assertThat(array.get("n").asInt()).isEqualTo(500);
		assertThat(array.get("e").size()).isEqualTo(Probe.MAX_ITEMS);
	}

	@Test
	void theSourceScannerIgnoresCommentsAndLiterals() {
		String source = "a /* class X { */ b // void main() {\n\"class Y {\" + '{' + \"\"\"\n  void main() { }\n  \"\"\" c";
		String masked = Tracer.mask(source);
		assertThat(masked).hasSameSizeAs(source).doesNotContain("class").doesNotContain("main").doesNotContain("{");
		assertThat(masked.lines().count()).isEqualTo(source.lines().count());
		assertThat(Tracer.topLevel("a { b { c } d } e { f }")).isEqualTo("a {           } e {   }");
		assertThat(Tracer.prepare("void main() { }").implicit()).isTrue();
		assertThat(Tracer.prepare("public final class Xe { }").file()).isEqualTo("Xe.java");
		// Một file có lớp thì không bị bọc, kể cả khi lớp đó chưa có main.
		assertThat(Tracer.prepare("class A { }").source()).isEqualTo("class A { }");
		assertThat(Tracer.prepare("import java.util.*;\nint a = 1;").source()).isEqualTo("import java.util.*; void main() {\nint a = 1;\n}");
	}

}
