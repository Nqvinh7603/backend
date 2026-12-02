package com.vinhnq.api.user.persistence;

import com.vinhnq.api.user.domain.AppUser;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

/** Row of the {@code app_user} read model (with its role joined in) → domain member. */
@Mapper
interface AppUserEntityMapper {

	@Mapping(target = "role.id", source = "roleId")
	@Mapping(target = "role.key", source = "roleKey")
	@Mapping(target = "role.name", source = "roleName")
	@Mapping(target = "role.rank", source = "roleRank")
	AppUser toDomain(AppUserEntity entity);

}
