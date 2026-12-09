@PostMapping("/password/forgot")
public ResponseEntity<Void> forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
    // Same status and body whether the email exists or not.
    // The mail is sent asynchronously, so a known email is not slower than an unknown one.
    passwordResetService.requestReset(request.email());
    return ResponseEntity.accepted().build();
}

// The frontend always shows: "If this email is registered, we have sent a reset link."
// Add a rate limit per IP and per email (e.g. 5 requests per hour) in front of this endpoint.
