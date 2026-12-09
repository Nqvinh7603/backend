package com.wallet.transfer;

import com.wallet.infra.db.PessimisticLockingFailureException;

/**
 * POST /api/transfers (used by the app's "send money" screen and by the group settle-up worker). 200 with the
 * transfer id; 400 invalid request; 404 unknown account; 422 insufficient funds. Lock failures are not handled here:
 * Spring answers 500, which the clients and the error-rate alert count as a failed transfer.
 */
public class TransferController {

	public record TransferRequest(long fromAccountId, long toAccountId, long amountCents) {
	}

	public record HttpResponse(int status, Long transferId, String error) {
	}

	private final TransferService transfers;

	public TransferController(TransferService transfers) {
		this.transfers = transfers;
	}

	public HttpResponse post(TransferRequest request) {
		try {
			long id = transfers.transfer(request.fromAccountId(), request.toAccountId(), request.amountCents());
			return new HttpResponse(200, id, null);
		}
		catch (IllegalArgumentException e) {
			return new HttpResponse(400, null, e.getMessage());
		}
		catch (TransferService.AccountNotFoundException e) {
			return new HttpResponse(404, null, e.getMessage());
		}
		catch (TransferService.InsufficientFundsException e) {
			return new HttpResponse(422, null, e.getMessage());
		}
		catch (PessimisticLockingFailureException e) {
			return new HttpResponse(500, null, e.getMessage());
		}
	}

}
