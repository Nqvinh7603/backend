package com.vinhnq.api;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.modulith.core.ApplicationModules;
import org.springframework.modulith.docs.Documenter;

/**
 * Spring Modulith: every top-level feature package is an application module. Modules reach each other only through
 * the {@code application} / {@code domain} named interfaces they declare in {@code package-info.java} (or the open
 * {@code shared} module), never through another module's web or persistence classes, and without cycles.
 * Complements {@link ArchitectureTest}, which checks the layers inside a module.
 */
class ModularityTest {

	static final ApplicationModules MODULES = ApplicationModules.of(ApiApplication.class);

	@Test
	void modulesOnlyUseEachOthersPublishedApi() {
		MODULES.verify();
		assertThat(MODULES.stream().map(m -> m.getIdentifier().toString())).contains("pro", "invite", "user", "coderun",
				"idetoken", "shared");
	}

	/** Regenerates docs/modules (C4 + per-module PlantUML diagrams and canvases); commit the result. */
	@Test
	void writeModuleDocs() {
		new Documenter(MODULES, Documenter.Options.defaults().withOutputFolder("docs/modules"))
			.writeModulesAsPlantUml()
			.writeIndividualModulesAsPlantUml()
			.writeModuleCanvases()
			.writeAggregatingDocument();
	}

}
