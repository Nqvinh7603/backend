// CarrierClient: never return null; fail with the cause attached.
public class CarrierUnavailableException extends RuntimeException {
    public CarrierUnavailableException(String orderReference, Throwable cause) {
        super("Carrier could not book shipment for " + orderReference, cause);
    }
}

// in createShipment, after the last attempt:
throw new CarrierUnavailableException(request.orderReference(), lastError);

// GlobalExceptionHandler (@RestControllerAdvice)
@ExceptionHandler(CarrierUnavailableException.class)
ProblemDetail carrierUnavailable(CarrierUnavailableException e) {
    log.error("Carrier call failed", e); // full stack trace, including the carrier's error
    ProblemDetail problem = ProblemDetail.forStatus(HttpStatus.SERVICE_UNAVAILABLE);
    problem.setDetail("The carrier is not responding. The order is still PACKED; try again in a few minutes.");
    return problem;
}
