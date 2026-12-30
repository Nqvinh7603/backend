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

	private static final Pattern PUBLIC_TYPE = Pattern.compile(
			"(?m)^\\s*public\\s+(?:(?:final|abstract|sealed|non-sealed|strictfp|static)\\s+)*(?:class|interface|enum|record|@interface)\\s+([A-Za-z_$][\\w$]*)");

	private static final Pattern ANY_TYPE = Pattern.compile("\\b(?:class|interface|enum|record)\\s+[A-Za-z_$]");

	private static final Pattern ANY_MAIN = Pattern.compile("\\bmain\\s*\\(");

	private Tracer() {
	}

	public static void main(String[] args) throws Exception {
		long started = System.currentTimeMillis();
		PrintStream real = System.out;
		byte[] input = System.in.readAllBytes();
		int newline = 0;
		while (newline < input.length && input[newline] != '\n') {
			newline++;
		}
		int length = Integer.parseInt(new String(input, 0, newline, StandardCharsets.US_ASCII).trim());
		int from = Math.min(input.length, newline + 1);
		int to = Math.min(input.length, from + length);
		String[] prepared = prepare(new String(input, from, to - from, StandardCharsets.UTF_8));
		String file = prepared[0];
		String implicit = ANY_TYPE.matcher(prepared[1]).find() ? null : "Main";

		Map<String, byte[]> classes = new LinkedHashMap<>();
		String errors = compile(file, prepared[1], classes);
		if (errors != null) {
			real.write(("{\"trace\":1,\"status\":\"compile\",\"file\":" + Probe.quote(file) + ",\"errors\":" + errors + ",\"steps\":[]}")
				.getBytes(StandardCharsets.UTF_8));
			real.flush();
			return;
		}

		Instrumenter instrumenter = new Instrumenter(classes, implicit);
		Map<String, byte[]> changed = new LinkedHashMap<>();
		classes.forEach((name, bytes) -> changed.put(name, instrumenter.instrument(bytes)));
		Memory loader = new Memory(changed, Tracer.class.getClassLoader());
		Probe.loader = loader;

		Method entry = null;
		for (String name : changed.keySet()) {
			entry = entry == null ? mainOf(loader.loadClass(name)) : entry;
		}
		if (entry == null) {
			Probe.finish(real, "nomain", file, null);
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
			Probe.finish(real, "time", file, null);
			Runtime.getRuntime().halt(0);
		}, "trace-watchdog");
		watchdog.setDaemon(true);
		watchdog.start();
		// Người học gọi System.exit: vẫn in phần đã ghi.
		Runtime.getRuntime().addShutdownHook(new Thread(() -> {
			if (!"done".equals(Probe.status) && !"error".equals(Probe.status) && !"time".equals(Probe.status)) {
				Probe.finish(real, "exit", file, null);
			}
		}));

		String[] failure = new String[1];
		ThreadGroup group = new ThreadGroup("learner") {
			@Override
			public void uncaughtException(Thread thread, Throwable error) {
				if (!(error instanceof Probe.Stop)) {
					captured.println("Exception in thread \"" + thread.getName() + "\" " + error);
				}
			}
		};
		Method start = entry;
		Thread runner = new Thread(group, () -> {
			try {
				run(start);
			}
			catch (Throwable error) {
				if (!(error instanceof Probe.Stop)) {
					failure[0] = describe(error, changed);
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
		String status = failure[0] == null ? "done" : "error";
		Probe.finish(real, status, file, failure[0]);
		Runtime.getRuntime().halt(0);
	}

	private static void run(Method entry) throws Throwable {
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
			if (!method.getName().equals("main") || method.isSynthetic() || Modifier.isPrivate(method.getModifiers())) {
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

	/** Tên file phải trùng lớp public; code chỉ gồm các câu lệnh thì bọc vào {@code void main()} mà không đổi số dòng. */
	static String[] prepare(String source) {
		source = source.replace("\r\n", "\n");
		Matcher type = PUBLIC_TYPE.matcher(source);
		if (type.find()) {
			return new String[] { type.group(1) + ".java", source };
		}
		if (!ANY_TYPE.matcher(source).find() && !ANY_MAIN.matcher(source).find() && !source.isBlank()) {
			String[] lines = source.split("\n", -1);
			int last = -1;
			for (int i = 0; i < lines.length; i++) {
				String line = lines[i].stripLeading();
				if (line.startsWith("import ") || line.startsWith("package ")) {
					last = i;
				}
			}
			if (last < 0) {
				lines[0] = "void main() { " + lines[0];
			}
			else {
				lines[last] = lines[last] + " void main() {";
			}
			source = String.join("\n", lines).stripTrailing() + "\n}";
		}
		return new String[] { "Main.java", source };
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

		private final Map<String, byte[]> classes;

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
