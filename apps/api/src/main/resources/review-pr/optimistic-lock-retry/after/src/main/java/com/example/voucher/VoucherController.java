package com.example.voucher;

import com.example.security.AppUser;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/vouchers")
public class VoucherController {

    private final VoucherService voucherService;

    public VoucherController(VoucherService voucherService) {
        this.voucherService = voucherService;
    }

    @PostMapping("/{voucherId}/redemptions")
    @ResponseStatus(HttpStatus.CREATED)
    public RedemptionResponse redeem(@AuthenticationPrincipal AppUser user, @PathVariable long voucherId) { //#ok-2
        return voucherService.redeem(voucherId, user.id()); //#ok-2
    }

    @ExceptionHandler({VoucherExhaustedException.class, AlreadyRedeemedException.class}) //#ok-3
    public ProblemDetail conflict(RuntimeException e) { //#ok-3
        return ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, e.getMessage());
    }

    @ExceptionHandler(VoucherNotFoundException.class)
    public ProblemDetail notFound(VoucherNotFoundException e) {
        return ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, e.getMessage());
    }
}
