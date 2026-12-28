import com.sun.jdi.*;
import com.sun.jdi.connect.*;
import com.sun.jdi.event.*;
import com.sun.jdi.request.*;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;

/**
 * Runs an already compiled Main (javac -g) under the debugger and prints, as JSON, what every line did: the current
 * line, the call stack with its variables, the objects they point to and the text printed so far. Used by check.mjs to
 * build the "run it line by line" widget, so the values come from a real run and are never typed by hand.
 *
 * <pre>java --add-modules jdk.jdi Trace.java classesDir stdinFile maxSteps</pre>
 */
public class Trace {

	static final int TEXT = 60;

	static final int ITEMS = 12;

	static final Map<Long, Integer> IDS = new LinkedHashMap<>();

	public static void main(String[] args) throws Exception {
		int max = Integer.parseInt(args[2]);
		LaunchingConnector connector = Bootstrap.virtualMachineManager().defaultConnector();
		Map<String, Connector.Argument> options = connector.defaultArguments();
		options.get("main").setValue("Main");
		options.get("options").setValue("-cp \"" + args[0] + "\" -Dstdout.encoding=UTF-8 -Dfile.encoding=UTF-8 -Dstdin.encoding=UTF-8 -Xshare:auto");
		VirtualMachine vm = connector.launch(options);
		Process process = vm.process();
		try (OutputStream in = process.getOutputStream()) {
			in.write(new FileInputStream(args[1]).readAllBytes());
		}
		InputStream stdout = process.getInputStream();
		ByteArrayOutputStream printed = new ByteArrayOutputStream();

		ClassPrepareRequest prepare = vm.eventRequestManager().createClassPrepareRequest();
		prepare.addClassFilter("Main");
		prepare.enable();
		StringBuilder steps = new StringBuilder();
		int count = 0;
		boolean isTruncated = false;
		String last = "";
		boolean isRunning = true;
		while (isRunning) {
			EventSet events = vm.eventQueue().remove(20_000);
			if (events == null) throw new IllegalStateException("no debugger event for 20 s");
			for (Event event : events) {
				if (event instanceof VMDeathEvent || event instanceof VMDisconnectEvent) {
					isRunning = false;
				}
				else if (event instanceof ClassPrepareEvent ready) {
					Method main = ready.referenceType().methodsByName("main").getFirst();
					BreakpointRequest first = vm.eventRequestManager().createBreakpointRequest(main.location());
					first.setSuspendPolicy(EventRequest.SUSPEND_EVENT_THREAD);
					first.enable();
				}
				else if (event instanceof LocatableEvent at) {
					if (event instanceof BreakpointEvent) {
						event.request().disable();
						StepRequest step = vm.eventRequestManager().createStepRequest(at.thread(), StepRequest.STEP_LINE, StepRequest.STEP_INTO);
						step.addClassFilter("Main*");
						step.setSuspendPolicy(EventRequest.SUSPEND_EVENT_THREAD);
						step.enable();
					}
					if (at.location().lineNumber() < 1 || at.location().method().isSynthetic() && !at.location().method().name().startsWith("lambda$")) continue;
					String state = state(at.thread(), drain(stdout, printed));
					if (state.equals(last)) continue;
					last = state;
					if (count++ >= max) {
						isTruncated = true;
						event.request().disable();
						continue;
					}
					steps.append(count == 1 ? "" : ",").append(state);
				}
			}
			if (isRunning) events.resume();
		}
		process.waitFor();
		printed.write(stdout.readAllBytes());
		String error = new String(process.getErrorStream().readAllBytes(), StandardCharsets.UTF_8);
		System.setOut(new PrintStream(new FileOutputStream(FileDescriptor.out), true, StandardCharsets.UTF_8));
		System.out.println("{\"steps\":[" + steps + "],\"out\":" + quote(printed.toString(StandardCharsets.UTF_8)) + ",\"error\":" + quote(error) + ",\"truncated\":" + isTruncated + "}");
	}

	// The program is suspended, so what it printed is already in the pipe; one short wait covers the pipe itself.
	static String drain(InputStream stdout, ByteArrayOutputStream printed) throws Exception {
		Thread.sleep(4);
		while (stdout.available() > 0) printed.write(stdout.readNBytes(stdout.available()));
		return printed.toString(StandardCharsets.UTF_8);
	}

	static String state(ThreadReference thread, String out) throws Exception {
		Map<Integer, String> heap = new LinkedHashMap<>();
		StringBuilder frames = new StringBuilder();
		int line = thread.frame(0).location().lineNumber();
		for (int i = thread.frameCount() - 1; i >= 0; i--) {
			StackFrame frame = thread.frame(i);
			Method method = frame.location().method();
			String type = method.declaringType().name();
			// Calling toString() on an object invalidates every StackFrame, so read what we need first and fetch frames again.
			int at = frame.location().lineNumber();
			ObjectReference self = frame.thisObject();
			// Main$$Lambda: class JVM tự sinh cho lambda, không có dòng code để xem.
			if (!type.equals("Main") && !type.startsWith("Main$") || type.contains("$$Lambda")) continue;
			StringBuilder vars = new StringBuilder();
			if (self != null && !self.type().name().equals("Main")) vars.append(pair("this", value(thread, self, heap)));
			List<LocalVariable> visible;
			try {
				visible = new ArrayList<>(thread.frame(i).visibleVariables());
			}
			catch (AbsentInformationException e) {
				visible = new ArrayList<>();
			}
			Collections.sort(visible);
			for (LocalVariable variable : visible) {
				if (variable.name().contains("$")) continue;
				String shown = value(thread, thread.frame(i).getValue(variable), heap);
				vars.append(vars.isEmpty() ? "" : ",").append(pair(variable.name(), shown));
			}
			String name = method.name().startsWith("lambda$") ? "lambda" : method.isConstructor() ? simple(type) + "()" : method.name() + "()";
			frames.append(frames.isEmpty() ? "" : ",").append("{\"name\":" + quote(name) + ",\"line\":" + at + ",\"vars\":[" + vars + "]}");
		}
		StringBuilder objects = new StringBuilder();
		heap.forEach((id, json) -> objects.append(objects.isEmpty() ? "" : ",").append(json));
		return "{\"line\":" + line + ",\"frames\":[" + frames + "],\"heap\":[" + objects + "],\"out\":" + quote(out) + "}";
	}

	static String pair(String name, String value) {
		return "[" + quote(name) + "," + value + "]";
	}

	// Text of a value: 5, "Lan", null; an object or array is "#1" and is described once in the heap list.
	static String value(ThreadReference thread, Value value, Map<Integer, String> heap) throws Exception {
		if (value == null) return quote("null");
		if (value instanceof StringReference text) return quote("\"" + cut(text.value()) + "\"");
		if (value instanceof CharValue letter) return quote("'" + letter.value() + "'");
		if (!(value instanceof ObjectReference object)) return quote(value.toString());
		String type = object.type().name();
		if (type.matches("java\\.lang\\.(Integer|Long|Double|Boolean|Character)")) return quote(string(thread, object));
		if (object.referenceType() instanceof ClassType enumType && enumType.isEnum()) return quote(string(thread, object));
		int id = IDS.computeIfAbsent(object.uniqueID(), key -> IDS.size() + 1);
		if (!heap.containsKey(id)) {
			heap.put(id, "{}");
			String head = "{\"id\":" + id + ",\"type\":" + quote(simple(type));
			if (object instanceof ArrayReference array) {
				StringBuilder items = new StringBuilder();
				for (int i = 0; i < Math.min(array.length(), ITEMS); i++) items.append(i == 0 ? "" : ",").append(pair(String.valueOf(i), value(thread, array.getValue(i), heap)));
				heap.put(id, head + ",\"fields\":[" + items + "]}");
			}
			else if (isFromLesson(object.referenceType()) && !type.contains("Lambda")) {
				StringBuilder fields = new StringBuilder();
				for (Field field : object.referenceType().allFields()) {
					if (field.isStatic() || field.isSynthetic()) continue;
					fields.append(fields.isEmpty() ? "" : ",").append(pair(field.name(), value(thread, object.getValue(field), heap)));
				}
				heap.put(id, head + ",\"fields\":[" + fields + "]}");
			}
			else {
				String text = type.contains("Lambda") ? "lambda" : string(thread, object);
				heap.put(id, head.replace(quote(simple(type)), quote(type.contains("Lambda") ? "lambda" : simple(type))) + ",\"text\":" + quote(cut(text)) + "}");
			}
		}
		return quote("#" + id);
	}

	// A class written in the lesson, inside Main or next to it. Its fields are shown; its default toString would print a new hash on every run.
	static boolean isFromLesson(ReferenceType type) {
		try {
			return type.sourceName().equals("Main.java");
		}
		catch (AbsentInformationException noSource) {
			return false;
		}
	}

	static String string(ThreadReference thread, ObjectReference object) throws Exception {
		Method method = object.referenceType().methodsByName("toString", "()Ljava/lang/String;").getFirst();
		Value text = object.invokeMethod(thread, method, List.of(), ObjectReference.INVOKE_SINGLE_THREADED);
		return ((StringReference) text).value();
	}

	static String simple(String type) {
		return type.substring(Math.max(type.lastIndexOf('.'), type.lastIndexOf('$')) + 1);
	}

	static String cut(String text) {
		return text.length() <= TEXT ? text : text.substring(0, TEXT) + "…";
	}

	static String quote(String text) {
		StringBuilder out = new StringBuilder("\"");
		for (char c : text.toCharArray()) {
			switch (c) {
				case '"' -> out.append("\\\"");
				case '\\' -> out.append("\\\\");
				case '\n' -> out.append("\\n");
				case '\r' -> { }
				case '\t' -> out.append("\\t");
				default -> out.append(c < 32 ? String.format("\\u%04x", (int) c) : String.valueOf(c));
			}
		}
		return out.append('"').toString();
	}

}
