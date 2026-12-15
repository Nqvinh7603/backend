@Component
public class RefundAuditWriter {

    private final RefundAuditRepository refundAuditRepository;

    public RefundAuditWriter(RefundAuditRepository refundAuditRepository) {
        this.refundAuditRepository = refundAuditRepository;
    }

    // Another bean: the call goes through the proxy, so REQUIRES_NEW really opens a new transaction.
    // Keep refund_audit free of an FK to refund: approve() holds a row lock on that refund, and on databases
    // where the FK check needs a conflicting lock (MySQL; PostgreSQL after a plain FOR UPDATE) this second
    // transaction waits for a lock its own caller holds: forever, unless a lock timeout is set.
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void failed(long refundId, long adminId, String detail) {
        refundAuditRepository.save(new RefundAudit(refundId, adminId, RefundAudit.Outcome.FAILED, detail));
    }
}

// RefundService.approve: APPROVED in the main transaction (commits with the refund),
// FAILED through the separate bean.
refundAuditRepository.save(new RefundAudit(refundId, adminId, RefundAudit.Outcome.APPROVED, null));
...
} catch (RuntimeException e) {
    refundAuditWriter.failed(refundId, adminId, e.getMessage());
    throw e;
}
