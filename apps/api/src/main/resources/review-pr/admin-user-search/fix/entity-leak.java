@GetMapping("/search")
public List<AdminUserResponse> search(@RequestParam String q,
                                      @RequestParam(defaultValue = "createdAt") String sort) {
    return adminUserService.search(q, sort);
}

// AdminUserService: map inside the read-only transaction
@Transactional(readOnly = true)
public List<AdminUserResponse> search(String keyword, String sortBy) {
    return userSearchRepository.search(keyword, sortBy).stream()
            .map(AdminUserResponse::from)
            .toList();
}
