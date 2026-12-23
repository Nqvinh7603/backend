package com.vinhnq.api.course.domain;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class DiagramSvgTest {

	private static final String KEY = "0123456789abcdef";

	private static String svg(String inner) {
		return "<svg xmlns=\"http://www.w3.org/2000/svg\">" + inner + "</svg>";
	}

	@Test
	void givenEveryDiagramTheSiteAlreadyDraws_thenAccepted() throws IOException {
		List<Path> files;
		try (var dir = Files.list(Path.of("../web/public/diagrams"))) {
			files = dir.filter(p -> p.toString().endsWith(".svg")).toList();
		}
		for (Path file : files) {
			String text = Files.readString(file);
			assertThatCode(() -> DiagramSvg.check(KEY, text)).as(file.toString()).doesNotThrowAnyException();
		}
	}

	@ParameterizedTest
	@ValueSource(strings = { "<script>1</script>", "<foreignObject/>", "<image href='https://example.com/a.png'/>",
			"<g onclick='1'/>", "<use href='https://example.com/a.svg#b'/>", "<style>@import 'https://example.com'</style>",
			"<style>a{fill:url(https://example.com/x)}</style>", "<style>a{fill:url( \"//example.com/x\")}</style>",
			"<path style='fill:url(//example.com)'/>", "<!-- c --><g/>", "<style><![CDATA[a{}]]></style>",
			"<style>&lt;/style>&lt;b></style>", "<a href='#x'/>", "<g xmlns='http://www.w3.org/1999/xhtml'/>", "<g>" })
	void givenAnythingButADrawing_thenRefused(String inner) {
		assertThatThrownBy(() -> DiagramSvg.check(KEY, svg(inner))).isInstanceOf(InvalidInputException.class);
	}

	@Test
	void givenDoctypeOrBadKey_thenRefused() {
		assertThatThrownBy(() -> DiagramSvg.check(KEY, "<!DOCTYPE svg [<!ENTITY a 'b'>]>" + svg("&a;")))
			.isInstanceOf(InvalidInputException.class);
		assertThatThrownBy(() -> DiagramSvg.check("../x", svg("<g/>"))).isInstanceOf(InvalidInputException.class);
	}

}
