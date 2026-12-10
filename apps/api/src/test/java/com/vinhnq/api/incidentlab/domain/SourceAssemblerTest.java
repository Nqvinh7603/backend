package com.vinhnq.api.incidentlab.domain;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

class SourceAssemblerTest {

	static final String SERVICE = """
			package com.shop.checkout;

			import com.shop.infra.db.Pool;
			import java.util.List;
			import java.util.Map;

			/** Doc. */
			public class Service {

				public List<String> run(Map<String, String> in) {
					return List.of(com.shop.infra.db.Pool.NAME);
				}

			}
			""";

	static final String POOL = """
			package com.shop.infra.db;

			import java.util.List;
			import java.util.concurrent.*;

			public final class Pool {

				public static final String NAME = "p";

				public static class Inner {
				}

			}
			""";

	static final String HARNESS = """
			import java.util.List;

			public class Main {
				public static void main(String[] a) {
				}
			}
			""";

	SourceAssembler.Assembled assemble() {
		return SourceAssembler.assemble(List.of(new SourceAssembler.Unit("src/Service.java", SERVICE, false, false),
				new SourceAssembler.Unit("src/Pool.java", POOL, false, false),
				new SourceAssembler.Unit("harness/Main.java", HARNESS, true, true)));
	}

	@Test
	void givenAPackagedProject_whenAssembled_thenOneUnnamedPackageUnitWithHoistedDistinctImports() {
		String source = assemble().source();

		assertThat(source).doesNotContain("package ", "import com.shop");
		assertThat(source.lines().filter(l -> l.equals("import java.util.List;"))).hasSize(1);
		assertThat(source).startsWith("import java.util.List;\nimport java.util.Map;\nimport java.util.concurrent.*;\n");
		assertThat(source.lines().filter(l -> l.startsWith("import"))).hasSize(3);
	}

	@Test
	void givenTopLevelPublicTypes_whenAssembled_thenOnlyTheHarnessMainStaysPublic() {
		String source = assemble().source();

		assertThat(source).contains("\nclass Service {", "\nfinal class Pool {", "\npublic class Main {");
		// Nested members keep their modifiers (indented).
		assertThat(source).contains("\tpublic static class Inner {", "\tpublic List<String> run(");
	}

	@Test
	void givenAFullyQualifiedOwnClass_whenAssembled_thenThePackageIsDropped() {
		assertThat(assemble().source()).contains("return List.of(Pool.NAME);").doesNotContain("com.shop.infra.db.Pool.NAME");
	}

	@Test
	void givenAnyOutputLine_whenAskedForItsOrigin_thenFileAndLineOfTheSourceAreReturned() {
		SourceAssembler.Assembled assembled = assemble();
		List<String> lines = assembled.source().lines().toList();

		int run = lines.indexOf("\tpublic List<String> run(Map<String, String> in) {") + 1;
		assertThat(assembled.origin(run)).contains(new SourceAssembler.Origin("src/Service.java", 10, false));
		int map = lines.indexOf("import java.util.Map;") + 1;
		assertThat(assembled.origin(map)).contains(new SourceAssembler.Origin("src/Service.java", 5, false));
		int main = lines.indexOf("public class Main {") + 1;
		assertThat(assembled.origin(main)).contains(new SourceAssembler.Origin("harness/Main.java", 3, true));
		assertThat(assembled.origin(0)).isEmpty();
		assertThat(assembled.origin(lines.size() + 5)).isEmpty();
	}

	@Test
	void givenAStaticImport_whenAssembled_thenItIsKept() {
		String withStatic = "package com.shop.a;\n\nimport static java.lang.Math.max;\n\nclass A {\n}\n";
		String source = SourceAssembler
			.assemble(List.of(new SourceAssembler.Unit("A.java", withStatic, false, false)))
			.source();

		assertThat(source).startsWith("import static java.lang.Math.max;");
	}

}
