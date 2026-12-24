package com.example.shop.web;

import com.example.shop.catalog.InsufficientStockException;
import com.example.shop.catalog.ProductNotFoundException;
import java.io.PrintWriter;
import java.io.StringWriter;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    @ExceptionHandler(ProductNotFoundException.class)
    public ResponseEntity<ApiError> handleNotFound(ProductNotFoundException e) {
        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                .body(new ApiError("PRODUCT_NOT_FOUND", e.getMessage()));
    }

    @ExceptionHandler(InsufficientStockException.class)
    public ResponseEntity<ApiError> handleInsufficientStock(InsufficientStockException e) {
        return ResponseEntity.status(HttpStatus.CONFLICT) //#ok-1
                .body(new ApiError("INSUFFICIENT_STOCK", e.getMessage())); //#ok-2
    }

    @ExceptionHandler(Exception.class) //#catch-all-500
    public ResponseEntity<ApiError> handleUnexpected(Exception e) {
        log.debug("Request failed: {}", e.getMessage()); //#lost-log
        StringWriter stackTrace = new StringWriter();
        e.printStackTrace(new PrintWriter(stackTrace)); //#stack-trace-leak
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(new ApiError("INTERNAL_ERROR", e.getMessage(), stackTrace.toString())); //#stack-trace-leak
    }
}
