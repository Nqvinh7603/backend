package com.vinhnq.api;

import jakarta.mail.MessagingException;
import jakarta.mail.Multipart;
import jakarta.mail.Part;
import jakarta.mail.internet.InternetAddress;
import jakarta.mail.internet.MimeMessage;
import java.io.IOException;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicBoolean;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSenderImpl;

/** Replaces SMTP with an in-memory inbox; can be told to fail to exercise outbox retries. */
@TestConfiguration(proxyBeanMethods = false)
public class FakeMailConfiguration {

	@Bean
	FakeMailSender javaMailSender() {
		return new FakeMailSender();
	}

	public static final class FakeMailSender extends JavaMailSenderImpl {

		private final List<SentMail> sent = new CopyOnWriteArrayList<>();

		private final AtomicBoolean failing = new AtomicBoolean();

		private final java.util.concurrent.atomic.AtomicInteger failNext = new java.util.concurrent.atomic.AtomicInteger();

		private final java.util.concurrent.atomic.AtomicInteger attempts = new java.util.concurrent.atomic.AtomicInteger();

		public void failing(boolean fail) {
			failing.set(fail);
		}

		/** The next {@code times} sends fail with a transient SMTP error, then sending works again. */
		public void failNext(int times) {
			failNext.set(times);
		}

		/** Every SMTP send attempt, including failed ones. */
		public int attempts() {
			return attempts.get();
		}

		/**
		 * Mails to {@code recipient}, without the welcome mail every new test account gets (see {@link #welcomesTo}), so
		 * tests about other mails keep counting only their own.
		 */
		public List<SentMail> sentTo(String recipient) {
			return sent.stream().filter(m -> m.to().equalsIgnoreCase(recipient) && !m.isWelcome()).toList();
		}

		/** Welcome mails (sent once after sign-up) to {@code recipient}. */
		public List<SentMail> welcomesTo(String recipient) {
			return sent.stream().filter(m -> m.to().equalsIgnoreCase(recipient) && m.isWelcome()).toList();
		}

		@Override
		protected void doSend(MimeMessage[] messages, Object[] originals) {
			attempts.incrementAndGet();
			if (failing.get() || failNext.getAndUpdate(n -> Math.max(0, n - 1)) > 0) {
				throw new MailSendException("SMTP unavailable (test)");
			}
			for (MimeMessage message : messages) {
				sent.add(SentMail.of(message));
			}
		}

	}

	public record SentMail(String to, String from, String fromName, String subject, String text, String html,
			String listUnsubscribe, String listUnsubscribePost) {

		static final java.util.Set<String> WELCOME_SUBJECTS = java.util.Set.of("Chào mừng bạn đến với SteelReed",
				"Welcome to SteelReed");

		public boolean isWelcome() {
			return WELCOME_SUBJECTS.contains(subject);
		}

		static SentMail of(MimeMessage message) {
			try {
				message.saveChanges(); // what Transport.send does: computes Content-Type headers of every part
				InternetAddress from = (InternetAddress) message.getFrom()[0];
				String[] bodies = new String[2];
				collect(message, bodies);
				return new SentMail(message.getAllRecipients()[0].toString(), from.getAddress(), from.getPersonal(),
						message.getSubject(), bodies[0], bodies[1], message.getHeader("List-Unsubscribe", null),
						message.getHeader("List-Unsubscribe-Post", null));
			}
			catch (MessagingException | IOException e) {
				throw new IllegalStateException(e);
			}
		}

		private static void collect(Part part, String[] bodies) throws MessagingException, IOException {
			if (part.isMimeType("text/plain")) {
				bodies[0] = (String) part.getContent();
			}
			else if (part.isMimeType("text/html")) {
				bodies[1] = (String) part.getContent();
			}
			else if (part.getContent() instanceof Multipart multipart) {
				for (int i = 0; i < multipart.getCount(); i++) {
					collect(multipart.getBodyPart(i), bodies);
				}
			}
		}

	}

}
