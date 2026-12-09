const coordinatePattern = /^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/;

export function isGitHubRepositoryCoordinate(value: string) {
  return coordinatePattern.test(value.trim());
}

export function isGitHubRepositoryName(value: string) {
  return isGitHubRepositoryCoordinate(value) && !value.trim().toLowerCase().endsWith(".git");
}

export function repositoryCoordinatesFromUrl(value: string) {
  let url: URL;
  try { url = new URL(value.trim()); } catch { throw new Error("Enter a GitHub repository URL, such as https://github.com/organization/repository."); }
  const parts = url.pathname.replace(/\/$/, "").split("/").filter(Boolean);
  if (url.protocol !== "https:" || url.hostname !== "github.com" || url.port || url.username || url.password || url.search || url.hash || parts.length !== 2 ||
      !parts.every(part => coordinatePattern.test(part))) {
    throw new Error("Use the GitHub repository root URL, without a branch, file, query or fragment.");
  }
  return {owner: parts[0], name: parts[1].replace(/\.git$/i, "")};
}
