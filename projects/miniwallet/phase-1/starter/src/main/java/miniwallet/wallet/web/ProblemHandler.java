package miniwallet.wallet.web;

import org.springframework.web.bind.annotation.RestControllerAdvice;

/**
 * TODO(lab thiet-ke-rest-api-spring-boot): mọi lỗi trả application/problem+json (ProblemDetail) kèm thuộc tính "code":
 * WalletException -> status và code của nó (ACCOUNT_NOT_FOUND 404, INSUFFICIENT_FUNDS 422, SAME_ACCOUNT 422);
 * body sai hoặc vi phạm @Valid -> 400 VALIDATION_FAILED.
 */
@RestControllerAdvice
class ProblemHandler {
}
