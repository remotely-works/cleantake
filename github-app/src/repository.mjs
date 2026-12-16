const publicRepositories = new Map([
  ['jcllobet/nanoframes', 1479964837],
  ['remotely-works/cleantake', 1414691561],
]);

export function eligibleRepository(repo) {
  return repo?.fork !== true && (repo?.private === true || (repo?.private === false && Number.isSafeInteger(repo.id)
    && publicRepositories.get(repo.full_name?.toLowerCase()) === repo.id));
}
