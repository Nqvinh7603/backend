package com.vinhnq.api.idetoken.web;

import com.vinhnq.api.idetoken.domain.IdeToken;
import com.vinhnq.api.idetoken.web.IdeTokenController.TokenBody;
import org.mapstruct.Mapper;

/** Token as listed on /me/ide: never the secret, only its display prefix. */
@Mapper
interface IdeTokenMapper {

	TokenBody body(IdeToken token);

}
