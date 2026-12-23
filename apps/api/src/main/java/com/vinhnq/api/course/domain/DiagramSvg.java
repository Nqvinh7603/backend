package com.vinhnq.api.course.domain;

import com.vinhnq.api.shared.domain.InvalidInputException;
import java.io.StringReader;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;
import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.Node;
import org.xml.sax.InputSource;
import org.xml.sax.helpers.DefaultHandler;

/**
 * Checks a diagram before it is stored: the reader page puts it in the HTML as is, so only plain drawing elements pass
 * (what scripts/build-diagrams.mjs of the web app produces). No scripts, event handlers, embedded HTML or outside URLs.
 */
final class DiagramSvg {

	private static final int MAX = 200_000;

	private static final Pattern KEY = Pattern.compile("[0-9a-f]{16}");

	private static final Set<String> ELEMENTS = Set.of("svg", "g", "defs", "style", "marker", "path", "rect", "circle",
			"ellipse", "line", "polyline", "polygon", "text", "tspan", "title", "desc", "symbol", "use", "filter",
			"feDropShadow", "linearGradient", "radialGradient", "stop", "clipPath");

	/** Anything CSS or an attribute could load from elsewhere; {@code url(#id)} inside the drawing is fine. */
	private static final Pattern OUTSIDE = Pattern
		.compile("@import|expression\\s*\\(|javascript:|data:|\\\\|url\\(\\s*(?!\\s*[\"']?#)", Pattern.CASE_INSENSITIVE);

	private DiagramSvg() {
	}

	static void check(String key, String svg) {
		if (key == null || !KEY.matcher(key).matches()) {
			throw new InvalidInputException("A diagram key is 16 hex characters");
		}
		if (svg == null || svg.length() > MAX || !svg.stripLeading().startsWith("<svg")) {
			throw refused(key, "not an SVG of at most " + MAX + " characters");
		}
		Element root = parse(key, svg).getDocumentElement();
		if (!"svg".equals(root.getLocalName())) {
			throw refused(key, "the root must be <svg>");
		}
		walk(key, root);
	}

	private static Document parse(String key, String svg) {
		try {
			DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
			factory.setNamespaceAware(true);
			factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
			factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
			factory.setExpandEntityReferences(false);
			var builder = factory.newDocumentBuilder();
			// The default handler prints to stderr.
			builder.setErrorHandler(new DefaultHandler());
			return builder.parse(new InputSource(new StringReader(svg)));
		}
		catch (Exception ex) {
			throw refused(key, "not well-formed XML");
		}
	}

	private static void walk(String key, Element element) {
		String name = element.getLocalName();
		if (!ELEMENTS.contains(name) || !"http://www.w3.org/2000/svg".equals(element.getNamespaceURI())) {
			throw refused(key, "it has an element that is not allowed");
		}
		var attributes = element.getAttributes();
		for (int i = 0; i < attributes.getLength(); i++) {
			Node attribute = attributes.item(i);
			String attr = (attribute.getLocalName() == null ? attribute.getNodeName() : attribute.getLocalName())
				.toLowerCase(Locale.ROOT);
			if (attribute.getNodeName().startsWith("xmlns")) {
				continue;
			}
			boolean outsideLink = attr.equals("href") && !attribute.getNodeValue().startsWith("#");
			if (attr.startsWith("on") || outsideLink || OUTSIDE.matcher(attribute.getNodeValue()).find()) {
				throw refused(key, "it has an attribute that is not allowed");
			}
		}
		for (Node child = element.getFirstChild(); child != null; child = child.getNextSibling()) {
			switch (child.getNodeType()) {
				case Node.ELEMENT_NODE -> walk(key, (Element) child);
				case Node.TEXT_NODE -> {
					// HTML ends a <style> at "</", whatever XML thinks of it.
					if ("style".equals(name)
							&& (child.getNodeValue().contains("<") || OUTSIDE.matcher(child.getNodeValue()).find())) {
						throw refused(key, "its styles load something from outside");
					}
				}
				// Comments, CDATA and processing instructions read differently as HTML than as XML.
				default -> throw refused(key, "only elements and text are allowed");
			}
		}
	}

	private static InvalidInputException refused(String key, String why) {
		return new InvalidInputException("Diagram " + key + " refused: " + why);
	}

}
