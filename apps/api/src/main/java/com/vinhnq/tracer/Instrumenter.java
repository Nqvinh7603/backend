package com.vinhnq.tracer;

import java.lang.classfile.ClassFile;
import java.lang.classfile.ClassHierarchyResolver;
import java.lang.classfile.ClassModel;
import java.lang.classfile.CodeBuilder;
import java.lang.classfile.CodeElement;
import java.lang.classfile.CodeModel;
import java.lang.classfile.CodeTransform;
import java.lang.classfile.Instruction;
import java.lang.classfile.MethodModel;
import java.lang.classfile.Opcode;
import java.lang.classfile.TypeKind;
import java.lang.classfile.attribute.CodeAttribute;
import java.lang.classfile.instruction.CharacterRange;
import java.lang.classfile.instruction.ExceptionCatch;
import java.lang.classfile.instruction.InvokeInstruction;
import java.lang.classfile.instruction.LineNumber;
import java.lang.classfile.instruction.LocalVariable;
import java.lang.classfile.instruction.NewObjectInstruction;
import java.lang.classfile.instruction.ReturnInstruction;
import java.lang.constant.ClassDesc;
import java.lang.constant.ConstantDescs;
import java.lang.constant.MethodTypeDesc;
import java.lang.reflect.AccessFlag;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

/**
 * Chèn lời gọi {@link Probe} vào bytecode của người học (ClassFile API, JDK 24+): đầu mỗi hàm, trước mỗi câu lệnh (bảng
 * số dòng và bảng vị trí ký tự của javac -Xjcov, để vòng lặp viết trên một dòng vẫn có từng bước), trước mỗi lệnh trả
 * về có giá trị, và đầu mỗi khối catch. Giá trị biến cục bộ đọc theo LocalVariableTable (javac -g).
 */
final class Instrumenter {

	private static final ClassDesc PROBE = ClassDesc.of("com.vinhnq.tracer.Probe");

	private static final ClassDesc OBJECTS = ConstantDescs.CD_Object.arrayType();

	private static final MethodTypeDesc HIT = MethodTypeDesc.of(ConstantDescs.CD_void, ConstantDescs.CD_int, OBJECTS);

	private static final int STATEMENT = 1;

	private record Variable(int slot, String name, ClassDesc type, int from, int to) {
	}

	private final ClassFile classFile;

	private final String implicit;

	/** {@code implicit}: tên lớp ngầm của file chỉ có hàm (JEP 512), hoặc null. Lớp đó không có gì đáng xem ở {@code this}. */
	Instrumenter(Map<String, byte[]> classes, String implicit) {
		this.implicit = implicit;
		List<ClassDesc> interfaces = new ArrayList<>();
		Map<ClassDesc, ClassDesc> parents = new HashMap<>();
		for (byte[] bytes : classes.values()) {
			ClassModel model = ClassFile.of().parse(bytes);
			ClassDesc self = model.thisClass().asSymbol();
			if (model.flags().has(AccessFlag.INTERFACE)) {
				interfaces.add(self);
			}
			else {
				parents.put(self, model.superclass().map(entry -> entry.asSymbol()).orElse(ConstantDescs.CD_Object));
			}
		}
		ClassHierarchyResolver resolver = ClassHierarchyResolver.of(interfaces, parents)
			.orElse(ClassHierarchyResolver.defaultResolver());
		this.classFile = ClassFile.of(ClassFile.ClassHierarchyResolverOption.of(resolver));
	}

	/** Bản đã chèn; nếu bản có đọc biến không qua được kiểm tra bytecode thì thử bản không đọc biến, rồi bản gốc. */
	byte[] instrument(byte[] original) {
		for (boolean locals : new boolean[] { true, false }) {
			try {
				byte[] changed = transform(original, locals);
				if (classFile.verify(changed).isEmpty()) {
					return changed;
				}
			}
			catch (RuntimeException ignored) {
				// thử mức thấp hơn
			}
		}
		return original;
	}

	private byte[] transform(byte[] original, boolean locals) {
		ClassModel model = classFile.parse(original);
		String owner = model.thisClass().asInternalName().replace('/', '.');
		String simple = owner.substring(Math.max(owner.lastIndexOf('.'), owner.lastIndexOf('$')) + 1);
		boolean isEnum = model.flags().has(AccessFlag.ENUM);
		boolean isRecord = model.superclass().map(parent -> parent.asInternalName().equals("java/lang/Record")).orElse(false);
		Set<String> fields = new HashSet<>();
		model.fields().forEach(field -> fields.add(field.fieldName().stringValue()));
		boolean bare = owner.equals(implicit) && model.fields().stream().allMatch(field -> field.flags().has(AccessFlag.STATIC));
		return classFile.transformClass(model, (classBuilder, element) -> {
			if (element instanceof MethodModel method && wanted(method, isEnum, isRecord, fields) && method.code().isPresent()
					&& !(bare && method.methodName().equalsString("<init>"))
					&& method.code().get() instanceof CodeAttribute code) {
				classBuilder.transformMethod(method, (methodBuilder, part) -> {
					if (part instanceof CodeModel) {
						methodBuilder.transformCode(code, plan(method, code, owner, simple, locals, bare));
					}
					else {
						methodBuilder.with(part);
					}
				});
			}
			else {
				classBuilder.with(element);
			}
		});
	}

	/**
	 * Bỏ các hàm javac tự sinh, vào đó chỉ thêm bước thừa: constructor mặc định, khởi tạo enum, getter và
	 * toString/hashCode/equals tự sinh của record.
	 */
	private static boolean wanted(MethodModel method, boolean isEnum, boolean isRecord, Set<String> fields) {
		String name = method.methodName().stringValue();
		int size = method.code().map(code -> ((CodeAttribute) code).codeLength()).orElse(0);
		if (name.equals("<init>") && size <= (isEnum ? 7 : 5)) {
			return false;
		}
		if (isEnum && name.equals("<clinit>")) {
			return false;
		}
		if (isRecord && size <= 8 && (fields.contains(name) || name.equals("toString") || name.equals("hashCode") || name.equals("equals"))) {
			return false;
		}
		if (method.flags().has(AccessFlag.BRIDGE)) {
			return false;
		}
		if (method.flags().has(AccessFlag.SYNTHETIC)) {
			return name.startsWith("lambda$");
		}
		return !(isEnum && (name.equals("values") || name.equals("valueOf") || name.equals("$values")));
	}

	private static String display(String name, String simple) {
		if (name.equals("<init>")) {
			return "new " + simple;
		}
		if (name.equals("<clinit>")) {
			return "static " + simple;
		}
		return name.startsWith("lambda$") ? "lambda" : name;
	}

	private CodeTransform plan(MethodModel method, CodeAttribute code, String owner, String simple, boolean locals, boolean bare) {
		String name = method.methodName().stringValue();
		String shown = display(name, simple);
		boolean constructor = name.equals("<init>");
		boolean instance = !method.flags().has(AccessFlag.STATIC);
		// Tham số args của main gần như không ai dùng; this của lớp ngầm không có field: bỏ cho đỡ rối.
		boolean hideArgs = name.equals("main") && method.methodType().equalsString("([Ljava/lang/String;)V");
		List<CodeElement> elements = code.elementList();

		// Lượt 1: bci của từng lệnh, số dòng theo bci, lệnh gọi super()/this() trong constructor.
		List<Integer> offsets = new ArrayList<>();
		TreeMap<Integer, Integer> lines = new TreeMap<>();
		int bci = 0;
		int pendingNew = 0;
		int thisReadyAfter = constructor ? Integer.MAX_VALUE : -1;
		for (CodeElement element : elements) {
			if (element instanceof LineNumber line) {
				lines.put(bci, line.line());
			}
			if (element instanceof Instruction instruction) {
				offsets.add(bci);
				if (constructor && thisReadyAfter == Integer.MAX_VALUE) {
					if (instruction instanceof NewObjectInstruction) {
						pendingNew++;
					}
					else if (instruction instanceof InvokeInstruction call && call.opcode() == Opcode.INVOKESPECIAL
							&& call.name().equalsString("<init>")) {
						if (pendingNew > 0) {
							pendingNew--;
						}
						else {
							thisReadyAfter = bci;
						}
					}
				}
				bci += instruction.sizeInBytes();
			}
		}
		Set<Integer> starts = new HashSet<>(offsets);
		Set<Integer> probes = new HashSet<>(lines.keySet());
		Set<Integer> handlers = new HashSet<>();
		List<Variable> variables = new ArrayList<>();
		for (CodeElement element : elements) {
			if (element instanceof CharacterRange range && (range.flags() & STATEMENT) != 0) {
				probes.add(code.labelToBci(range.startScope()));
			}
			if (locals && element instanceof LocalVariable variable && !variable.name().stringValue().contains("$")
					&& !(hideArgs && variable.slot() == (instance ? 1 : 0)) && !(bare && instance && variable.slot() == 0)) {
				variables.add(new Variable(variable.slot(), variable.name().stringValue(), variable.typeSymbol(),
						code.labelToBci(variable.startScope()), code.labelToBci(variable.endScope())));
			}
		}
		for (ExceptionCatch handler : code.exceptionHandlers()) {
			handlers.add(code.labelToBci(handler.handler()));
		}
		probes.retainAll(starts);
		if (lines.isEmpty()) {
			probes.clear();
		}
		int ready = thisReadyAfter;

		return new CodeTransform() {
			private int index;

			@Override
			public void atStart(CodeBuilder builder) {
				call(builder, "enter", lines.isEmpty() ? 0 : lines.firstEntry().getValue(), 0);
			}

			@Override
			public void accept(CodeBuilder builder, CodeElement element) {
				if (element instanceof Instruction instruction) {
					int at = offsets.get(index++);
					if (handlers.contains(at)) {
						builder.dup().invokestatic(PROBE, "caught", MethodTypeDesc.of(ConstantDescs.CD_void, ConstantDescs.CD_Throwable));
					}
					if (probes.contains(at)) {
						call(builder, "at", lines.floorEntry(at).getValue(), at);
					}
					if (instruction instanceof ReturnInstruction leave && leave.typeKind() != TypeKind.VOID) {
						returning(builder, method.methodTypeSymbol().returnType(), leave.typeKind());
					}
				}
				builder.with(element);
			}

			private void call(CodeBuilder builder, String hook, int line, int at) {
				List<Variable> visible = new ArrayList<>();
				for (Variable variable : variables) {
					boolean uninitialized = constructor && variable.slot() == 0 && variable.name().equals("this") && at <= ready;
					if (variable.from() <= at && at < variable.to() && !uninitialized) {
						visible.add(variable);
					}
				}
				visible.sort((a, b) -> a.slot() - b.slot());
				String[] names = visible.stream().map(Variable::name).toArray(String[]::new);
				builder.loadConstant(Probe.site(line, shown, owner, names));
				builder.loadConstant(visible.size()).anewarray(ConstantDescs.CD_Object);
				for (int i = 0; i < visible.size(); i++) {
					Variable variable = visible.get(i);
					TypeKind kind = TypeKind.from(variable.type());
					builder.dup().loadConstant(i).loadLocal(kind.asLoadable(), variable.slot());
					box(builder, variable.type(), kind);
					builder.aastore();
				}
				builder.invokestatic(PROBE, hook, HIT);
			}
		};
	}

	private static void returning(CodeBuilder builder, ClassDesc type, TypeKind kind) {
		if (kind.slotSize() == 2) {
			builder.dup2();
		}
		else {
			builder.dup();
		}
		ClassDesc argument = kind == TypeKind.REFERENCE ? ConstantDescs.CD_Object : type;
		builder.invokestatic(PROBE, "ret", MethodTypeDesc.of(ConstantDescs.CD_void, argument));
	}

	private static void box(CodeBuilder builder, ClassDesc type, TypeKind kind) {
		ClassDesc wrapper = switch (kind) {
			case BOOLEAN -> ConstantDescs.CD_Boolean;
			case BYTE -> ConstantDescs.CD_Byte;
			case CHAR -> ConstantDescs.CD_Character;
			case SHORT -> ConstantDescs.CD_Short;
			case INT -> ConstantDescs.CD_Integer;
			case LONG -> ConstantDescs.CD_Long;
			case FLOAT -> ConstantDescs.CD_Float;
			case DOUBLE -> ConstantDescs.CD_Double;
			default -> null;
		};
		if (wrapper != null) {
			builder.invokestatic(wrapper, "valueOf", MethodTypeDesc.of(wrapper, type));
		}
	}

}
