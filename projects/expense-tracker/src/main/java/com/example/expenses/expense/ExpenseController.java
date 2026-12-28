package com.example.expenses.expense;

import java.net.URI;
import java.time.YearMonth;

import com.example.expenses.auth.CurrentUser;
import com.example.expenses.common.PageResponse;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/expenses")
public class ExpenseController {

    private final ExpenseService expenseService;

    public ExpenseController(ExpenseService expenseService) {
        this.expenseService = expenseService;
    }

    @GetMapping
    public PageResponse<ExpenseResponse> list(
            @AuthenticationPrincipal Jwt jwt,
            @RequestParam(required = false) YearMonth month,
            @RequestParam(required = false) Long categoryId,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {
        return expenseService.list(CurrentUser.idOf(jwt), month, categoryId, page, size);
    }

    @GetMapping("/{id}")
    public ExpenseResponse get(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id) {
        return expenseService.get(CurrentUser.idOf(jwt), id);
    }

    @PostMapping
    public ResponseEntity<ExpenseResponse> create(
            @AuthenticationPrincipal Jwt jwt, @Valid @RequestBody ExpenseRequest request) {
        ExpenseResponse created = expenseService.create(CurrentUser.idOf(jwt), request);
        return ResponseEntity.created(URI.create("/api/expenses/" + created.id())).body(created);
    }

    @PutMapping("/{id}")
    public ExpenseResponse update(
            @AuthenticationPrincipal Jwt jwt, @PathVariable Long id, @Valid @RequestBody ExpenseRequest request) {
        return expenseService.update(CurrentUser.idOf(jwt), id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal Jwt jwt, @PathVariable Long id) {
        expenseService.delete(CurrentUser.idOf(jwt), id);
    }
}
