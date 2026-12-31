package com.vinhnq.tracer;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.OutputStream;
import java.io.PrintStream;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Method;
import java.lang.reflect.Modifier;
import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import javax.tools.Diagnostic;
import javax.tools.DiagnosticCollector;
import javax.tools.FileObject;
import javax.tools.ForwardingJavaFileManager;
import javax.tools.JavaCompiler;
import javax.tools.JavaFileManager;
import javax.tools.JavaFileObject;
import javax.tools.SimpleJavaFileObject;
import javax.tools.StandardJavaFileManager;
import javax.tools.ToolProvider;

/**
 * Chương trình chạy trong sandbox cho "Chạy từng dòng". stdin: dòng đầu là số byte của mã nguồn, tiếp theo là mã nguồn
 * (UTF-8), phần còn lại là stdin của người học. stdout: một object JSON (lỗi biên dịch, hoặc danh sách các bước).
 */
public final class Tracer {

	/** Sandbox giết job ở 10 giây; tự dừng trước đó để còn kịp in phần đã ghi. Test đặt ngắn hơn qua trace.budgetMs. */
	static final long BUDGET_MS = Long.getLong("trace.budgetMs", 8_000);

	private static final String WRAP = "void main() {";

	private static final Pattern PUBLIC_TYPE = Pattern.compile(
			"(?m)^\\s*public\\s+(?:(?:final|abstract|sealed|non-sealed|strictfp|static)\\s+)*(?:class|interface|enum|record|@interface)\\s+([A-Za-z_$][\\w$]*)");

	private static final Pattern ANY_TYPE = Pattern.compile("\\b(?:class|interface|enum|record)\\s+[A-Za-z_$]");

	private static final Pattern VOID_MAIN = Pattern.compile("\\bvoid\\s+main\\s*\\(");

	private static final Pattern IMPORT = Pattern.compile("(?m)^[ \\t]*(?:import|package)\\b[^;]*;");

	/**
	 * Mã nguồn sẵn sàng biên dịch. {@code implicit}: file chỉ có hàm (hoặc chỉ có câu lệnh, đã bọc vào {@code void main()}),
	 * javac sinh một lớp ngầm tên Main. {@code shift}: {dòng, cột, số ký tự} của đoạn đã thêm, hoặc null. {@code lastLine}:
	 * dòng cuối người học viết (dấu đóng ngoặc thêm vào nằm ở dòng sau đó).
	 */
	record Prepared(String file, String source, boolean implicit, int[] shift, int lastLine) {
	}

	private Tracer() {
	}

	public static void main(String[] args) throws Exception {
		long started = System.currentTimeMillis();
		PrintStream real = System.out;
		Probe.real = real;
		byte[] input = System.in.readAllBytes();
		int newline = 0;
		while (newline < input.length && input[newline] != '\n') {
			newline++;
		}
		int length = Integer.parseInt(new String(input, 0, newline, StandardCharsets.US_ASCII).trim());
		int from = Math.min(input.length, newline + 1);
		int to = Math.min(input.length, from + length);
		Prepared prepared = prepare(new String(input, from, to - from, StandardCharsets.UTF_8));
		String file = prepared.file();
		Probe.file = file;

		Map<String, byte[]> classes = new LinkedHashMap<>();
		String errors = compile(file, prepared.source(), classes);
		if (errors != null) {
			real.write(("{\"trace\":1,\"status\":\"compile\",\"file\":" + Probe.quote(file) + ",\"errors\":" + errors + ",\"steps\":[]}")
				.getBytes(StandardCharsets.UTF_8));
			real.flush();
			return;
		}

		Instrumenter instrumenter = new Instrumenter(classes, prepared.implicit() ? "Main" : null, prepared.shift(), prepared.lastLine());
		Map<String, byte[]> changed = new LinkedHashMap<>();
		classes.forEach((name, bytes) -> changed.put(name, instrumenter.instrument(bytes)));
		Probe.partial = instrumenter.partial;
		Memory loader = new Memory(changed, Tracer.class.getClassLoader());
		Map<String, Method> mains = new LinkedHashMap<>();
		try {
			findMains(loader, changed, mains);
		}
		catch (LinkageError rejected) {
			// Máy ảo không nhận bản đã chèn (không nên xảy ra: bản đó đã qua bộ kiểm tra của ClassFile API). Chạy bản gốc để
			// người học vẫn có kết quả in ra, chỉ không có từng bước.
			Probe.partial = true;
			loader = new Memory(classes, Tracer.class.getClassLoader());
			mains.clear();
			findMains(loader, classes, mains);
		}
		Probe.loader = loader;

		Method entry = entry(mains, prepared, file);
		if (entry == null) {
			Probe.finish("nomain", null);
			return;
		}
		Probe.mainClass = entry.getDeclaringClass().getName();

		PrintStream captured = new PrintStream(Probe.OUT, true, StandardCharsets.UTF_8);
		System.setOut(captured);
		System.setErr(captured);
		System.setIn(new ByteArrayInputStream(input, to, input.length - to));

		Thread watchdog = new Thread(() -> {
			try {
				Thread.sleep(Math.max(500, BUDGET_MS - (System.currentTimeMillis() - started)));
			}
			catch (InterruptedException ignored) {
				return;
			}
			Probe.finish("time", null);
			Runtime.getRuntime().halt(0);
		}, "trace-watchdog");
		watchdog.setDaemon(true);
		watchdog.start();
		// Người học gọi System.exit: vẫn in phần đã ghi (finish chỉ in một lần, nên đường kết thúc bình thường không bị lặp).
		Runtime.getRuntime().addShutdownHook(new Thread(() -> Probe.finish("exit", null)));

		String[] failure = new String[1];
		ThreadGroup group = new ThreadGroup("learner") {
			@Override
			public void uncaughtException(Thread thread, Throwable error) {
				if (!(error instanceof Probe.Stop)) {
					captured.println("Exception in thread \"" + thread.getName() + "\" " + error);
				}
			}
		};
		Map<String, byte[]> defined = Probe.partial && loader.classes == classes ? classes : changed;
		boolean implicit = prepared.implicit();
		Thread runner = new Thread(group, () -> {
			try {
				run(entry, implicit);
			}
			catch (Throwable error) {
				if (!(error instanceof Probe.Stop)) {
					failure[0] = describe(error, defined);
				}
			}
		}, "main", 4L << 20);
		runner.start();
		runner.join();
		Thread[] others = new Thread[32];
		int count = group.enumerate(others);
		for (int i = 0; i < count; i++) {
			if (!others[i].isDaemon()) {
				others[i].join(Math.max(1, BUDGET_MS - (System.currentTimeMillis() - started)));
			}
		}
		Probe.finish(failure[0] == null ? "done" : "error", failure[0]);
		Runtime.getRuntime().halt(0);
	}

	/** Nạp và liên kết mọi lớp (getDeclaredMethods buộc máy ảo kiểm tra bytecode), ghi lại lớp nào có hàm main. */
	private static void findMains(Memory loader, Map<String, byte[]> classes, Map<String, Method> mains) throws Exception {
		for (String name : classes.keySet()) {
			Method main = mainOf(loader.loadClass(name));
			if (main != null) {
				mains.put(name, main);
			}
		}
	}

	/**
	 * Lớp để chạy, như lệnh {@code java Tên.java}: lớp trùng tên file, không có thì lớp có main được khai báo sớm nhất
	 * trong mã nguồn.
	 */
	private static Method entry(Map<String, Method> mains, Prepared prepared, String file) {
		Method named = mains.get(file.substring(0, file.length() - ".java".length()));
		if (named != null || mains.isEmpty()) {
			return named;
		}
		String masked = mask(prepared.source());
		Method first = null;
		int firstAt = Integer.MAX_VALUE;
		for (Map.Entry<String, Method> candidate : mains.entrySet()) {
			String simple = candidate.getKey().substring(Math.max(candidate.getKey().lastIndexOf('.'), candidate.getKey().lastIndexOf('$')) + 1);
			Matcher declared = Pattern.compile("\\b(?:class|interface|enum|record)\\s+" + Pattern.quote(simple) + "\\b").matcher(masked);
			int at = declared.find() ? declared.start() : Integer.MAX_VALUE - 1;
			if (at < firstAt) {
				first = candidate.getValue();
				firstAt = at;
			}
		}
		return first;
	}

	private static void run(Method entry, boolean implicit) throws Throwable {
		entry.setAccessible(true);
		Object target = null;
		if (!Modifier.isStatic(entry.getModifiers())) {
			var constructor = entry.getDeclaringClass().getDeclaredConstructor();
			constructor.setAccessible(true);
			try {
				target = constructor.newInstance();
			}
			catch (InvocationTargetException wrapped) {
				throw wrapped.getCause();
			}
			if (implicit) {
				Probe.receiver = target;
			}
		}
		try {
			if (entry.getParameterCount() == 0) {
				entry.invoke(target);
			}
			else {
				entry.invoke(target, (Object) new String[0]);
			}
		}
		catch (InvocationTargetException wrapped) {
			throw wrapped.getCause();
		}
	}

	/** Thứ tự như trình khởi chạy của JDK 25: static main(String[]), static main(), main(String[]) của object, main(). */
	private static Method mainOf(Class<?> type) {
		Method best = null;
		int bestRank = 9;
		for (Method method : type.getDeclaredMethods()) {
			if (!method.getName().equals("main") || method.isSynthetic() || Modifier.isPrivate(method.getModifiers())
					|| method.getReturnType() != void.class) {
				continue;
			}
			Class<?>[] parameters = method.getParameterTypes();
			boolean withArgs = parameters.length == 1 && parameters[0] == String[].class;
			if (!withArgs && parameters.length != 0) {
				continue;
			}
			int rank = (Modifier.isStatic(method.getModifiers()) ? 0 : 2) + (withArgs ? 0 : 1);
			if (rank < bestRank) {
				best = method;
				bestRank = rank;
			}
		}
		return best;
	}

	/**
	 * Người học dán ba kiểu code: một file có lớp (tên file phải trùng lớp public), một file chỉ có hàm với
	 * {@code void main()} (JEP 512), hoặc chỉ vài câu lệnh. Kiểu thứ ba được bọc vào {@code void main() { … }} ngay trên
	 * dòng sẵn có, nên số dòng không đổi. Chữ trong chú thích và trong chuỗi không được tính khi nhận kiểu.
	 */
	static Prepared prepare(String source) {
		source = source.replace("\r\n", "\n");
		String top = topLevel(mask(source));
		if (VOID_MAIN.matcher(top).find()) {
			return new Prepared("Main.java", source, true, null, Integer.MAX_VALUE);
		}
		Matcher type = PUBLIC_TYPE.matcher(top);
		if (type.find()) {
			return new Prepared(type.group(1) + ".java", source, false, null, Integer.MAX_VALUE);
		}
		if (ANY_TYPE.matcher(top).find() || source.isBlank()) {
			return new Prepared("Main.java", source, false, null, Integer.MAX_VALUE);
		}
		// Chỉ có câu lệnh: mở hàm ngay sau lệnh import cuối cùng (hoặc ở đầu file), đóng ở một dòng mới cuối file.
		int at = 0;
		Matcher imports = IMPORT.matcher(top);
		while (imports.find()) {
			at = imports.end();
		}
		String opening = at == 0 ? WRAP + " " : " " + WRAP;
		int line = 1;
		int lineStart = 0;
		for (int i = 0; i < at; i++) {
			if (source.charAt(i) == '\n') {
				line++;
				lineStart = i + 1;
			}
		}
		String body = (source.substring(0, at) + opening + source.substring(at)).stripTrailing();
		int lastLine = (int) body.chars().filter(c -> c == '\n').count() + 1;
		return new Prepared("Main.java", body + "\n}", true, new int[] { line, at - lineStart + 1, opening.length() }, lastLine);
	}

	/** Bản sao cùng độ dài, trong đó chú thích và nội dung chuỗi, ký tự được thay bằng dấu cách (dấu xuống dòng giữ nguyên). */
	static String mask(String source) {
		char[] out = source.toCharArray();
		int length = out.length;
		int i = 0;
		while (i < length) {
			char c = source.charAt(i);
			int end;
			if (c == '/' && source.startsWith("//", i)) {
				end = source.indexOf('\n', i);
				end = end < 0 ? length : end;
			}
			else if (c == '/' && source.startsWith("/*", i)) {
				end = source.indexOf("*/", i + 2);
				end = end < 0 ? length : end + 2;
			}
			else if (c == '"' && source.startsWith("\"\"\"", i)) {
				end = i + 3;
				while (end < length && !source.startsWith("\"\"\"", end)) {
					end += source.charAt(end) == '\\' ? 2 : 1;
				}
				end += 3;
			}
			else if (c == '"' || c == '\'') {
				end = i + 1;
				while (end < length && source.charAt(end) != c && source.charAt(end) != '\n') {
					end += source.charAt(end) == '\\' ? 2 : 1;
				}
				end += 1;
			}
			else {
				i++;
				continue;
			}
			for (end = Math.min(end, length); i < end; i++) {
				if (out[i] != '\n') {
					out[i] = ' ';
				}
			}
		}
		return new String(out);
	}

	/** Phần nằm ngoài mọi cặp ngoặc nhọn của mã nguồn đã che; phần bên trong thành dấu cách. */
	static String topLevel(String masked) {
		char[] out = masked.toCharArray();
		int depth = 0;
		for (int i = 0; i < out.length; i++) {
			char c = out[i];
			if (c == '}') {
				depth = Math.max(0, depth - 1);
			}
			boolean inside = depth > 0;
			if (c == '{') {
				depth++;
			}
			if (inside && c != '\n') {
				out[i] = ' ';
			}
		}
		return new String(out);
	}

	/** Biên dịch trong bộ nhớ. Trả null khi thành công, hoặc mảng JSON các lỗi. */
	private static String compile(String file, String source, Map<String, byte[]> classes) throws Exception {
		JavaCompiler compiler = ToolProvider.getSystemJavaCompiler();
		DiagnosticCollector<JavaFileObject> collected = new DiagnosticCollector<>();
		Map<String, ByteArrayOutputStream> written = new LinkedHashMap<>();
		StandardJavaFileManager standard = compiler.getStandardFileManager(collected, Locale.ENGLISH, StandardCharsets.UTF_8);
		JavaFileManager manager = new ForwardingJavaFileManager<>(standard) {
			@Override
			public JavaFileObject getJavaFileForOutput(Location location, String name, JavaFileObject.Kind kind, FileObject sibling) {
				return new SimpleJavaFileObject(URI.create("mem:///" + name.replace('.', '/') + kind.extension), kind) {
					@Override
					public OutputStream openOutputStream() {
						ByteArrayOutputStream bytes = new ByteArrayOutputStream();
						written.put(name, bytes);
						return bytes;
					}
				};
			}
		};
		JavaFileObject unit = new SimpleJavaFileObject(URI.create("mem:///" + file), JavaFileObject.Kind.SOURCE) {
			@Override
			public CharSequence getCharContent(boolean ignoreEncodingErrors) {
				return source;
			}
		};
		// -g: bảng biến cục bộ; -Xjcov: bảng vị trí ký tự của từng câu lệnh (xem Instrumenter).
		List<String> options = List.of("-g", "-Xjcov", "-proc:none", "-Xlint:none", "-nowarn");
		boolean ok = compiler.getTask(null, manager, collected, options, null, List.of(unit)).call();
		if (ok) {
			written.forEach((name, bytes) -> classes.put(name, bytes.toByteArray()));
			return null;
		}
		List<String> errors = new ArrayList<>();
		for (Diagnostic<? extends JavaFileObject> diagnostic : collected.getDiagnostics()) {
			if (diagnostic.getKind() == Diagnostic.Kind.ERROR && errors.size() < 20) {
				errors.add("{\"line\":" + Math.max(0, diagnostic.getLineNumber()) + ",\"column\":" + Math.max(0, diagnostic.getColumnNumber())
						+ ",\"message\":" + Probe.quote(Probe.cut(diagnostic.getMessage(Locale.ENGLISH), 400)) + "}");
			}
		}
		return "[" + String.join(",", errors) + "]";
	}

	private static String describe(Throwable error, Map<String, byte[]> classes) {
		int line = 0;
		for (StackTraceElement element : error.getStackTrace()) {
			if (classes.containsKey(element.getClassName()) && element.getLineNumber() > 0) {
				line = element.getLineNumber();
				break;
			}
		}
		String message = error.getMessage();
		return "{\"type\":" + Probe.quote(error.getClass().getSimpleName()) + ",\"message\":"
				+ Probe.quote(message == null ? "" : Probe.cut(message, 300)) + ",\"line\":" + line + "}";
	}

	/** Lớp của người học nạp trước lớp cùng tên ở loader cha (lớp {@code Main} khởi động của sandbox). */
	static final class Memory extends ClassLoader {

		final Map<String, byte[]> classes;

		Memory(Map<String, byte[]> classes, ClassLoader parent) {
			super(parent);
			this.classes = classes;
		}

		@Override
		protected Class<?> loadClass(String name, boolean resolve) throws ClassNotFoundException {
			synchronized (getClassLoadingLock(name)) {
				byte[] bytes = classes.get(name);
				if (bytes == null) {
					return super.loadClass(name, resolve);
				}
				Class<?> loaded = findLoadedClass(name);
				return loaded != null ? loaded : defineClass(name, bytes, 0, bytes.length);
			}
		}

	}

}
