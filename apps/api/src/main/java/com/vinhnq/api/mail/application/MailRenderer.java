package com.vinhnq.api.mail.application;

import com.vinhnq.api.mail.domain.MailLocale;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.Set;
import org.springframework.context.support.ResourceBundleMessageSource;
import org.springframework.stereotype.Component;
import org.thymeleaf.context.Context;
import org.thymeleaf.spring6.SpringTemplateEngine;
import org.thymeleaf.templatemode.TemplateMode;
import org.thymeleaf.templateresolver.ClassLoaderTemplateResolver;

/**
 * Thymeleaf for email only: {@code templates/mail/*.html} (HTML, escaped by default) and {@code *.txt} (the
 * text/plain part), copy from the {@code mail/messages} bundle (vi default, en).
 */
@Component
class MailRenderer {

	private final SpringTemplateEngine engine = new SpringTemplateEngine();

	private final ResourceBundleMessageSource messages = new ResourceBundleMessageSource();

	MailRenderer() {
		messages.setBasename("mail/messages");
		messages.setDefaultEncoding(StandardCharsets.UTF_8.name());
		messages.setFallbackToSystemLocale(false);
		messages.setAlwaysUseMessageFormat(true);
		engine.addTemplateResolver(resolver("*.html", TemplateMode.HTML, 1));
		engine.addTemplateResolver(resolver("*.txt", TemplateMode.TEXT, 2));
		engine.setTemplateEngineMessageSource(messages);
	}

	/** @param template base name, e.g. {@code action}; renders {@code action.html} and {@code action.txt} */
	Rendered render(String template, MailLocale locale, Map<String, Object> model) {
		Context context = new Context(locale.toLocale(), model);
		context.setVariable("lang", locale.tag());
		return new Rendered(engine.process(template + ".html", context), engine.process(template + ".txt", context));
	}

	String message(String key, MailLocale locale, Object... args) {
		return messages.getMessage(key, args, locale.toLocale());
	}

	private static ClassLoaderTemplateResolver resolver(String pattern, TemplateMode mode, int order) {
		ClassLoaderTemplateResolver resolver = new ClassLoaderTemplateResolver();
		resolver.setPrefix("templates/mail/");
		resolver.setResolvablePatterns(Set.of(pattern));
		resolver.setTemplateMode(mode);
		resolver.setCharacterEncoding(StandardCharsets.UTF_8.name());
		resolver.setCacheable(true);
		resolver.setOrder(order);
		resolver.setCheckExistence(true);
		return resolver;
	}

	record Rendered(String html, String text) {
	}

}
