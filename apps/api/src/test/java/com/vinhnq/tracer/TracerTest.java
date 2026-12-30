package com.vinhnq.tracer;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;
import tools.jackson.databind.JsonNode;

/**
 * Bộ ghi "Chạy từng dòng" trên chương trình thật, trong JVM con có cờ như sandbox: mỗi test là một kiểu code người học
 * hay viết (vòng lặp, mảng, object, đệ quy, lỗi, nhập liệu) hoặc một cách chương trình kết thúc bất thường.
 */
class TracerTest {

	@Test
	void aLoopOnOneLineGetsAStepPerStatement() throws Exception {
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
		assertThat(TraceRun.lines(trace).stream().filter(line -> line == 4).count()).isGreaterThanOrEqualTo(6);
		assertThat(TraceRun.last(trace, "tong")).isEqualTo("6");
		assertThat(TraceRun.output(trace)).isEqualTo("6\n");
		// args của main không hiện; bước cuối là dấu kết thúc.
		assertThat(TraceRun.last(trace, "args")).isNull();
		JsonNode steps = trace.get("steps");
		assertThat(steps.get(steps.size() - 1).get("k").asString()).isEqualTo("e");
		assertThat(steps.get(0).get("m").asString()).isEqualTo("main");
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
		JsonNode student = TraceRun.object(trace, Integer.parseInt(TraceRun.last(trace, "an").substring(1)));
		assertThat(student.get("t").asString()).isEqualTo("SinhVien");
		assertThat(student.get("f").toString()).isEqualTo("[[\"ten\",\"\\\"An\\\"\"],[\"diem\",\"9\"]]");
		JsonNode array = TraceRun.object(trace, Integer.parseInt(TraceRun.last(trace, "so").substring(1)));
		assertThat(array.get("k").asString()).isEqualTo("a");
		assertThat(array.get("e").toString()).isEqualTo("[\"7\",\"1\",\"2\"]");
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
		List<String> returned = new java.util.ArrayList<>();
		for (JsonNode step : trace.get("steps")) {
			deepest = Math.max(deepest, step.get("d").asInt());
			if (step.path("k").asString("").equals("r")) {
				returned.add(step.get("r").asString());
			}
		}
		assertThat(deepest).isEqualTo(5);
		assertThat(returned).containsExactly("1", "2", "6", "24");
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
				    String chu = "xin chào";
				    char ky = 'k';
				    double thuc = 1.5;
				    Object rong = null;
				    System.out.println(dem);
				  }
				}
				""");
		assertThat(trace.get("status").asString()).isEqualTo("done");
		assertThat(TraceRun.object(trace, id(trace, "ten")).toString()).contains("\"k\":\"l\"", "\"t\":\"ArrayList\"", "\"n\":1");
		assertThat(TraceRun.object(trace, id(trace, "tuoi")).get("e").toString()).isEqualTo("[[\"\\\"an\\\"\",\"20\"]]");
		assertThat(TraceRun.object(trace, id(trace, "d")).get("f").toString()).isEqualTo("[[\"x\",\"1\"],[\"y\",\"2\"]]");
		assertThat(TraceRun.object(trace, id(trace, "sb")).get("x").asString()).isEqualTo("xy");
		assertThat(TraceRun.last(trace, "m")).isEqualTo("XANH");
		assertThat(TraceRun.last(trace, "chu")).isEqualTo("\"xin chào\"");
		assertThat(TraceRun.last(trace, "ky")).isEqualTo("'k'");
		assertThat(TraceRun.last(trace, "thuc")).isEqualTo("1.5");
		assertThat(TraceRun.last(trace, "rong")).isEqualTo("null");
		String statics = null;
		for (JsonNode step : trace.get("steps")) {
			statics = step.has("s") ? step.get("s").toString() : statics;
			// Hàm javac tự sinh (getter của record, khởi tạo enum) không thành bước.
			assertThat(step.path("m").asString("")).isNotIn("x", "y", "static Mau", "new Mau");
		}
		assertThat(statics).isEqualTo("[[\"dem\",\"3\"]]");
	}

	private static int id(JsonNode trace, String name) {
		return Integer.parseInt(TraceRun.last(trace, name).substring(1));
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
	void aCaughtExceptionIsNamedOnTheStepThatCatchesIt() throws Exception {
		JsonNode trace = TraceRun.run("""
				public class Main {
				  public static void main(String[] args) {
				    try {
				      Object o = null;
				      o.toString();
				    } catch (NullPointerException e) {
				      System.out.println("bat duoc");
				    }
				  }
				}
				""");
		assertThat(trace.get("status").asString()).isEqualTo("done");
		String caught = null;
		for (JsonNode step : trace.get("steps")) {
			caught = step.has("x") ? step.get("x").asString() : caught;
		}
		assertThat(caught).startsWith("NullPointerException");
		assertThat(TraceRun.output(trace)).isEqualTo("bat duoc\n");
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

				void main() {
				  Scanner sc = new Scanner(System.in);
				  int n = sc.nextInt();
				  String ten = sc.next();
				  IO.println(ten + " " + (n * 2));
				}
				""", "21 Vĩnh\n", 8_000);
		assertThat(trace.get("status").asString()).isEqualTo("done");
		assertThat(TraceRun.output(trace)).isEqualTo("Vĩnh 42\n");
		assertThat(TraceRun.last(trace, "ten")).isEqualTo("\"Vĩnh\"");
		// Lớp ngầm của file chỉ có hàm: không hiện this, không có bước tạo object.
		assertThat(TraceRun.last(trace, "this")).isNull();
		assertThat(trace.get("steps").get(0).get("m").asString()).isEqualTo("main");
	}

	@Test
	void bareStatementsAreWrappedWithoutShiftingLines() throws Exception {
		JsonNode trace = TraceRun.run("""
				import java.util.*;
				List<Integer> so = new ArrayList<>(List.of(1, 2));
				int tong = 0;
				for (int x : so) {
				  tong += x;
				}
				System.out.println(tong);
				""");
		assertThat(trace.get("status").asString()).isEqualTo("done");
		assertThat(TraceRun.output(trace)).isEqualTo("3\n");
		assertThat(TraceRun.lines(trace)).startsWith(2, 3, 4, 5);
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
	void aFileWithoutMainSaysSo() throws Exception {
		assertThat(TraceRun.run("class A { int x; }").get("status").asString()).isEqualTo("nomain");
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

}
