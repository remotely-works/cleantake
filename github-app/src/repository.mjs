export function eligibleRepository(repo) {
  return repo?.private === true || (repo?.private === false && repo.id === 1479964837 && repo.full_name?.toLowerCase() === 'jcllobet/nanoframes');
}
