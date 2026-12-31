package com.vinhnq.api.trace.application;

import com.vinhnq.tracer.Tracer;
import java.io.ByteArrayOutputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.Comparator;
import java.util.List;
import java.util.zip.Deflater;
import java.util.zip.DeflaterOutputStream;
import org.springframework.core.io.Resource;
import org.springframework.core.io.support.PathMatchingResourcePatternResolver;
import org.springframework.stereotype.Component;

/**
 * The {@code Main.java} a trace job sends to the sandbox. The sandbox only accepts one source file and has no
 * libraries, so the tracer ({@code com.vinhnq.tracer}, compiled with this application) travels inside it: its class
 * files are deflated, Base64-encoded into string constants, and defined by a small class loader when the job starts.
 * Built once, on first use (a tracer that outgrew the sandbox's source limit must fail trace requests, not the whole
 * application at start-up; TraceBundleTest fails the build long before that). The learner's code is not part of it
 * (that goes in as stdin).
 */
@Component
public class TraceBundle {

	static final String PACKAGE = "com/vinhnq/tracer/";

	private static final int CHUNK = 12_000;

	private volatile String source;

	public String source() {
		String built = source;
		if (built == null) {
			synchronized (this) {
				built = source;
				if (built == null) {
					built = build();
					source = built;
				}
			}
		}
		return built;
	}

	private static String build() {
		try {
			// Only the classes that sit next to Tracer.class: a test classpath has a second com/vinhnq/tracer folder.
			String home = Tracer.class.getResource("Tracer.class").toString();
			String folder = home.substring(0, home.length() - "Tracer.class".length());
			List<Resource> found = new ArrayList<>();
			for (Resource resource : new PathMatchingResourcePatternResolver(TraceBundle.class.getClassLoader())
				.getResources("classpath*:" + PACKAGE + "*.class")) {
				if (resource.getURL().toString().startsWith(folder)) {
					found.add(resource);
				}
			}
			Resource[] classes = found.toArray(Resource[]::new);
			if (classes.length == 0) {
				throw new IllegalStateException("Tracer classes are not on the classpath");
			}
			Arrays.sort(classes, Comparator.comparing(Resource::getFilename));
			ByteArrayOutputStream packed = new ByteArrayOutputStream();
			try (DataOutputStream out = new DataOutputStream(
					new DeflaterOutputStream(packed, new Deflater(Deflater.BEST_COMPRESSION)))) {
				out.writeInt(classes.length);
				for (Resource resource : classes) {
					String file = resource.getFilename();
					byte[] bytes;
					try (InputStream in = resource.getInputStream()) {
						bytes = in.readAllBytes();
					}
					out.writeUTF((PACKAGE + file.substring(0, file.length() - ".class".length())).replace('/', '.'));
					out.writeInt(bytes.length);
					out.write(bytes);
				}
			}
			String encoded = Base64.getEncoder().encodeToString(packed.toByteArray());
			StringBuilder chunks = new StringBuilder(encoded.length() + 256);
			for (int at = 0; at < encoded.length(); at += CHUNK) {
				chunks.append(at == 0 ? "" : ",\n").append('"').append(encoded, at, Math.min(encoded.length(), at + CHUNK)).append('"');
			}
			String main = """
					import java.io.*;
					import java.util.*;
					import java.util.zip.*;

					public class Main {
					  public static void main(String[] args) throws Throwable {
					    String[] parts = {
					%s
					    };
					    DataInputStream in = new DataInputStream(new InflaterInputStream(new ByteArrayInputStream(Base64.getDecoder().decode(String.join("", parts)))));
					    Map<String, byte[]> classes = new HashMap<>();
					    for (int n = in.readInt(); n > 0; n--) {
					      String name = in.readUTF();
					      byte[] bytes = new byte[in.readInt()];
					      in.readFully(bytes);
					      classes.put(name, bytes);
					    }
					    ClassLoader loader = new ClassLoader(Main.class.getClassLoader()) {
					      @Override protected Class<?> findClass(String name) throws ClassNotFoundException {
					        byte[] bytes = classes.get(name);
					        if (bytes == null) throw new ClassNotFoundException(name);
					        return defineClass(name, bytes, 0, bytes.length);
					      }
					    };
					    loader.loadClass("com.vinhnq.tracer.Tracer").getMethod("main", String[].class).invoke(null, (Object) args);
					  }
					}
					""".formatted(chunks);
			if (main.getBytes(StandardCharsets.UTF_8).length > 64 * 1024) {
				throw new IllegalStateException("Tracer bundle is larger than the sandbox's 64 KB source limit");
			}
			return main;
		}
		catch (IOException ex) {
			throw new UncheckedIOException(ex);
		}
	}

}
