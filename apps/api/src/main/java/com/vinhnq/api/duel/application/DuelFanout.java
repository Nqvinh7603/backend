package com.vinhnq.api.duel.application;

import com.vinhnq.api.shared.realtime.ClusterBus;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.function.Consumer;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;

/**
 * "Room X changed" to every instance (each pushes the new state to its own sockets): the shared {@link ClusterBus}
 * (Redis pub/sub, Postgres NOTIFY while Redis is down) when Redis is configured, else straight to this instance. The
 * message carries only the room code; receivers read the room from the store.
 */
@Component
@Slf4j
public class DuelFanout {

	static final String KIND = "duel";

	private final ClusterBus bus;

	private final List<Consumer<String>> listeners = new CopyOnWriteArrayList<>();

	DuelFanout(ObjectProvider<ClusterBus> bus) {
		this.bus = bus.getIfAvailable();
		if (this.bus != null) {
			this.bus.on(KIND, message -> deliver(message.target()));
		}
	}

	public void subscribe(Consumer<String> listener) {
		listeners.add(listener);
	}

	public void changed(String code) {
		if (bus != null) {
			bus.publish(KIND, code, "changed", Map.of());
		}
		else {
			deliver(code);
		}
	}

	private void deliver(String code) {
		for (Consumer<String> listener : listeners) {
			try {
				listener.accept(code);
			}
			catch (RuntimeException e) {
				log.warn("Duel fan-out for {} failed: {}", code, e.toString());
			}
		}
	}

}
