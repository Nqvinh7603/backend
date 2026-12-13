package com.vinhnq.api.awslab.web;

import com.vinhnq.api.awslab.application.AwsLabService;
import io.swagger.v3.oas.annotations.tags.Tag;
import lombok.AccessLevel;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** AWS lab usage for the admin activity page: runs per day, pass rate, run time, queue wait (analytics.read). */
@RestController
@RequestMapping("/api/admin/aws-labs")
@Tag(name = "AWS labs", description = "AWS CLI / Terraform tasks graded on aws-emulator")
@RequiredArgsConstructor(access = AccessLevel.PACKAGE)
class AdminAwsLabController {

	private final AwsLabService service;

	@GetMapping("/stats")
	@PreAuthorize("hasAuthority('PERM_analytics.read')")
	ResponseEntity<AwsLabService.Stats> stats(@RequestParam(defaultValue = "14") int days) {
		return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(service.stats(days));
	}

}
