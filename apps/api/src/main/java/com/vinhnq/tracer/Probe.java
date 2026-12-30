package com.vinhnq.tracer;

import java.io.ByteArrayOutputStream;
import java.io.OutputStream;
import java.io.PrintStream;
import java.lang.reflect.Array;
import java.lang.reflect.Field;
import java.lang.reflect.Modifier;
import java.nio.charset.StandardCharsets;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.IdentityHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.locks.ReentrantLock;

/**
 * Điểm ghi của "Chạy từng dòng". Code của người học sau khi chèn bytecode gọi các hàm static ở đây trước mỗi câu lệnh;
 * mỗi lần gọi ghi một bước (dòng sắp chạy, biến của hàm đang chạy, các object đổi, chữ vừa in). Chỉ ghi phần đổi so với
 * bước trước, trình duyệt dựng lại trạng thái đầy đủ. Lớp này chạy trong sandbox, không thuộc ứng dụng Spring.
 */
public final class Probe {

	static final int MAX_STEPS = 1000;

	/** Tính theo byte UTF-8: stdout của sandbox bị cắt ở 256 KB. */
	static final int MAX_CHARS = 200_000;

	static final int MAX_TEXT = 60;

	static final int MAX_ITEMS = 50;

	static final int MAX_OBJECTS = 150;

	static final int MAX_OUTPUT = 16_000;

	record Site(int line, String method, String owner, String[] names) {
	}

	static final class Frame {

		final String method;

		String[] names = new String[0];

		Object[] values = new Object[0];

		int shownLine = -1;

		String shownVars;

		boolean fresh = true;

		Frame(String method) {
			this.method = method;
		}

	}

	static final class Threaded {

		final ArrayList<Frame> stack = new ArrayList<>();

		boolean busy;

		String caught;

	}

	/** Dừng chương trình của người học khi đã đủ số bước; không mang stack trace để ném cho rẻ. */
	static final class Stop extends Error {

		private static final long serialVersionUID = 1L;

		Stop() {
			super("trace stopped", null, false, false);
		}

	}

	static final ReentrantLock LOCK = new ReentrantLock();

	static final List<Site> SITES = new ArrayList<>();

	static final List<String> STEPS = new ArrayList<>();

	static final IdentityHashMap<Object, Integer> IDS = new IdentityHashMap<>();

	static final Map<Integer, String> SHOWN = new HashMap<>();

	static final Set<String> OWNERS = new LinkedHashSet<>();

	static final Map<String, Class<?>> CLASSES = new HashMap<>();

	static final ThreadLocal<Threaded> STATE = ThreadLocal.withInitial(Threaded::new);

	static final Capture OUT = new Capture();

	static final StackWalker WALKER = StackWalker.getInstance(StackWalker.Option.RETAIN_CLASS_REFERENCE);

	static volatile ClassLoader loader;

	static volatile String status;

	static String mainClass = "";

	static String shownStatics = "[]";

	static int chars;

	private Probe() {
	}

	static synchronized int site(int line, String method, String owner, String[] names) {
		SITES.add(new Site(line, method, owner, names));
		return SITES.size() - 1;
	}

	public static void enter(int site, Object[] values) {
		hit(site, values, true);
	}

	public static void at(int site, Object[] values) {
		hit(site, values, false);
	}

	public static void ret(boolean value) {
		returned(value);
	}

	public static void ret(char value) {
		returned(value);
	}

	public static void ret(byte value) {
		returned(value);
	}

	public static void ret(short value) {
		returned(value);
	}

	public static void ret(int value) {
		returned(value);
	}

	public static void ret(long value) {
		returned(value);
	}

	public static void ret(float value) {
		returned(value);
	}

	public static void ret(double value) {
		returned(value);
	}

	public static void ret(Object value) {
		returned(value);
	}

	public static void caught(Throwable error) {
		Threaded thread = STATE.get();
		if (thread.busy || error instanceof Stop) {
			return;
		}
		thread.busy = true;
		try {
			String message = error.getMessage();
			thread.caught = error.getClass().getSimpleName() + (message == null ? "" : ": " + cut(message, 120));
		}
		catch (Throwable ignored) {
			thread.caught = "Throwable";
		}
		finally {
			thread.busy = false;
		}
	}

	private static void hit(int id, Object[] values, boolean enter) {
		Threaded thread = STATE.get();
		if (thread.busy) {
			return;
		}
		if (status != null) {
			throw new Stop();
		}
		thread.busy = true;
		LOCK.lock();
		try {
			if (status != null) {
				throw new Stop();
			}
			Site site = SITES.get(id);
			int depth = depth();
			ArrayList<Frame> stack = thread.stack;
			if (enter) {
				while (stack.size() >= depth && !stack.isEmpty()) {
					stack.removeLast();
				}
				Frame frame = new Frame(site.method());
				frame.names = site.names();
				frame.values = values;
				stack.add(frame);
				OWNERS.add(site.owner());
				return;
			}
			Frame frame = top(stack, depth, site.method());
			frame.names = site.names();
			frame.values = values;
			step(thread, frame, site.line(), null);
		}
		finally {
			LOCK.unlock();
			thread.busy = false;
		}
	}

	private static void returned(Object value) {
		Threaded thread = STATE.get();
		if (thread.busy || status != null) {
			return;
		}
		thread.busy = true;
		LOCK.lock();
		try {
			if (status != null || thread.stack.isEmpty()) {
				return;
			}
			Frame frame = top(thread.stack, depth(), "?");
			step(thread, frame, Math.max(frame.shownLine, 0), new Object[] { value });
		}
		finally {
			LOCK.unlock();
			thread.busy = false;
		}
	}

	private static Frame top(ArrayList<Frame> stack, int depth, String method) {
		while (stack.size() > depth && stack.size() > 1) {
			stack.removeLast();
		}
		if (stack.isEmpty()) {
			stack.add(new Frame(method));
		}
		return stack.getLast();
	}

	private static int depth() {
		ClassLoader mine = loader;
		return (int) (long) WALKER.walk(frames -> frames.filter(f -> f.getDeclaringClass().getClassLoader() == mine).count());
	}

	/** Ghi một bước. {@code returned} khác null khi hàm sắp trả về giá trị {@code returned[0]}. */
	private static void step(Threaded thread, Frame frame, int line, Object[] returned) {
		ArrayDeque<Object> queue = new ArrayDeque<>();
		Set<Integer> seen = new HashSet<>();
		String vars = pairs(frame.names, frame.values, queue, seen);
		for (Frame caller : thread.stack) {
			if (caller != frame) {
				pairs(caller.names, caller.values, queue, seen);
			}
		}
		String result = returned == null ? null : value(returned[0], queue, seen);
		String statics = statics(queue, seen);
		String heap = heap(queue, seen);
		String printed = OUT.take();
		boolean sameVars = vars.equals(frame.shownVars);
		if (returned == null && !frame.fresh && line == frame.shownLine && sameVars && heap.isEmpty() && printed.isEmpty()
				&& statics.equals(shownStatics) && thread.caught == null) {
			return;
		}
		StringBuilder json = new StringBuilder(128);
		json.append("{\"l\":").append(line).append(",\"d\":").append(thread.stack.size());
		if (frame.fresh) {
			json.append(",\"m\":").append(quote(frame.method));
		}
		String name = Thread.currentThread().getName();
		if (!"main".equals(name)) {
			json.append(",\"t\":").append(quote(cut(name, 40)));
		}
		if (frame.fresh || !sameVars) {
			json.append(",\"v\":").append(vars);
		}
		if (!statics.equals(shownStatics)) {
			json.append(",\"s\":").append(statics);
		}
		if (!heap.isEmpty()) {
			json.append(",\"h\":[").append(heap).append(']');
		}
		if (!printed.isEmpty()) {
			json.append(",\"o\":").append(quote(printed));
		}
		if (result != null) {
			json.append(",\"k\":\"r\",\"r\":").append(result);
		}
		if (thread.caught != null) {
			json.append(",\"x\":").append(quote(thread.caught));
			thread.caught = null;
		}
		json.append('}');
		frame.fresh = false;
		frame.shownLine = line;
		frame.shownVars = vars;
		shownStatics = statics;
		STEPS.add(json.toString());
		chars += json.toString().getBytes(StandardCharsets.UTF_8).length;
		if (STEPS.size() >= MAX_STEPS || chars >= MAX_CHARS) {
			status = "limit";
			throw new Stop();
		}
	}

	private static String pairs(String[] names, Object[] values, ArrayDeque<Object> queue, Set<Integer> seen) {
		StringBuilder json = new StringBuilder("[");
		for (int i = 0; i < names.length && i < values.length; i++) {
			if (i > 0) {
				json.append(',');
			}
			json.append('[').append(quote(names[i])).append(',').append(value(values[i], queue, seen)).append(']');
		}
		return json.append(']').toString();
	}

	/** Giá trị nguyên thuỷ, chuỗi, enum in thẳng thành chữ; object khác thành số id và được đưa vào hàng chờ vẽ heap. */
	private static String value(Object value, ArrayDeque<Object> queue, Set<Integer> seen) {
		if (value == null) {
			return "null";
		}
		if (value instanceof String text) {
			return quote('"' + cut(text, MAX_TEXT) + '"');
		}
		if (value instanceof Character character) {
			return quote("'" + character + "'");
		}
		if (value instanceof Number || value instanceof Boolean) {
			Class<?> type = value.getClass();
			if (type.getName().startsWith("java.lang.")) {
				return quote(String.valueOf(value));
			}
		}
		if (value instanceof Enum<?> constant) {
			return quote(constant.name());
		}
		if (value instanceof Class<?> type) {
			return quote(type.getSimpleName() + ".class");
		}
		Integer id = IDS.get(value);
		if (id == null) {
			id = IDS.size() + 1;
			IDS.put(value, id);
		}
		if (seen.add(id) && seen.size() <= MAX_OBJECTS) {
			queue.add(value);
		}
		return String.valueOf(id);
	}

	private static String heap(ArrayDeque<Object> queue, Set<Integer> seen) {
		StringBuilder changed = new StringBuilder();
		while (!queue.isEmpty()) {
			Object object = queue.poll();
			Integer id = IDS.get(object);
			String json;
			try {
				json = render(object, id, queue, seen);
			}
			catch (Throwable error) {
				if (error instanceof Stop stop) {
					throw stop;
				}
				json = "{\"i\":" + id + ",\"t\":" + quote(typeName(object.getClass())) + ",\"k\":\"x\",\"x\":\"?\"}";
			}
			if (!json.equals(SHOWN.get(id))) {
				SHOWN.put(id, json);
				if (changed.length() > 0) {
					changed.append(',');
				}
				changed.append(json);
			}
		}
		return changed.toString();
	}

	private static String render(Object object, int id, ArrayDeque<Object> queue, Set<Integer> seen) throws Exception {
		Class<?> type = object.getClass();
		StringBuilder json = new StringBuilder("{\"i\":").append(id).append(",\"t\":").append(quote(typeName(type)));
		boolean jdk = type.getClassLoader() != loader;
		if (type.isArray()) {
			int length = Array.getLength(object);
			json.append(",\"k\":\"a\",\"n\":").append(length).append(",\"e\":[");
			for (int i = 0; i < length && i < MAX_ITEMS; i++) {
				json.append(i > 0 ? "," : "").append(value(Array.get(object, i), queue, seen));
			}
			return json.append("]}").toString();
		}
		if (jdk && object instanceof Map<?, ?> map) {
			json.append(",\"k\":\"m\",\"n\":").append(map.size()).append(",\"e\":[");
			int count = 0;
			for (Map.Entry<?, ?> entry : map.entrySet()) {
				if (count >= MAX_ITEMS) {
					break;
				}
				json.append(count++ > 0 ? "," : "").append('[').append(value(entry.getKey(), queue, seen)).append(',')
					.append(value(entry.getValue(), queue, seen)).append(']');
			}
			return json.append("]}").toString();
		}
		if (jdk && object instanceof Collection<?> items) {
			json.append(",\"k\":\"").append(object instanceof Set<?> ? 's' : 'l').append("\",\"n\":").append(items.size())
				.append(",\"e\":[");
			int count = 0;
			for (Object item : items) {
				if (count >= MAX_ITEMS) {
					break;
				}
				json.append(count++ > 0 ? "," : "").append(value(item, queue, seen));
			}
			return json.append("]}").toString();
		}
		if (jdk || type.isHidden() || type.isSynthetic()) {
			String text;
			if (type.isHidden() || type.isSynthetic()) {
				text = "lambda";
			}
			else if (object instanceof Throwable error) {
				text = String.valueOf(error.getMessage());
			}
			else if (object instanceof Thread other) {
				text = other.getName();
			}
			else if (readable(object)) {
				text = String.valueOf(object);
			}
			else {
				text = "";
			}
			return json.append(",\"k\":\"x\",\"x\":").append(quote(cut(text, 80))).append('}').toString();
		}
		json.append(",\"k\":\"o\",\"f\":[");
		int count = 0;
		for (Class<?> current = type; current != null && current.getClassLoader() == loader; current = current.getSuperclass()) {
			for (Field field : current.getDeclaredFields()) {
				if (Modifier.isStatic(field.getModifiers()) || field.isSynthetic() || count >= MAX_ITEMS) {
					continue;
				}
				field.setAccessible(true);
				json.append(count++ > 0 ? "," : "").append('[').append(quote(field.getName())).append(',')
					.append(value(field.get(object), queue, seen)).append(']');
			}
		}
		return json.append("]}").toString();
	}

	/** Biến static của các lớp đã chạy, trừ hằng số (static final kiểu nguyên thuỷ hoặc String). */
	private static String statics(ArrayDeque<Object> queue, Set<Integer> seen) {
		StringBuilder json = new StringBuilder("[");
		int count = 0;
		for (String owner : OWNERS) {
			try {
				Class<?> type = CLASSES.get(owner);
				if (type == null) {
					type = Class.forName(owner, false, loader);
					CLASSES.put(owner, type);
				}
				for (Field field : type.getDeclaredFields()) {
					int modifiers = field.getModifiers();
					boolean constant = Modifier.isFinal(modifiers) && (field.getType().isPrimitive() || field.getType() == String.class);
					if (!Modifier.isStatic(modifiers) || field.isSynthetic() || field.isEnumConstant() || constant || count >= MAX_ITEMS) {
						continue;
					}
					field.setAccessible(true);
					String name = owner.equals(mainClass) ? field.getName() : type.getSimpleName() + "." + field.getName();
					json.append(count++ > 0 ? "," : "").append('[').append(quote(name)).append(',')
						.append(value(field.get(null), queue, seen)).append(']');
				}
			}
			catch (Throwable error) {
				if (error instanceof Stop stop) {
					throw stop;
				}
			}
		}
		return json.append(']').toString();
	}

	/** Các lớp JDK mà toString() nói đúng nội dung; lớp khác (Scanner, Random, Stream…) chỉ hiện tên kiểu. */
	private static boolean readable(Object object) {
		String name = object.getClass().getName();
		return object instanceof CharSequence || name.startsWith("java.time.") || name.startsWith("java.math.")
				|| name.startsWith("java.util.Optional") || name.startsWith("java.util.concurrent.atomic.")
				|| name.equals("java.util.UUID") || name.equals("java.lang.Object");
	}

	private static String typeName(Class<?> type) {
		if (type.isArray()) {
			return typeName(type.getComponentType()) + "[]";
		}
		String simple = type.getSimpleName();
		if (type.isHidden() || simple.isEmpty()) {
			return "lambda";
		}
		return simple;
	}

	static String cut(String text, int max) {
		return text.length() <= max ? text : text.substring(0, max) + "…";
	}

	static String quote(String text) {
		StringBuilder json = new StringBuilder(text.length() + 2).append('"');
		for (int i = 0; i < text.length(); i++) {
			char c = text.charAt(i);
			switch (c) {
				case '"' -> json.append("\\\"");
				case '\\' -> json.append("\\\\");
				case '\n' -> json.append("\\n");
				case '\r' -> json.append("\\r");
				case '\t' -> json.append("\\t");
				default -> {
					if (c < 0x20 || c == 0x2028 || c == 0x2029 || Character.isSurrogate(c) && !pair(text, i)) {
						json.append(String.format("\\u%04x", (int) c));
					}
					else {
						json.append(c);
					}
				}
			}
		}
		return json.append('"').toString();
	}

	private static boolean pair(String text, int i) {
		char c = text.charAt(i);
		if (Character.isHighSurrogate(c)) {
			return i + 1 < text.length() && Character.isLowSurrogate(text.charAt(i + 1));
		}
		return i > 0 && Character.isHighSurrogate(text.charAt(i - 1));
	}

	/**
	 * Kết thúc: in toàn bộ dấu vết ra stdout thật, một lần. Watchdog có thể gọi khi một luồng của người học còn giữ khoá,
	 * nên chỉ chờ khoá một lúc rồi in phần đã có.
	 */
	static void finish(PrintStream real, String finalStatus, String file, String error) {
		boolean locked = false;
		try {
			locked = LOCK.tryLock(400, TimeUnit.MILLISECONDS);
		}
		catch (InterruptedException ignored) {
			Thread.currentThread().interrupt();
		}
		try {
			String ended = status == null ? finalStatus : status;
			status = ended;
			StringBuilder json = new StringBuilder(chars + 512);
			json.append("{\"trace\":1,\"status\":").append(quote(ended)).append(",\"file\":").append(quote(file));
			if (error != null) {
				json.append(",\"error\":").append(error);
			}
			json.append(",\"steps\":[");
			List<String> steps = new ArrayList<>(STEPS);
			for (int i = 0; i < steps.size(); i++) {
				json.append(i > 0 ? "," : "").append(steps.get(i));
			}
			String printed = OUT.take();
			json.append(steps.isEmpty() ? "" : ",").append("{\"l\":0,\"d\":0,\"k\":\"e\"");
			if (!printed.isEmpty()) {
				json.append(",\"o\":").append(quote(printed));
			}
			json.append("}]}");
			real.write(json.toString().getBytes(StandardCharsets.UTF_8));
			real.flush();
		}
		catch (Throwable ignored) {
			// Không còn gì làm được: API sẽ báo "không đọc được dấu vết".
		}
		finally {
			if (locked) {
				LOCK.unlock();
			}
		}
	}

	/** System.out / System.err của người học: gom lại, mỗi bước lấy phần mới in. */
	static final class Capture extends OutputStream {

		private final ByteArrayOutputStream buffer = new ByteArrayOutputStream();

		private int total;

		@Override
		public synchronized void write(int b) {
			if (total++ < MAX_OUTPUT) {
				buffer.write(b);
			}
		}

		@Override
		public synchronized void write(byte[] bytes, int offset, int length) {
			int room = Math.max(0, Math.min(length, MAX_OUTPUT - total));
			total += length;
			buffer.write(bytes, offset, room);
		}

		synchronized String take() {
			if (buffer.size() == 0) {
				return "";
			}
			String text = buffer.toString(StandardCharsets.UTF_8);
			buffer.reset();
			return text;
		}

	}

}
