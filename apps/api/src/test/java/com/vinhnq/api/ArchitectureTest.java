package com.vinhnq.api;

import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.classes;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noClasses;
import static com.tngtech.archunit.lang.syntax.ArchRuleDefinition.noMethods;
import static com.tngtech.archunit.library.Architectures.layeredArchitecture;
import static com.tngtech.archunit.library.dependencies.SlicesRuleDefinition.slices;

import com.tngtech.archunit.core.importer.ImportOption;
import com.tngtech.archunit.junit.AnalyzeClasses;
import com.tngtech.archunit.junit.ArchTest;
import com.tngtech.archunit.lang.ArchRule;
import com.tngtech.archunit.library.GeneralCodingRules;
import org.springframework.stereotype.Controller;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.bind.annotation.RestControllerAdvice;

/** Package-by-feature ({@code auth, user, progress}) with layers {@code web -> application -> persistence}. */
@AnalyzeClasses(packages = "com.vinhnq.api", importOptions = ImportOption.DoNotIncludeTests.class)
class ArchitectureTest {

	private static final String WEB = "com.vinhnq.api.*.web..";

	private static final String APPLICATION = "com.vinhnq.api.*.application..";

	private static final String DOMAIN = "com.vinhnq.api.*.domain..";

	private static final String PERSISTENCE = "com.vinhnq.api.*.persistence..";

	@ArchTest
	static final ArchRule layers = layeredArchitecture().consideringOnlyDependenciesInLayers()
		.layer("Web").definedBy(WEB)
		.layer("Application").definedBy(APPLICATION)
		.layer("Domain").definedBy(DOMAIN)
		.layer("Persistence").definedBy(PERSISTENCE)
		.whereLayer("Web").mayNotBeAccessedByAnyLayer()
		.whereLayer("Application").mayOnlyBeAccessedByLayers("Web")
		.whereLayer("Persistence").mayOnlyBeAccessedByLayers("Application")
		.whereLayer("Domain").mayOnlyBeAccessedByLayers("Web", "Application", "Persistence");

	@ArchTest
	static final ArchRule features_are_free_of_cycles = slices().matching("com.vinhnq.api.(*)..")
		.should()
		.beFreeOfCycles();

	@ArchTest
	static final ArchRule shared_does_not_depend_on_features = noClasses().that()
		.resideInAPackage("com.vinhnq.api.shared..")
		.should()
		.dependOnClassesThat()
		.resideInAnyPackage("com.vinhnq.api.auth..", "com.vinhnq.api.user..", "com.vinhnq.api.progress..");

	@ArchTest
	static final ArchRule domain_is_plain_java = noClasses().that()
		.resideInAPackage(DOMAIN)
		// package-info only carries the Spring Modulith @NamedInterface marker (metadata, no runtime code).
		.and()
		.doNotHaveSimpleName("package-info")
		.should()
		.dependOnClassesThat()
		.resideInAnyPackage("org.springframework..", "jakarta.persistence..", "org.hibernate..", "tools.jackson..",
				"com.fasterxml.jackson..", "jakarta.servlet..");

	@ArchTest
	static final ArchRule controllers_live_in_web = classes().that()
		.areAnnotatedWith(RestController.class)
		.or()
		.areAnnotatedWith(Controller.class)
		.or()
		.areAnnotatedWith(RestControllerAdvice.class)
		.should()
		.resideInAPackage(WEB);

	@ArchTest
	static final ArchRule nothing_outside_web_depends_on_web = noClasses().that()
		.resideOutsideOfPackage(WEB)
		.should()
		.dependOnClassesThat()
		.resideInAPackage(WEB);

	@ArchTest
	static final ArchRule services_live_in_application = classes().that()
		.areAnnotatedWith(Service.class)
		.should()
		.resideInAPackage(APPLICATION);

	@ArchTest
	static final ArchRule services_do_not_depend_on_web = noClasses().that()
		.areAnnotatedWith(Service.class)
		.should()
		.dependOnClassesThat()
		.resideInAPackage(WEB);

	@ArchTest
	static final ArchRule spring_data_repositories_live_in_persistence = classes().that()
		.areAssignableTo(org.springframework.data.repository.Repository.class)
		.should()
		.resideInAPackage(PERSISTENCE);

	@ArchTest
	static final ArchRule transactions_start_in_application = noMethods().that()
		.areDeclaredInClassesThat()
		.resideOutsideOfPackage(APPLICATION)
		.should()
		.beAnnotatedWith(Transactional.class);

	@ArchTest
	static final ArchRule no_field_injection = GeneralCodingRules.NO_CLASSES_SHOULD_USE_FIELD_INJECTION;

	@ArchTest
	static final ArchRule no_standard_streams = GeneralCodingRules.NO_CLASSES_SHOULD_ACCESS_STANDARD_STREAMS;

}
