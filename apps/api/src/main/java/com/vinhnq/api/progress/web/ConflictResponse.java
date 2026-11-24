package com.vinhnq.api.progress.web;

import com.vinhnq.api.progress.domain.Progress;

record ConflictResponse(String error, ProgressResponse current) {

	static ConflictResponse of(Progress current) {
		return new ConflictResponse("conflict", ProgressResponse.from(current));
	}

}
