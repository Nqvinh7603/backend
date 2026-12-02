/**
 * Cross-cutting infrastructure every feature may use (config, errors, security ports, web helpers, shared value
 * types). An open module: all of its packages are visible, and it never depends on a feature (ArchitectureTest).
 */
@ApplicationModule(type = ApplicationModule.Type.OPEN)
package com.vinhnq.api.shared;

import org.springframework.modulith.ApplicationModule;
